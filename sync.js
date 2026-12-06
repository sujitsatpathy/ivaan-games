/* ───────────────────────────────────────────────────────────────
   IvaanSync — sends Ivaan's answers to Supabase so the Parent
   Dashboard can show them on another device.

   • Only records when "Record Ivaan's answers on this device" is
     switched on (in parent.html) — so a parent's phone never adds data.
   • Answers wait in a queue on the device and upload when online,
     so nothing is lost offline.
   • New games call IvaanSync.logAnswer() directly; the older games
     are captured automatically by watching their answer buttons.
   The publishable key below is meant to be public: the database's
   row-level security only lets a signed-in account see its own rows.
   ─────────────────────────────────────────────────────────────── */
(function () {
    if (window.IvaanSync) return;

    const SUPABASE_URL = 'https://rrhxedrmbmbuonbjhohv.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_fuO7DPs_2rwpDO2bAZT1BA_85vR_6qD';

    const K = {
        session: 'ivaan_cloud_session',     // kept in localStorage ("keep me signed in") or sessionStorage
        remember: 'ivaan_cloud_remember',
        record: 'ivaan_cloud_record',
        device: 'ivaan_cloud_device',
        queue: 'ivaan_sync_queue',
        status: 'ivaan_sync_status',
        stateHash: 'ivaan_sync_state_hash',
    };
    const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
    const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full or blocked */ } };

    const GAME_NAMES = {
        'daily-quest': 'Daily Quest', 'word-of-the-day': 'Word of the Day', 'alphabet-ninja': 'Alphabet Ninja',
        'addition': 'Addition', 'subtraction': 'Subtraction', 'multiplication': 'Multiplication', 'division': 'Division',
        'country-capitals': 'Country Capitals', 'flags': 'Flag Quiz', 'periodic-table': 'Periodic Table',
        'verbal-reasoning': 'Verbal Reasoning', 'non-verbal-reasoning': 'Non-Verbal Reasoning',
        'school-curriculum': 'School Curriculum', 'talking-time': 'Talking Time',
    };
    const pageSlug = () => (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '');

    function uuid() {
        if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
        return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    }
    const pad = n => String(n).padStart(2, '0');
    const localDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    function guessDevice() {
        const ua = navigator.userAgent;
        if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
        if (/iPhone/.test(ua)) return 'iPhone';
        if (/Android/.test(ua)) return 'Android';
        return 'Computer';
    }

    /* ── auth ──
       "Keep me signed in" ON  → session in localStorage (survives closing the app)
       "Keep me signed in" OFF → session in sessionStorage (gone when the app is closed)
       The password itself is never stored by the app. */
    function getSession() {
        try {
            const v = localStorage.getItem(K.session) || sessionStorage.getItem(K.session);
            return v ? JSON.parse(v) : null;
        } catch (e) { return null; }
    }
    function saveSession(session) {
        const remember = localStorage.getItem(K.remember) !== '0';
        try {
            (remember ? localStorage : sessionStorage).setItem(K.session, JSON.stringify(session));
            (remember ? sessionStorage : localStorage).removeItem(K.session);
        } catch (e) { /* storage blocked */ }
    }
    function setStatus(patch) {
        const st = Object.assign(load(K.status, {}), patch);
        save(K.status, st);
        window.dispatchEvent(new CustomEvent('ivaansync', { detail: st }));
    }
    async function authRequest(grant, body) {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=${grant}`, {
            method: 'POST',
            headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const msg = data.error_description || data.msg || data.message || `Sign-in failed (${res.status})`;
            const err = new Error(msg); err.status = res.status; throw err;
        }
        const session = {
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
            user: { id: data.user && data.user.id, email: data.user && data.user.email },
        };
        saveSession(session);
        return session;
    }
    async function signIn(email, password, remember = true) {
        localStorage.setItem(K.remember, remember ? '1' : '0');
        const s = await authRequest('password', { email, password });
        setStatus({ needsLogin: false, lastError: null });
        return s;
    }
    let refreshing = null;
    async function freshSession() {
        const s = getSession();
        if (!s) return null;
        if (s.expires_at - 90 > Date.now() / 1000) return s;
        if (!refreshing) {
            refreshing = authRequest('refresh_token', { refresh_token: s.refresh_token })
                .catch(err => {
                    if (err.status === 400 || err.status === 401) { setStatus({ needsLogin: true }); }
                    throw err;
                })
                .finally(() => { refreshing = null; });
        }
        return refreshing;
    }
    async function signOut() {
        const s = getSession();
        if (s) fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${s.access_token}` } }).catch(() => {});
        localStorage.removeItem(K.session);
        try { sessionStorage.removeItem(K.session); } catch (e) { /* ignore */ }
        setStatus({ needsLogin: false });
    }

    /* fetch against the Supabase REST API as the signed-in user */
    async function api(path, opts = {}) {
        const s = await freshSession();
        if (!s) { const e = new Error('Not signed in'); e.status = 401; throw e; }
        const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, Object.assign({}, opts, {
            headers: Object.assign({
                apikey: SUPABASE_KEY,
                Authorization: `Bearer ${s.access_token}`,
                'Content-Type': 'application/json',
            }, opts.headers || {}),
        }));
        if (!res.ok) {
            const body = await res.text().catch(() => '');
            const e = new Error(`${res.status} ${body.slice(0, 200)}`); e.status = res.status; throw e;
        }
        return res;
    }
    /* read every row of a query, 1000 at a time (Supabase's page size) */
    async function selectAll(path) {
        const out = [];
        for (let from = 0; ; from += 1000) {
            const res = await api(path, { headers: { 'Range-Unit': 'items', Range: `${from}-${from + 999}` } });
            const rows = await res.json();
            out.push(...rows);
            if (rows.length < 1000) break;
        }
        return out;
    }

    /* ── recording ── */
    const isRecording = () => localStorage.getItem(K.record) === '1';
    function setRecording(on) {
        localStorage.setItem(K.record, on ? '1' : '0');
        if (on && !localStorage.getItem(K.device)) localStorage.setItem(K.device, guessDevice());
    }
    const deviceName = () => localStorage.getItem(K.device) || guessDevice();

    function logAnswer(a) {
        if (!isRecording()) return;
        const now = new Date();
        const rec = {
            client_id: uuid(),
            child: 'Ivaan',
            device: deviceName(),
            answered_at: now.toISOString(),
            local_date: localDate(now),
            game: a.game || pageSlug(),
            topic: (a.topic || '').slice(0, 120),
            category: (a.category || '').slice(0, 120),
            question: (a.question || '').slice(0, 500),
            chosen: (a.chosen || '').slice(0, 300),
            correct_answer: (a.correct_answer || '').slice(0, 300),
            is_correct: !!a.is_correct,
            seconds: a.seconds != null ? Math.min(9999, Math.round(a.seconds * 10) / 10) : null,
            rematch: !!a.rematch,
        };
        const q = load(K.queue, []);
        q.push(rec);
        save(K.queue, q.slice(-5000));
        setStatus({ pending: Math.min(q.length, 5000) });
        scheduleFlush(4000);
    }

    /* snapshot of the device's saved progress (streak, wallet, belts …) */
    function snapshot() {
        const data = {};
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || !k.startsWith('ivaan_') || k.startsWith('ivaan_cloud_') || k.startsWith('ivaan_sync_')) continue;
            try { data[k] = JSON.parse(localStorage.getItem(k)); } catch (e) { data[k] = localStorage.getItem(k); }
        }
        return data;
    }
    function hash(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return String(h); }

    let flushing = false, timer = null;
    function scheduleFlush(ms) { clearTimeout(timer); timer = setTimeout(flush, ms); }
    async function flush() {
        if (flushing || !isRecording() || !getSession() || !navigator.onLine) return;
        flushing = true;
        try {
            // 1. answers, in batches
            for (let guard = 0; guard < 30; guard++) {
                const q = load(K.queue, []);
                if (!q.length) break;
                const batch = q.slice(0, 200);
                await api('answers?on_conflict=client_id', {
                    method: 'POST',
                    headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
                    body: JSON.stringify(batch),
                });
                const sent = new Set(batch.map(r => r.client_id));
                const rest = load(K.queue, []).filter(r => !sent.has(r.client_id));
                save(K.queue, rest);
                setStatus({ pending: rest.length });
            }
            // 2. progress snapshot, only when it changed
            const s = getSession();
            const snap = snapshot();
            const h = hash(JSON.stringify(snap));
            if (h !== localStorage.getItem(K.stateHash)) {
                await api('progress_state?on_conflict=user_id', {
                    method: 'POST',
                    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
                    body: JSON.stringify({ user_id: s.user.id, child: 'Ivaan', device: deviceName(), data: snap, updated_at: new Date().toISOString() }),
                });
                localStorage.setItem(K.stateHash, h);
            }
            setStatus({ lastSync: new Date().toISOString(), lastError: null, pending: load(K.queue, []).length });
        } catch (err) {
            setStatus({ lastError: String(err.message || err), pending: load(K.queue, []).length });
        } finally {
            flushing = false;
        }
    }

    /* ── automatic capture for the older games (.option-btn buttons) ── */
    const LEGACY_TOPIC = {
        'addition': () => 'Maths: addition',
        'subtraction': () => 'Maths: subtraction',
        'multiplication': () => 'Maths: times tables',
        'country-capitals': () => 'Knowledge: capitals',
        'flags': () => 'Knowledge: flags',
        'periodic-table': () => 'Knowledge: elements',
        'verbal-reasoning': cat => 'Verbal: ' + (cat || 'mixed'),
        'non-verbal-reasoning': cat => 'Non-verbal: ' + (cat || 'mixed'),
        'school-curriculum': cat => 'Curriculum: ' + (cat || 'mixed'),
    };
    const stripEmoji = s => (s || '').replace(/\p{Extended_Pictographic}|️/gu, '').trim();
    function setupLegacyCapture() {
        const slug = pageSlug();
        if (!LEGACY_TOPIC[slug]) return;
        const box = document.getElementById('options');
        if (!box) return;
        let shownAt = Date.now();
        new MutationObserver(() => { shownAt = Date.now(); }).observe(box, { childList: true });
        document.addEventListener('click', e => {
            const btn = e.target.closest && e.target.closest('.option-btn');
            if (!btn) return;
            // the game's own click handler has already marked the buttons
            setTimeout(() => {
                const wasRight = btn.classList.contains('correct');
                const wasWrong = btn.classList.contains('wrong');
                if (!wasRight && !wasWrong) return;
                const right = box.querySelector('.option-btn.correct');
                const badge = document.getElementById('category-badge') || document.getElementById('subject-badge') || document.getElementById('question-type');
                const cat = stripEmoji(badge && badge.textContent);
                let question = (document.getElementById('question') || {}).textContent || '';
                const flag = document.getElementById('flag-display');
                if (slug === 'flags' && flag) question = `Which country has this flag? ${flag.textContent}`;
                logAnswer({
                    game: slug,
                    topic: LEGACY_TOPIC[slug](cat),
                    category: cat,
                    question: question.trim(),
                    chosen: btn.textContent.trim(),
                    correct_answer: right ? right.textContent.trim() : '',
                    is_correct: wasRight,
                    seconds: (Date.now() - shownAt) / 1000,
                });
            }, 0);
        });
    }

    /* ── family settings (school term & week), shared between devices ── */
    const SETTINGS_KEY = 'ivaan_family_settings';
    const cachedSettings = () => load(SETTINGS_KEY, {});
    async function getSettings() {
        const res = await api('family_settings?select=data,updated_at');
        const rows = await res.json();
        const data = (rows[0] && rows[0].data) || {};
        save(SETTINGS_KEY, data);
        return data;
    }
    async function saveSettings(patch) {
        const s = getSession();
        const data = Object.assign({}, cachedSettings(), patch);
        await api('family_settings?on_conflict=user_id', {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify({ user_id: s.user.id, data, updated_at: new Date().toISOString() }),
        });
        save(SETTINGS_KEY, data);
        return data;
    }

    window.IvaanSync = {
        getSettings, saveSettings, cachedSettings,
        SUPABASE_URL, GAME_NAMES,
        signIn, signOut, getSession, freshSession, api, selectAll,
        isRecording, setRecording, deviceName,
        setDeviceName: n => localStorage.setItem(K.device, n),
        logAnswer, flush, status: () => Object.assign({ pending: load(K.queue, []).length }, load(K.status, {})),
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupLegacyCapture);
    else setupLegacyCapture();
    window.addEventListener('online', () => scheduleFlush(500));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    setInterval(() => { if (load(K.queue, []).length) flush(); }, 60000);
    scheduleFlush(2000);
})();

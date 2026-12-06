/* ───────────────────────────────────────────────────────────────
   Shared page for the practice games (Addition, Subtraction, Times
   Tables, Capitals, Flags, Elements, Verbal & Non-Verbal Reasoning,
   School Curriculum). Each game page sets window.GAME, then loads this.

   Every game gets: a big 🏠 Home button, read-aloud, a "why" after a
   wrong answer, the mistake bank, one star total, progress sync, and
   the timer only if a grown-up switched it on.

   GAME = {
     id, title, icon, bg, bestKey, intro,
     kind: 'levels'  → make(level, table) + levels[] (moves up/down by itself)
           'bank'    → questions(mode) returns a list; modes[] optional
           'curriculum'
   }
   ─────────────────────────────────────────────────────────────── */
(function () {
    const G = window.GAME;
    const esc = LC.esc;
    const params = new URLSearchParams(location.search);
    const timerSetting = localStorage.getItem('ivaan_timer');
    const TIMER = timerSetting && timerSetting !== 'off' ? Number(timerSetting) || 0 : 0;
    const stripEmoji = s => (s || '').replace(/\p{Extended_Pictographic}|️/gu, '').trim();

    document.title = `${G.icon} ${G.title}`;
    /* same colours as the game blocks on the home page */
    const COLOURS = {
        'addition': '#1D5FD1', 'subtraction': '#B4235F', 'multiplication': '#C2401A', 'division': '#0B766C', 'country-capitals': '#0B766C',
        'flags': '#C2401A', 'periodic-table': '#B4235F', 'verbal-reasoning': '#7135D8', 'non-verbal-reasoning': '#1D5FD1',
        'school-curriculum': '#13804A',
    };
    document.body.innerHTML = `
        <div class="wrap">
            <div class="panel" id="setup"></div>
            <div class="panel hidden" id="quiz"></div>
            <div class="panel end hidden" id="end"></div>
        </div>`;
    IvaanTheme.insert({ title: G.title, icon: G.icon, color: G.color || COLOURS[G.id], sub: G.intro });
    const $ = id => document.getElementById(id);
    const showStars = () => { document.querySelectorAll('[data-stars]').forEach(el => { el.textContent = LC.totalStars(); }); };
    showStars();
    function show(which) {
        ['setup', 'quiz', 'end'].forEach(id => $(id).classList.toggle('hidden', id !== which));
        window.scrollTo(0, 0);
    }
    function pickUnique(make, n) {
        const out = [], seen = new Set();
        for (let tries = 0; out.length < n && tries < n * 40; tries++) {
            const q = make();
            if (seen.has(q.q)) continue;
            seen.add(q.q); out.push(q);
        }
        return out;
    }
    function chips(list, current, attr) {
        return `<div class="chips">${list.map(c => `<button class="chip ${c.id == current ? 'on' : ''}" ${c.locked ? 'disabled' : ''} data-${attr}="${esc(c.id)}">${esc(c.label)}</button>`).join('')}</div>`;
    }
    const starsBefore = { n: 0 };
    function play(questions, after) {
        starsBefore.n = LC.totalStars();
        show('quiz');
        LC.runQuiz($('quiz'), questions, {
            game: G.id, timer: TIMER,
            onFinish: score => { showStars(); after(score); },
        });
        // keep the star counter live
        const iv = setInterval(() => { showStars(); if ($('quiz').classList.contains('hidden')) clearInterval(iv); }, 500);
    }
    function endScreen(score, total, extraHtml, again) {
        const { isNew, saved } = LC.bumpBest(G.bestKey, score);
        const earned = LC.totalStars() - starsBefore.n;
        const pct = score / total;
        $('end').innerHTML = `
            <div class="big-emoji celebrate">${pct >= 0.9 ? '🏆' : pct >= 0.7 ? '🎉' : pct >= 0.5 ? '👍' : '💪'}</div>
            <div class="stars-row">${LC.starsFor(score, total)}</div>
            <h2>${pct >= 0.9 ? 'Superstar!' : pct >= 0.7 ? 'Well done!' : pct >= 0.5 ? 'Good try!' : 'Keep practising!'}</h2>
            <p>You got <b>${score}</b> out of ${total} · <b>+${earned} ⭐</b></p>
            <p class="${isNew ? 'new-best' : ''}">${isNew ? '🏅 New personal best!' : `Personal best: ${saved.best}/${total}`}</p>
            ${extraHtml || ''}
            ${score < total ? '<p>🔁 Questions you missed will come back in your Daily Quest.</p>' : ''}
            <button class="big-btn" id="again">Play again 🔄</button>
            <a class="big-btn secondary" href="../index.html" style="margin-top:10px">🏠 Home</a>`;
        show('end');
        $('again').onclick = again;
    }

    /* ── games with levels (maths) ── */
    function levelsGame() {
        const LKEY = 'ivaan_level_' + G.id;
        const st = () => LC.load(LKEY, { level: G.startLevel || 1, max: G.startLevel || 1 });
        let table = null;
        function setup() {
            const s = st();
            const levels = G.levels.map((name, i) => ({ id: i + 1, label: `${i + 1}. ${name}`, locked: i + 1 > s.max }));
            let h = `<h2 class="setup-h">${table ? `The ${table} times table` : `Level ${s.level}: ${esc(G.levels[s.level - 1])}`}</h2>
                <p class="setup-p">${table ? 'Multiply and divide with one table.' : 'The level goes up when you get 9 or 10 right, and down if it’s too tricky.'}</p>
                <button class="big-btn" id="start">▶ Start</button>
                <p class="setup-label">Choose a level</p>${chips(levels, table ? 0 : s.level, 'level')}`;
            if (G.tables) h += `<p class="setup-label">Or practise one times table</p>${chips(Array.from({ length: 11 }, (_, i) => ({ id: i + 2, label: `${i + 2}×` })), table, 'table')}`;
            $('setup').innerHTML = h;
            $('start').onclick = start;
            $('setup').querySelectorAll('[data-level]').forEach(b => b.onclick = () => { const x = st(); x.level = Number(b.dataset.level); LC.save(LKEY, x); table = null; setup(); });
            $('setup').querySelectorAll('[data-table]').forEach(b => b.onclick = () => { table = Number(b.dataset.table); setup(); });
            show('setup');
        }
        function start() {
            const s = st(), level = s.level;
            play(pickUnique(() => G.make(level, table), 10), score => {
                let msg = '';
                if (!table) {
                    const x = st();
                    if (score >= 9 && x.level < G.levels.length) {
                        x.level++; x.max = Math.max(x.max, x.level);
                        msg = `<p class="new-best">⬆️ Level up! Next time: Level ${x.level} – ${esc(G.levels[x.level - 1])}</p>`;
                    } else if (score <= 4 && x.level > 1) {
                        x.level--;
                        msg = `<p>Let’s practise Level ${x.level} a bit more first – you’ve got this! 💪</p>`;
                    } else msg = `<p>Staying on Level ${x.level}. Get 9 or 10 to go up!</p>`;
                    LC.save(LKEY, x);
                }
                endScreen(score, 10, msg, start);
                const back = document.createElement('button');
                back.className = 'big-btn secondary'; back.style.marginTop = '10px'; back.textContent = '🎚️ Change level';
                back.onclick = setup; $('end').insertBefore(back, $('end').lastElementChild);
            });
        }
        setup();
    }

    /* ── question banks (capitals, flags, elements, reasoning) ── */
    function bankGame() {
        let mode = G.modes ? (localStorage.getItem('ivaan_mode_' + G.id) || G.modes[0].id) : null;
        function setup() {
            let h = `<h2 class="setup-h">${esc(G.ready || 'Ready?')}</h2><p class="setup-p">10 questions. Take your time.</p>
                <button class="big-btn" id="start">▶ Start</button>`;
            if (G.modes) h += `<p class="setup-label">Choose</p>${chips(G.modes, mode, 'mode')}`;
            $('setup').innerHTML = h;
            $('start').onclick = start;
            $('setup').querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode; localStorage.setItem('ivaan_mode_' + G.id, mode); setup(); });
            show('setup');
        }
        function start() {
            const qs = LC.shuffle(G.questions(mode)).slice(0, 10).map(q => Object.assign({}, q, { options: LC.shuffle(q.options) }));
            play(qs, score => endScreen(score, qs.length, '', start));
        }
        setup();
    }

    /* ── school curriculum questions (subject + term) ── */
    async function curriculumGame() {
        $('setup').innerHTML = '<p class="setup-p">Loading questions…</p>';
        let subjects;
        try { subjects = await loadCurriculum('questions/curriculum/'); }
        catch (e) { $('setup').innerHTML = '<p class="setup-p">Couldn’t load the questions. Check the internet and try again.</p>'; return; }
        let subj = params.get('subject') || 'all', term = params.get('term') || 'all';
        if (subj !== 'all' && !subjects.some(s => s.id === subj)) subj = 'all';
        const pool = () => {
            const list = [];
            subjects.forEach(s => { if (subj === 'all' || s.id === subj) s.questions.forEach(q => list.push({ s, q })); });
            return list.filter(x => term === 'all' || String(x.q.term) === String(term));
        };
        const toQ = ({ s, q }) => ({
            topic: 'Curriculum: ' + stripEmoji(s.name), cat: `${s.icon} ${q.topic ? q.topic.replace(/^Term \d+:\s*/, '') : s.name}`,
            q: q.question, options: q.options, answer: q.answer,
            explain: q.explanation || (q.hint ? 'Hint: ' + q.hint : `The answer is ${q.answer}.`),
        });
        function setup() {
            const terms = [...new Set(subjects.flatMap(s => s.questions.map(q => String(q.term))))].sort();
            const n = pool().length;
            $('setup').innerHTML = `<h2 class="setup-h">Pick a subject</h2>
                ${chips([{ id: 'all', label: '🌈 All subjects' }, ...subjects.map(s => ({ id: s.id, label: `${s.icon} ${s.name}` }))], subj, 'subj')}
                <p class="setup-label">Term</p>
                ${chips([{ id: 'all', label: 'All terms' }, ...terms.map(t => ({ id: t, label: t === 'general' ? 'Any time' : 'Term ' + t }))], term, 'term')}
                <p class="setup-p" style="margin-top:12px">${n ? `${n} questions to choose from.` : 'No questions for this mix yet — try another subject or term.'}</p>
                <button class="big-btn" id="start" ${n ? '' : 'disabled'}>▶ Start</button>`;
            $('start').onclick = start;
            $('setup').querySelectorAll('[data-subj]').forEach(b => b.onclick = () => { subj = b.dataset.subj; setup(); });
            $('setup').querySelectorAll('[data-term]').forEach(b => b.onclick = () => { term = b.dataset.term; setup(); });
            show('setup');
        }
        function start() {
            const qs = LC.shuffle(pool()).slice(0, 10).map(toQ).map(q => Object.assign(q, { options: LC.shuffle(q.options) }));
            if (!qs.length) return setup();
            play(qs, score => endScreen(score, qs.length, '', start));
        }
        if (params.get('start') === '1' && pool().length) start(); else setup();
    }

    if (G.kind === 'levels') levelsGame();
    else if (G.kind === 'curriculum') curriculumGame();
    else bankGame();
})();

/* ───────────────────────────────────────────────────────────────
   Learning core — shared by Daily Quest, Word of the Day and
   Alphabet Ninja.
   • Question generators (maths, clocks, money, alphabet, words)
   • A quiz runner with read-aloud, explanations and a Next button
   • Mistake bank: wrong answers come back later for a rematch
   • Topic stats for the Parent Corner
   Everything is stored in the browser's localStorage.
   ─────────────────────────────────────────────────────────────── */
const LC = (() => {
    const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

    /* ── small helpers ── */
    const randInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
    const pick = arr => arr[randInt(0, arr.length - 1)];
    function shuffle(arr) {
        const a = [...arr];
        for (let i = a.length - 1; i > 0; i--) {
            const j = randInt(0, i); [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }
    const pad = n => String(n).padStart(2, '0');
    const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const todayKey = () => dateKey(new Date());
    function daysAgoKey(n) { const d = new Date(); d.setDate(d.getDate() - n); return dateKey(d); }
    /* Whole days since 1 Jan 2026 — used to pick the word of the day. */
    function dayNumber(d = new Date()) {
        return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 86400000);
    }
    function load(key, fallback) {
        try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
        catch (e) { return fallback; }
    }
    function save(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
    }
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    /* Build 4 unique options: the answer plus distractors from a pool. */
    function makeOptions(answer, pool, n = 4) {
        const out = [String(answer)];
        for (const d of shuffle(pool)) {
            const s = String(d);
            if (out.length >= n) break;
            if (!out.includes(s) && s !== '' && s !== 'undefined' && s !== 'NaN') out.push(s);
        }
        return shuffle(out);
    }

    /* ── read aloud (British voice where available) ── */
    let voice = null;
    function pickVoice() {
        if (!('speechSynthesis' in window)) return;
        const vs = speechSynthesis.getVoices();
        voice = vs.find(v => v.lang === 'en-GB') || vs.find(v => v.lang && v.lang.startsWith('en')) || null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        pickVoice();
        speechSynthesis.onvoiceschanged = pickVoice;
    }
    function speak(text) {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        speechSynthesis.cancel();
        const clean = String(text)
            .replace(/\p{Extended_Pictographic}/gu, '')
            .replace(/[_□?]{1,}/g, m => m.includes('?') ? '?' : ' blank ')
            .replace(/\n/g, '. ')
            .replace(/(\d) r (\d)/g, '$1 remainder $2').replace(/÷/g, ' divided by ');
        const u = new SpeechSynthesisUtterance(clean);
        if (voice) u.voice = voice;
        u.lang = 'en-GB';
        u.rate = 0.9;
        speechSynthesis.speak(u);
    }

    /* ── mistake bank ── */
    const MKEY = 'ivaan_mistakes';
    const qid = q => `${q.q}|${q.answer}`;
    function addMistake(q) {
        const list = load(MKEY, []);
        const id = qid(q);
        if (!list.some(m => m.id === id)) {
            list.push({ id, topic: q.topic, cat: q.cat, q: q.q, visual: q.visual || '', options: q.options, answer: q.answer, explain: q.explain, added: todayKey() });
        }
        save(MKEY, list.slice(-40));
    }
    function removeMistake(q) {
        const id = qid(q);
        save(MKEY, load(MKEY, []).filter(m => m.id !== id));
    }
    const getMistakes = () => load(MKEY, []);

    /* ── topic stats (Parent Corner) ── */
    const SKEY = 'ivaan_topic_stats';
    function recordTopic(topic, ok) {
        const s = load(SKEY, {});
        s[topic] = s[topic] || { right: 0, total: 0 };
        s[topic].total++;
        if (ok) s[topic].right++;
        save(SKEY, s);
    }
    const getTopicStats = () => load(SKEY, {});

    /* ── one star total for everything (games, quests, school lessons) ── */
    const STAR_KEY = 'ivaan_stars';
    function starState() {
        let st = load(STAR_KEY, null);
        if (!st) { st = { total: (load('ivaan_quest', {}).stars || 0), days: {} }; save(STAR_KEY, st); }
        return st;
    }
    function addStars(n) {
        const st = starState();
        st.total = Math.max(0, st.total + n);
        const k = todayKey();
        st.days[k] = Math.max(0, (st.days[k] || 0) + n);
        const ks = Object.keys(st.days).sort();
        while (ks.length > 60) delete st.days[ks.shift()];
        save(STAR_KEY, st);
        return st.total;
    }
    const totalStars = () => starState().total;
    const starsToday = () => starState().days[todayKey()] || 0;

    /* ═════════════ QUESTION GENERATORS ═════════════
       Each returns { topic, cat, q, visual?, options, answer, explain } */
    const gen = {};

    /* ---------- Alphabet ---------- */
    function nearLetters(i, answer, spread = 3) {
        const pool = [];
        for (let d = -spread; d <= spread; d++) {
            const L = ALPHA[i + d];
            if (L && L !== answer) pool.push(L);
        }
        return pool;
    }
    function chain(from, steps, dir) {
        const out = [ALPHA[from]];
        for (let k = 1; k <= steps; k++) out.push(ALPHA[from + k * dir]);
        return out.join(' → ');
    }

    gen.alphaNext = () => {
        const before = Math.random() < 0.5;
        const i = before ? randInt(1, 25) : randInt(0, 24);
        const L = ALPHA[i];
        const ans = before ? ALPHA[i - 1] : ALPHA[i + 1];
        return {
            topic: 'Alphabet: order', cat: '🔤 Letter Order',
            q: `Which letter comes just ${before ? 'BEFORE' : 'AFTER'} ${L}?`,
            options: makeOptions(ans, nearLetters(i, ans, 3)),
            answer: ans,
            explain: before ? `${ans} → ${L}, so ${ans} comes just before ${L}.` : `${L} → ${ans}, so ${ans} comes just after ${L}.`,
        };
    };

    gen.alphaJump = (maxJump = 3) => {
        const n = randInt(2, maxJump);
        const dir = Math.random() < 0.5 ? 1 : -1;
        const i = dir > 0 ? randInt(0, 25 - n) : randInt(n, 25);
        const L = ALPHA[i];
        const ans = ALPHA[i + n * dir];
        const pool = [ALPHA[i + (n - 1) * dir], ALPHA[i + (n + 1) * dir], ALPHA[i - n * dir], ALPHA[i + (n + 2) * dir]].filter(Boolean);
        return {
            topic: 'Alphabet: order', cat: '🦘 Letter Jumps',
            q: `What letter is ${n} letters ${dir > 0 ? 'AFTER' : 'BEFORE'} ${L}?`,
            options: makeOptions(ans, pool.concat(nearLetters(i + n * dir, ans))),
            answer: ans,
            explain: `Count ${n} ${dir > 0 ? 'forwards' : 'backwards'}: ${chain(i, n, dir)}.`,
        };
    };

    gen.alphaPosition = () => {
        const i = randInt(0, 25);
        const L = ALPHA[i];
        const tip = 'Handy checkpoints: E = 5, J = 10, O = 15, T = 20, Y = 25.';
        if (Math.random() < 0.5) {
            const ans = String(i + 1);
            return {
                topic: 'Alphabet: positions', cat: '🔢 Letter Numbers',
                q: `If A = 1, B = 2, C = 3…\nwhat number is ${L}?`,
                options: makeOptions(ans, [i, i + 2, i + 3, i - 1, i + 4, i - 2].filter(x => x >= 1 && x <= 26)),
                answer: ans,
                explain: `${L} is letter number ${i + 1}. ${tip}`,
            };
        }
        return {
            topic: 'Alphabet: positions', cat: '🔢 Letter Numbers',
            q: `If A = 1, B = 2, C = 3…\nwhich letter is number ${i + 1}?`,
            options: makeOptions(L, nearLetters(i, L)),
            answer: L,
            explain: `Number ${i + 1} is ${L}. ${tip}`,
        };
    };

    gen.alphaSequence = () => {
        const step = pick([1, 2, 2, 3, -1, -2]);
        const len = 4;
        const span = Math.abs(step) * len;
        const start = step > 0 ? randInt(0, 25 - span) : randInt(span, 25);
        const seq = [];
        for (let k = 0; k < len; k++) seq.push(ALPHA[start + k * step]);
        const ansIdx = start + len * step;
        const ans = ALPHA[ansIdx];
        const pool = [ALPHA[ansIdx - step], ALPHA[ansIdx + Math.sign(step)], ALPHA[ansIdx - Math.sign(step)], ALPHA[ansIdx + step]].filter(Boolean);
        const how = Math.abs(step) === 1 ? `go ${step > 0 ? 'forwards' : 'backwards'} one letter at a time` : `jump ${Math.abs(step)} letters ${step > 0 ? 'forwards' : 'backwards'} each time (skip ${Math.abs(step) - 1})`;
        return {
            topic: 'Alphabet: sequences', cat: '🧩 Letter Patterns',
            q: `What comes next?\n${seq.join(',  ')},  ?`,
            options: makeOptions(ans, pool.concat(nearLetters(ansIdx, ans))),
            answer: ans,
            explain: `The letters ${how}: ${seq.join(', ')}, ${ans}.`,
        };
    };

    const CODE_WORDS = ['CAT', 'DOG', 'SUN', 'HAT', 'PIG', 'BUS', 'CUP', 'BED', 'FOX', 'MAP', 'JAM', 'NET', 'RUG', 'TOP', 'BOX', 'LEG', 'FAN', 'HEN', 'BAT', 'MUD', 'PEN', 'LID', 'KIT', 'OWL'];
    function shiftWord(w, s) {
        let out = '';
        for (const ch of w) {
            const j = ALPHA.indexOf(ch) + s;
            if (j < 0 || j > 25) return null; // keep codes simple: no wrapping round Z→A
            out += ALPHA[j];
        }
        return out;
    }
    gen.alphaCode = () => {
        const s = pick([1, 1, 2, -1]);
        const usable = CODE_WORDS.filter(w => shiftWord(w, s));
        const [ex, target] = shuffle(usable).slice(0, 2);
        const exC = shiftWord(ex, s), tC = shiftWord(target, s);
        const moveTxt = `Each letter moves ${Math.abs(s)} ${s > 0 ? 'forwards' : 'back'}`;
        const pairs = [...target].map((ch, k) => `${ch}→${tC[k]}`).join(', ');
        const decode = Math.random() < 0.35;
        // wrong answers: wrong shift sizes / directions, or only some letters moved
        const partial = (w, sh) => { const a = shiftWord(w, sh); return a ? w[0] + a.slice(1) : null; };
        if (!decode) {
            const lastOnly = (w, sh) => { const a = shiftWord(w, sh); return a ? w.slice(0, -1) + a.slice(-1) : null; };
            const pool = [shiftWord(target, s + 1), shiftWord(target, -s), shiftWord(target, s * 2), partial(target, s), lastOnly(target, s),
                shiftWord(target, s === 1 ? 3 : 1), shiftWord(target, -2), shiftWord(target, -1)].filter(x => x && x !== target);
            return {
                topic: 'Alphabet: codes', cat: '🕵️ Secret Codes',
                q: `In a secret code,\n${ex} is written as ${exC}.\nHow is ${target} written?`,
                options: makeOptions(tC, pool),
                answer: tC,
                explain: `${moveTxt}: ${[...ex].map((ch, k) => `${ch}→${exC[k]}`).join(', ')}. So ${pairs}.`,
            };
        }
        const pool = [shiftWord(tC, s), shiftWord(tC, -s + (s > 0 ? -1 : 1)), partial(tC, -s), tC].filter(Boolean).filter(x => x !== target);
        return {
            topic: 'Alphabet: codes', cat: '🕵️ Code Breaker',
            q: `In a secret code,\n${ex} is written as ${exC}.\nWhat does ${tC} mean?`,
            options: makeOptions(target, pool.concat(shuffle(CODE_WORDS).slice(0, 2))),
            answer: target,
            explain: `${moveTxt} in the code, so move them back the other way: ${[...tC].map((ch, k) => `${ch}→${target[k]}`).join(', ')}.`,
        };
    };

    /* ---------- Maths ---------- */
    gen.missingNumber = () => {
        const type = pick(['add', 'add', 'sub', 'mul']);
        let q, ans, pool, explain;
        if (type === 'add') {
            const a = randInt(5, 45), b = randInt(3, 40), c = a + b;
            ans = b;
            q = Math.random() < 0.5 ? `${a} + □ = ${c}` : `□ + ${a} = ${c}`;
            pool = [b + 1, b - 1, b + 10, b - 10, c + a].filter(x => x > 0);
            explain = `Use the inverse: ${c} − ${a} = ${b}.`;
        } else if (type === 'sub') {
            const b = randInt(3, 30), c = randInt(5, 40), a = b + c;
            ans = a;
            q = `□ − ${b} = ${c}`;
            pool = [c - b, a + 1, a - 1, a + 10, a - 10].filter(x => x > 0);
            explain = `Use the inverse: ${c} + ${b} = ${a}. Check: ${a} − ${b} = ${c} ✔`;
        } else {
            const a = pick([2, 3, 4, 5, 10]), b = randInt(2, 12), c = a * b;
            ans = b;
            q = Math.random() < 0.5 ? `${a} × □ = ${c}` : `□ × ${a} = ${c}`;
            pool = [b + 1, b - 1, c - a, b + 2].filter(x => x > 0);
            explain = `Count in ${a}s until you reach ${c}: that's ${b} jumps. (${c} ÷ ${a} = ${b})`;
        }
        return {
            topic: 'Maths: missing numbers', cat: '🔎 Missing Number',
            q: `What number goes in the box?\n${q}`,
            options: makeOptions(ans, pool), answer: String(ans), explain,
        };
    };

    const ITEMS = [['🍭', 'lolly'], ['✏️', 'pencil'], ['🍌', 'banana'], ['🎈', 'balloon'], ['🍪', 'cookie'], ['🧃', 'juice box'], ['🍎', 'apple'], ['📒', 'notebook'], ['🧽', 'rubber']];
    gen.money = () => {
        const p = x => `${x}p`;
        if (Math.random() < 0.55) {
            const paid = Math.random() < 0.5 ? 50 : 100;
            const price = paid === 50 ? randInt(6, 44) : randInt(15, 92);
            const change = paid - price;
            const [emo, name] = pick(ITEMS);
            const an = /^[aeiou]/.test(name) ? 'An' : 'A';
            return {
                topic: 'Maths: money', cat: '🪙 Corner Shop',
                q: `${emo} ${an} ${name} costs ${p(price)}.\nYou pay with ${paid === 50 ? 'a 50p coin' : 'a £1 coin'}.\nHow much change do you get?`,
                options: makeOptions(p(change), [change + 10, change - 10, change + 1, change - 1, price].filter(x => x > 0).map(p)),
                answer: p(change),
                explain: `${paid === 100 ? '£1 = 100p. ' : ''}${paid}p − ${price}p = ${change}p. Tip: count on from ${price}p up to ${paid}p.`,
            };
        }
        const [[e1, n1], [e2, n2]] = shuffle(ITEMS).slice(0, 2);
        const a = randInt(8, 45), b = randInt(5, 40), t = a + b;
        return {
            topic: 'Maths: money', cat: '🪙 Corner Shop',
            q: `${e1} ${/^[aeiou]/.test(n1) ? 'An' : 'A'} ${n1} costs ${p(a)} and ${e2} ${/^[aeiou]/.test(n2) ? 'an' : 'a'} ${n2} costs ${p(b)}.\nHow much do they cost altogether?`,
            options: makeOptions(p(t), [t + 10, t - 10, t + 1, Math.abs(a - b)].filter(x => x > 0).map(p)),
            answer: p(t),
            explain: `${a}p + ${b}p = ${t}p. Add the tens, then the ones.`,
        };
    };

    gen.sequence = () => {
        const step = pick([2, 3, 4, 5, 10, -2, -3, -5, -10]);
        const len = 4;
        const start = step > 0 ? randInt(1, 30) : randInt(Math.abs(step) * len + 2, 60);
        const seq = []; for (let k = 0; k < len; k++) seq.push(start + k * step);
        const ans = start + len * step;
        return {
            topic: 'Maths: sequences', cat: '📈 Number Patterns',
            q: `What comes next?\n${seq.join(',  ')},  ?`,
            options: makeOptions(ans, [ans + 1, ans - 1, ans + step, ans - step, ans + (step > 0 ? 2 : -2)].filter(x => x >= 0)),
            answer: String(ans),
            explain: `The numbers go ${step > 0 ? 'up' : 'down'} by ${Math.abs(step)} each time: ${seq[len - 1]} ${step > 0 ? '+' : '−'} ${Math.abs(step)} = ${ans}.`,
        };
    };

    /* ---------- Levelled maths for the Addition / Subtraction / Times Tables games ----------
       Levels follow the Year 2 → Year 3 curriculum. The game moves him up after 9+/10
       and down after 4 or fewer, so questions stay "just hard enough". */
    const LEVELS = {
        add: ['Adding within 20', '2-digit + 1-digit', '2-digit + 1-digit, crossing 10', 'Adding tens · three small numbers',
              'Two 2-digit numbers', 'Two 2-digit numbers, crossing 10'],
        sub: ['Taking away within 20', '2-digit − 1-digit', '2-digit − 1-digit, crossing 10', 'Taking away tens',
              'Two 2-digit numbers', 'Two 2-digit numbers, crossing 10'],
        times: ['2, 5 and 10 times tables', '2, 5 and 10: multiply and divide', '3 and 4 times tables',
                '6, 7, 8 and 9 times tables', 'All tables 2–12, multiply and divide'],
        div: ['Sharing equally (pictures)', 'Dividing by 2, 5 and 10', 'Halves, groups, ÷3 and ÷4',
              '÷6, ÷7, ÷8, ÷9 and missing numbers', 'Division word problems', 'Remainders', 'Bigger numbers ÷ 1 digit'],
    };
    const num = (ans, q, pool, explain, topic, cat) => ({
        topic, cat, q, answer: String(ans), explain,
        options: makeOptions(String(ans), pool.concat([ans + 2, ans - 2, ans + 3, ans + 5, ans + 20]).filter(x => x >= 0 && x !== ans).map(String)),
    });
    gen.add = (level = 1) => {
        const T = 'Maths: addition', C = '➕ ' + LEVELS.add[level - 1];
        let a, b, ans, ex, pool;
        switch (level) {
            case 1: a = randInt(2, 12); b = randInt(2, 20 - a); ans = a + b;
                ex = `Start at ${Math.max(a, b)} and count on ${Math.min(a, b)}: ${ans}.`; pool = [ans + 1, ans - 1, ans + 2, ans + 10]; break;
            case 2: { const u = randInt(0, 7); a = randInt(1, 8) * 10 + u; b = randInt(1, 9 - u); ans = a + b;
                ex = `Add the ones: ${u} + ${b} = ${u + b}. The tens stay the same, so ${a} + ${b} = ${ans}.`; pool = [ans + 1, ans - 1, ans + 10, ans - 10]; break; }
            case 3: { const u = randInt(3, 9); a = randInt(1, 8) * 10 + u; b = randInt(10 - u, 9); ans = a + b; const up = 10 - u, rest = b - up;
                ex = `Make the next ten first: ${a} + ${up} = ${a + up}, then + ${rest} = ${ans}.`; pool = [ans - 10, ans + 1, ans - 1, ans + 10]; break; }
            case 4: if (Math.random() < 0.6) { a = randInt(11, 69); b = randInt(1, Math.floor((99 - a) / 10)) * 10; ans = a + b;
                    ex = `Adding ${b / 10} ten${b > 10 ? 's' : ''}: only the tens digit changes. ${a} + ${b} = ${ans}.`; pool = [ans + 1, ans - 10, ans + 10, a + b / 10]; }
                else { const x = randInt(2, 9), y = randInt(2, 9), z = 10 - x > 0 && Math.random() < 0.6 ? 10 - x : randInt(2, 9); ans = x + y + z;
                    return num(ans, `${x} + ${y} + ${z} = ?`, [ans + 1, ans - 1, ans + 2, ans - 10],
                        x + z === 10 ? `Look for a pair that makes 10: ${x} + ${z} = 10, then 10 + ${y} = ${ans}.` : `Add two first: ${x} + ${y} = ${x + y}, then + ${z} = ${ans}.`, T, C); }
                break;
            case 5: { const at = randInt(1, 7), bt = randInt(1, 8 - at), au = randInt(0, 8), bu = randInt(0, 9 - au);
                a = at * 10 + au; b = bt * 10 + bu; ans = a + b;
                ex = `Tens: ${at * 10} + ${bt * 10} = ${(at + bt) * 10}. Ones: ${au} + ${bu} = ${au + bu}. Together: ${ans}.`; pool = [ans + 1, ans - 1, ans + 10, ans - 10]; break; }
            default: if (Math.random() < 0.25) return gen.missingNumber();
                { const at = randInt(1, 7), bt = randInt(1, 8 - at), au = randInt(2, 9), bu = randInt(10 - au, 9);
                a = at * 10 + au; b = bt * 10 + bu; ans = a + b;
                ex = `Tens: ${at * 10} + ${bt * 10} = ${(at + bt) * 10}. Ones: ${au} + ${bu} = ${au + bu}. Then ${(at + bt) * 10} + ${au + bu} = ${ans}.`; pool = [ans - 10, ans + 10, ans + 1, ans - 1]; }
        }
        return num(ans, `${a} + ${b} = ?`, pool, ex, T, C);
    };
    gen.sub = (level = 1) => {
        const T = 'Maths: subtraction', C = '➖ ' + LEVELS.sub[level - 1];
        let a, b, ans, ex, pool;
        switch (level) {
            case 1: a = randInt(6, 20); b = randInt(1, a - 1); ans = a - b;
                ex = `Start at ${a} and count back ${b}: ${ans}. Check: ${ans} + ${b} = ${a} ✔`; pool = [ans + 1, ans - 1, a + b, ans + 2]; break;
            case 2: { const u = randInt(2, 9); a = randInt(1, 9) * 10 + u; b = randInt(1, u); ans = a - b;
                ex = `Take away from the ones: ${u} − ${b} = ${u - b}. The tens stay the same, so ${ans}.`; pool = [ans + 1, ans - 1, ans - 10, ans + 10]; break; }
            case 3: { const u = randInt(0, 7); a = randInt(2, 9) * 10 + u; b = randInt(u + 1, 9); ans = a - b; const down = u, rest = b - u;
                ex = down ? `Jump back to the ten first: ${a} − ${down} = ${a - down}, then − ${rest} = ${ans}.` : `${a} − ${b}: from ${a}, count back ${b} → ${ans}.`;
                pool = [ans + 10, ans + 1, ans - 1, Math.floor(a / 10) * 10 + Math.abs(u - b)]; break; }
            case 4: a = randInt(31, 99); b = randInt(1, Math.floor(a / 10) - 1) * 10; ans = a - b;
                ex = `Taking away ${b / 10} ten${b > 10 ? 's' : ''}: only the tens digit changes. ${a} − ${b} = ${ans}.`; pool = [ans + 1, ans - 1, ans + 10, a - b / 10]; break;
            case 5: { const at = randInt(3, 9), bt = randInt(1, at - 1), au = randInt(1, 9), bu = randInt(0, au);
                a = at * 10 + au; b = bt * 10 + bu; ans = a - b;
                ex = `Tens: ${at * 10} − ${bt * 10} = ${(at - bt) * 10}. Ones: ${au} − ${bu} = ${au - bu}. Together: ${ans}.`; pool = [ans + 1, ans - 1, ans + 10, ans - 10]; break; }
            default: if (Math.random() < 0.25) return num(...(() => { const x = randInt(20, 60), y = randInt(11, 39) + x; return [y - x, `What is the difference between ${y} and ${x}?`, [y - x + 1, y - x - 1, y - x + 10, y + x], `Difference means take away the smaller from the bigger: ${y} − ${x} = ${y - x}. Or count on from ${x} to ${y}.`]; })(), T, C);
                { const at = randInt(3, 9), bt = randInt(1, at - 1), au = randInt(0, 7), bu = randInt(au + 1, 9);
                a = at * 10 + au; b = bt * 10 + bu; ans = a - b;
                ex = `Take away the tens: ${a} − ${bt * 10} = ${a - bt * 10}. Then take away ${bu}: ${a - bt * 10} − ${bu} = ${ans}.`;
                pool = [ans + 10, ans - 10, ans + 1, (at - bt) * 10 + (bu - au)]; }
        }
        return num(ans, `${a} − ${b} = ?`, pool, ex, T, C);
    };
    gen.times = (level = 1, table = null) => {
        const T = 'Maths: times tables';
        const sets = [[2, 5, 10], [2, 5, 10], [3, 4], [6, 7, 8, 9], [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]];
        const t = table || pick(sets[Math.min(level, 5) - 1]);
        const n = randInt(1, 12);
        const divide = table ? Math.random() < 0.4 : (level >= 2 && Math.random() < 0.45);
        const C = '✖️ ' + (table ? `The ${t} times table` : LEVELS.times[level - 1]);
        const countUp = k => Array.from({ length: k }, (_, i) => t * (i + 1)).join(', ');
        if (!divide) {
            const ans = t * n;
            const tip = t === 10 ? `Times 10: the digits move one place left. ${n} × 10 = ${ans}.`
                : n <= 6 ? `Count in ${t}s, ${n} times: ${countUp(n)}.` : `${n} × ${t} = ${ans}. Tip: 5 × ${t} = ${5 * t}, then count on ${n - 5} more ${t}s.`;
            const q = Math.random() < 0.5 ? `${n} × ${t} = ?` : `${t} × ${n} = ?`;
            return num(ans, q, [t * (n + 1), t * (n - 1), ans + 1, t + n, ans - 1], tip, T, C);
        }
        const total = t * n;
        return num(n, `${total} ÷ ${t} = ?`, [n + 1, n - 1, n + 2, total - t],
            `How many ${t}s make ${total}? ${n}, because ${n} × ${t} = ${total}.`, T, C);
    };

    /* Division: sharing → facts → missing numbers → word problems → remainders → 2-digit ÷ 1-digit */
    const SHARE = [['🍓', 'strawberries'], ['🍪', 'biscuits'], ['⚽', 'balls'], ['🍎', 'apples'], ['⭐', 'stickers'], ['🧁', 'cupcakes'], ['🍬', 'sweets']];
    const STORIES = [
        (t, d, n) => [`${t} children get into teams of ${d}. How many teams are there?`, `${t} ÷ ${d} = ${n} teams.`],
        (t, d, n) => [`${t} pencils are put into boxes of ${d}. How many boxes are filled?`, `${t} ÷ ${d} = ${n} boxes.`],
        (t, d, n) => [`${t} sweets are shared equally between ${d} friends. How many does each friend get?`, `${t} ÷ ${d} = ${n} each.`],
        (t, d, n) => [`A baker puts ${t} cakes onto ${d} plates, the same number on each. How many on each plate?`, `${t} ÷ ${d} = ${n} on each plate.`],
        (t, d, n) => d === 4 ? [`Some cars have ${t} wheels altogether. Each car has 4 wheels. How many cars?`, `${t} ÷ 4 = ${n} cars.`] : null,
        (t, d, n) => d === 8 ? [`Some spiders have ${t} legs altogether. A spider has 8 legs. How many spiders?`, `${t} ÷ 8 = ${n} spiders.`] : null,
        (t, d, n) => d === 7 ? [`How many weeks are there in ${t} days?`, `There are 7 days in a week, so ${t} ÷ 7 = ${n} weeks.`] : null,
        (t, d, n) => d === 6 ? [`Eggs come in boxes of 6. How many boxes do you need for ${t} eggs?`, `${t} ÷ 6 = ${n} boxes.`] : null,
    ];
    gen.div = (level = 1) => {
        const T = 'Maths: division', C = '➗ ' + LEVELS.div[level - 1];
        const fact = (d, n) => `${n} × ${d} = ${d * n}`;
        switch (level) {
            case 1: {
                const d = pick([2, 2, 3, 4, 5]), n = randInt(2, d === 2 ? 8 : 4), t = d * n, [e, name] = pick(SHARE);
                const groups = Array.from({ length: d }, () => e.repeat(n)).join('  |  ');
                return Object.assign(num(n, `Share ${t} ${name} equally between ${d} friends. How many does each friend get?`, [n + 1, n - 1, t - d, d],
                    `Deal them out one at a time into ${d} groups: ${groups}. Each friend gets ${n}.`, T, C),
                    { visual: `<div style="font-size:34px;line-height:1.35;max-width:440px;margin:0 auto 12px;word-break:break-all">${e.repeat(t)}</div><div style="font-size:34px;margin-bottom:8px">${'🧒'.repeat(d)}</div>` });
            }
            case 2: {
                const d = pick([2, 5, 10]), n = randInt(1, 12), t = d * n;
                const tip = d === 10 ? `Dividing by 10: the digits move one place right. ${t} ÷ 10 = ${n}.`
                    : d === 2 ? `Dividing by 2 is halving. Half of ${t} is ${n}.` : `Count in 5s up to ${t}: that is ${n} jumps. ${fact(d, n)}.`;
                return num(n, `${t} ÷ ${d} = ?`, [n + 1, n - 1, n + 2, t - d], tip, T, C);
            }
            case 3: {
                const r = Math.random();
                if (r < 0.3) { const n = randInt(3, 25), t = 2 * n;
                    return num(n, `What is half of ${t}?`, [n + 1, n - 1, t - 2, n + 10], `Half means share between 2. ${t} ÷ 2 = ${n}, because ${n} + ${n} = ${t}.`, T, C); }
                const d = pick([3, 4]), n = randInt(1, 12), t = d * n;
                if (r < 0.6) return num(n, `How many groups of ${d} are in ${t}?`, [n + 1, n - 1, d, t - d], `Count in ${d}s up to ${t}: ${Array.from({ length: n }, (_, i) => d * (i + 1)).join(', ')}. That is ${n} groups.`, T, C);
                return num(n, `${t} ÷ ${d} = ?`, [n + 1, n - 1, n + 2, d], `Think of the ${d} times table: ${fact(d, n)}, so ${t} ÷ ${d} = ${n}.`, T, C);
            }
            case 4: {
                const d = pick([6, 7, 8, 9]), n = randInt(2, 12), t = d * n, r = Math.random();
                if (r < 0.25) return num(t, `? ÷ ${d} = ${n}`, [t + d, t - d, d + n, t + 1], `Work backwards with multiplying: ${fact(d, n)}, so ${t} ÷ ${d} = ${n}.`, T, C);
                if (r < 0.5) return num(d, `${t} ÷ ? = ${n}`, [d + 1, d - 1, n, d + 2], `Which number times ${n} makes ${t}? ${n} × ${d} = ${t}, so the answer is ${d}.`, T, C);
                return num(n, `${t} ÷ ${d} = ?`, [n + 1, n - 1, n + 2, d], `Use the ${d} times table: ${fact(d, n)}, so ${t} ÷ ${d} = ${n}.`, T, C);
            }
            case 5: {
                let story = null, d, n, t;
                while (!story) { d = randInt(2, 9); n = randInt(2, 12); t = d * n; story = pick(STORIES)(t, d, n); }
                return num(n, story[0], [n + 1, n - 1, t - d, d, t + d], `${story[1]} Check: ${fact(d, n)} ✔`, T, C);
            }
            case 6: {
                const d = randInt(2, 9), n = randInt(2, 10), rem = randInt(1, d - 1), t = d * n + rem;
                const ans = `${n} r ${rem}`;
                const pool = [`${n} r ${rem === d - 1 ? rem - 1 : rem + 1}`, `${n + 1} r ${rem}`, `${n - 1} r ${rem}`, `${n} r ${d}`, String(n), `${n + 1}`];
                const q = Math.random() < 0.3
                    ? (() => { const tm = d; return { q: `${t} children sit at tables of ${tm}. How many full tables, and how many children are left over?`, ex: `${fact(d, n)}, and ${t} − ${d * n} = ${rem} left over. So ${ans}: ${n} full tables and ${rem} left over.` }; })()
                    : { q: `${t} ÷ ${d} = ?`, ex: `The biggest number in the ${d} times table that fits in ${t} is ${d * n} (${fact(d, n)}). ${t} − ${d * n} = ${rem} left over, so ${ans}.` };
                return { topic: T, cat: C, q: q.q, answer: ans, explain: q.ex + ' The remainder is always smaller than the number you divide by.', options: makeOptions(ans, pool.filter(x => x !== ans)) };
            }
            default: {
                const d = pick([2, 3, 4, 5, 6]), ans = randInt(11, Math.floor(99 / d)), t = d * ans;
                const big = Math.floor(t / (10 * d)) * 10 * d, rest = t - big;
                return num(ans, `${t} ÷ ${d} = ?`, [ans + 1, ans - 1, ans + 10, ans - 10, big / d + rest],
                    rest ? `Split ${t} into ${big} and ${rest}. ${big} ÷ ${d} = ${big / d} and ${rest} ÷ ${d} = ${rest / d}. Together: ${big / d} + ${rest / d} = ${ans}.`
                         : `${t} ÷ ${d}: ${t / 10} ÷ ${d} = ${ans / 10}, so ${t} ÷ ${d} = ${ans}.`, T, C);
            }
        }
    };

    /* ---------- Clocks ---------- */
    function timeLabel(h, m) {
        const next = h % 12 + 1;
        if (m === 0) return `${h} o'clock`;
        if (m === 15) return `quarter past ${h}`;
        if (m === 30) return `half past ${h}`;
        if (m === 45) return `quarter to ${next}`;
        if (m < 30) return `${m} past ${h}`;
        return `${60 - m} to ${next}`;
    }
    function clockSVG(h, m) {
        const cx = 100, cy = 100;
        let nums = '';
        for (let n = 1; n <= 12; n++) {
            const a = n * Math.PI / 6;
            nums += `<text x="${cx + 70 * Math.sin(a)}" y="${cy - 70 * Math.cos(a) + 7}" text-anchor="middle" font-size="19" font-weight="bold" fill="#333">${n}</text>`;
        }
        let ticks = '';
        for (let t = 0; t < 60; t++) {
            const a = t * Math.PI / 30, r1 = t % 5 === 0 ? 82 : 86;
            ticks += `<line x1="${cx + r1 * Math.sin(a)}" y1="${cy - r1 * Math.cos(a)}" x2="${cx + 90 * Math.sin(a)}" y2="${cy - 90 * Math.cos(a)}" stroke="#999" stroke-width="${t % 5 === 0 ? 2.5 : 1}"/>`;
        }
        const ha = ((h % 12) + m / 60) * 30, ma = m * 6;
        return `<svg class="lc-clock" viewBox="0 0 200 200" role="img" aria-label="clock">
            <circle cx="100" cy="100" r="95" fill="#fffdf5" stroke="#f59e0b" stroke-width="6"/>
            ${ticks}${nums}
            <line x1="100" y1="100" x2="100" y2="52" stroke="#1e3a8a" stroke-width="8" stroke-linecap="round" transform="rotate(${ha} 100 100)"/>
            <line x1="100" y1="100" x2="100" y2="26" stroke="#dc2626" stroke-width="5" stroke-linecap="round" transform="rotate(${ma} 100 100)"/>
            <circle cx="100" cy="100" r="6" fill="#333"/>
        </svg>`;
    }
    gen.clock = () => {
        const h = randInt(1, 12);
        const m = pick([0, 15, 30, 45, 0, 15, 30, 45, 5, 10, 20, 25, 35, 40, 50, 55]);
        const ans = timeLabel(h, m);
        const prev = (h + 10) % 12 + 1;           // h - 1 on a 12-hour clock
        const pool = [timeLabel(h % 12 + 1, m), timeLabel(prev, m)];
        if (m > 0 && m !== 30) pool.push(timeLabel(h, 60 - m));  // mixes up "past" and "to"
        if (m === 30) pool.push(`half past ${h % 12 + 1}`);
        const mh = (m / 5) || 12; if (mh !== h) pool.push(timeLabel(mh, (h * 5) % 60)); // hands swapped
        pool.push(timeLabel(h, (m + 15) % 60));
        let explain = `The short blue hand shows the hour; the long red hand shows the minutes.`;
        if (m === 0) explain += ` The long hand is on 12, so it's ${h} o'clock.`;
        else if (m <= 30) explain += ` The long hand has gone ${m} minutes PAST ${h}.`;
        else explain += ` The long hand needs ${60 - m} more minutes to reach ${h % 12 + 1} o'clock, so it's ${60 - m} TO ${h % 12 + 1}.`;
        return {
            topic: 'Maths: clocks', cat: '⏰ Clock Quest',
            q: 'What time does the clock show?',
            visual: clockSVG(h, m),
            options: makeOptions(ans, pool), answer: ans, explain,
        };
    };

    /* ---------- Words (need WORDS from questions/words.js) ---------- */
    const POS = { adj: 'describing word (adjective)', verb: 'doing word (verb)', noun: 'naming word (noun)' };
    const allWords = () => (typeof WORDS !== 'undefined' ? WORDS : []);
    const others = w => allWords().filter(x => x.w !== w.w);
    function wordExplain(w) { return `${w.emoji} "${w.w}" means ${w.meaning}. Example: "${w.sentence}"`; }

    gen.wordMeaning = w => ({
        topic: 'Words: meanings', cat: '📖 Word Meaning',
        q: `What does "${w.w}" mean?`,
        options: makeOptions(w.meaning, others(w).map(x => x.meaning)),
        answer: w.meaning, explain: wordExplain(w),
    });
    gen.wordFromMeaning = w => ({
        topic: 'Words: meanings', cat: '📖 Find the Word',
        q: `Which word means\n"${w.meaning}"?`,
        options: makeOptions(w.w, others(w).filter(x => x.pos === w.pos).map(x => x.w)),
        answer: w.w, explain: wordExplain(w),
    });
    gen.wordSyn = w => ({
        topic: 'Words: same meaning', cat: '🟰 Same Meaning',
        q: `Which word means the SAME (or nearly the same) as "${w.w}"?`,
        options: makeOptions(w.syn, others(w).map(x => x.syn).filter(s => s !== w.ant && s !== w.w).concat(w.ant ? [w.ant] : [])),
        answer: w.syn,
        explain: `"${w.w}" and "${w.syn}" mean nearly the same thing.${w.ant ? ` "${w.ant}" is the OPPOSITE.` : ''} ${w.emoji} ${w.sentence}`,
    });
    gen.wordAnt = w => ({
        topic: 'Words: opposites', cat: '↔️ Opposites',
        q: `Which word means the OPPOSITE of "${w.w}"?`,
        options: makeOptions(w.ant, [w.syn].concat(others(w).map(x => x.ant).filter(a => a && a !== w.w && a !== w.syn))),
        answer: w.ant,
        explain: `The opposite of "${w.w}" is "${w.ant}". Careful — "${w.syn}" means the SAME, not the opposite!`,
    });
    gen.word = w => {
        const kinds = [gen.wordMeaning, gen.wordFromMeaning, gen.wordSyn];
        if (w.ant) kinds.push(gen.wordAnt, gen.wordAnt);
        return pick(kinds)(w);
    };

    /* ═════════════ QUIZ RUNNER ═════════════
       runQuiz(root, questions, { onFinish(score, results), helperHtml, title })
       Correct answers move on automatically; wrong answers show the
       explanation and wait for "Next" so there is time to read it. */
    const PRAISE = ['🎉 Brilliant!', '⭐ Correct!', '🌟 Amazing!', '🎊 Great job!', '🧠 Smart thinking!', '🚀 Super!'];
    function runQuiz(root, questions, opts = {}) {
        let idx = 0, score = 0, locked = false;
        const results = [];
        root.innerHTML = `
            <div class="lc-top"><span class="lc-score">⭐ <b>0</b></span><span class="lc-count">Q <b>1</b> / ${questions.length}</span></div>
            <div class="lc-progress"><div class="lc-fill"></div></div>
            ${opts.timer ? '<div class="lc-timer"><div class="lc-timer-bar"></div></div>' : ''}
            <div class="lc-badge"></div>
            <div class="lc-visual"></div>
            <div class="lc-qrow"><div class="lc-question"></div><button class="lc-speak" title="Read it to me" aria-label="Read the question aloud">🔊</button></div>
            ${opts.helperHtml || ''}
            <div class="lc-options"></div>
            <div class="lc-feedback"></div>
            <div class="lc-explain"></div>
            <button class="lc-next">Next ➜</button>`;
        const $ = s => root.querySelector(s);

        let shownAt = Date.now(), tick = null;
        function stopTimer() { if (tick) { clearInterval(tick); tick = null; } }
        function startTimer() {
            if (!opts.timer) return;
            stopTimer();
            const bar = $('.lc-timer-bar'), end = Date.now() + opts.timer * 1000;
            tick = setInterval(() => {
                const left = Math.max(0, end - Date.now()), pct = left / (opts.timer * 1000) * 100;
                bar.style.width = pct + '%';
                bar.style.background = pct > 50 ? '#43e97b' : pct > 25 ? '#fda085' : '#dc3545';
                if (!left) { stopTimer(); answer(null, null); }
            }, 100);
        }
        function show() {
            locked = false;
            shownAt = Date.now();
            const q = questions[idx];
            $('.lc-count b').textContent = idx + 1;
            $('.lc-fill').style.width = (idx / questions.length * 100) + '%';
            $('.lc-badge').textContent = (q.fromMistakes ? '🔁 Rematch · ' : '') + q.cat;
            $('.lc-badge').classList.toggle('rematch', !!q.fromMistakes);
            $('.lc-visual').innerHTML = q.visual || '';
            $('.lc-question').textContent = q.q;
            $('.lc-feedback').textContent = '';
            $('.lc-feedback').className = 'lc-feedback';
            $('.lc-explain').textContent = '';
            $('.lc-explain').style.display = 'none';
            $('.lc-next').style.display = 'none';
            const box = $('.lc-options');
            box.innerHTML = '';
            box.classList.toggle('single', q.options.some(o => o.length > 16));
            q.options.forEach(opt => {
                const b = document.createElement('button');
                b.className = 'lc-opt';
                b.textContent = opt;
                b.onclick = () => answer(b, opt);
                box.appendChild(b);
            });
            startTimer();
        }
        function answer(btn, opt) {
            if (locked) return;
            locked = true;
            stopTimer();
            const q = questions[idx];
            const ok = opt === q.answer;
            root.querySelectorAll('.lc-opt').forEach(b => {
                b.disabled = true;
                if (b.textContent === q.answer) b.classList.add('correct');
            });
            recordTopic(q.topic, ok);
            results.push({ topic: q.topic, ok });
            if (window.IvaanSync) {
                window.IvaanSync.logAnswer({
                    game: opts.game, topic: q.topic, category: q.cat, question: q.q,
                    chosen: opt == null ? '(ran out of time)' : opt, correct_answer: q.answer, is_correct: ok,
                    seconds: (Date.now() - shownAt) / 1000, rematch: !!q.fromMistakes,
                });
            }
            if (ok) {
                score++;
                $('.lc-score b').textContent = score;
                if (!opts.noStars) addStars(1);
                $('.lc-feedback').textContent = q.fromMistakes ? '🔁 You beat it this time! 💪' : pick(PRAISE);
                $('.lc-feedback').classList.add('good');
                removeMistake(q);
                setTimeout(advance, 1200);
            } else {
                if (btn) btn.classList.add('wrong');
                $('.lc-feedback').textContent = btn ? `Not quite — the answer is ${q.answer}` : `⏰ Time's up — the answer is ${q.answer}`;
                $('.lc-feedback').classList.add('bad');
                $('.lc-explain').textContent = '💡 ' + q.explain;
                $('.lc-explain').style.display = 'block';
                $('.lc-next').style.display = 'block';
                if (!opts.noMistakes) addMistake(q);
            }
        }
        function advance() {
            stopTimer();
            idx++;
            if (idx >= questions.length) {
                $('.lc-fill').style.width = '100%';
                if (opts.onFinish) opts.onFinish(score, results);
            } else show();
        }
        $('.lc-next').onclick = advance;
        $('.lc-speak').onclick = () => {
            const q = questions[idx];
            speak(`${q.q} ${q.options.join(', or, ')}`);
        };
        show();
    }

    function starsFor(score, total) {
        const n = Math.round(score / total * 5);
        return '⭐'.repeat(n) + '☆'.repeat(5 - n);
    }
    function bumpBest(key, score) {
        const saved = load(key, { best: 0, games: 0 });
        saved.games++;
        const isNew = score > saved.best;
        if (isNew) saved.best = score;
        save(key, saved);
        return { isNew, saved };
    }

    return {
        ALPHA, POS, randInt, pick, shuffle, makeOptions, esc,
        todayKey, daysAgoKey, dateKey, dayNumber, load, save, speak,
        addMistake, removeMistake, getMistakes, recordTopic, getTopicStats,
        gen, LEVELS, timeLabel, clockSVG, runQuiz, starsFor, bumpBest,
        addStars, totalStars, starsToday,
    };
})();

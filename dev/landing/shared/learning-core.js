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
            .replace(/\n/g, '. ');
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
            <div class="lc-badge"></div>
            <div class="lc-visual"></div>
            <div class="lc-qrow"><div class="lc-question"></div><button class="lc-speak" title="Read it to me" aria-label="Read the question aloud">🔊</button></div>
            ${opts.helperHtml || ''}
            <div class="lc-options"></div>
            <div class="lc-feedback"></div>
            <div class="lc-explain"></div>
            <button class="lc-next">Next ➜</button>`;
        const $ = s => root.querySelector(s);

        let shownAt = Date.now();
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
        }
        function answer(btn, opt) {
            if (locked) return;
            locked = true;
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
                    chosen: opt, correct_answer: q.answer, is_correct: ok,
                    seconds: (Date.now() - shownAt) / 1000, rematch: !!q.fromMistakes,
                });
            }
            if (ok) {
                score++;
                $('.lc-score b').textContent = score;
                $('.lc-feedback').textContent = q.fromMistakes ? '🔁 You beat it this time! 💪' : pick(PRAISE);
                $('.lc-feedback').classList.add('good');
                removeMistake(q);
                setTimeout(advance, 1200);
            } else {
                btn.classList.add('wrong');
                $('.lc-feedback').textContent = `Not quite — the answer is ${q.answer}`;
                $('.lc-feedback').classList.add('bad');
                $('.lc-explain').textContent = '💡 ' + q.explain;
                $('.lc-explain').style.display = 'block';
                $('.lc-next').style.display = 'block';
                if (!opts.noMistakes) addMistake(q);
            }
        }
        function advance() {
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
        gen, timeLabel, clockSVG, runQuiz, starsFor, bumpBest,
    };
})();

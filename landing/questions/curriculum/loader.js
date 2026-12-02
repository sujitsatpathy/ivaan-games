/*
 * School curriculum question loader.
 *
 * Reads manifest.json in this folder, fetches every JSON file it lists and
 * merges them into one list of subjects. To add more questions: drop a new
 * .json file in this folder and add its name to manifest.json.
 *
 * Supported file shapes (mix and match):
 *   A) { "categories": [ { "id", "name", "icon", "questions": [ ... ] } ] }
 *   B) { "<anything>_by_category": { "<subjectId>": [ ... ] } }
 *   C) { "questions": [ { "subject": "<subjectId>", ... } ] }
 *
 * Each question: { id, question, options[], answer, hint?, explanation?, topic?, term? }
 * "answer" must exactly match one of "options". "term" is 1–6 or "general";
 * if missing, the file's meta.term is used.
 */
(function () {
    const KNOWN_SUBJECTS = {
        science:         { name: 'Science',                  icon: '🔬' },
        history:         { name: 'History',                  icon: '🏰' },
        geography:       { name: 'Geography',                icon: '🧭' },
        maths:           { name: 'Maths',                    icon: '➕' },
        english:         { name: 'English',                  icon: '📖' },
        computing:       { name: 'Computing',                icon: '💻' },
        re_and_values:   { name: 'RE & School Values',       icon: '🤝' },
        art_dt_music:    { name: 'Art, DT & Music',          icon: '🎨' },
        pshe:            { name: 'PSHE',                     icon: '💛' },
        pe:              { name: 'PE',                       icon: '⚽' },
        bonus_interests: { name: 'Explorer Bonus',           icon: '⚗️' },
    };

    function prettify(id) {
        return id.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    }

    function normTerm(t, fallback) {
        const v = t ?? fallback;
        if (v === undefined || v === null || v === '' || v === 'general') return 'general';
        const n = parseInt(v, 10);
        return Number.isNaN(n) ? 'general' : n;
    }

    function addQuestions(subjects, subjectId, meta, questions, fileTerm, fileName) {
        if (!Array.isArray(questions)) return;
        const known = KNOWN_SUBJECTS[subjectId] || {};
        if (!subjects[subjectId]) {
            subjects[subjectId] = {
                id: subjectId,
                name: known.name || meta.name || prettify(subjectId),
                icon: known.icon || meta.icon || '📚',
                description: meta.description || '',
                questions: [],
                _ids: new Set(),
            };
        }
        const s = subjects[subjectId];
        if (!s.description && meta.description) s.description = meta.description;

        questions.forEach((q, i) => {
            const ok = q && q.question && Array.isArray(q.options) && q.options.includes(q.answer);
            if (!ok) {
                console.warn(`[curriculum] Skipping invalid question ${q && q.id ? q.id : '#' + i} in ${fileName} (answer must match an option)`);
                return;
            }
            const id = q.id || `${fileName}:${subjectId}:${i}`;
            if (s._ids.has(id)) return; // duplicate across files
            s._ids.add(id);
            s.questions.push({
                id,
                subject: subjectId,
                question: q.question,
                options: q.options,
                answer: q.answer,
                hint: q.hint || '',
                explanation: q.explanation || '',
                topic: q.topic || '',
                term: normTerm(q.term, fileTerm),
            });
        });
    }

    function ingest(subjects, data, fileName) {
        const fileTerm = data.meta && data.meta.term;

        // Shape A
        if (Array.isArray(data.categories)) {
            data.categories.forEach(c => addQuestions(subjects, c.id, c, c.questions, fileTerm, fileName));
        }
        // Shape B
        Object.keys(data).forEach(key => {
            if (/_by_category$/.test(key) && data[key] && typeof data[key] === 'object') {
                Object.entries(data[key]).forEach(([sid, qs]) => addQuestions(subjects, sid, {}, qs, fileTerm, fileName));
            }
        });
        // Shape C
        if (Array.isArray(data.questions)) {
            const bySubject = {};
            data.questions.forEach(q => {
                const sid = q.subject || q.category || 'general';
                (bySubject[sid] = bySubject[sid] || []).push(q);
            });
            Object.entries(bySubject).forEach(([sid, qs]) => addQuestions(subjects, sid, {}, qs, fileTerm, fileName));
        }
    }

    async function loadCurriculum(baseUrl) {
        const base = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
        const manifest = await fetch(base + 'manifest.json', { cache: 'no-cache' }).then(r => {
            if (!r.ok) throw new Error('manifest.json not found');
            return r.json();
        });
        const results = await Promise.allSettled(
            manifest.files.map(f => fetch(base + encodeURIComponent(f), { cache: 'no-cache' })
                .then(r => { if (!r.ok) throw new Error(f + ': HTTP ' + r.status); return r.json(); })
                .then(data => ({ f, data })))
        );
        const subjects = {};
        results.forEach(r => {
            if (r.status === 'fulfilled') ingest(subjects, r.value.data, r.value.f);
            else console.warn('[curriculum] Could not load', r.reason);
        });

        // Keep a stable, sensible order: known subjects first, then anything new.
        const order = Object.keys(KNOWN_SUBJECTS);
        const list = Object.values(subjects)
            .filter(s => s.questions.length)
            .sort((a, b) => {
                const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
                return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.name.localeCompare(b.name);
            });
        list.forEach(s => delete s._ids);
        return list;
    }

    window.loadCurriculum = loadCurriculum;
})();

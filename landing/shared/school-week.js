/* Works out which school term & week it is from the setting a parent saved:
   { term: 'T2', week: 5, anchor: '2026-11-30' }  (anchor = Monday of that week).
   The week moves on by itself every Monday; it stops at the last week of the term. */
const SchoolWeek = (() => {
    const pad = n => String(n).padStart(2, '0');
    const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
    function monday(d = new Date()) {
        const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
        return x;
    }
    /* settings: the saved object; terms: [{id, weeks}] */
    function current(setting, terms) {
        if (!setting || !setting.term) return null;
        const term = terms.find(t => t.id === setting.term) || terms[0];
        const anchor = setting.anchor ? parse(setting.anchor) : monday();
        const passed = Math.max(0, Math.round((monday() - monday(anchor)) / (7 * 86400000)));
        const raw = (setting.week || 1) + passed;
        const week = Math.min(Math.max(raw, 1), term.weeks);
        const wc = new Date(monday()); wc.setDate(wc.getDate() - (raw - week) * 7);
        return { term: term.id, week, weeks: term.weeks, finished: raw > term.weeks, weekCommencing: key(wc) };
    }
    const fmt = k => parse(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return { monday, key, parse, current, fmt };
})();

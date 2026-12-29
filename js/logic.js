'use strict';
/* Pure logic: no DOM, no storage. Also loads in node for tools/test-logic.js. */
const Logic = (() => {
  const DAY = 86400000;
  const EPS = 1e-9;
  const WEAK = ['Listening to fast speech', 'Reading on time', 'True / False / Not Given', 'Writing Task 1', 'Writing Task 2', 'Speaking fluency', 'Vocabulary', 'Grammar', 'Spelling'];

  /* ---------- dates (local days as yyyy-mm-dd) ---------- */
  const pad = n => String(n).padStart(2, '0');
  const isoDay = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const fromIso = s => { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const addDays = (d, n) => { const x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; };
  const addIso = (s, n) => isoDay(addDays(fromIso(s), n));
  const daysBetween = (a, b) => Math.round((fromIso(b) - fromIso(a)) / DAY);
  const fmtBand = b => Number(b).toFixed(1);

  /* ---------- bands ---------- */
  const LISTENING = [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [1, 2], [0, 0]];
  const READING = [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [1, 2], [0, 0]];
  const SKILLS = ['listening', 'reading', 'writing', 'speaking'];
  /* own: the exam's own table, if it has one */
  function rawToBand(skill, raw, own) {
    const table = own || (skill === 'listening' ? LISTENING : READING), row = table.find(r => raw >= r[0]);
    return row ? row[1] : 0;
  }
  /* an exam's own [[minRaw, band], ...] table, or null when it has none or it is not usable */
  function examTable(exam, skill) {
    const t = exam && exam.bands && exam.bands[skill], ok = Array.isArray(t) && t.length && t.every((r, i) => Array.isArray(r) && isBand(r[0]) && isBand(r[1]) && r[1] >= 0 && r[1] <= 9 && (!i || (r[0] < t[i - 1][0] && r[1] <= t[i - 1][1])));
    return ok ? t : null;
  }
  const roundHalf = x => Math.floor(x * 2 + 0.5 + EPS) / 2;
  const isBand = b => typeof b === 'number' && isFinite(b);
  function overallBand(bands) {
    const have = bands.filter(isBand);
    return have.length ? roundHalf(have.reduce((a, b) => a + b, 0) / have.length) : null;
  }
  const writingBand = (t1, t2) => isBand(t1) && isBand(t2) ? roundHalf((t1 + 2 * t2) / 3) : null;

  /* ---------- speaking, rated by the learner: four bands, mean rounded down to a half ---------- */
  const SPEAKING = [['fc', 'Fluency and Coherence'], ['lr', 'Lexical Resource'], ['gra', 'Grammatical Range and Accuracy'], ['p', 'Pronunciation']];
  function speakingBand(r) {
    const v = r ? SPEAKING.map(c => r[c[0]]) : [];
    return v.length && v.every(isBand) ? Math.floor(v.reduce((a, b) => a + b, 0) / 4 * 2 + EPS) / 2 : null;
  }

  /* ---------- calibration against official practice tests ---------- */
  const halfAway = x => Math.sign(x) * roundHalf(Math.abs(x)) || 0;
  /* official: [{date, listening, ...}], history: app results [{date, listening, ...}], both as bands.
     Each official result is compared with the two app results nearest to it in time. */
  function calibrate(official, history) {
    const out = { official: (official || []).filter(o => SKILLS.some(k => isBand(o[k]))).length, exams: (history || []).length, skills: {} };
    out.ready = out.official >= 1 && out.exams >= 2;
    const day = d => isoDay(new Date(/^\d{4}-\d\d-\d\d$/.test(d) ? fromIso(d) : d));
    SKILLS.forEach(k => {
      const mine = (history || []).filter(x => isBand(x[k])), gaps = [];
      (official || []).filter(o => isBand(o[k])).forEach(o => {
        const near = mine.map(x => ({ b: x[k], d: Math.abs(daysBetween(day(x.date), o.date)) })).sort((a, b) => a.d - b.d).slice(0, 2);
        if (near.length) gaps.push(o[k] - near.reduce((a, x) => a + x.b, 0) / near.length);
      });
      const gap = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
      out.skills[k] = { gap, count: gaps.length, fix: out.ready && gap !== null ? Math.max(-1, Math.min(1, halfAway(gap))) : 0 };
    });
    return out;
  }
  function adjustBands(row, cal) {
    const out = { ...row };
    SKILLS.forEach(k => { if (isBand(row[k])) out[k] = Math.max(0, Math.min(9, row[k] + cal.skills[k].fix)); });
    out.overall = overallBand(SKILLS.map(k => out[k]));
    return out;
  }

  /* ---------- answers ---------- */
  function norm(text) {
    return String(text == null ? '' : text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[’‘`']/g, '')
      .replace(/(\d),(?=\d{3})/g, '$1')
      .replace(/(\d)[:.](?=\d)/g, '$1\u0001')
      .replace(/[^a-z0-9\u0001]+/g, ' ')
      .replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
      .replace(/\u0001/g, '.').replace(/\s+/g, ' ').trim();
  }
  /* number words 0 to 999 as digits, in text already through norm(); ordinals keep a mark so 19 and 19th stay different */
  const CARD = {}, ORD = {};
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').forEach((w, i) => { CARD[w] = i; });
  'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').forEach((w, i) => { CARD[w] = (i + 2) * 10; ORD[w.slice(0, -1) + 'ieth'] = (i + 2) * 10; });
  'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth'.split(' ').forEach((w, i) => { ORD[w] = i + 1; });
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const suffix = n => n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  function digits(text) {
    const w = text.split(' '), out = [];
    /* a number below 100 starting at i: [value, words used, ordinal] */
    const small = i => {
      if (has(ORD, w[i])) return [ORD[w[i]], 1, true];
      if (!has(CARD, w[i])) return null;
      const v = CARD[w[i]], n = w[i + 1];
      if (v >= 20 && has(CARD, n) && CARD[n] > 0 && CARD[n] < 10) return [v + CARD[n], 2, false];
      if (v >= 20 && has(ORD, n) && ORD[n] < 10) return [v + ORD[n], 2, true];
      return [v, 1, false];
    };
    for (let i = 0; i < w.length;) {
      const lead = w[i] === 'a' ? 1 : has(CARD, w[i]) && CARD[w[i]] > 0 && CARD[w[i]] < 10 ? CARD[w[i]] : 0;
      let hit = null;
      if (lead && w[i + 1] === 'hundredth') hit = [lead * 100, 2, true];
      else if (lead && w[i + 1] === 'hundred') {
        const skip = w[i + 2] === 'and' ? 3 : 2, rest = small(i + skip);
        hit = rest && rest[0] > 0 ? [lead * 100 + rest[0], skip + rest[1], rest[2]] : [lead * 100, 2, false];
      } else hit = small(i);
      if (!hit && /^\d+$/.test(w[i]) && w[i + 1] === suffix(Number(w[i]))) hit = [Number(w[i]), 2, true];
      if (hit) { out.push(hit[0] + (hit[2] ? '#' : '')); i += hit[1]; } else out.push(w[i++]);
    }
    return out.join(' ');
  }
  const ARTICLE = /^(a|an|the) (?=.)/;
  function gapRight(given, accepted) {
    const forms = t => { const n = norm(t); return [n, norm(String(t).replace(/(\w)[-‐‑–](?=\w)/g, '$1')), digits(n)]; };
    const g = forms(given == null ? '' : given);
    if (!g[0]) return false;
    return (accepted || []).some(a => forms(a).some(x => x && g.some(y => y === x || (!ARTICLE.test(x) && y.replace(ARTICLE, '') === x))));
  }
  /* 'text with {12} in it' -> ['text with ', 12, ' in it'] */
  const splitGaps = text => String(text).split(/(\{\d+\})/).filter(Boolean).map(p => /^\{\d+\}$/.test(p) ? Number(p.slice(1, -1)) : p);
  /* the question in words, for lists of answers */
  function gapText(g, it) {
    const show = t => splitGaps(t).map(p => typeof p !== 'number' ? p : p === itemKey(it) ? '______' : '(' + p + ')').join(''), has = t => splitGaps(t).includes(itemKey(it));
    if (g.layout === 'table' && g.table) { const row = g.table.rows.find(r => r.some(has)) || []; return row.map((c, i) => (g.table.headers || [])[i] ? g.table.headers[i] + ': ' + show(c) : show(c)).join('; '); }
    if (g.layout === 'flow' && g.steps) return show(g.steps.find(has) || '');
    return [it.before, '______', it.after].filter(Boolean).join(' ');
  }
  const itemKey = it => Array.isArray(it.n) ? it.n[0] : it.n;
  const itemSize = it => Array.isArray(it.n) ? it.n.length : 1;
  const itemLabel = it => Array.isArray(it.n) ? it.n.join(' and ') : String(it.n);
  /* marks earned for one item */
  function markItem(type, item, given) {
    if (type === 'multi') {
      const picks = [...new Set(Array.isArray(given) ? given : [])].slice(0, item.answers.length);
      return picks.filter(p => item.answers.includes(p)).length;
    }
    if (type === 'gap') return gapRight(given, item.answers) ? 1 : 0;
    return given != null && String(given) === String(item.answer) ? 1 : 0;
  }
  /* groups + answers keyed by question number -> totals */
  function scoreGroups(groups, answers) {
    const out = { raw: 0, total: 0, wrong: [], byType: {} };
    groups.forEach(g => g.items.forEach(it => {
      const size = itemSize(it), got = markItem(g.type, it, (answers || {})[itemKey(it)]);
      out.raw += got; out.total += size;
      const t = out.byType[g.type] = out.byType[g.type] || [0, 0];
      t[0] += got; t[1] += size;
      if (got < size) out.wrong.push(itemKey(it));
    }));
    return out;
  }
  function findItem(groups, key) {
    for (const g of groups || []) for (const it of g.items) if (itemKey(it) === Number(key)) return { group: g, item: it };
    return null;
  }
  const countWords = t => (String(t || '').match(/[\p{L}\p{N}][\p{L}\p{N}'’.,-]*/gu) || []).length;

  /* ---------- study plan ---------- */
  function buildPlan(p, from) {
    const days = Math.max(0, Math.round((fromIso(p.date) - from) / DAY));
    const hours = Math.round(days * p.minutes / 60);
    const sprint = days <= 14;
    const split = sprint ? [0, .6, .4] : [.4, .35, .25];
    const d1 = Math.round(days * split[0]), d2 = Math.round(days * split[1]), d3 = Math.max(0, days - d1 - d2);
    const mocks = days < 3 ? 0 : Math.min(20, Math.max(1, Math.floor(days / 3)));
    const phases = [
      { name: 'Foundations', days: d1, what: 'Exam 1 as a baseline, then lesson modules on each question type with tips.' },
      { name: 'Exam technique', days: d2, what: 'Timed lessons and drills for every question type, weakest skill first.' },
      { name: 'Exams and review', days: d3, what: 'The rest of your ' + mocks + ' full timed exams, each followed by a review of every mistake.' }
    ];
    let cursor = from;
    phases.forEach(ph => { ph.start = cursor; cursor = addDays(cursor, ph.days); ph.end = cursor; });
    const gap = p.level === 'unknown' ? null : p.target - Number(p.level);
    let verdict, tight = false;
    if (days === 0) { verdict = 'Pick a test date in the future to see a plan.'; tight = true; }
    else if (gap === null) verdict = 'Level not known yet. Exam 1 will show how far you are from band ' + fmtBand(p.target) + '.';
    else if (gap <= 0) verdict = 'You are already at your target level. The plan keeps you consistent and focuses on timed mock tests.';
    else verdict = 'You have ' + hours + ' study hours to move up ' + fmtBand(gap) + (gap === .5 ? ' band' : ' bands') + '. Your first exams will show whether the pace is enough.';
    return { days, hours, sprint, mocks, phases, verdict, tight };
  }

  /* ---------- spaced repetition ---------- */
  const INTERVALS = [1, 3, 7, 14, 30];
  const newCard = (ref, skill, today) => ({ ref, skill, step: 0, due: addIso(today, INTERVALS[0]) });
  /* returns the updated card, or null when it has been learned */
  function reviewCard(card, right, today) {
    if (!right) return { ...card, step: 0, due: addIso(today, INTERVALS[0]) };
    const step = card.step + 1;
    return step >= INTERVALS.length ? null : { ...card, step, due: addIso(today, INTERVALS[step]) };
  }
  const dueCards = (cards, today) => cards.filter(c => c.due <= today).sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);

  /* ---------- drills ---------- */
  const startLevel = band => !isBand(band) ? 1 : band < 6 ? 1 : band < 7 ? 2 : 3;
  function nextLevel(level, right, total) {
    const r = total ? right / total : .5;
    return r >= .8 ? Math.min(3, level + 1) : r <= .4 ? Math.max(1, level - 1) : level;
  }
  function shuffle(list, rnd) {
    const a = list.slice(), r = rnd || Math.random;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  /* seen: {id: 1 right | 0 wrong}. Unseen at the level, then unseen nearby, then past mistakes, then the rest. */
  function pickSet(drills, cat, level, seen, n, rnd) {
    const rank = d => {
      const gap = Math.abs(d.level - level), s = seen[d.id];
      return s === undefined ? gap : s === 0 ? 3 + gap : 6 + gap;
    };
    return shuffle(drills.filter(d => d.cat === cat), rnd).sort((a, b) => rank(a) - rank(b)).slice(0, n || 10);
  }

  /* ---------- XP, streak, badges ---------- */
  /* level n needs 100*n XP, so level 1 ends at 100, level 2 at 300, level 3 at 600 */
  function levelFromXp(xp) {
    let level = 1, left = Math.max(0, Math.floor(xp || 0));
    while (left >= level * 100) { left -= level * 100; level++; }
    return { level, into: left, need: level * 100 };
  }
  const liveStreak = (streak, last, today) => last && daysBetween(last, today) <= 1 ? streak : 0;
  const bumpStreak = (streak, last, today) => last === today ? Math.max(1, streak) : last && daysBetween(last, today) === 1 ? streak + 1 : 1;
  const BADGES = [
    { id: 'first-exam', title: 'First exam', goal: 1, fact: 'exams' },
    { id: 'streak-7', title: '7-day streak', goal: 7, fact: 'streak' },
    { id: 'band-up', title: 'Up half a band', goal: .5, fact: 'gain' },
    { id: 'exams-5', title: '5 exams', goal: 5, fact: 'exams' },
    { id: 'lessons-10', title: '10 lessons', goal: 10, fact: 'lessons' },
    { id: 'drills-100', title: '100 drill answers', goal: 100, fact: 'drills' }
  ];
  const earnedBadges = facts => BADGES.filter(b => (facts[b.fact] || 0) >= b.goal).map(b => b.id);
  /* history: [{listening, reading, writing}] oldest first. Best rise of any skill from its first result. */
  function bandGain(history) {
    let best = 0;
    ['listening', 'reading', 'writing'].forEach(k => {
      const v = history.map(h => h[k]).filter(isBand);
      v.slice(1).forEach(x => { best = Math.max(best, x - v[0]); });
    });
    return best;
  }

  /* ---------- what to work on ---------- */
  const TYPE_NAMES = { mcq: 'Multiple choice', multi: 'Choose two answers', tfng: 'True / False / Not Given', ynng: 'Yes / No / Not Given', gap: 'Gap completion', match: 'Matching' };
  const CAT_NAMES = { vocab: 'Vocabulary', collocation: 'Collocations', paraphrase: 'Paraphrase', grammar: 'Grammar', spelling: 'Spelling' };
  const WEAK_KEYS = { 'Listening to fast speech': 'listening|', 'Reading on time': 'reading|', 'True / False / Not Given': 'reading|tfng', 'Writing Task 1': 'writing|1', 'Writing Task 2': 'writing|2', 'Speaking fluency': 'speaking|', 'Vocabulary': 'drill|vocab', 'Grammar': 'drill|grammar', 'Spelling': 'drill|spelling' };
  function keyName(key) {
    const [a, b] = key.split('|');
    if (a === 'drill') return CAT_NAMES[b] || b;
    const skill = a[0].toUpperCase() + a.slice(1);
    return TYPE_NAMES[b] ? skill + ': ' + TYPE_NAMES[b].toLowerCase().replace('true / false / not given', 'True / False / Not Given').replace('yes / no / not given', 'Yes / No / Not Given') : skill;
  }
  /* stats: {"reading|tfng": "110100"} most recent results last */
  function weakest(stats, weak, n) {
    const said = (weak || []).map(w => WEAK_KEYS[w]).filter(Boolean);
    const boosted = key => said.some(s => s === key || (s.endsWith('|') && key.startsWith(s)));
    const list = Object.keys(stats || {}).map(key => {
      const s = String(stats[key]), wrong = s.split('0').length - 1;
      return { key, name: keyName(key), wrong, total: s.length, score: wrong ? wrong * (wrong / s.length) * (boosted(key) ? 1.4 : 1) : 0 };
    }).filter(x => x.wrong > 0).sort((a, b) => b.score - a.score);
    const out = list.slice(0, n || 3);
    (weak || []).forEach(w => {
      const key = WEAK_KEYS[w];
      if (key && out.length < (n || 3) && !out.some(o => o.key === key || (key.endsWith('|') && o.key.startsWith(key)))) out.push({ key, name: w, wrong: 0, total: 0, score: 0, said: true });
    });
    return out;
  }

  /* ---------- floor plans ---------- */
  /* rough width of a line in ems, on the wide side for the system fonts */
  const textEms = t => [...String(t)].reduce((n, c) => n + (/[ijl.,'’()\[\]|!:;]/.test(c) ? .32 : /[ftrI -]/.test(c) ? .4 : /[mwMW]/.test(c) ? .92 : /[A-Z]/.test(c) ? .72 : .59), 0);
  /* biggest type, up to max, at which the words fit a box, wrapping where that helps */
  function fitText(text, w, h, max) {
    const words = String(text).trim().split(/\s+/);
    for (let fs = max; ; fs *= .96) {
      const lines = [words[0]];
      words.slice(1).forEach(x => { const j = lines[lines.length - 1] + ' ' + x; if (textEms(j) * fs <= w) lines[lines.length - 1] = j; else lines.push(x); });
      if (lines.length * fs * 1.1 <= h && lines.every(l => textEms(l) * fs <= w)) return { fs, lines };
      if (fs < max / 50) return { fs, lines: [] };
    }
  }
  /* shapes in drawing order, big ones first, each with its text placed clear of any shape drawn on top of it */
  function planText(f) {
    const u = (Number(f.w) || 100) / 100, order = f.shapes.slice().sort((a, b) => b.w * b.h - a.w * a.h);
    return order.map((x, i) => {
      const over = order.slice(i + 1).filter(o => o.x < x.x + x.w && o.x + o.w > x.x && o.y < x.y + x.h && o.y + o.h > x.y);
      let spots = [{ x: x.x, y: x.y, w: x.w, h: x.h }];
      over.forEach(o => { spots = spots.flatMap(p => o.x >= p.x + p.w || o.x + o.w <= p.x || o.y >= p.y + p.h || o.y + o.h <= p.y ? [p] : [
        { x: p.x, y: p.y, w: p.w, h: o.y - p.y }, { x: p.x, y: o.y + o.h, w: p.w, h: p.y + p.h - o.y - o.h }, { x: p.x, y: p.y, w: o.x - p.x, h: p.h }, { x: o.x + o.w, y: p.y, w: p.x + p.w - o.x - o.w, h: p.h }]).filter(q => q.w > u && q.h > u); });
      const text = x.label || x.name || '', max = (x.label ? 5 : 3.6) * u, pad = .6 * u;
      const fits = text ? spots.map(p => ({ p, ...fitText(text, p.w - pad, p.h - pad, max) })).filter(q => q.lines.length).sort((a, b) => b.fs - a.fs) : [];
      const best = fits[0] || { p: x, fs: max, lines: [] };
      return { x: x.x, y: x.y, w: x.w, h: x.h, label: x.label, lines: best.lines, fs: best.fs, cx: best.p.x + best.p.w / 2, cy: best.p.y + best.p.h / 2 };
    });
  }

  /* ---------- context for review cards ---------- */
  const paraText = p => (p.label ? p.label + '  ' : '') + p.text;
  /* paragraphs needed to answer; the whole passage when naming one would give the answer away */
  function readingContext(passage, group, item) {
    const all = passage.paragraphs, labels = all.map(p => p.label).filter(Boolean);
    if (group.type === 'match' && labels.length && group.options.every(o => labels.includes(o.key))) return { paragraphs: all, whole: true };
    const named = text => {
      const out = [];
      String(text || '').replace(/\b(?:paragraphs?|section)\s+([A-Z])\b((?:\s*(?:,|and|&)\s*[A-Z]\b)*)/gi, (m, a, rest) => { out.push(a.toUpperCase(), ...(rest.match(/\b[A-Z]\b/g) || [])); return m; });
      return all.filter(p => out.includes(p.label));
    };
    let hit = group.type === 'match' ? named(item.q) : [];
    if (!hit.length) hit = named(item.why);
    if (!hit.length && group.type === 'gap') hit = all.filter(p => item.answers.some(a => (' ' + norm(p.text) + ' ').includes(' ' + norm(a) + ' '))).slice(0, 1);
    return hit.length ? { paragraphs: hit, whole: hit.length === all.length } : { paragraphs: all, whole: true };
  }
  /* index range of transcript lines around the answer */
  function listeningContext(script, group, item) {
    const lines = script.map(l => ' ' + norm(l.t) + ' ');
    const at = text => { const t = norm(text); return t ? lines.findIndex(l => l.includes(' ' + t + ' ')) : -1; };
    const quotes = [];
    String(item.why || '').replace(/["“]([^"”]{3,})["”]|(?:^|[\s(:])['‘](.{3,}?)['’](?=[\s.,;:)]|$)/g, (m, a, b) => { quotes.push(a || b); return m; });
    const hits = quotes.map(at).filter(i => i >= 0);
    if (!hits.length && group.type === 'gap') { const i = item.answers.map(at).find(x => x >= 0); if (i !== undefined) hits.push(i); }
    if (!hits.length) return { lines: script, whole: true };
    const from = Math.max(0, Math.min(...hits) - 2), to = Math.min(script.length, Math.max(...hits) + 3);
    return { lines: script.slice(from, to), whole: false };
  }

  /* ---------- speech helpers ---------- */
  function chunks(text, max) {
    const limit = max || 180, out = [];
    (String(text).match(/[^.!?;]+(?:[.!?;]+["'”’)]*|$)\s*/g) || [String(text)]).forEach(s => {
      if (out.length && (out[out.length - 1] + s).length <= limit && !/[.!?;]["'”’)]*\s*$/.test(out[out.length - 1])) { out[out.length - 1] += s; return; }
      while (s.length > limit) { let cut = s.lastIndexOf(',', limit); if (cut < 40) cut = s.lastIndexOf(' ', limit); if (cut < 1) cut = limit; out.push(s.slice(0, cut + 1)); s = s.slice(cut + 1); }
      out.push(s);
    });
    return out.map(s => s.trim()).filter(s => /[\p{L}\p{N}]/u.test(s));
  }
  const FEMALE = /female|samantha|victoria|karen|moira|tessa|kate|serena|martha|catherine|susan|hazel|zira|libby|sonia|natasha|jenny|aria|allison|ava|fiona|stephanie|nicky|heather|linda|michelle|emma|amy|olivia|joanna|matilda|zoe|noelle|joelle|isha|veena|maisie|clara|flo|sandy|shelley|grandma/i;
  const MALE = /\bmale|daniel|alex\b|arthur|gordon|\blee\b|oliver|george|david|\bmark\b|ryan|william|\bguy\b|aaron|\btom\b|rishi|james|nathan|evan|jamie|liam|thomas|eric|christopher|brian|matthew|russell|eddy|reed|rocko|grandpa|malcolm/i;
  const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|\bfred\b|kathy|deranged|hysterical|princess|bruce|agnes/i;
  const ROBOTIC = /eddy|\bflo\b|grandma|grandpa|reed|rocko|sandy|shelley|espeak|compact/i;
  const NEAR = { 'en-GB': { 'en-IE': 4, 'en-AU': 3, 'en-NZ': 3, 'en-ZA': 2 }, 'en-AU': { 'en-NZ': 5, 'en-GB': 4, 'en-ZA': 2 }, 'en-US': { 'en-CA': 5 } };
  const voiceGender = name => FEMALE.test(name) ? 'f' : MALE.test(name) ? 'm' : '';
  const voiceLang = v => String(v.lang || '').replace('_', '-');
  /* give each speaker a voice, reusing one with another pitch when the device has too few */
  function castVoices(speakers, voices, accent) {
    const pool = (voices || []).filter(v => /^en\b/i.test(voiceLang(v)) && !NOVELTY.test(v.name));
    const used = [], cast = {};
    (speakers || []).forEach(sp => {
      let best = null, top = -Infinity;
      pool.forEach(v => {
        const lang = voiceLang(v), g = voiceGender(v.name);
        const score = (lang === accent ? 10 : (NEAR[accent] || {})[lang] || 0) + (sp.gender && g ? (g === sp.gender ? 4 : -4) : 0)
          + (ROBOTIC.test(v.name) ? -3 : 0) + (/enhanced|premium|natural|siri|google/i.test(v.name) ? 2 : 0) - used.filter(u => u === v).length * 6;
        if (score > top) { top = score; best = v; }
      });
      const again = used.filter(u => u === best).length, g = best ? voiceGender(best.name) : '';
      let pitch = 1;
      if (again || !best) pitch = sp.gender === 'm' ? .8 : 1.2;
      if (again > 1) pitch = sp.gender === 'm' ? .65 : 1.4;
      if (g && sp.gender && g !== sp.gender) pitch = sp.gender === 'm' ? .7 : 1.3;
      used.push(best); cast[sp.id] = { voice: best, pitch };
    });
    return cast;
  }
  const WORDS_PER_SECOND = 2.5;
  const speakSeconds = text => countWords(text) / WORDS_PER_SECOND + .4;

  /* ---------- writing ---------- */
  function chartText(c) {
    if (!c) return '';
    const u = c.unit ? ' (' + c.unit + ')' : '';
    return 'Chart data: ' + c.title + ', ' + c.type + u + '\n' + (c.series || []).map(s => s.name + ': ' + c.categories.map((k, i) => k + ' ' + s.values[i]).join(', ')).join('\n');
  }
  const CRITERIA = [['ta', 'Task Achievement'], ['cc', 'Coherence and Cohesion'], ['lr', 'Lexical Resource'], ['gra', 'Grammatical Range and Accuracy']];
  const clampBand = x => { const n = typeof x === 'string' && x.trim() ? Number(x) : x; return isBand(n) ? Math.min(9, Math.max(0, roundHalf(n))) : null; };
  /* accept only the expected shape; everything else becomes text or is dropped */
  function cleanResult(r) {
    if (!r || typeof r !== 'object' || !r.bands || typeof r.bands !== 'object') return null;
    const bands = {};
    CRITERIA.forEach(c => { bands[c[0]] = clampBand(r.bands[c[0]]); });
    const four = CRITERIA.map(c => bands[c[0]]);
    bands.overall = clampBand(r.bands.overall);
    if (bands.overall === null && four.every(isBand)) bands.overall = overallBand(four);
    if (bands.overall === null) return null;
    const str = x => typeof x === 'string' ? x : x == null ? '' : typeof x === 'number' ? String(x) : '';
    return { bands, summary: str(r.summary), improved: str(r.improved), comments: (Array.isArray(r.comments) ? r.comments : []).filter(c => c && typeof c === 'object').map(c => ({ quote: str(c.quote), comment: str(c.comment) })).filter(c => c.comment || c.quote) };
  }
  /* split an essay into plain and highlighted runs; note = comment index */
  function highlight(text, comments) {
    const flat = t => String(t).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[\s\u00a0]/g, ' ');
    const hay = flat(text), spans = [];
    (comments || []).forEach((c, i) => {
      const q = flat(c.quote).trim().replace(/^"|"$/g, '');
      if (!q) return;
      const body = q.split(/ +/).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(' +');
      const re = new RegExp(body, 'g');
      let m;
      while ((m = re.exec(hay))) {
        const s = m.index, e = s + m[0].length;
        if (!spans.some(x => s < x.e && e > x.s)) { spans.push({ s, e, note: i }); break; }
        re.lastIndex = s + 1;
      }
    });
    spans.sort((a, b) => a.s - b.s);
    const out = []; let at = 0;
    spans.forEach(x => { if (x.s > at) out.push({ text: text.slice(at, x.s) }); out.push({ text: text.slice(x.s, x.e), note: x.note }); at = x.e; });
    if (at < text.length) out.push({ text: text.slice(at) });
    return out;
  }

  /* ---------- highlights in exam text: sorted, separate [start, end] ranges ---------- */
  function addRange(list, s, e) {
    let a = Math.min(s, e), b = Math.max(s, e); if (a === b) return (list || []).slice();
    const rest = (list || []).filter(r => { if (r[1] < a || r[0] > b) return true; a = Math.min(a, r[0]); b = Math.max(b, r[1]); return false; });
    return [...rest, [a, b]].sort((x, y) => x[0] - y[0]);
  }
  const cutRange = (list, s, e) => (list || []).flatMap(r => r[1] <= s || r[0] >= e ? [r] : [[r[0], s], [e, r[1]]].filter(x => x[1] > x[0]));
  /* text + ranges -> runs of plain and highlighted text. Ranges past the end (the content changed) are trimmed. */
  function paint(text, list) {
    const out = []; let at = 0;
    (list || []).forEach(r => { const s = Math.max(at, r[0]), e = Math.min(text.length, r[1]); if (e <= s) return; if (s > at) out.push({ text: text.slice(at, s), on: false }); out.push({ text: text.slice(s, e), on: true, s, e }); at = e; });
    if (at < text.length) out.push({ text: text.slice(at), on: false });
    return out;
  }
  /* gap boxes are sized from the word limit, the same for a whole group, so the width never hints at one answer */
  function gapWidth(limit) {
    const m = /\b(ONE|TWO|THREE|FOUR)\b/i.exec(limit || ''), n = m ? ['ONE', 'TWO', 'THREE', 'FOUR'].indexOf(m[1].toUpperCase()) + 1 : 2;
    return 8 + n * 6;
  }

  /* ---------- chart scale ---------- */
  function niceScale(min, max, count) {
    const lo = Math.min(0, min), hi = max > lo ? max : lo + 1, rough = (hi - lo) / (count || 5);
    const mag = Math.pow(10, Math.floor(Math.log10(rough)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= rough - EPS);
    const first = Math.floor(lo / step + EPS), last = Math.ceil(hi / step - EPS), ticks = [];
    for (let i = first; i <= last; i++) ticks.push(Number((i * step).toPrecision(12)));
    return { min: ticks[0], max: ticks[ticks.length - 1], ticks };
  }
  const clock = s => { const t = Math.max(0, Math.ceil(s)); return Math.floor(t / 60) + ':' + pad(t % 60); };

  /* ---------- online backup: the name, and the rows kept in the sheet ---------- */
  const CHUNK = 28000;
  const nameClean = v => String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim();
  /* the same name must give the same key on every keyboard: phones type curly apostrophes and long dashes */
  const nameKey = v => nameClean(String(v === undefined || v === null ? '' : v).normalize('NFKC').replace(/[\u2018\u2019\u02BC\u2032\u00B4`]/g, "'").replace(/[\u2010-\u2015\u2212]/g, '-')).toLowerCase();
  const nameValid = v => { const k = nameKey(v), n = [...nameClean(v)].length; return n >= 2 && n <= 40 && /^[\p{L}\p{M}\p{Nd} '.\-]+$/u.test(k) && /[\p{L}\p{Nd}]/u.test(k); };
  const chunkText = (text, size) => { const out = [], step = size || CHUNK; for (let i = 0; i < text.length; i += step) out.push(text.slice(i, i + step)); return out; };
  const saveStamp = ms => ms.toString(36).padStart(9, '0');
  const backupRows = (id, saveId, payload, size) => chunkText(payload, size).map((x, i, all) => [id, saveId, i, all.length, x].join('|'));
  function parseRow(text) {
    const m = /^([0-9a-f]{24})\|([0-9a-z]{9,})\|(\d{1,3})\|(\d{1,3})\|([A-Za-z0-9_-]+)$/.exec(String(text));
    if (!m) return null;
    const i = Number(m[3]), n = Number(m[4]);
    return n > 0 && i < n ? { id: m[1], saveId: m[2], i, n, chunk: m[5] } : null;
  }
  /* rows in any order -> the saves whose chunks are all there, newest first */
  function completeSets(values, id) {
    const sets = new Map();
    values.map(parseRow).forEach(r => {
      if (!r || r.id !== id) return;
      const s = sets.get(r.saveId) || { saveId: r.saveId, n: r.n, parts: new Map() };
      if (r.n === s.n) s.parts.set(r.i, r.chunk);
      sets.set(r.saveId, s);
    });
    return [...sets.values()].filter(s => s.parts.size === s.n).sort((a, b) => b.saveId.length - a.saveId.length || (a.saveId < b.saveId ? 1 : -1))
      .map(s => ({ saveId: s.saveId, payload: Array.from({ length: s.n }, (_, i) => s.parts.get(i)).join('') }));
  }
  /* the sheet answers with a line of script around the data; anything else (a sign-in page, an error) throws */
  function sheetValues(text) {
    const at = text.indexOf('setResponse(');
    if (at < 0) throw new Error('not sheet data');
    const d = JSON.parse(text.slice(at + 12, text.lastIndexOf(')')));
    if (d.status === 'error' || !d.table || !Array.isArray(d.table.rows)) throw new Error('sheet error');
    return d.table.rows.map(r => r.c && r.c[1] && r.c[1].v).filter(v => typeof v === 'string');
  }

  return { nameClean, nameKey, nameValid, chunkText, saveStamp, backupRows, parseRow, completeSets, sheetValues, WEAK, INTERVALS, BADGES, TYPE_NAMES, CAT_NAMES, CRITERIA, isoDay, fromIso, addDays, addIso, daysBetween, fmtBand, rawToBand, roundHalf, isBand, overallBand, writingBand, norm, gapRight, textEms, planText, itemKey, itemSize, itemLabel, markItem, scoreGroups, findItem, countWords, buildPlan, newCard, reviewCard, dueCards, startLevel, nextLevel, shuffle, pickSet, levelFromXp, liveStreak, bumpStreak, earnedBadges, bandGain, keyName, weakest, paraText, readingContext, listeningContext, chunks, voiceGender, castVoices, speakSeconds, chartText, cleanResult, clampBand, highlight, addRange, cutRange, paint, gapWidth, splitGaps, gapText, SKILLS, SPEAKING, examTable, speakingBand, calibrate, adjustBands, niceScale, clock };
})();
if (typeof module !== 'undefined') module.exports = Logic;

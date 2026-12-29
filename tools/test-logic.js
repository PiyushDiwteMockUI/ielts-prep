'use strict';
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
let n = 0; const t = (name, fn) => { fn(); n++; };
const eq = assert.deepEqual;

t('listening bands', () => {
  const want = { 40: 9, 39: 9, 38: 8.5, 37: 8.5, 36: 8, 35: 8, 34: 7.5, 32: 7.5, 31: 7, 30: 7, 29: 6.5, 26: 6.5, 25: 6, 23: 6, 22: 5.5, 18: 5.5, 17: 5, 16: 5, 15: 4.5, 13: 4.5, 12: 4, 10: 4, 9: 3.5, 8: 3.5, 7: 3, 6: 3, 5: 2.5, 4: 2.5, 3: 2, 1: 2, 0: 0 };
  Object.keys(want).forEach(r => assert.equal(L.rawToBand('listening', Number(r)), want[r], 'L ' + r));
});
t('reading bands', () => {
  const want = { 40: 9, 39: 9, 38: 8.5, 37: 8.5, 36: 8, 35: 8, 34: 7.5, 33: 7.5, 32: 7, 30: 7, 29: 6.5, 27: 6.5, 26: 6, 23: 6, 22: 5.5, 19: 5.5, 18: 5, 15: 5, 14: 4.5, 13: 4.5, 12: 4, 10: 4, 9: 3.5, 8: 3.5, 7: 3, 6: 3, 5: 2.5, 4: 2.5, 3: 2, 1: 2, 0: 0 };
  Object.keys(want).forEach(r => assert.equal(L.rawToBand('reading', Number(r)), want[r], 'R ' + r));
});
t('overall and writing', () => {
  assert.equal(L.overallBand([6.5, 6]), 6.5); assert.equal(L.overallBand([7, 6.5, 6]), 6.5);
  assert.equal(L.overallBand([6, 6, 6.5]), 6); assert.equal(L.overallBand([7, 7, 7.5]), 7);
  assert.equal(L.overallBand([6.5, null, undefined]), 6.5); assert.equal(L.overallBand([null]), null);
  assert.equal(L.overallBand([7, 7.5, 7.5, 7]), 7.5); assert.equal(L.overallBand([0, 0]), 0);
  assert.equal(L.writingBand(6, 7), 6.5); assert.equal(L.writingBand(7, 6), 6.5); assert.equal(L.writingBand(6, 6.5), 6.5);
  assert.equal(L.writingBand(6, null), null);
});
t('gap answers', () => {
  const ok = (g, a) => assert.ok(L.gapRight(g, a), g + ' ~ ' + a), no = (g, a) => assert.ok(!L.gapRight(g, a), g + ' !~ ' + a);
  ok(' Library. ', ['library']); ok('the library', ['library']); no('library', ['the library']); ok('The Library', ['the library']);
  ok('7:30', ['7.30']); no('35', ['3.5']); ok('1,200', ['1200']); ok('£45', ['45']); ok('driver’s licence', ["driver's licence"]);
  ok('well known', ['well-known']); ok('wellknown', ['well-known']); ok('14', ['fourteen', '14']); no('', ['a']); no('the', ['library']); no(undefined, ['x']);
  ok('10am', ['10 am']); no('libary', ['library']); no('car', ['car park']); ok('a', ['a']); ok('café', ['cafe']);
});
t('numbers in gap answers', () => {
  const ok = (g, a) => { assert.ok(L.gapRight(g, [a]), g + ' ~ ' + a); assert.ok(L.gapRight(a, [g]), a + ' ~ ' + g); }, no = (g, a) => { assert.ok(!L.gapRight(g, [a]), g + ' !~ ' + a); assert.ok(!L.gapRight(a, [g]), a + ' !~ ' + g); };
  ok('forty-eight', '48'); ok('Forty eight', '48'); ok('forty-eight', 'forty eight'); ok('zero', '0'); ok('twelve', '12'); ok('ninety', '90'); ok('a hundred', '100'); ok('one hundred and five', '105'); ok('nine hundred ninety-nine', '999'); ok('three hundred and forty', '340');
  ok('nineteenth', '19th'); ok('twenty-first', '21st'); ok('second', '2nd'); ok('third', '3rd'); ok('twelfth', '12th'); ok('fortieth', '40th'); ok('one hundred and eleventh', '111th'); ok('two hundredth', '200th'); ok('the nineteenth century', 'the 19th century'); ok('forty-eight chairs', '48 chairs');
  no('nineteen', '19th'); no('nineteenth', '19'); no('four eight', '48'); no('forty', '48'); no('twenty twenty', '40'); no('unity', '1'); no('2th', '2nd'); no('colour', 'color'); no('hundreds', '100'); no('six and seven', '13');
  /* every number, written in words */
  const one = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), ten = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const inWords = v => v < 20 ? one[v] : v < 100 ? ten[Math.floor(v / 10)] + (v % 10 ? '-' + one[v % 10] : '') : one[Math.floor(v / 100)] + ' hundred' + (v % 100 ? ' and ' + inWords(v % 100) : '');
  for (let v = 0; v < 1000; v++) { ok(inWords(v), String(v)); no(inWords(v), String(v + 1)); }
});
t('plan text stays inside its shape', () => {
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'data'), figs = [];
  const walk = o => { if (o && typeof o === 'object') { if (o.figure) figs.push(o.figure); Object.values(o).forEach(walk); } };
  const files = JSON.parse(fs.readFileSync(path.join(dir, 'exams', 'index.json'), 'utf8')).map(x => path.join('exams', x.id + '.json')).concat('lessons.json');
  files.forEach(f => walk(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))));
  figs.push({ w: 100, h: 70, shapes: [{ x: 10, y: 10, w: 40, h: 30, name: 'Courtyard' }, { x: 22, y: 18, w: 16, h: 12, label: 'H' }] }); assert.ok(figs.length > 1);
  figs.forEach(f => { const laid = L.planText(f); assert.equal(laid.length, f.shapes.length);
    laid.forEach((x, i) => {
      const src = f.shapes.find(s => s.x === x.x && s.y === x.y && s.w === x.w), w = Math.max(...x.lines.map(L.textEms)) * x.fs, h = x.lines.length * x.fs * 1.1, l = x.cx - w / 2, r = x.cx + w / 2, a = x.cy - h / 2, b = x.cy + h / 2;
      assert.equal(x.lines.join(' '), src.label || src.name);
      assert.ok(l >= x.x && r <= x.x + x.w && a >= x.y && b <= x.y + x.h, f.title + ': ' + x.lines);
      laid.slice(i + 1).forEach(o => assert.ok(o.x >= r || o.x + o.w <= l || o.y >= b || o.y + o.h <= a, f.title + ': ' + x.lines + ' covered'));
    }); });
});
t('marking', () => {
  const g = [
    { type: 'mcq', items: [{ n: 1, answer: 'B' }] },
    { type: 'multi', items: [{ n: [2, 3], answers: ['B', 'D'] }] },
    { type: 'tfng', items: [{ n: 4, answer: 'NOT GIVEN' }] },
    { type: 'gap', items: [{ n: 5, answers: ['oak', 'oak tree'] }] },
    { type: 'match', items: [{ n: 6, answer: 'iv' }] }];
  eq(L.scoreGroups(g, { 1: 'B', 2: ['D', 'B'], 4: 'NOT GIVEN', 5: 'an oak tree', 6: 'iv' }), { raw: 6, total: 6, wrong: [], byType: { mcq: [1, 1], multi: [2, 2], tfng: [1, 1], gap: [1, 1], match: [1, 1] } });
  const s = L.scoreGroups(g, { 2: ['D', 'A'], 6: 'i' }); assert.equal(s.raw, 1); eq(s.wrong, [1, 2, 4, 5, 6]);
  assert.equal(L.markItem('multi', g[1].items[0], ['B', 'B']), 1); assert.equal(L.markItem('multi', g[1].items[0], ['A', 'C', 'B', 'D']), 0);
  assert.equal(L.scoreGroups(g, undefined).raw, 0);
  assert.equal(L.findItem(g, 2).group.type, 'multi'); assert.equal(L.findItem(g, 9), null);
});
t('plan', () => {
  const from = new Date(2027, 0, 1), base = { level: 'unknown', target: 7, minutes: 45 };
  const p = L.buildPlan({ ...base, date: '2027-02-26' }, from);
  eq([p.days, p.hours, p.mocks, p.sprint], [56, 42, 18, false]); assert.equal(p.phases.reduce((a, x) => a + x.days, 0), 56);
  assert.equal(L.isoDay(p.phases[2].end), '2027-02-26');
  const s = L.buildPlan({ ...base, date: '2027-01-11' }, from); eq([s.days, s.sprint, s.phases[0].days], [10, true, 0]);
  const z = L.buildPlan({ ...base, date: '2026-12-01' }, from); eq([z.days, z.tight, z.mocks], [0, true, 0]);
  assert.match(L.buildPlan({ ...base, level: 7.5, date: '2027-02-26' }, from).verdict, /already/);
});
t('spaced repetition', () => {
  let c = L.newCard('x', 'reading', '2027-01-30'); assert.equal(c.due, '2027-01-31');
  const due = []; let day = c.due;
  while (c) { c = L.reviewCard(c, true, day); if (c) { due.push(L.daysBetween(day, c.due)); day = c.due; } }
  eq(due, [3, 7, 14, 30]);
  eq(L.reviewCard({ ref: 'x', step: 3, due: 'x' }, false, '2027-03-31'), { ref: 'x', step: 0, due: '2027-04-01' });
  eq(L.dueCards([{ due: '2027-01-02' }, { due: '2027-01-01' }, { due: '2027-01-03' }], '2027-01-02').map(x => x.due), ['2027-01-01', '2027-01-02']);
});
t('drills', () => {
  eq([null, 5.5, 6, 6.5, 7, 9].map(L.startLevel), [1, 1, 2, 2, 3, 3]);
  eq([L.nextLevel(1, 8, 10), L.nextLevel(2, 7, 10), L.nextLevel(2, 4, 10), L.nextLevel(1, 0, 10), L.nextLevel(3, 10, 10), L.nextLevel(2, 5, 10)], [2, 2, 1, 1, 3, 2]);
  const d = []; for (let i = 0; i < 30; i++) d.push({ id: 'v' + i, cat: 'vocab', level: 1 + i % 3 }); d.push({ id: 'g', cat: 'grammar', level: 1 });
  const seen = {}; const a = L.pickSet(d, 'vocab', 2, seen, 10); assert.equal(a.length, 10); assert.ok(a.every(x => x.level === 2 && x.cat === 'vocab'));
  a.forEach((x, i) => { seen[x.id] = i ? 1 : 0; });
  const b = L.pickSet(d, 'vocab', 2, seen, 10); assert.ok(b.every(x => seen[x.id] === undefined));
  d.forEach(x => { if (seen[x.id] === undefined) seen[x.id] = 1; });
  assert.equal(L.pickSet(d, 'vocab', 2, seen, 10)[0].id, a[0].id);
});
t('xp and streak', () => {
  eq(L.levelFromXp(0), { level: 1, into: 0, need: 100 }); eq(L.levelFromXp(100), { level: 2, into: 0, need: 200 }); eq(L.levelFromXp(299).level, 2); eq(L.levelFromXp(300).level, 3);
  assert.equal(L.bumpStreak(4, '2027-02-28', '2027-03-01'), 5); assert.equal(L.bumpStreak(4, '2027-03-01', '2027-03-01'), 4); assert.equal(L.bumpStreak(4, '2027-02-27', '2027-03-01'), 1); assert.equal(L.bumpStreak(0, '', '2027-03-01'), 1);
  assert.equal(L.liveStreak(4, '2027-02-28', '2027-03-01'), 4); assert.equal(L.liveStreak(4, '2027-02-27', '2027-03-01'), 0);
});
t('badges', () => {
  eq(L.earnedBadges({ exams: 5, streak: 7, gain: .5, lessons: 9, drills: 100 }), ['first-exam', 'streak-7', 'band-up', 'exams-5', 'drills-100']);
  assert.equal(L.bandGain([{ listening: 6, reading: 6 }, { listening: 5.5, reading: 6.5, writing: 7 }]), .5); assert.equal(L.bandGain([{ listening: 6 }]), 0);
});
t('weakest', () => {
  const w = L.weakest({ 'reading|tfng': '0011', 'listening|gap': '00001111', 'drill|vocab': '111' }, ['Spelling', 'True / False / Not Given'], 3);
  eq(w.map(x => x.key), ['listening|gap', 'reading|tfng', 'drill|spelling']); assert.equal(w[1].name, 'Reading: True / False / Not Given');
  eq(L.weakest({}, [], 3), []);
});
t('review context', () => {
  const p = { paragraphs: [{ label: 'A', text: 'Bees make honey.' }, { label: 'B', text: 'Wasps make paper.' }, { label: 'C', text: 'Ants.' }] };
  const lab = c => c.paragraphs.map(x => x.label).join('');
  assert.equal(lab(L.readingContext(p, { type: 'tfng' }, { why: 'Paragraph B says so.' })), 'B');
  assert.equal(lab(L.readingContext(p, { type: 'tfng' }, { why: 'Paragraphs A and C differ.' })), 'AC');
  assert.equal(lab(L.readingContext(p, { type: 'gap' }, { answers: ['paper'], why: 'It says so.' })), 'B');
  assert.ok(L.readingContext(p, { type: 'match', options: [{ key: 'A' }, { key: 'B' }] }, { q: 'x', why: 'Paragraph B' }).whole);
  assert.equal(lab(L.readingContext(p, { type: 'match', options: [{ key: 'i' }] }, { q: 'Paragraph C', why: 'Paragraph A no' })), 'C');
  const s = ['one', 'two', 'three', 'it is the blue door', 'five', 'six', 'seven', 'eight'].map(x => ({ s: 'A', t: x }));
  eq(L.listeningContext(s, { type: 'mcq' }, { why: 'She says "the blue door".' }).lines.map(x => x.t), ['two', 'three', 'it is the blue door', 'five', 'six']);
  assert.ok(L.listeningContext(s, { type: 'mcq' }, { why: 'No quote.' }).whole);
  assert.ok(!L.listeningContext(s, { type: 'gap' }, { answers: ['seven'], why: '' }).whole);
});
t('speech', () => {
  const long = 'This is one sentence. ' + 'word '.repeat(80) + 'end. Done?';
  const c = L.chunks(long, 180); assert.ok(c.every(x => x.length <= 182)); assert.equal(c.join(' ').replace(/\s+/g, ' '), long.replace(/\s+/g, ' '));
  eq(L.chunks('Hello.'), ['Hello.']);
  const v = [['Daniel', 'en-GB'], ['Kate', 'en-GB'], ['Samantha', 'en-US'], ['Karen', 'en_AU'], ['Zarvox', 'en-US'], ['Amelie', 'fr-CA']].map(x => ({ name: x[0], lang: x[1] }));
  const sp = [{ id: 'A', gender: 'f' }, { id: 'B', gender: 'm' }];
  let k = L.castVoices(sp, v, 'en-GB'); eq([k.A.voice.name, k.B.voice.name, k.A.pitch, k.B.pitch], ['Kate', 'Daniel', 1, 1]);
  k = L.castVoices(sp, v, 'en-AU'); assert.equal(k.A.voice.name, 'Karen'); assert.equal(k.B.voice.name, 'Daniel');
  k = L.castVoices(sp, [{ name: 'Only', lang: 'en-US' }], 'en-GB'); assert.notEqual(k.A.pitch, k.B.pitch);
  assert.equal(L.castVoices(sp, [], 'en-GB').A.voice, null);
  assert.equal(L.voiceGender('Google UK English Female'), 'f'); assert.equal(L.voiceGender('Google UK English Male'), 'm');
});
t('writing results', () => {
  assert.equal(L.cleanResult({}), null); assert.equal(L.cleanResult({ bands: {} }), null);
  const r = L.cleanResult({ bands: { ta: 6, cc: '6.5', lr: 7, gra: 6 }, summary: 5, comments: [{ quote: 'a', comment: { x: 1 } }, null, 'x'], improved: null });
  assert.equal(r.bands.overall, 6.5); assert.equal(r.summary, '5'); assert.equal(r.improved, ''); eq(r.comments, [{ quote: 'a', comment: '' }]);
  assert.equal(L.cleanResult({ bands: { overall: 99 } }).bands.overall, 9);
  const text = 'It’s  good.\nThe end (yes). The end (yes).';
  const h = L.highlight(text, [{ quote: "It's good." }, { quote: 'The end (yes).' }, { quote: 'The end (yes).' }, { quote: 'missing' }, { quote: 'good' }]);
  assert.equal(h.map(x => x.text).join(''), text); eq(h.filter(x => x.note !== undefined).map(x => x.note), [0, 1, 2]);
  assert.equal(L.countWords("It's a well-known fact, 1,200 times."), 6); assert.equal(L.countWords(' '), 0);
});
t('scale and clock', () => {
  eq(L.niceScale(0, 93).ticks, [0, 20, 40, 60, 80, 100]); eq(L.niceScale(0, 0).min, 0); assert.ok(L.niceScale(-5, 10).min <= -5);
  assert.equal(L.clock(3600), '60:00'); assert.equal(L.clock(59.2), '1:00'); assert.equal(L.clock(-3), '0:00');
});
t('highlight ranges', () => {
  eq(L.addRange([], 5, 2), [[2, 5]]); eq(L.addRange([[0, 3], [10, 12]], 2, 10), [[0, 12]]); eq(L.addRange([[8, 9]], 1, 2), [[1, 2], [8, 9]]); eq(L.addRange([[1, 2]], 4, 4), [[1, 2]]);
  eq(L.cutRange([[0, 10]], 3, 5), [[0, 3], [5, 10]]); eq(L.cutRange([[0, 4], [6, 8]], 0, 7), [[7, 8]]); eq(L.cutRange(undefined, 0, 1), []);
  const runs = L.paint('abcdef', [[1, 3], [5, 99]]); eq(runs.map(r => r.text), ['a', 'bc', 'de', 'f']); eq(runs.map(r => r.on), [false, true, false, true]); eq(L.paint('', [[0, 4]]), []);
});
t('gap widths and table or flow gaps', () => {
  assert.ok(L.gapWidth('ONE WORD ONLY') < L.gapWidth('NO MORE THAN TWO WORDS')); assert.equal(L.gapWidth(''), L.gapWidth('NO MORE THAN TWO WORDS'));
  eq(L.splitGaps('In {12}, or {3}'), ['In ', 12, ', or ', 3]); eq(L.splitGaps('plain'), ['plain']);
  const g = { type: 'gap', layout: 'table', table: { headers: ['Year', 'Event'], rows: [['1900', 'a {1} opened'], ['{2}', 'closed by {3}']] } };
  assert.equal(L.gapText(g, { n: 3 }), 'Year: (2); Event: closed by ______'); assert.equal(L.gapText({ layout: 'flow', steps: ['Mix {4}', 'Heat {5}'] }, { n: 5 }), 'Heat ______');
  assert.equal(L.gapText({ layout: 'notes' }, { n: 1, before: 'in the', after: '' }), 'in the ______');
});
t('band tables carried by an exam', () => {
  const e = { bands: { listening: [[30, 8], [10, 5]], reading: [[10, 5], [30, 8]] } };
  assert.equal(L.rawToBand('listening', 30, L.examTable(e, 'listening')), 8); assert.equal(L.rawToBand('listening', 29, L.examTable(e, 'listening')), 5); assert.equal(L.rawToBand('listening', 2, L.examTable(e, 'listening')), 0);
  assert.equal(L.examTable(e, 'reading'), null, 'wrong order is not used'); assert.equal(L.examTable({}, 'reading'), null); assert.equal(L.rawToBand('reading', 30, null), 7);
});
t('speaking and the four-skill overall', () => {
  assert.equal(L.speakingBand({ fc: 6, lr: 6, gra: 6, p: 7 }), 6); assert.equal(L.speakingBand({ fc: 7, lr: 6, gra: 7, p: 7 }), 6.5); assert.equal(L.speakingBand({ fc: 7, lr: 7, gra: 7, p: 7 }), 7);
  assert.equal(L.speakingBand({ fc: 7 }), null); assert.equal(L.speakingBand(null), null);
  assert.equal(L.overallBand([6, 6, 6, 7]), 6.5); assert.equal(L.overallBand([6, 7, 7, 7]), 7); assert.equal(L.overallBand([6, 6, 6, 6.5]), 6);
});
t('calibration', () => {
  const h = [{ date: '2026-01-01T10:00:00Z', listening: 6, reading: 6, writing: null, overall: 6 }, { date: '2026-02-01T10:00:00Z', listening: 7, reading: 6, writing: 6, overall: 6.5 }, { date: '2026-06-01T10:00:00Z', listening: 9, reading: 9, writing: 6, overall: 8 }];
  const c = L.calibrate([{ date: '2026-01-20', listening: 7, reading: 3, writing: 5.5 }], h);
  assert.ok(c.ready); assert.equal(c.skills.listening.gap, .5); assert.equal(c.skills.listening.fix, .5); assert.equal(c.skills.reading.gap, -3); assert.equal(c.skills.reading.fix, -1, 'capped');
  assert.equal(c.skills.writing.fix, -.5); assert.equal(c.skills.speaking.gap, null); assert.equal(c.skills.speaking.fix, 0);
  const a = L.adjustBands(h[2], c); assert.equal(a.listening, 9, 'never over 9'); assert.equal(a.reading, 8); assert.equal(a.overall, 7.5);
  assert.ok(!L.calibrate([{ date: '2026-01-20', listening: 7 }], h.slice(0, 1)).ready); assert.equal(L.calibrate([{ date: '2026-01-20', listening: 7 }], h.slice(0, 1)).skills.listening.fix, 0); assert.ok(!L.calibrate([], h).ready);
  assert.equal(L.calibrate([{ date: '2026-01-20', listening: 6.3 }], h).skills.listening.fix, 0, 'under a quarter band is ignored'); assert.equal(L.calibrate([{ date: '2026-01-20', listening: 6.25 }], h).skills.listening.fix, -.5);
});
t('backup names', () => {
  assert.equal(L.nameClean('  Asha   Rao '), 'Asha Rao'); assert.equal(L.nameKey('  ASHA   Rao '), 'asha rao'); assert.equal(L.nameKey(null), '');
  assert.equal(L.nameKey('O\u2019Brien'), L.nameKey("o'brien")); assert.equal(L.nameKey('Anne\u2013Marie'), 'anne-marie'); assert.equal(L.nameKey('Jose\u0301'), L.nameKey('Jos\u00e9'));
  ['Al', 'Asha Rao', "O'Brien", 'Anne-Marie', 'J. R. Patil', 'पीयूष', '李雷', 'Sam 2', 'O\u2019Brien', 'x'.repeat(40)].forEach(v => assert.ok(L.nameValid(v), v));
  ['', ' ', 'A', 'x'.repeat(41), 'a|b', 'me@x.com', '<b>', '..', "' -", 'Sam!', null].forEach(v => assert.ok(!L.nameValid(v), String(v)));
});
const ID = 'a'.repeat(24), OTHER = 'b'.repeat(24);
t('backup rows', () => {
  eq(L.chunkText('abcdefg', 3), ['abc', 'def', 'g']); eq(L.chunkText('', 3), []); assert.equal(L.chunkText('x'.repeat(28001)).length, 2);
  assert.equal(L.saveStamp(5), '000000005'); assert.equal(parseInt(L.saveStamp(1798700000000), 36), 1798700000000);
  const rows = L.backupRows(ID, '000000001', 'abcdefg', 3); eq(rows, [ID + '|000000001|0|3|abc', ID + '|000000001|1|3|def', ID + '|000000001|2|3|g']);
  eq(L.parseRow(rows[1]), { id: ID, saveId: '000000001', i: 1, n: 3, chunk: 'def' });
  ['zztest', ID + '|000000001|3|3|a', ID + '|000000001|0|0|a', ID + '|1|0|1|a', ID + '|000000001|0|1|a b', null].forEach(v => assert.equal(L.parseRow(v), null, String(v)));
});
t('newest complete save', () => {
  const old = L.backupRows(ID, '000000001', 'oldold', 3), mid = L.backupRows(ID, '000000002', 'middle', 3), half = L.backupRows(ID, '000000003', 'newnew', 3).slice(1), other = L.backupRows(OTHER, '000000009', 'zzz');
  const sets = L.completeSets(['zztest row', ...half, mid[1], other[0], old[1], mid[0], old[0], mid[0]], ID);
  eq(sets, [{ saveId: '000000002', payload: 'middle' }, { saveId: '000000001', payload: 'oldold' }]);
  eq(L.completeSets([], ID), []); eq(L.completeSets(half, ID), []);
});
t('sheet answers', () => {
  const wrap = d => '/*O_o*/\ngoogle.visualization.Query.setResponse(' + JSON.stringify(d) + ');';
  eq(L.sheetValues(wrap({ status: 'ok', table: { rows: [{ c: [{ v: 'Date(2026,0,1)' }, { v: 'row (1);' }] }, { c: [null, null] }] } })), ['row (1);']);
  eq(L.sheetValues(wrap({ status: 'ok', table: { rows: [] } })), []);
  ['<html>Sign in</html>', '', wrap({ status: 'error' }), wrap({ status: 'ok' })].forEach(x => assert.throws(() => L.sheetValues(x)));
});

/* ---------- the code in js/cloud.js itself: name -> key, state -> rows -> state ---------- */
(async () => {
  const fs = require('fs'), vm = require('vm'), path = require('path'), { webcrypto } = require('crypto');
  const ctx = { Logic: L, App: { ui: {}, store: { clean: x => x } }, crypto: webcrypto, TextEncoder, TextDecoder, btoa, atob, CompressionStream, DecompressionStream };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/cloud.js'), 'utf8'), ctx);
  const C = ctx.App.cloud, k = await C.derive('Test Learner');
  /* worked out separately with Python's hashlib.pbkdf2_hmac: if this changes, every existing backup is lost */
  assert.equal(k.id, '92b99fb6aa428311e86e4482'); assert.equal((await C.derive('  test   LEARNER ')).id, k.id); assert.equal((await C.derive('O\u2019Brien')).id, '3d952f962a194e5b679beef2');
  const state = { profile: { name: 'Test Learner' }, savedAt: 123, submissions: Array.from({ length: 30 }, (_, i) => ({ id: 's' + i, text: 'The chart shows ünïcode \u2014 “quotes” 李 ' + webcrypto.randomUUID() })) };
  const packed = await C.pack(state, k.key); assert.match(packed, /^[A-Za-z0-9_-]+$/); assert.ok(packed.length < JSON.stringify(state).length, 'compressed');
  const rows = L.backupRows(k.id, L.saveStamp(Date.now()), packed, 500); assert.ok(rows.length > 2);
  const back = await C.unpack(L.completeSets(rows.slice().reverse(), k.id)[0].payload, k.key); assert.deepEqual(JSON.parse(JSON.stringify(back)), state);
  await assert.rejects(async () => C.unpack(packed, (await C.derive('Somebody Else')).key));
  await assert.rejects(C.unpack(packed.slice(0, -4), k.key));
  delete ctx.CompressionStream;
  const plain = await C.pack(state, k.key); assert.ok(plain.length > packed.length); assert.deepEqual(JSON.parse(JSON.stringify(await C.unpack(plain, k.key))), state);
  console.log('PASS ' + n + ' logic tests, and the backup round trip (compressed and not)');
})().catch(e => { console.error('FAIL', e); process.exit(1); });

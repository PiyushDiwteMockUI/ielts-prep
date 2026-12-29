'use strict';
/* Runs the whole app in node against a tiny stand-in for the browser (no real speech, no network, a virtual clock).
   Usage: node tools/smoke.js            real content in data/
          node tools/smoke.js --fixture  data/_fixture/ */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('node:assert/strict');
const ROOT = path.join(__dirname, '..'), FIX = process.argv.includes('--fixture');

/* ---------- mini DOM ---------- */
class Node_ {
  constructor(tag) { this.tagName = tag; this.childNodes = []; this.parentNode = null; this.attrs = {}; this.on = {}; this._text = ''; this.scrollTop = 0; this.offsetHeight = 50; this._value = undefined; this.checked = false; this.disabled = false; this.hidden = false; this.open = false;
    const self = this, st = {}; this.style = new Proxy(st, { get: (o, k) => k === 'setProperty' ? (a, b) => { assert.ok(!/NaN|undefined/.test(b), 'bad style ' + a + ':' + b); o[a] = b; } : o[k], set: (o, k, v) => { o[k] = v; return true; } });
    this.dataset = new Proxy({}, { get: (o, k) => self.attrs['data-' + String(k)], set: (o, k, v) => { self.attrs['data-' + String(k)] = String(v); return true; } });
    this.classList = { list: () => (self.attrs.class || '').split(/\s+/).filter(Boolean), add(c) { if (!this.list().includes(c)) self.attrs.class = [...this.list(), c].join(' '); }, remove(c) { self.attrs.class = this.list().filter(x => x !== c).join(' '); }, contains(c) { return this.list().includes(c); }, toggle(c, f) { const want = f === undefined ? !this.contains(c) : f; want ? this.add(c) : this.remove(c); return want; } }; }
  get className() { return this.attrs.class || ''; } set className(v) { this.attrs.class = v; }
  get id() { return this.attrs.id || ''; }
  get name() { return this.attrs.name; } get type() { return this.attrs.type; }
  get children() { return this.childNodes.filter(c => c.tagName !== '#t'); }
  get value() { if (this._value !== undefined) return this._value; return this.tagName === 'select' ? '' : this.attrs.value || ''; }
  set value(v) { this._value = String(v); if (this.tagName === 'select' && v !== '' && !this.all().some(o => o.tagName === 'option' && o.value === String(v))) this._value = ''; }
  setAttribute(k, v) { assert.equal(typeof v, 'string'); assert.ok(!/NaN|undefined|\[object/.test(v), 'bad attribute ' + this.tagName + ' ' + k + '=' + v); this.attrs[k] = v; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; } removeAttribute(k) { delete this.attrs[k]; }
  append(...a) { a.forEach(c => { if (!(c instanceof Node_)) { const t = new Node_('#t'); t._text = String(c); c = t; } c.remove(); c.parentNode = this; this.childNodes.push(c); }); }
  remove() { if (this.parentNode) { this.parentNode.childNodes = this.parentNode.childNodes.filter(c => c !== this); this.parentNode = null; } }
  get textContent() { return this.tagName === '#t' ? this._text : this.childNodes.map(c => c.textContent).join(''); }
  set textContent(v) { this.childNodes.forEach(c => { c.parentNode = null; }); this.childNodes = []; if (v !== '') this.append(String(v)); }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === doc.root; }
  all(out = []) { this.childNodes.forEach(c => { if (c.tagName !== '#t') { out.push(c); c.all(out); } }); return out; }
  matches(s) { const m = /^([a-z0-9]*)((?:[.#][\w-]+|\[[^\]]+\])*)$/i.exec(s.trim()); assert.ok(m, 'selector ' + s); if (m[1] && m[1] !== this.tagName) return false; return (m[2].match(/[.#][\w-]+|\[[^\]]+\]/g) || []).every(p => p[0] === '.' ? this.classList.contains(p.slice(1)) : p[0] === '#' ? this.id === p.slice(1) : (() => { const [k, v] = p.slice(1, -1).split('='); return v === undefined ? k in this.attrs : this.attrs[k] === v; })()); }
  querySelectorAll(s) { return this.all().filter(n => n.matches(s)); } querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  closest(s) { let n = this; while (n && !n.matches(s)) n = n.parentNode; return n; }
  addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); } removeEventListener(t, f) { this.on[t] = (this.on[t] || []).filter(x => x !== f); }
  dispatchEvent(e) { e.target = e.target || this; let n = this; while (n) { (n.on[e.type] || []).slice().forEach(f => f.call(n, e)); if (e.type === 'close') break; n = n.parentNode; } return true; }
  focus() {} select() {} scrollIntoView() {} showModal() { this.open = true; } close() { this.open = false; this.dispatchEvent(new Ev('close')); }
}
class Ev { constructor(type, o) { this.type = type; Object.assign(this, o); } preventDefault() {} }
const doc = new Node_('#doc'); doc.root = doc; doc.body = new Node_('body'); doc.append(doc.body);
doc.createElement = t => new Node_(t); doc.createElementNS = (n, t) => new Node_(t); doc.createTextNode = s => { const t = new Node_('#t'); t._text = s; return t; }; doc.getElementById = id => doc.all().find(n => n.id === id) || null;

/* ---------- virtual clock ---------- */
let now = new Date(2026, 11, 28, 9, 0, 0).getTime(), seq = 1; const timers = new Map();
class VDate extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
const setT = (f, ms) => { timers.set(++seq, { at: now + (ms || 0), f }); return seq; }, setI = (f, ms) => { timers.set(++seq, { at: now + ms, f, every: ms }); return seq; }, clr = id => { timers.delete(id); };
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r)); };
async function advance(secs, until) {
  const end = now + secs * 1000;
  for (;;) {
    let id = 0, t = null; timers.forEach((v, k) => { if (v.at <= end && (!t || v.at < t.at)) { t = v; id = k; } });
    if (!t) break;
    now = Math.max(now, t.at); if (t.every) t.at = now + t.every; else timers.delete(id);
    t.f(); if (seq % 7 === 0 || until) await new Promise(r => setImmediate(r));
    if (until && until()) return true;
  }
  now = end; await flush(); return false;
}

/* ---------- fake browser services ---------- */
const spoken = []; let mute = false, cur = null, synthCalls = 0;
const synth = { getVoices: () => [{ name: 'Daniel', lang: 'en-GB' }, { name: 'Karen', lang: 'en-AU' }, { name: 'Samantha', lang: 'en-US' }], cancel() { if (cur) { clr(cur); cur = null; } }, resume() {}, addEventListener() {}, removeEventListener() {},
  speak(u) { synthCalls++; if (mute) { cur = setT(() => u.onerror && u.onerror(), 10); return; } if (u.volume !== 0) spoken.push(u.text); if (u.onstart) u.onstart(); cur = setT(() => { if (u.onend) u.onend(); }, u.text.split(' ').length * 380); } };
const disk = new Map(); const net = { posts: [], gets: [], results: {}, down: true };
const warnings = [];
let ctx, winOn;
const read = f => { const p = path.join(ROOT, f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
async function boot(o = {}) {
  timers.clear(); cur = null; doc.body.textContent = ''; doc.body.className = ''; doc.on = {}; winOn = {};
  const html = read('index.html');
  ['saveState', 'saveWarn', 'view'].forEach(id => { assert.ok(html.includes('id="' + id + '"')); const n = new Node_('div'); n.attrs.id = id; doc.body.append(n); });
  ['home', 'learn', 'practise', 'exams', 'videos'].forEach(r => { assert.ok(html.includes('data-route="' + r + '"')); const n = new Node_('button'); n.className = 'tab'; n.dataset.route = r; doc.body.append(n); });
  let hash = o.hash || '';
  const win = {
    document: doc, console: { log() {}, warn: e => warnings.push(e), error: e => warnings.push(e) }, Date: VDate, setTimeout: setT, setInterval: setI, clearTimeout: clr, clearInterval: clr,
    localStorage: o.noStorage ? { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() {} } : { getItem: k => disk.has(k) ? disk.get(k) : null, setItem: (k, v) => disk.set(k, String(v)), removeItem: k => disk.delete(k) },
    speechSynthesis: o.noSpeech ? undefined : synth, SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } }, innerWidth: o.width || 1200, scrollY: 0, scrollTo() {}, navigator: {}, crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, AbortController, Event: Ev, URL, URLSearchParams, Blob,
    addEventListener: (t, f) => (winOn[t] = winOn[t] || []).push(f), removeEventListener: (t, f) => { winOn[t] = (winOn[t] || []).filter(x => x !== f); },
    location: { search: '?' + [FIX ? 'fixture=1' : '', o.mute ? 'mute=1' : ''].filter(Boolean).join('&'), get hash() { return hash; }, set hash(v) { hash = '#' + String(v).replace(/^#/, ''); setImmediate(() => (winOn.hashchange || []).forEach(f => f(new Ev('hashchange')))); } },
    fetch: async (url, q) => {
      if (/^https:/.test(url)) {
        assert.equal(url, vm.runInContext('CONFIG.markForm.url', ctx)); if (net.down) throw new Error('offline');
        assert.equal(q.method, 'POST'); assert.equal(q.mode, 'no-cors'); assert.ok(!q.headers); assert.ok(q.body instanceof URLSearchParams); assert.deepEqual([...q.body.keys()], ['entry.475625740']);
        net.posts.push(JSON.parse(q.body.get('entry.475625740'))); return { ok: false, status: 0, type: 'opaque' };
      }
      if (/^marking\//.test(url)) {
        assert.equal(q.cache, 'no-store'); net.gets.push(url); if (net.down) throw new Error('offline');
        return net.results[url] ? { ok: true, status: 200, json: async () => JSON.parse(net.results[url]) } : { ok: false, status: 404, json: async () => { throw new Error('not json'); } };
      }
      const t = read(url); return { ok: t !== null, status: t === null ? 404 : 200, json: async () => JSON.parse(t) };
    }
  };
  win.window = win; ctx = vm.createContext(win);
  const files = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  files.forEach(f => { vm.runInContext(read(f), ctx, { filename: f }); });
  await flush();
}
const view = () => doc.getElementById('view'), text = () => view().textContent, S = () => ctx.App.store.state;
const btn = (label, from) => { const b = (from || doc.body).all().filter(n => n.tagName === 'button' && !n.disabled && n.textContent.includes(label))[0]; assert.ok(b, 'button "' + label + '" on: ' + (from || view()).textContent.slice(0, 300)); return b; };
const press = async (label, from) => { btn(label, from).dispatchEvent(new Ev('click')); await flush(); };
const tab = async r => { doc.querySelectorAll('.tab').find(t => t.dataset.route === r).dispatchEvent(new Ev('click')); await flush(); };
const go = async (r, inner) => { ctx.App.go(r, inner); await flush(); };
const field = id => { const n = doc.getElementById(id); assert.ok(n, 'field ' + id); return n; };
const click = async n => { n.dispatchEvent(new Ev('click')); await flush(); };
const navBtn = k => view().querySelector('.examnav').querySelectorAll('.nq').find(b => new RegExp('^Question ' + k + '( and \\d+)?,').test(b.getAttribute('aria-label')));
const clean = where => { assert.deepEqual(warnings.map(String), [], where); assert.ok(!/undefined|NaN|\[object/.test(text()), where + ': ' + (/.{30}(undefined|NaN|\[object).{30}/.exec(text()) || [''])[0]); };
/* answers the visible inputs of one question the way a person would */
function fill(input, item, type, right) {
  if (type === 'gap') { input[0].value = right ? item.answers[0] : 'zzz'; input[0].dispatchEvent(new Ev('input')); }
  else if (type === 'match') { input[0].value = right ? item.answer : input[0].all().map(x => x.value).find(v => v && v !== item.answer); input[0].dispatchEvent(new Ev('change')); }
  else (type === 'multi' ? item.answers.slice(0, right ? 2 : 1) : [right ? item.answer : input.map(i => i.value).find(v => v !== item.answer)]).forEach(v => { const i = input.find(x => x.value === v); i.checked = true; i.dispatchEvent(new Ev('change')); });
}
function answerAll(groups, wrongOnes) {
  const inputs = view().all().filter(n => (n.tagName === 'input' || n.tagName === 'select') && (n.name || n.id));
  groups.forEach(g => g.items.forEach(it => { const k = String(Array.isArray(it.n) ? it.n[0] : it.n); const mine = inputs.filter(n => new RegExp('^q\\d+-' + k + '$').test(n.name || n.id)); assert.ok(mine.length, 'inputs for ' + k); fill(mine, it, g.type, !wrongOnes.includes(Number(k))); }));
}

(async () => {
  /* setup */
  await boot(); assert.match(text(), /Set up your study plan/); clean('setup');
  const lv = doc.getElementById('level'); lv.value = '6'; lv.dispatchEvent(new Ev('input'));
  assert.match(text(), /study hours to move up 1.0 bands/);
  doc.getElementById('setup').dispatchEvent(new Ev('submit')); await flush();
  assert.match(text(), /Your plan to band 7.0/); clean('home'); assert.equal(S().profile.level, 6);
  assert.match(text(), /Start exam 1/);

  /* all charts */
  const charts = JSON.parse(read('data/_fixture/charts.json')); charts.push({ ...charts[0], type: 'bar', categories: ['A very long category name', 'Supercalifragilistic', '-'], series: [{ name: 'X', values: [-5, 0, 1200] }] });
  [1200, 375].forEach(w => { ctx.innerWidth = w; charts.forEach(c => assert.ok(ctx.App.charts.task1(c))); }); ctx.innerWidth = 1200;

  /* every other screen */
  for (const r of ['learn', 'practise', 'exams', 'videos']) { await tab(r); clean(r); }
  assert.ok(!view().querySelector('iframe'));
  if (FIX) { await press('', view().querySelector('.vid')); const f = view().querySelector('iframe'); assert.match(f.attrs.src, /^https:\/\/www\.youtube-nocookie\.com\/embed\/AAAAAAAAAAA/); assert.ok(!/autoplay/.test(f.attrs.src + f.attrs.allow)); }

  /* every lesson draws, and one is done with a mistake */
  const lessons = await ctx.App.data.lessons();
  for (const l of lessons) { await go('learn', { lesson: l.id }); clean('lesson ' + l.id); }
  const l = lessons.find(x => x.skill === 'reading' && x.blocks.some(b => b.type === 'practice')), bi = l.blocks.findIndex(b => b.type === 'practice');
  await go('learn', { lesson: l.id }); const g0 = l.blocks[bi].groups[0], first = g0.items[0], k0 = ctx.Logic_key ? 0 : (Array.isArray(first.n) ? first.n[0] : first.n);
  const ins = view().all().filter(n => ['input', 'select'].includes(n.tagName) && /^q\d+-/.test(n.name || n.id) && (n.name || n.id).endsWith('-' + k0));
  if (g0.type === 'gap') { ins[0].value = 'zzz'; ins[0].dispatchEvent(new Ev('change')); } else fill(ins, first, g0.type, false);
  if (g0.type !== 'multi') { assert.match(text(), /Not right/); assert.equal(S().review[0].ref, 'lesson|' + l.id + '|' + bi + '|' + k0); }
  await press('Finish lesson'); assert.equal(S().xp, 30); assert.ok(S().mission.lesson); assert.equal(S().streak, 1); clean('lesson done');

  /* drills: a whole set, with timer once */
  for (const cat of FIX ? ['vocab', 'spelling'] : ['vocab', 'collocation', 'paraphrase', 'grammar', 'spelling']) {
    S().drills.timer = cat === 'spelling'; const drills = await ctx.App.data.drills(); const was = S().drills.answered, lev = S().drills.levels[cat] || 2;
    await go('practise', { cat });
    for (let i = 0; !/Longest run/.test(text()); i++) {
      assert.ok(i < 11);
      if (cat === 'spelling') { if (i === 0) { await advance(21); assert.match(text(), /Time is up/); } else { const hint = /Meaning: (.*?)(Hear the word|$)/.exec(text())[1]; const d = drills.find(x => x.cat === cat && x.hint === hint && !S().drills.seen[x.id]) || drills.find(x => x.hint === hint); view().querySelector('input').value = d.answer; await press('Check'); } }
      else { const q = view().querySelectorAll('h2')[0].textContent, shown = view().querySelectorAll('.go').map(x => x.textContent), d = drills.find(x => x.cat === cat && x.q === q && x.options.every(o => shown.includes(o))); const b = view().querySelectorAll('.go').find(x => x.textContent === d.options[d.answer]); b.dispatchEvent(new Ev('click')); await flush(); assert.match(text(), /Right/); }
      await press(/See result/.test(text()) ? 'See result' : 'Next');
    }
    clean('drill ' + cat); assert.ok(S().drills.answered > was); if (cat !== 'spelling') assert.equal(S().drills.levels[cat], Math.min(3, lev + 1));
  }

  assert.ok(S().mission.paid); assert.ok(S().xp > 80 + (FIX ? 5 : 40));

  /* a full exam for every exam file: reload in the middle, auto submit at zero, results, review */
  const listed = (await ctx.App.data.available()).map(x => x.id); assert.ok(listed.length);
  if (FIX) assert.deepEqual([...listed], ['exam-01']);
  let count = 0;
  for (const id of listed) {
    const e = JSON.parse(read((FIX ? 'data/_fixture/' : 'data/') + 'exams/' + id + '.json')); count++;
    await go('exams', { start: id }); clean('intro ' + id); spoken.length = 0;
    await press('Continue to test rules'); assert.match(text(), /Test rules/); assert.match(text(), /common computer-test conventions/); assert.equal(S().run.ready, true, 'the clock waits for Start'); clean('rules ' + id);
    await press('Start'); assert.ok(doc.body.classList.contains('exam')); assert.ok(!/Test rules/.test(text())); clean('listening ' + id);
    assert.match(text(), /read the questions/); assert.ok(!/why|"answer"/.test(JSON.stringify(view().attrs)));
    const t0 = now, startLeft = S().run.left; let last = Infinity;
    await advance(63); assert.equal(S().run.listen.stage, 'play'); assert.ok(spoken.length > 0);
    const why = e.listening.parts[0].groups[0].items[0].why; assert.ok(!text().includes(why), 'explanation hidden');
    answerAll(e.listening.parts[0].groups, []);
    if (count === 1) { // flags, highlights, notes, text size and volume, then a reload mid recording
      const flag = field('review-1'); flag.checked = true; flag.dispatchEvent(new Ev('change')); assert.match(navBtn(1).getAttribute('aria-label'), /answered, flagged for review/); assert.ok(navBtn(1).classList.contains('flagged'));
      await press('Notes'); field('examnotes').value = 'blue door'; field('examnotes').dispatchEvent(new Ev('input')); await press('Close notes');
      const big = view().all().find(n => n.getAttribute('aria-label') === 'Text size, extra large'); await click(big); assert.equal(big.getAttribute('aria-pressed'), 'true'); assert.equal(view().querySelector('.examhost').getAttribute('data-size'), '2');
      const vol = view().all().find(n => n.type === 'range'); vol.value = '40'; vol.dispatchEvent(new Ev('input')); await advance(1); assert.equal(S().prefs.volume, .4);
      await press('Hide time'); assert.ok(view().querySelector('.time').hidden); assert.match(text(), /Time hidden|Under 1?[05]+ minutes/);
      (winOn.pagehide || []).forEach(f => f()); const left = S().run.left, line = S().run.listen.line; await boot({ hash: '#home' });
      assert.match(text(), /Exam in progress/); await press('Resume exam'); assert.match(text(), /Time left/); await press('Continue Listening');
      assert.ok(Math.abs(S().run.left - left) < 30, 'time kept ' + S().run.left + ' vs ' + left); assert.equal(S().run.listen.line, line);
      assert.ok(field('review-1').checked); assert.equal(field('examnotes').value, 'blue door'); assert.equal(view().querySelector('.examhost').getAttribute('data-size'), '2'); assert.ok(view().querySelector('.time').hidden); await press('Show time');
    }
    answerAll(e.listening.parts.flatMap(p => p.groups), [1]);
    await advance(3600, () => { const r = S().run; assert.ok(r.left <= last + .01, 'clock never goes back up: ' + last + ' to ' + r.left); last = r.left; return r.listen && r.listen.stage === 'check'; });
    await advance(1); assert.ok(S().run.left <= 120 && S().run.left > 118, 'two minutes to check, got ' + S().run.left);
    const all = e.listening.parts.flatMap(p => p.script).map(x => x.t).join(' ').replace(/\W+/g, ' ').trim(); const said = spoken.join(' ').replace(/\W+/g, ' ').trim();
    if (count > 1) assert.equal(said, all, 'whole script spoken once');
    if (!FIX) console.log(id, 'listening', Math.round((now - t0) / 60000) + 2, 'min, first shown', Math.round(startLeft / 60));
    await advance(125); assert.equal(S().run.section, 'reading'); assert.ok(!doc.body.classList.contains('exam')); assert.match(text(), /Listening submitted/); assert.ok(!/band \d/.test(text()));
    await press('Start Reading'); clean('reading'); assert.match(text(), /60:00/); assert.match(text(), /Passage 1 of/);
    { const g = e.reading.passages.flatMap(p => p.groups).find(x => x.type === 'tfng'); if (g) assert.match(text(), /On screen, select TRUE, FALSE or NOT GIVEN/); }
    answerAll(e.reading.passages.flatMap(p => p.groups), [1, 2]); await advance(100); assert.ok(Math.abs(S().run.left - 3500) < 1.5);
    if (count === 1) { // highlight through the same call a selection makes, then clear part of it
      const mk = S().run.marks.reading, block = view().querySelectorAll('.hlb').find(b => b.getAttribute('data-mark').startsWith('0p')), id0 = block.getAttribute('data-mark'), was = block.textContent;
      const m = ctx.App.marks(mk, () => {}); m.block(id0, was); m.set(id0, 0, 8, true); m.set(id0, 2, 4, false); assert.equal(JSON.stringify(mk[id0]), '[[0,2],[4,8]]'); assert.equal(m.block(id0, was).textContent, was); assert.equal(m.block(id0, was).querySelectorAll('mark').length, 2);
      const f2 = field('review-2'); f2.checked = true; f2.dispatchEvent(new Ev('change'));
    }
    const lastKey = S().run.answers.reading; const kept = Object.keys(lastKey).slice(-1)[0], val = lastKey[kept]; lastKey[kept] = '';
    await press('Submit'); assert.match(text(), /Are you sure you want to submit\?/); assert.match(text(), /cannot come back/); assert.match(text(), /Unanswered \(1\)/); assert.match(text(), count === 1 ? /Flagged for review \(1\)/ : /Flagged for review \(0\)/); assert.equal(S().run.section, 'reading');
    await press('Return to test'); assert.ok(!/Are you sure/.test(text())); lastKey[kept] = val; await press('Submit'); assert.match(text(), /Unanswered \(0\)/); await click(view().querySelector('.examnav').querySelectorAll('.nq')[0]); assert.ok(!/Are you sure/.test(text()), 'a number goes back to the test');
    await press('Submit'); await press('Submit Reading'); assert.equal(S().run.section, 'writing');
    await press('Start Writing'); clean('writing'); const ta = view().querySelectorAll('textarea');
    ta[0].value = 'The chart shows three things. It is clear.'; ta[0].dispatchEvent(new Ev('input')); ta[1].value = 'I agree with this view. There is many reasons.'; ta[1].dispatchEvent(new Ev('input')); assert.match(text(), /Words: 8/); assert.ok(!/Spend about/.test(text()), 'the time and word line comes from the prompt only'); ['spellcheck', 'autocorrect', 'autocapitalize'].forEach(k => assert.ok(['false', 'off'].includes(ta[0].getAttribute(k)), k));
    await advance(3601); assert.equal(S().run.section, 'speaking'); assert.equal(S().submissions.length, count * 2);
    await press('Start Speaking practice'); clean('speaking'); await press('Show band 7 sample'); assert.ok(text().includes(e.speaking.part1[0].sample)); await press('Record my answer'); assert.match(text(), /Recording is not available/);
    await press('Part 2'); await press('Start 1 minute preparation'); await advance(61); assert.match(text(), /Time is up/);
    await press('Skip and see results'); assert.equal(S().run, null); clean('results ' + id);
    const a = S().attempts[count - 1]; const LT = e.listening.parts.flatMap(p => p.groups).flatMap(g => g.items).reduce((n, it) => n + (Array.isArray(it.n) ? it.n.length : 1), 0); if (!FIX) assert.equal(LT, 40); assert.equal(a.listening.total, LT); assert.equal(a.listening.raw, LT - 1); assert.equal(a.reading.raw, a.reading.total - 2);
    assert.match(text(), /Overall estimated band/); assert.match(text(), /Still missing: Writing and Speaking/); assert.match(text(), new RegExp('attempt 1 of 1')); assert.match(text(), e.bands && e.bands.listening ? /Band table adjusted to the difficulty of this exam/ : /Standard band table/); if (count === 1) { assert.equal(a.flags.listening[1], true); assert.equal(a.notes.listening, 'blue door'); assert.ok(Object.keys(a.marks.reading).length); assert.match(text(), /blue door/); assert.ok(view().querySelector('mark.hl')); } assert.match(text(), /Not sent yet\. It will send when you are back online\./); assert.ok(text().includes(why)); await press('All answers'); clean('all answers');
    assert.ok(S().review.some(c => c.ref === 'exam|' + id + '|reading|2'));
  }
  await tab('exams'); assert.match(text(), /waiting for marking/); clean('exam list'); await tab('home'); clean('home with results'); assert.ok(S().badges['first-exam']); assert.match(text(), /answers were wrong/);

  /* bands by hand */
  await go('exams', { result: S().attempts[0].id });
  for (let t = 0; t < 2; t++) { const form = view().querySelectorAll('.form')[t]; form.querySelectorAll('select').forEach(s => { s.value = '6'; }); view().all().filter(n => n.tagName === 'button' && n.textContent === 'Save bands')[t].dispatchEvent(new Ev('click')); await flush(); }
  assert.equal(ctx.App.store.bands(S().attempts[0]).writing, 6); clean('hand marked'); assert.match(text(), /Task 2 counts double/);

  /* the learner rates his speaking, then the overall uses all four skills */
  { const a0 = S().attempts[0]; await press('Rate your speaking'); clean('rate'); assert.ok(!view().all().some(n => n.tagName === 'button' && !n.disabled && n.textContent === 'Save my rating'));
    [['fc', 7], ['lr', 6], ['gra', 7], ['p', 7]].forEach(([k, n]) => { const i = view().all().find(x => x.name === 'rate-' + k && x.value === String(n)); i.checked = true; i.dispatchEvent(new Ev('change')); });
    assert.match(text(), /Speaking band 6.5, self-assessed/); await press('Save my rating'); assert.match(text(), /Self-assessed/); assert.match(text(), /average of all four skills/); clean('rated');
    const b = ctx.App.store.bands(a0); assert.equal(b.speaking, 6.5); assert.equal(b.overall, Math.floor((b.listening + b.reading + b.writing + b.speaking) / 4 * 2 + .5) / 2); }

  /* calibration: nothing until there is an official result and two exams, then Home changes and can change back */
  { const store = ctx.App.store, extra = S().attempts.length < 2; if (extra) S().attempts.push({ ...JSON.parse(JSON.stringify(S().attempts[0])), id: 'copy' });
    await tab('home'); assert.ok(!/adjusted to your official/.test(text())); await press('Calibrate'); assert.match(text(), /at least one official result and two finished exams/); clean('calibrate');
    await press('Save result'); assert.match(text(), /Enter at least one score or band/); field('cal-reading-raw').value = '44'; await press('Save result'); assert.match(text(), /whole number from 0 to 40/);
    field('cal-reading-raw').value = '15'; field('cal-source').value = 'Library test'; await press('Save result'); assert.equal(S().official[0].reading, 5); assert.match(text(), /Library test/); assert.equal(store.calibration().skills.reading.fix, -1); clean('calibrated');
    await tab('home'); assert.match(text(), /adjusted to your official practice results/); assert.equal(store.shownHistory().list[0].reading, store.history()[0].reading - 1);
    await press('Calibrate'); const sw = view().all().find(n => n.type === 'checkbox'); sw.checked = false; sw.dispatchEvent(new Ev('change')); await tab('home'); assert.ok(!/adjusted to your official/.test(text()));
    await press('Calibrate'); await press('Remove'); await press('Remove', doc.querySelector('dialog')); assert.equal(S().official.length, 0); S().prefs.adjust = true; if (extra) S().attempts.pop(); }

  /* table and flow-chart gaps in practice mode, with real content or without */
  { const g = { type: 'gap', layout: 'table', instructions: 'Complete the table.', wordLimit: 'ONE WORD ONLY', table: { headers: ['A', 'B'], rows: [['x {1}', 'y {2}']] }, items: [{ n: 1, answers: ['one'], why: 'w' }, { n: 2, answers: ['two'], why: 'w' }] };
    const node = ctx.App.q.group(g, { mode: 'practice' }), boxes = node.querySelectorAll('input'); assert.equal(boxes.length, 2); assert.ok(boxes[0].closest('td')); boxes[1].value = 'zzz'; boxes[1].dispatchEvent(new Ev('change')); assert.match(node.textContent, /2: Not right/);
    const one = ctx.App.q.group({ ...g, items: [g.items[1]] }, { mode: 'practice' }); assert.equal(one.querySelectorAll('input').length, 1); assert.match(one.textContent, /\(1\) ______/);
    const fl = ctx.App.q.group({ type: 'gap', layout: 'flow', instructions: 'i', wordLimit: '', steps: ['a {3}', 'b'], items: [{ n: 3, answers: ['q'], why: 'w' }] }, { mode: 'practice' }); assert.equal(fl.querySelectorAll('li').length, 2); assert.ok(fl.querySelector('input').closest('li')); }

  /* review two days on: every card resolves and moves */
  now += 2 * 86400000; await tab('home'); const due = ctx.App.store.due().length; assert.ok(due); await press('Review due');
  for (let i = 0; i < due; i++) {
    clean('review ' + i); const card = view(); assert.ok(card.querySelectorAll('input').length + card.querySelectorAll('select').length + card.querySelectorAll('.go').length, 'card can be answered: ' + text().slice(0, 200));
    const inputs = card.all().filter(n => ['input', 'select'].includes(n.tagName) && !n.disabled);
    if (inputs.length) { const x = inputs[0]; if (x.tagName === 'select') { x.value = x.all().map(o => o.value).find(Boolean); x.dispatchEvent(new Ev('change')); } else if (x.type === 'text') { x.value = 'zzz'; if (/Spell the word/.test(text())) await press('Check'); else x.dispatchEvent(new Ev('change')); } else (x.type === 'checkbox' ? inputs.slice(0, 2) : [x]).forEach(y => { y.checked = true; y.dispatchEvent(new Ev('change')); }); }
    else card.querySelectorAll('.go')[0].dispatchEvent(new Ev('click'));
    await flush(); assert.match(text(), /Back on/); await press(i < due - 1 ? 'Next card' : 'Finish');
  }
  assert.equal(ctx.App.store.due().length, 0); assert.match(text(), new RegExp('of ' + due + ' right'));

  /* backup, reset, restore */
  const code = ctx.App.store.exportCode(), before = JSON.stringify(S()); await go('home', { settings: true }); clean('settings'); await press('Reset everything'); await press('Delete everything', doc.querySelector('dialog')); assert.match(text(), /Set up your study plan/); assert.equal(S().attempts.length, 0);
  await press('I have a backup code'); view().querySelectorAll('textarea').slice(-1)[0].value = 'rubbish'; await press('Restore'); assert.match(text(), /could not be read/);
  view().querySelectorAll('textarea').slice(-1)[0].value = code; await press('Restore'); await press('Restore', doc.querySelector('dialog')); assert.equal(JSON.stringify(S()), before);

  /* marking: offline, then sent, then marked with hostile text */
  net.down = true; await boot(); const wait = S().submissions.filter(x => !x.result).length;
  if (!wait) { S().submissions[0].result = null; }
  await advance(1); assert.equal(net.posts.length, 0); net.down = false; (winOn.online || []).forEach(f => f()); await flush();
  const n = S().submissions.filter(x => !x.result).length; assert.equal(net.posts.length, n); assert.ok(S().submissions.filter(x => !x.result).every(x => x.sent)); assert.deepEqual(Object.keys(net.posts[0]).sort(), ['chart', 'date', 'exam', 'id', 'prompt', 'target', 'task', 'text', 'words'].filter(k => k !== 'chart' || net.posts[0].task === 1)); net.posts.forEach(p => assert.match(p.id, /^[a-z0-9]{16,}$/));
  const pend = S().submissions.find(x => !x.result), att = S().attempts.find(a => a.writing['t' + pend.task] === pend.id);
  await go('exams', { result: att.id }); assert.match(text(), /Sent for marking\. Results usually arrive within a day\. \d+ words/); await press('Check for marking'); assert.match(text(), /Nothing new yet/); assert.equal(net.posts.length, n);
  net.down = true; await press('Check for marking'); assert.match(text(), /Nothing new yet/); net.down = false;
  net.results['marking/results/' + pend.id + '.json'] = JSON.stringify({ status: 'done', bands: { ta: 6, cc: 6, lr: 6.5, gra: 6, overall: 6 }, summary: '<img src=x onerror=alert(1)>', comments: [{ quote: pend.text.split('.')[0], comment: 'Say <b>which</b>.' }], improved: 'Better.' });
  await press('Check for marking'); assert.match(text(), /New marking arrived/); assert.match(text(), /<img src=x/); assert.ok(!view().querySelector('img')); assert.equal(view().querySelector('mark').textContent, pend.text.split('.')[0] + ' 1'); clean('marked');
  assert.match(net.gets[0], /^marking\/results\/[a-z0-9]{16,}\.json$/);

  /* speech that fails, no speech at all, blocked storage, damaged storage, phone width */
  await go('exams', { start: listed[0] }); await press('Continue to test rules'); await press('Start'); mute = true; await advance(75); assert.match(text(), /The recording stopped/); const held = S().run.left; await advance(60); assert.equal(S().run.left, held); await press('Read the transcript instead'); assert.match(text(), /From the transcript/); mute = false; clean('transcript'); await press('Leave'); await press('Save and leave', doc.querySelector('dialog')); assert.ok(S().run.silent);
  await boot({ noSpeech: true, width: 375 }); assert.match(text(), /This browser has no speech/); await go('exams', { start: listed[0] }); assert.match(text(), /read the transcripts instead/); await press('Start with transcripts'); await press('Start this one', doc.querySelector('dialog')); assert.match(text(), /there is no recording/); await press('Start'); assert.match(text(), /From the transcript/); clean('no speech');
  await advance(32 * 60 + 2); assert.equal(S().run.section, 'reading');
  const good = disk.get('ielts-trainer-v1'); await boot({ noStorage: true }); assert.equal(doc.getElementById('saveWarn').hidden, false); assert.match(text(), /Set up/); clean('no storage');
  disk.set('ielts-trainer-v1', '{broken'); await boot(); assert.match(text(), /Set up/); assert.equal(disk.get('ielts-trainer-v1-damaged'), '{broken');
  disk.set('ielts-trainer-v1', JSON.stringify({ profile: { test: 'academic', level: 6, target: 7, minBand: 6.5, date: '2027-03-01', minutes: 45, weak: ['Spelling'] }, setupDone: true, xp: 0, streak: 0 })); await boot(); assert.match(text(), /Your plan to band 7.0/); clean('first version data');
  /* ?mute=1: a whole part runs, buttons work, and the synthesiser is never called */
  disk.clear(); synthCalls = 0; await boot({ mute: true }); assert.match(doc.body.textContent, /Sound off \(test mode\)/); let ended = false; ctx.App.speech.say('hello', { done: () => { ended = true; } }); await advance(1); assert.ok(ended);
  await go('exams', { start: listed[0] }); await press('Continue to test rules'); await press('Start'); assert.match(text(), /Sound off \(test mode\)/); assert.ok(await advance(62, () => /Recording playing, part 1/.test(text())), "muted part starts"); assert.ok(await advance(200, () => S().run.listen.part === 1), 'muted part ends'); assert.equal(synthCalls, 0); clean('muted');
  assert.ok(good.length < 1500000, 'state size ' + good.length); console.log('PASS smoke (' + (FIX ? 'fixture' : 'real content, ' + listed.join(', ')) + '), saved state ' + Math.round(good.length / 1024) + ' KB');
})().catch(e => { console.error('FAIL', e); process.exit(1); });

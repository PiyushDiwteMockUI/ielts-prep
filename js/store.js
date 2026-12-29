'use strict';
/* State, saving, XP, content loading. */
window.App = window.App || {};
(() => {
  const L = Logic, KEY = 'ielts-trainer-v1';
  const today = () => L.isoDay(new Date());
  const profileDefaults = () => ({ name: '', test: 'academic', level: 'unknown', target: 7, minBand: 6.5, date: L.addIso(today(), 56), minutes: 45, weak: [] });
  const fresh = () => ({
    profile: profileDefaults(), setupDone: false, xp: 0, streak: 0, lastActive: '',
    attempts: [], run: null, review: [], lessons: {}, drills: { levels: {}, seen: {}, answered: 0, timer: false },
    stats: {}, submissions: [], savedAt: 0, mission: null, badges: {}, learned: 0, official: [], prefs: { size: 0, volume: 1, split: 50, adjust: true }
  });
  const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const arr = x => Array.isArray(x) ? x : [];
  const num = (x, d) => typeof x === 'number' && isFinite(x) ? x : d;
  /* any saved or restored object -> a complete, safe state */
  function clean(s) {
    s = obj(s); const base = fresh(), p = obj(s.profile), d = obj(s.drills);
    const out = { ...base, ...s, profile: { ...base.profile, ...p } };
    out.profile.name = typeof p.name === 'string' ? [...L.nameClean(p.name)].slice(0, 40).join('') : '';
    out.savedAt = num(s.savedAt, 0);
    if (!/^\d{4}-\d\d-\d\d$/.test(out.profile.date)) out.profile.date = base.profile.date;
    out.profile.weak = arr(p.weak).filter(w => L.WEAK.includes(w));
    out.profile.target = num(Number(out.profile.target), 7); out.profile.minBand = num(Number(out.profile.minBand), 0); out.profile.minutes = num(Number(out.profile.minutes), 45);
    out.profile.level = out.profile.level === 'unknown' ? 'unknown' : num(Number(out.profile.level), 'unknown');
    out.setupDone = !!s.setupDone; out.xp = num(s.xp, 0); out.streak = num(s.streak, 0);
    out.lastActive = /^\d{4}-\d\d-\d\d$/.test(s.lastActive) ? s.lastActive : '';
    out.attempts = arr(s.attempts).filter(a => a && a.exam && a.listening && a.reading);
    out.submissions = arr(s.submissions).filter(x => x && x.id && typeof x.text === 'string');
    out.review = arr(s.review).filter(c => c && typeof c.ref === 'string' && typeof c.due === 'string');
    out.lessons = obj(s.lessons); out.stats = obj(s.stats); out.badges = obj(s.badges);
    out.drills = { ...base.drills, ...d, levels: obj(d.levels), seen: obj(d.seen), answered: num(d.answered, 0) };
    const pr = obj(s.prefs), within = (x, d, lo, hi) => Math.min(hi, Math.max(lo, num(x, d)));
    out.prefs = { size: Math.round(within(pr.size, 0, 0, 2)), volume: within(pr.volume, 1, 0, 1), split: within(pr.split, 50, 25, 75), adjust: pr.adjust !== false };
    out.official = arr(s.official).filter(o => o && o.id && /^\d{4}-\d\d-\d\d$/.test(o.date)).map(o => ({ ...o, source: String(o.source || '') }));
    out.run = s.run && s.run.exam && s.run.answers && s.run.section ? s.run : null;
    out.mission = s.mission && s.mission.date ? s.mission : null;
    return out;
  }

  const store = {
    state: fresh(), canSave: true, today, profileDefaults,
    load() {
      let raw = null;
      try { raw = localStorage.getItem(KEY); localStorage.setItem(KEY + '-test', '1'); localStorage.removeItem(KEY + '-test'); } catch (e) { store.canSave = false; }
      if (!raw) return;
      try { store.state = clean(JSON.parse(raw)); }
      catch (e) { try { localStorage.setItem(KEY + '-damaged', raw); } catch (x) { /* nothing more can be done */ } }
    },
    /* a change the learner made: it is newer than the online copy */
    save() {
      store.state.savedAt = Date.now();
      store.persist();
      if (App.cloud) App.cloud.saved();
    },
    /* writes to this device without counting as progress: the app's own housekeeping, or a copy just loaded */
    persist() {
      try { localStorage.setItem(KEY, JSON.stringify(store.state)); store.canSave = true; } catch (e) { store.canSave = false; }
      store.showStatus();
    },
    showStatus() {
      const s = document.getElementById('saveState'), b = document.getElementById('saveWarn');
      if (s) s.textContent = store.canSave ? (store.state.setupDone ? (App.cloud ? App.cloud.statusText() : 'Saved on this device') : '') : 'This browser is not saving progress';
      if (b) b.hidden = store.canSave;
    },
    replace(s) { store.state = clean(s); store.save(); },
    reset() { try { localStorage.removeItem(KEY + '-before-load'); } catch (e) { /* nothing stored */ } store.state = fresh(); store.save(); },
    exportCode() {
      const bytes = new TextEncoder().encode(JSON.stringify(store.state)); let bin = '';
      for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
      return btoa(bin);
    },
    readCode(code) {
      const bin = atob(String(code).replace(/\s+/g, ''));
      const s = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
      if (!s || typeof s !== 'object' || !s.profile) throw new Error('not a backup');
      return s;
    },

    /* ---------- progress ---------- */
    streakNow() { const s = store.state; return L.liveStreak(s.streak, s.lastActive, today()); },
    bonus: 0, // set when the daily mission completes, paid with the next award
    award(xp, note) {
      const s = store.state, before = L.levelFromXp(s.xp).level;
      s.streak = L.bumpStreak(s.streak, s.lastActive, today()); s.lastActive = today(); s.xp += xp + store.bonus;
      const after = L.levelFromXp(s.xp).level, lines = [];
      if (xp) lines.push('+' + xp + ' XP' + (note ? ', ' + note : ''));
      if (store.bonus) lines.push('Daily mission complete, +' + store.bonus + ' XP');
      store.bonus = 0;
      if (after > before) lines.push('Level ' + after + ' reached');
      lines.push(...store.newBadges());
      store.save();
      if (lines.length && App.ui) App.ui.toast(lines.join('. '));
    },
    newBadges() {
      const got = store.state.badges;
      return L.earnedBadges(store.facts()).filter(id => !got[id]).map(id => { got[id] = today(); return 'Badge earned: ' + L.BADGES.find(b => b.id === id).title; });
    },
    facts() {
      const s = store.state;
      return { exams: s.attempts.length, streak: store.streakNow(), gain: L.bandGain(store.history()), lessons: Object.keys(s.lessons).length, drills: s.drills.answered };
    },
    record(key, right, times) { const s = store.state.stats; s[key] = ((s[key] || '') + (right ? '1' : '0').repeat(times === undefined ? 1 : times)).slice(-30); },
    addReview(ref, skill) {
      const list = store.state.review, i = list.findIndex(c => c.ref === ref), card = L.newCard(ref, skill, today());
      if (i < 0) list.push(card); else list[i] = card;
    },
    due() { return L.dueCards(store.state.review, today()); },

    /* ---------- exam results ---------- */
    sub(id) { return store.state.submissions.find(x => x.id === id) || null; },
    writingBandOf(att) {
      const b = [1, 2].map(t => { const s = store.sub((att.writing || {})['t' + t]); return s && s.result ? s.result.bands.overall : null; });
      return L.writingBand(b[0], b[1]);
    },
    bands(att) {
      const b = { listening: att.listening.band, reading: att.reading.band, writing: store.writingBandOf(att), speaking: L.speakingBand(att.speaking) };
      b.overall = L.overallBand(L.SKILLS.map(k => b[k]));
      return b;
    },
    history() { return store.state.attempts.map(a => ({ exam: a.exam, date: a.date, ...store.bands(a) })); },
    /* gap between official results and this app, and the history with that gap applied when it is switched on */
    calibration() { return L.calibrate(store.state.official, store.history()); },
    shownHistory() { const c = store.calibration(), on = c.ready && store.state.prefs.adjust && L.SKILLS.some(k => c.skills[k].fix); return { on, list: on ? store.history().map(x => L.adjustBands(x, c)) : store.history() }; },
    attemptsFor(exam) { return store.state.attempts.filter(a => a.exam === exam); },
    currentBand() {
      const h = store.history(); if (h.length) return h[h.length - 1].overall;
      return store.state.profile.level === 'unknown' ? null : store.state.profile.level;
    }
  };

  /* ---------- content ---------- */
  const cache = new Map(), bad = new Set();
  const base = () => /[?&]fixture=1\b/.test(location.search) ? 'data/_fixture/' : CONFIG.dataBase;
  const okExam = e => e && e.listening && Array.isArray(e.listening.parts) && e.listening.parts.length && e.reading && Array.isArray(e.reading.passages) && e.reading.passages.length && e.writing && e.writing.task1 && e.writing.task2 && e.speaking;
  const data = {
    /* resolves to the parsed file or null; failures are retried next time */
    get(path) {
      if (!cache.has(path)) cache.set(path, fetch(base() + path, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(() => { cache.delete(path); return null; }));
      return cache.get(path);
    },
    async lessons() { const d = await data.get('lessons.json'); return d && Array.isArray(d.lessons) ? d.lessons : null; },
    async drills() { const d = await data.get('drills.json'); return d && Array.isArray(d.drills) ? d.drills : null; },
    async videos() { const d = await data.get('videos.json'); return d && Array.isArray(d.videos) ? d.videos : null; },
    async exam(id) {
      if (!/^[\w-]+$/.test(id)) return null;
      const e = await data.get('exams/' + id + '.json');
      if (okExam(e)) { bad.delete(id); return e; }
      bad.add(id); return null;
    },
    /* listed exams whose file is really there; null when the list itself cannot be read */
    async available() {
      const list = await data.get('exams/index.json');
      if (!list) return null;
      const items = (Array.isArray(list) ? list : list.exams || []).filter(x => x && /^[\w-]+$/.test(x.id));
      const ok = await Promise.all(items.map(x => {
        const k = 'head:' + x.id;
        if (cache.has('exams/' + x.id + '.json')) return true;
        if (!cache.has(k)) cache.set(k, fetch(base() + 'exams/' + x.id + '.json', { method: 'HEAD', cache: 'no-cache' }).then(r => r.ok).catch(() => false).then(v => { if (!v) cache.delete(k); return v; }));
        return cache.get(k);
      }));
      return items.filter((x, i) => ok[i] && !bad.has(x.id));
    }
  };
  const slotNo = id => Number((/(\d+)$/.exec(id) || [0, 0])[1]);
  store.clean = clean;
  App.store = store; App.data = data; App.slotNo = slotNo;
  App.examName = id => 'Exam ' + slotNo(id);
})();

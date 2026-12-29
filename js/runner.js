'use strict';
/* Runs one exam: Listening, Reading, Writing, then Speaking practice. The clock follows real time and cannot be paused;
   leaving the page keeps the answers and the time left. A timed section uses the plain look in css/exam.css. */
(() => {
  const ui = App.ui, { h, put } = ui, L = Logic, st = App.store;
  const READ = 60, CHECK = 120, HOUR = 3600, SILENT = 32 * 60, RATE = .95;
  const ORDER = ['listening', 'reading', 'writing', 'speaking'];
  const partSeconds = (p, from) => p.script.slice(from || 0).reduce((n, l) => n + L.speakSeconds(l.t) / RATE, 0);
  const allGroups = e => ({ listening: e.listening.parts.flatMap(p => p.groups), reading: e.reading.passages.flatMap(p => p.groups) });

  App.runner = async (host, begin) => {
    const run = st.state.run;
    put(host, h('p', { class: 'sub' }, 'Loading exam'));
    const e = await App.data.exam(run.exam);
    if (!host.isConnected) return;
    if (!e) { put(host, ui.back('All exams', () => App.go('exams')), ui.title(App.examName(run.exam)), ui.empty('This exam could not be loaded. Your answers and the time left are safe. Check the connection and try again.'), ui.btns(ui.btn('Try again', () => App.go('exams', { resume: true })))); return; }
    if (!begin) { gate(host, run, e); return; }
    if (run.section === 'listening' && run.ready && !run.rules) { rules(host, run); return; }
    if (run.section === 'speaking') { speaking(host, run, e); return; }
    section(host, run, e);
  };
  const reopen = begin => App.go('exams', { resume: true, begin });

  /* ---------- the screen between sections, and after a reload ---------- */
  function gate(host, run, e) {
    const name = App.sectionName[run.section], fresh = run.ready, i = ORDER.indexOf(run.section);
    const start = () => { App.speech.unlock(); reopen(true); };
    const about = {
      listening: run.silent ? 'Four transcripts and 40 questions in ' + SILENT / 60 + ' minutes.' : 'Four recordings and 40 questions, about 30 minutes. You get a minute to read the questions before each part, and two minutes at the end to check.',
      reading: 'Three passages and 40 questions in 60 minutes. Aim for about 20 minutes on each passage.',
      writing: 'Two tasks in 60 minutes. Spend about 20 minutes on Task 1 and 40 on Task 2, which counts double.',
      speaking: 'Not timed. Answer out loud, record yourself if you like, and compare with a band 7 sample. You can rate yourself at the end.'
    }[run.section];
    put(host, ui.back('All exams', () => App.go('exams')), ui.title(App.examName(run.exam), fresh && i ? App.sectionName[ORDER[i - 1]] + ' submitted. Results appear when the exam is finished.' : ''),
      h('div', { class: 'card', style: { 'max-width': '640px' } }, h('h2', {}, (fresh ? 'Next: ' : 'Continue: ') + name), h('p', { class: 'sub' }, about),
        fresh ? null : h('p', {}, 'Time left: ' + L.clock(run.left) + '. The clock starts again as soon as you continue.'),
        ui.btns(ui.btn((fresh ? 'Start ' : 'Continue ') + name, start), run.section === 'speaking' ? ui.btn('Skip and see results', () => finish(run, e), 'plain') : null)),
      run.section !== 'speaking' && fresh && i ? h('p', { class: 'foot' }, 'You can stop here and come back another day. This exam stays open until you finish it.') : null);
  }

  /* ---------- finishing ---------- */
  function submit(run, e, late) {
    const was = run.section;
    if (was === 'writing') run.subs = { t1: App.writing.add(run.exam, 1, e.writing.task1, run.texts.t1), t2: App.writing.add(run.exam, 2, e.writing.task2, run.texts.t2) };
    run.section = ORDER[ORDER.indexOf(was) + 1]; run.ready = true; run.left = 0; run.listen = null; st.save();
    if (was === 'writing') App.writing.sync();
    ui.toast((late ? 'Time is up. ' : '') + App.sectionName[was] + ' submitted');
    reopen(false);
  }
  function finish(run, e, rate) {
    if (st.state.run !== run) return;
    const groups = allGroups(e), att = { id: 'a' + Date.now().toString(36), exam: run.exam, date: new Date().toISOString(), writing: run.subs || { t1: null, t2: null }, flags: run.flags || {}, notes: run.notes || {}, marks: run.marks || {} };
    ['listening', 'reading'].forEach(k => {
      const answers = run.answers[k] || {}, r = L.scoreGroups(groups[k], answers), own = L.examTable(e, k);
      att[k] = { raw: r.raw, total: r.total, band: L.rawToBand(k, r.total === 40 ? r.raw : Math.round(r.raw * 40 / (r.total || 1)), own), ownTable: !!own, answers };
      if (k === 'listening' && run.silent) att[k].silent = true;
      Object.entries(r.byType).forEach(([t, [good, all]]) => { st.record(k + '|' + t, true, good); st.record(k + '|' + t, false, all - good); });
      r.wrong.forEach(n => st.addReview('exam|' + run.exam + '|' + k + '|' + n, k));
    });
    st.state.attempts.push(att); st.state.run = null;
    st.award(150, App.examName(run.exam) + ' finished');
    App.go('exams', rate ? { rate: att.id } : { result: att.id });
  }
  function speaking(host, run, e) {
    run.ready = true; st.save();
    put(host, ui.back('Leave for now', () => App.go('exams')), ui.title(App.examName(run.exam) + ', Speaking practice', 'Not timed, except the Part 2 timers. Listen back to each recording before you move on, then rate yourself at the end if you like.'),
      ui.btns(ui.btn('Skip and see results', () => finish(run, e), 'plain small')), h('div', { style: { 'max-width': '760px' } }, App.speaking(e, () => finish(run, e, true), 'Finish exam')));
  }

  /* ---------- test rules, once per exam, before the first section ---------- */
  function rules(host, run) {
    document.body.classList.add('exam'); App.onLeave(() => document.body.classList.remove('exam'));
    const start = () => { run.rules = true; st.save(); App.speech.unlock(); reopen(true); };
    const list = [
      ['Time', 'Each section has its own clock. It cannot be paused, and the section is submitted for you when it reaches zero.'],
      ['Recordings', run.silent ? 'You chose transcripts, so there is no recording. Listening will be marked as read, not heard.' : 'You hear each recording once. There is no pause, rewind or replay. You can change the volume.'],
      ['Spelling', 'There is no spellcheck or autocorrect. Wrong spelling loses the mark in Listening and Reading.'],
      ['Review flags', 'Tick Review on any question to flag it in the bar at the bottom. A flag is only a reminder and does not change your score.'],
      ['Highlights and notes', 'Select text in a passage or question to highlight it. Notes opens a blank page for each section. Neither is marked.'],
      ['Submitting', 'Before you submit, you see which questions are unanswered or flagged. You cannot go back to a section after that.']
    ];
    const key = (cls, n, text) => h('li', {}, h('span', { class: 'nq ' + cls, 'aria-hidden': 'true' }, n), text);
    put(host, h('div', { class: 'examhost rules' }, h('p', { class: 'sub' }, App.examName(run.exam)), h('h1', { tabindex: '-1' }, 'Test rules'),
      h('dl', {}, list.map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b)))),
      h('h2', {}, 'Question numbers'), h('ul', { class: 'navkey' }, key('', '1', 'Not answered'), key('has', '2', 'Answered'), key('flagged', '3', 'Flagged for review'), key('cur', '4', 'The question you are on')),
      h('p', { class: 'note' }, 'This is practice. The layout follows common computer-test conventions, so the real screen should feel familiar, but it will not look exactly the same.'),
      ui.btns(ui.btn('Start', start), ui.btn('Back to exams', () => App.go('exams'), 'plain')), h('p', { class: 'sub' }, 'The Listening clock starts when you press Start.')));
  }

  /* ---------- a timed section ---------- */
  function section(host, run, e) {
    const kind = run.section, talk = kind === 'listening' && !run.silent, prefs = st.state.prefs;
    let gone = false, saveTimer = 0, box = null;
    const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(st.save, 600); };
    ['flags', 'marks', 'notes', 'at'].forEach(k => { run[k] = run[k] || {}; });
    const flags = run.flags[kind] = run.flags[kind] || {}, marks = App.marks(run.marks[kind] = run.marks[kind] || {}, saveSoon);

    if (run.ready) {
      run.ready = false;
      run.left = kind === 'listening' ? SILENT : HOUR;
      if (talk) run.listen = { part: 0, stage: 'read', left: READ, line: 0 };
    }
    document.body.classList.add('exam');
    const root = document.documentElement || host;

    /* ---------- top bar ---------- */
    const stage = h('span', { class: 'stage' }), time = h('b', { class: 'time num', role: 'timer' }), away = h('span', { class: 'away', hidden: true }), live = h('span', { class: 'sr', 'aria-live': 'polite' });
    const send = late => { if (gone) return; stop(); submit(run, e, late); };
    const leave = () => { box = ui.ask({ title: 'Leave the exam?', text: 'Your answers and the time left are saved, and you can resume from Home or Exams.', yes: 'Save and leave', no: 'Stay' }, () => App.go('exams')); };
    const hideTime = h('button', { type: 'button', class: 'tool', onclick: () => { run.hideTime = !run.hideTime; draw(); saveSoon(); } });
    const SIZES = ['normal', 'large', 'extra large'];
    const sizes = h('div', { class: 'sizes', role: 'group', 'aria-label': 'Text size' }, SIZES.map((n, i) => h('button', { type: 'button', class: 'tool s' + i, 'aria-label': 'Text size, ' + n, onclick: () => { prefs.size = i; setSize(); st.save(); } }, 'A')));
    const setSize = () => { host.setAttribute('data-size', String(prefs.size)); [...sizes.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === prefs.size))); measure(); };
    const noteText = h('textarea', { id: 'examnotes', 'aria-label': 'Notes for ' + App.sectionName[kind], spellcheck: 'false', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', value: run.notes[kind] || '', oninput: () => { run.notes[kind] = noteText.value; saveSoon(); } });
    const notes = h('aside', { class: 'notes', 'aria-label': 'Notes', hidden: true }, h('div', { class: 'noteshead' }, h('h2', {}, 'Notes'), h('button', { type: 'button', class: 'tool', onclick: () => openNotes(false) }, 'Close notes')), noteText);
    notes.addEventListener('keydown', ev => { if (ev.key === 'Escape') openNotes(false); });
    const notesBtn = h('button', { type: 'button', class: 'tool', 'aria-expanded': 'false', onclick: () => openNotes(notes.hidden) }, 'Notes');
    const openNotes = on => { notes.hidden = !on; host.classList.toggle('noting', on); notesBtn.setAttribute('aria-expanded', String(on)); (on ? noteText : notesBtn).focus(); measure(); };
    const submitBtn = h('button', { type: 'button', class: 'btn small send', onclick: () => review(true) }, 'Submit');
    const tools = h('div', { class: 'tools', id: 'examtools' }, hideTime, sizes, notesBtn, h('button', { type: 'button', class: 'tool', onclick: leave }, 'Leave'));
    const more = h('button', { type: 'button', class: 'tool more', 'aria-expanded': 'false', 'aria-controls': 'examtools', onclick: () => { const on = !bar.classList.contains('open'); bar.classList.toggle('open', on); more.setAttribute('aria-expanded', String(on)); measure(); } }, 'Options');
    const lamp = h('i', { class: 'lamp', 'aria-hidden': 'true' });
    const volume = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(Math.round(prefs.volume * 100)), 'aria-label': 'Volume', oninput: () => { prefs.volume = Number(volume.value) / 100; saveSoon(); } });
    const strip = talk ? h('div', { class: 'strip' }, lamp, stage, h('label', { class: 'vol' }, 'Volume', volume)) : null;
    const under = h('div', { class: 'under' });
    const bar = h('header', { class: 'runbar' },
      h('div', { class: 'what' }, h('h1', { tabindex: '-1' }, App.examName(run.exam) + ', ' + App.sectionName[kind]), talk ? null : stage, App.speech.muted ? h('span', { class: 'quiet' }, 'Sound off (test mode)') : null),
      h('div', { class: 'timebox' }, time, away), h('div', { class: 'acts' }, tools, submitBtn), under, live);
    const area = h('div', { class: 'work' }), checkBox = h('div', { class: 'check', hidden: true }), alertBox = h('div', {}), nav = h('nav', { class: 'examnav', 'aria-label': 'Question numbers' });
    host.classList.add('examhost');
    put(host, bar, alertBox, area, checkBox, notes, nav);
    const measure = () => { root.style.setProperty('--barh', bar.offsetHeight + 'px'); root.style.setProperty('--navh', nav.offsetHeight + 'px'); };

    /* ---------- clock ---------- */
    let until = 0, id = 0, sinceSave = 0, warned = run.left;
    const timeLeft = () => Math.max(0, (until - Date.now()) / 1000);
    const setClock = secs => { until = Date.now() + secs * 1000; };
    const draw = () => {
      const low = run.left <= 300 ? 2 : run.left <= 600 ? 1 : 0;
      time.textContent = L.clock(run.left); time.hidden = !!run.hideTime; away.hidden = !run.hideTime;
      away.textContent = low === 2 ? 'Under 5 minutes' : low ? 'Under 10 minutes' : 'Time hidden';
      hideTime.textContent = run.hideTime ? 'Show time' : 'Hide time';
      bar.classList.toggle('soon', low === 1); bar.classList.toggle('low', low === 2);
      [600, 300, 60].forEach(m => { if (warned > m && run.left <= m) live.textContent = m / 60 + (m === 60 ? ' minute left' : ' minutes left'); });
      warned = run.left;
    };
    const tick = () => {
      if (gone) return;
      if (talk) player.tick(); else run.left = timeLeft();
      draw();
      if (++sinceSave >= 10) { sinceSave = 0; st.save(); }
      if (run.left <= 0) send(true);
    };
    let unwatch = () => {}, sizer = null;
    const stop = () => {
      if (gone) return; gone = true;
      clearInterval(id); clearTimeout(saveTimer); if (box) box.close(); unwatch(); if (sizer) sizer.disconnect();
      if (talk) App.speech.stop();
      window.removeEventListener('resize', measure); window.removeEventListener('pagehide', hide);
      document.body.classList.remove('exam'); st.save();
    };
    const hide = () => { if (!gone) { tick(); st.save(); } };
    App.onLeave(stop);

    /* ---------- pages (parts, passages or tasks) with a reading pane and an answer pane ---------- */
    const phone = () => window.innerWidth <= 860;
    const NAMES = { listening: ['Part', 'Transcript', 'Questions'], reading: ['Passage', 'Passage', 'Questions'], writing: ['Task', 'Question', 'Answer'] }[kind];
    let page = 0, pane = 'a', now = null, reviewing = false;
    const pages = [], spots = {}, answers = kind === 'writing' ? {} : run.answers[kind], fields = {}, items = [], parts = [];
    const remember = () => { spots[page + pane] = window.scrollY; pages[page].panes.forEach((p, i) => { spots[page + 'd' + i] = p.scrollTop; }); };
    const recall = () => { pages[page].panes.forEach((x, i) => { x.scrollTop = spots[page + 'd' + i] || 0; }); window.scrollTo(0, spots[page + pane] || 0); };
    const show = (p, a) => {
      if (!reviewing) remember();
      page = p; pane = a || pane;
      pages.forEach((x, i) => { x.node.hidden = i !== p; x.node.setAttribute('data-pane', pane); });
      parts.forEach((x, i) => { x.node.classList.toggle('on', i === p); if (i === p) x.open.setAttribute('aria-current', 'true'); else x.open.removeAttribute('aria-current'); });
      if (paneSeg) paneSeg.pick(pane);
      if (!talk) stage.textContent = (kind === 'listening' ? 'From the transcript, part ' : NAMES[0] + ' ') + (p + 1) + ' of ' + pages.length;
      measure();
      if (!reviewing) recall();
    };
    const paneSeg = talk ? null : ui.seg('Show', [['a', NAMES[1]], ['b', NAMES[2]]], 'a', v => { review(false); show(page, v); });
    if (paneSeg) paneSeg.classList.add('panetabs');
    put(under, strip, paneSeg, more);

    /* ---------- question state: answered, flagged, current ---------- */
    const given = q => { const v = answers[q.k]; return !v || !v.length ? 0 : Array.isArray(v) ? Math.min(v.length, q.size) : 1; };
    const full = q => given(q) === q.size;
    const short = q => q.label.replace(' and ', '–');
    const paint = q => {
      const on = full(q), f = !!flags[q.k];
      q.btn.classList.toggle('has', on); q.btn.classList.toggle('flagged', f);
      q.btn.setAttribute('aria-label', 'Question ' + q.label + (on ? ', answered' : given(q) ? ', one of two chosen' : ', not answered') + (f ? ', flagged for review' : ''));
    };
    const tally = i => {
      const p = parts[i], mine = items.filter(q => q.page === i), key = 't' + (i + 1);
      if (kind === 'writing') { const n = L.countWords(run.texts[key]); p.count.textContent = n + (n === 1 ? ' word' : ' words') + (flags[key] ? ', flagged' : ''); }
      else p.count.textContent = mine.reduce((n, q) => n + given(q), 0) + ' of ' + mine.reduce((n, q) => n + q.size, 0);
    };
    const spot = q => { const f = fields[q.k][0]; return f.closest('.gapchip') || f.closest('.q') || f; };
    const setNow = q => {
      if (!q || now === q) return;
      if (now) { now.btn.classList.remove('cur'); now.btn.removeAttribute('aria-current'); spot(now).classList.remove('now'); }
      now = q; run.at[kind] = q.k; q.btn.classList.add('cur'); q.btn.setAttribute('aria-current', 'true'); spot(q).classList.add('now');
      const row = q.btn.parentNode; if (row && row.scrollWidth > row.clientWidth) row.scrollLeft = q.btn.offsetLeft - row.clientWidth / 2;
      arrows();
    };
    const jump = q => {
      review(false); show(q.page, 'b'); setNow(q);
      const f = fields[q.k], s = spot(q);
      (f.find(x => x.checked) || f[0]).focus({ preventScroll: true });
      s.scrollIntoView({ block: s.classList.contains('gapchip') ? 'center' : 'start' });
    };
    const openPart = i => {
      const same = i === page;
      review(false); show(i, phone() && kind !== 'writing' && !same ? 'a' : pane);
      if (!now || now.page !== i) setNow(items.find(q => q.page === i));
      arrows();
    };
    const step = d => { if (kind === 'writing') openPart(page + d); else jump(items[items.indexOf(now) + d]); };
    const arrow = (cls, d, text) => h('button', { type: 'button', class: 'arrow ' + cls, 'aria-label': text + (kind === 'writing' ? ' task' : ' question'), onclick: () => step(d) });
    const prev = arrow('prev', -1, 'Previous'), next = arrow('next', 1, 'Next');
    const arrows = () => { const at = kind === 'writing' ? page : items.indexOf(now), end = (kind === 'writing' ? pages.length : items.length) - 1; prev.disabled = at <= 0; next.disabled = at >= end; };
    const flagBox = (k, label, cls) => {
      const i = h('input', { type: 'checkbox', id: 'review-' + k, 'aria-label': (kind === 'writing' ? 'Review ' : 'Review question ') + label, checked: !!flags[k], onchange: () => { if (i.checked) flags[k] = true; else delete flags[k]; const q = items.find(x => x.k === k); if (q) paint(q); else tally(page); saveSoon(); } });
      return h('label', { class: 'flag' + (cls ? ' ' + cls : '') }, i, h('span', {}, cls === 'n' ? label : 'Review'));
    };
    function questions(groups, i) {
      const wrap = h('div', { class: 'qs' });
      groups.forEach((g, gi) => {
        g.items.forEach(it => { const q = { k: L.itemKey(it), size: L.itemSize(it), page: i, label: L.itemLabel(it) }; q.btn = h('button', { type: 'button', class: 'nq' + (q.size > 1 ? ' wide' : ''), onclick: () => jump(q) }, short(q)); items.push(q); });
        wrap.append(App.q.group(g, {
          mode: 'exam', answers, at: 'q' + i + '-' + gi, mark: marks.block, flag: flagBox,
          onAnswer: (k, v) => { answers[k] = v; const q = items.find(x => x.k === k); paint(q); tally(q.page); setNow(q); saveSoon(); },
          register: (k, inputs) => { fields[k] = inputs; inputs.forEach(x => x.addEventListener('focus', () => setNow(items.find(q => q.k === k)))); }
        }));
      });
      return wrap;
    }

    /* two panes with a divider between them */
    const setSplit = v => {
      prefs.split = Math.min(75, Math.max(25, v)); area.style.setProperty('--split', prefs.split + '%');
      const n = Math.round(prefs.split); pages.forEach(p => { if (p.divider) { p.divider.setAttribute('aria-valuenow', String(n)); p.divider.setAttribute('aria-valuetext', NAMES[1] + ' ' + n + ' percent wide'); } });
    };
    const twoPanes = (a, b) => {
      const pa = h('div', { class: 'pa', role: 'region', 'aria-label': NAMES[1] + ' ' + (pages.length + 1), tabindex: '0' }, a), pb = h('div', { class: 'pb', role: 'region', 'aria-label': NAMES[2] + ' ' + (pages.length + 1) }, b);
      const div = h('div', { class: 'divider', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-label': 'Resize the two columns', 'aria-valuemin': '25', 'aria-valuemax': '75', 'aria-valuenow': '50' });
      const node = h('div', { class: 'beside', 'data-pane': 'a' }, pa, div, pb);
      let held = null;
      div.addEventListener('pointerdown', ev => { if (held !== null) return; held = ev.pointerId; div.setPointerCapture(held); div.classList.add('held'); ev.preventDefault(); div.focus(); });
      div.addEventListener('pointermove', ev => { if (ev.pointerId !== held) return; const r = node.getBoundingClientRect(); setSplit((ev.clientX - r.left) / r.width * 100); });
      ['pointerup', 'pointercancel'].forEach(t => div.addEventListener(t, ev => { if (ev.pointerId !== held) return; held = null; div.classList.remove('held'); saveSoon(); }));
      div.addEventListener('dblclick', () => { setSplit(50); saveSoon(); });
      div.addEventListener('keydown', ev => { const to = { ArrowLeft: prefs.split - 5, ArrowRight: prefs.split + 5, Home: 25, End: 75 }[ev.key]; if (to === undefined) return; ev.preventDefault(); setSplit(to); saveSoon(); });
      return { node, panes: [pa, pb], divider: div };
    };

    if (kind === 'reading') e.reading.passages.forEach((p, i) => pages.push(twoPanes(App.q.passage(p.title, p.paragraphs, (at, t) => marks.block(i + at, t)), questions(p.groups, i))));
    else if (kind === 'writing') [1, 2].forEach(t => {
      const task = e.writing['task' + t], key = 't' + t, words = h('span', { class: 'num' });
      const text = h('textarea', { class: 'essay', 'aria-label': 'Your answer to Task ' + t, spellcheck: 'false', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', 'data-gramm': 'false', value: run.texts[key] });
      const count = () => { words.textContent = 'Words: ' + L.countWords(text.value); };
      text.addEventListener('input', () => { run.texts[key] = text.value; count(); tally(t - 1); saveSoon(); });
      count();
      const prompt = ui.paras(task.prompt).map((p, i) => { const s = p.textContent; return put(p, marks.block(key + '-' + i, s)); });
      pages.push(twoPanes([h('div', { class: 'passage' }, h('h2', {}, 'Writing Task ' + t), prompt), t === 1 ? App.charts.task1(task.chart) : null], [text, h('div', { class: 'words' }, words, flagBox(key, 'Task ' + t))]));
    });
    else e.listening.parts.forEach((p, i) => {
      const context = h('p', { class: 'cue' }, h('b', {}, 'Part ' + p.part + '. '), marks.block('c' + i, p.context));
      if (talk) pages.push({ node: h('div', { class: 'panebody' }, context, questions(p.groups, i)), panes: [] });
      else pages.push(twoPanes([context, h('div', { class: 'passage' }, App.q.script(p, p.script))], questions(p.groups, i)));
    });
    put(area, pages.map(p => p.node));

    /* ---------- bottom bar ---------- */
    pages.forEach((x, i) => {
      const count = h('span', { class: 'npc num' }), open = h('button', { type: 'button', class: 'npb', onclick: () => openPart(i) }, h('b', {}, NAMES[0] + ' ' + (i + 1)), count);
      const mine = items.filter(q => q.page === i);
      parts.push({ open, count, node: h('div', { class: 'np' }, open, mine.length ? h('div', { class: 'npn' }, mine.map(q => q.btn)) : null) });
    });
    put(nav, h('div', { class: 'nps' }, parts.map(p => p.node)), h('div', { class: 'arrows' }, prev, next));
    items.forEach(paint); parts.forEach((p, i) => tally(i)); setSplit(prefs.split);

    /* ---------- the last look before submitting ---------- */
    function review(on) {
      if (on === reviewing) return;
      if (on) remember();
      reviewing = on; area.hidden = on; checkBox.hidden = !on; submitBtn.disabled = on;
      if (!on) { put(checkBox); recall(); return; }
      const open = items.filter(q => !full(q)), marked = items.filter(q => flags[q.k]);
      const list = (title, qs, none) => h('div', {}, h('h3', {}, title + ' (' + qs.length + ')'), qs.length ? h('div', { class: 'picks' }, qs.map(q => h('button', { type: 'button', class: 'nq' + (q.size > 1 ? ' wide' : '') + (full(q) ? ' has' : '') + (flags[q.k] ? ' flagged' : ''), 'aria-label': 'Go to question ' + q.label, onclick: () => jump(q) }, short(q)))) : h('p', {}, none));
      const head = h('h2', { tabindex: '-1' }, 'Are you sure you want to submit?');
      const total = items.reduce((n, q) => n + q.size, 0), have = items.reduce((n, q) => n + given(q), 0);
      put(checkBox, head,
        kind === 'writing' ? h('table', {}, h('tbody', {}, [1, 2].map(t => h('tr', {}, h('th', { scope: 'row' }, 'Task ' + t + (flags['t' + t] ? ', flagged for review' : '')), h('td', { class: 'num' }, L.countWords(run.texts['t' + t]) + ' words, minimum ' + (t === 1 ? 150 : 250))))))
          : [h('p', {}, have + ' of ' + total + ' questions have an answer. Select a number to go back to it.'), list('Unanswered', open, 'Every question has an answer.'), list('Flagged for review', marked, 'No questions are flagged.')],
        h('p', {}, (talk && run.listen.stage !== 'check' ? 'The recording stops and you cannot hear it again. ' : '') + 'You cannot come back to this section. The clock is still running.'),
        ui.btns(ui.btn('Return to test', () => { review(false); submitBtn.focus(); }, 'plain'), ui.btn('Submit ' + App.sectionName[kind], () => send(false))));
      window.scrollTo(0, 0); head.focus({ preventScroll: true });
    }

    /* ---------- the recording ---------- */
    const player = talk ? (() => {
      const recs = e.listening.parts, x = run.listen;
      const later = i => recs.slice(i + 1).reduce((n, p) => n + READ + partSeconds(p), 0) + CHECK;
      let lineAt = 0, held = false;
      const label = () => { const p = 'Part ' + (x.part + 1), on = x.stage === 'play' && !held; lamp.classList.toggle('on', on); stage.textContent = x.stage === 'check' ? 'Check your answers' : held ? p + ', recording stopped' : on ? 'Recording playing, part ' + (x.part + 1) : p + ', read the questions, ' + L.clock(timeLeft()); };
      const enter = (name, secs) => { x.stage = name; x.left = secs; setClock(secs); st.save(); };
      const after = () => {
        if (x.part + 1 < recs.length) { x.part++; x.line = 0; enter('read', READ); show(x.part, 'a'); setNow(items.find(q => q.page === x.part)); live.textContent = 'Part ' + (x.part + 1) + '. Read the questions.'; }
        else { enter('check', CHECK); live.textContent = 'The recordings have finished. You have two minutes to check your answers.'; }
      };
      const speak = () => {
        const p = recs[x.part]; held = false; put(alertBox); lineAt = Date.now();
        App.speech.play({ lines: p.script, speakers: p.speakers, accent: p.accent, from: x.line, rate: RATE, volume: () => prefs.volume }, {
          line: i => { x.line = i; lineAt = Date.now(); },
          done: () => { if (!gone) after(); },
          fail: () => {
            if (gone) return;
            held = true;
            put(alertBox, h('div', { class: 'panebody stopped', role: 'alert' }, h('div', { class: 'card' }, h('h2', {}, 'The recording stopped'), h('p', { class: 'sub' }, 'This browser is not speaking. The clock waits here. Try again, or read the transcript instead. The result will then be marked as read, not heard.'),
              ui.btns(ui.btn('Try again', () => { App.speech.unlock(); speak(); }), ui.btn('Read the transcript instead', () => { run.silent = true; run.listen = null; run.left = Math.min(run.left, SILENT); reopen(true); }, 'plain')))));
            window.scrollTo(0, 0);
          }
        });
      };
      return {
        start() { show(x.part, 'a'); if (x.stage === 'play') speak(); else setClock(x.left); },
        tick() {
          if (x.stage === 'play') {
            const p = recs[x.part], rest = partSeconds(p, x.line + 1), line = L.speakSeconds(p.script[x.line].t) / RATE;
            // speech speed differs between devices, so the clock counts each line down and waits for the next one
            if (!held) run.left = Math.min(run.left || Infinity, rest + Math.max(0, line - (Date.now() - lineAt) / 1000) + later(x.part));
          } else {
            x.left = timeLeft();
            run.left = x.stage === 'read' ? x.left + partSeconds(recs[x.part]) + later(x.part) : x.left;
            if (x.stage === 'read' && x.left <= 0) { x.stage = 'play'; x.line = 0; st.save(); speak(); }
          }
          label();
        }
      };
    })() : null;

    const was = items.find(q => q.k === run.at[kind]);
    if (talk) { player.start(); setNow(was && was.page === page ? was : items.find(q => q.page === page)); }
    else { setClock(run.left); show(was ? was.page : 0, 'a'); setNow(was || items[0]); }
    arrows(); unwatch = marks.watch(area);
    window.addEventListener('resize', measure); window.addEventListener('pagehide', hide);
    tick(); setSize(); st.save();
    if (window.ResizeObserver) { sizer = new ResizeObserver(measure); sizer.observe(bar); sizer.observe(nav); }
    if (was && was === now && (talk || !phone())) spot(was).scrollIntoView({ block: 'center' }); // back to where he stopped
    id = setInterval(tick, 500);
  }
})();

'use strict';
/* Runs one exam: Listening, Reading, Writing, then Speaking practice. The clock follows real time and cannot be paused;
   leaving the page keeps the answers and the time left. */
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
      speaking: 'Not scored and not timed. Answer out loud, record yourself if you like, and compare with a band 7 sample.'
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
  function finish(run, e) {
    if (st.state.run !== run) return;
    const groups = allGroups(e), att = { id: 'a' + Date.now().toString(36), exam: run.exam, date: new Date().toISOString(), writing: run.subs || { t1: null, t2: null } };
    ['listening', 'reading'].forEach(k => {
      const answers = run.answers[k] || {}, r = L.scoreGroups(groups[k], answers);
      att[k] = { raw: r.raw, total: r.total, band: L.rawToBand(k, r.total === 40 ? r.raw : Math.round(r.raw * 40 / (r.total || 1))), answers };
      if (k === 'listening' && run.silent) att[k].silent = true;
      Object.entries(r.byType).forEach(([t, [good, all]]) => { st.record(k + '|' + t, true, good); st.record(k + '|' + t, false, all - good); });
      r.wrong.forEach(n => st.addReview('exam|' + run.exam + '|' + k + '|' + n, k));
    });
    st.state.attempts.push(att); st.state.run = null;
    st.award(150, App.examName(run.exam) + ' finished');
    App.go('exams', { result: att.id });
  }
  function speaking(host, run, e) {
    run.ready = true; st.save();
    put(host, ui.back('Leave for now', () => App.go('exams')), ui.title(App.examName(run.exam) + ', Speaking practice', 'Not scored and not timed, except the Part 2 timers.'),
      ui.btns(ui.btn('Skip and see results', () => finish(run, e), 'plain small')), h('div', { style: { 'max-width': '760px' } }, App.speaking(e, () => finish(run, e), 'Finish exam and see results')));
  }

  /* ---------- a timed section ---------- */
  function section(host, run, e) {
    const kind = run.section, talk = kind === 'listening' && !run.silent;
    let gone = false, saveTimer = 0, box = null;
    const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(st.save, 600); };

    if (run.ready) {
      run.ready = false;
      run.left = kind === 'listening' ? SILENT : HOUR;
      if (talk) run.listen = { part: 0, stage: 'read', left: READ, line: 0 };
    }
    document.body.classList.add('exam');

    /* bar */
    const stage = h('span', {}), time = h('b', { class: 'time num', role: 'timer' }), say = h('span', { class: 'sr', 'aria-live': 'polite' });
    const tools = h('div', { class: 'tools' });
    const send = late => { if (gone) return; stop(); submit(run, e, late); };
    const askSubmit = () => {
      const total = kind === 'writing' ? null : allGroups(e)[kind].reduce((n, g) => n + g.items.reduce((m, it) => m + (Array.isArray(it.n) ? it.n.length : 1), 0), 0);
      const have = kind === 'writing' ? null : Object.values(run.answers[kind]).filter(v => v && v.length).length;
      box = ui.ask({ title: 'Submit ' + App.sectionName[kind] + ' now?', text: (kind === 'writing' ? 'Task 1 has ' + L.countWords(run.texts.t1) + ' words and Task 2 has ' + L.countWords(run.texts.t2) + '.' : have + ' of ' + total + ' questions have an answer.') + (talk && run.listen.stage !== 'check' ? ' The recording stops and cannot be played again.' : '') + ' You cannot come back to this section.', yes: 'Submit', no: 'Keep working' }, () => send(false));
    };
    const leave = () => { box = ui.ask({ title: 'Leave the exam?', text: 'Your answers and the time left are saved, and you can resume from Home or Exams.', yes: 'Save and leave', no: 'Stay' }, () => App.go('exams')); };
    const bar = h('div', { class: 'runbar' }, h('div', { class: 'top' }, h('div', { class: 'what' }, h('h1', { tabindex: '-1' }, App.examName(run.exam) + ', ' + App.sectionName[kind]), stage), time, h('button', { type: 'button', class: 'link', onclick: leave }, 'Leave'), ui.btn('Submit', askSubmit, 'small')), tools, say);
    const area = h('div', {});
    put(host, bar, area);
    const measure = () => host.style.setProperty('--barh', bar.offsetHeight + 'px');

    /* clock */
    let until = 0, id = 0, sinceSave = 0, warned = run.left;
    const timeLeft = () => Math.max(0, (until - Date.now()) / 1000);
    const setClock = secs => { until = Date.now() + secs * 1000; };
    const draw = () => {
      time.textContent = L.clock(run.left); time.classList.toggle('low', run.left < 300);
      [600, 300, 60].forEach(m => { if (warned > m && run.left <= m) say.textContent = m / 60 + (m === 60 ? ' minute left' : ' minutes left'); });
      warned = run.left;
    };
    const tick = () => {
      if (gone) return;
      if (talk) player.tick(); else run.left = timeLeft();
      draw();
      if (++sinceSave >= 10) { sinceSave = 0; st.save(); }
      if (run.left <= 0) send(true);
    };
    const stop = () => {
      if (gone) return; gone = true;
      clearInterval(id); clearTimeout(saveTimer); if (box) box.close();
      if (talk) App.speech.stop();
      window.removeEventListener('resize', measure); window.removeEventListener('pagehide', hide);
      document.body.classList.remove('exam'); st.save();
    };
    const hide = () => { if (!gone) { tick(); st.save(); } };
    App.onLeave(stop);

    /* ---------- pages (parts, passages or tasks) with a reading pane and an answer pane ---------- */
    const phone = () => window.innerWidth <= 860;
    let page = 0, pane = 'a';
    const pages = [], spots = {};
    const mem = () => page + pane;
    const remember = () => { spots[mem()] = window.scrollY; pages[page].panes.forEach((p, i) => { spots[page + 'd' + i] = p.scrollTop; }); };
    const show = (p, a) => {
      if (pages.length) remember();
      page = p; pane = a || pane;
      pages.forEach((x, i) => { x.node.hidden = i !== p; x.node.setAttribute('data-pane', pane); });
      pageSeg.pick(p); if (paneSeg) paneSeg.pick(pane);
      pages[p].panes.forEach((x, i) => { x.scrollTop = spots[p + 'd' + i] || 0; });
      window.scrollTo(0, spots[mem()] || 0);
    };
    const NAMES = { listening: ['Part', 'Transcript', 'Questions'], reading: ['Passage', 'Passage', 'Questions'], writing: ['Task', 'Question', 'Answer'] }[kind];
    const count = kind === 'listening' ? e.listening.parts.length : kind === 'reading' ? e.reading.passages.length : 2;
    const pageSeg = ui.seg(NAMES[0], Array.from({ length: count }, (_, i) => [i, NAMES[0] + ' ' + (i + 1)]), 0, v => show(Number(v), kind === 'writing' ? pane : 'a'));
    const paneSeg = talk ? null : ui.seg('Show', [['a', NAMES[1]], ['b', NAMES[2]]], 'a', v => show(page, v));
    if (paneSeg) paneSeg.classList.add('panetabs');
    put(tools, pageSeg, paneSeg);

    /* questions for one part, with number buttons that show what is answered */
    function questions(groups) {
      const answers = run.answers[kind], jump = h('div', { class: 'jump' }), wrap = h('div', { class: 'qs' }), buttons = {}, fields = {};
      const has = k => { const v = answers[k], on = !!(v && v.length); buttons[k].classList.toggle('has', on); buttons[k].setAttribute('aria-label', 'Question ' + buttons[k].textContent + (on ? ', answered' : ', not answered')); };
      groups.forEach(g => g.items.forEach(it => {
        const k = L.itemKey(it), b = h('button', { type: 'button', onclick: () => { if (phone()) show(page, 'b'); const f = fields[k][0]; f.focus({ preventScroll: true }); (f.closest('.q') || f).scrollIntoView({ block: 'center' }); } }, Array.isArray(it.n) ? it.n.join('/') : it.n);
        buttons[k] = b; jump.append(b);
      }));
      groups.forEach(g => wrap.append(App.q.group(g, { mode: 'exam', answers, onAnswer: (k, v) => { answers[k] = v; has(k); saveSoon(); }, register: (k, inputs) => { fields[k] = inputs; } })));
      Object.keys(buttons).forEach(has);
      return [jump, wrap];
    }
    const twoPanes = (a, b) => { const pa = h('div', { class: 'pa' }, a), pb = h('div', { class: 'pb' }, b); return { node: h('div', { class: 'beside', 'data-pane': 'a' }, pa, pb), panes: [pa, pb] }; };

    if (kind === 'reading') e.reading.passages.forEach(p => pages.push(twoPanes(App.q.passage(p.title, p.paragraphs), questions(p.groups))));
    else if (kind === 'writing') [1, 2].forEach(t => {
      const task = e.writing['task' + t], key = 't' + t, min = t === 1 ? 150 : 250, words = h('span', { class: 'num' }), meter = h('div', { style: { flex: 1 } });
      const text = h('textarea', { class: 'essay', 'aria-label': 'Your answer to Task ' + t, spellcheck: 'false', autocomplete: 'off', autocorrect: 'off', value: run.texts[key] });
      const tally = () => { const n = L.countWords(text.value); words.textContent = n + ' words, ' + (n < min ? min - n + ' to the minimum of ' + min : 'over the minimum of ' + min); put(meter, ui.meter(n / min, n + ' of ' + min + ' words')); };
      text.addEventListener('input', () => { run.texts[key] = text.value; tally(); saveSoon(); });
      tally();
      pages.push(twoPanes([h('div', { class: 'passage' }, h('h2', {}, 'Task ' + t), h('p', { class: 'pre' }, task.prompt), h('p', { class: 'sub' }, 'Spend about ' + (t === 1 ? 20 : 40) + ' minutes. Write at least ' + min + ' words.')), t === 1 ? App.charts.task1(task.chart) : null], [text, h('div', { class: 'words' }, words, meter)]));
    });
    else e.listening.parts.forEach(p => {
      const context = h('p', { class: 'cue' }, h('b', {}, 'Part ' + p.part + '. '), p.context);
      if (talk) { const node = h('div', { class: 'panebody' }, context, questions(p.groups)); pages.push({ node, panes: [] }); }
      else pages.push(twoPanes([context, h('div', { class: 'passage' }, App.q.script(p, p.script))], questions(p.groups)));
    });
    const alertBox = h('div', {});
    put(area, alertBox, pages.map(p => p.node));

    /* ---------- the recording ---------- */
    const player = talk ? (() => {
      const parts = e.listening.parts, x = run.listen;
      const later = i => parts.slice(i + 1).reduce((n, p) => n + READ + partSeconds(p), 0) + CHECK;
      let lineAt = 0, held = false;
      const label = () => { const p = 'Part ' + (x.part + 1); stage.textContent = x.stage === 'check' ? 'Check your answers' : held ? p + ', recording stopped' : x.stage === 'read' ? p + ', read the questions, ' + L.clock(timeLeft()) : p + ', recording playing, once only'; };
      const enter = (name, secs) => { x.stage = name; x.left = secs; setClock(secs); st.save(); };
      const next = () => {
        if (x.part + 1 < parts.length) { x.part++; x.line = 0; enter('read', READ); show(x.part, 'a'); }
        else enter('check', CHECK);
      };
      const speak = () => {
        const p = parts[x.part]; held = false; put(alertBox); lineAt = Date.now();
        App.speech.play({ lines: p.script, speakers: p.speakers, accent: p.accent, from: x.line, rate: RATE }, {
          line: i => { x.line = i; lineAt = Date.now(); },
          done: () => { if (!gone) next(); },
          fail: () => {
            if (gone) return;
            held = true;
            put(alertBox, h('div', { class: 'panebody', role: 'alert' }, h('div', { class: 'card' }, h('h2', {}, 'The recording stopped'), h('p', { class: 'sub' }, 'This browser is not speaking. The clock waits here. Try again, or read the transcript instead. The result will then be marked as read, not heard.'),
              ui.btns(ui.btn('Try again', () => { App.speech.unlock(); speak(); }), ui.btn('Read the transcript instead', () => { run.silent = true; run.listen = null; run.left = Math.min(run.left, SILENT); reopen(true); }, 'plain')))));
            window.scrollTo(0, 0);
          }
        });
      };
      return {
        start() { show(x.part, 'a'); if (x.stage === 'play') speak(); else setClock(x.left); },
        tick() {
          if (x.stage === 'play') {
            const p = parts[x.part], rest = partSeconds(p, x.line + 1), now = L.speakSeconds(p.script[x.line].t) / RATE;
            // speech speed differs between devices, so the clock counts each line down and waits for the next one
            if (!held) run.left = Math.min(run.left || Infinity, rest + Math.max(0, now - (Date.now() - lineAt) / 1000) + later(x.part));
          } else {
            x.left = timeLeft();
            run.left = x.stage === 'read' ? x.left + partSeconds(parts[x.part]) + later(x.part) : x.left;
            if (x.stage === 'read' && x.left <= 0) { x.stage = 'play'; x.line = 0; st.save(); speak(); }
          }
          label();
        }
      };
    })() : null;

    if (talk) player.start(); else { setClock(run.left); show(0, 'a'); stage.textContent = run.silent && kind === 'listening' ? 'From the transcript' : count + (kind === 'writing' ? ' tasks' : kind === 'reading' ? ' passages' : ' parts'); }
    window.addEventListener('resize', measure); window.addEventListener('pagehide', hide);
    tick(); measure(); st.save();
    id = setInterval(tick, 500);
  }
})();

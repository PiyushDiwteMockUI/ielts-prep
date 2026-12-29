'use strict';
/* Exam list, start screen and results. */
(() => {
  const ui = App.ui, { h, put } = ui, L = Logic, st = App.store, f = L.fmtBand;
  const bandText = b => L.isBand(b) ? f(b) : '–';
  const SECTION = { listening: 'Listening', reading: 'Reading', writing: 'Writing', speaking: 'Speaking practice' };
  App.sectionName = SECTION;
  App.runNote = run => SECTION[run.section] + (run.section === 'speaking' ? ', not timed' : run.ready ? ', ready to begin' : ', about ' + L.clock(run.left) + ' left');

  App.views.exams = async (host, inner) => {
    if (inner.start) { await intro(host, inner.start); return; }
    if (inner.resume && st.state.run) { await App.runner(host, inner.begin); return; }
    if (inner.result) { await result(host, inner.result); return; }
    if (inner.rate) { await App.rateSpeaking(host, inner.rate); return; }
    if (inner.speaking) { await speakingPage(host, inner.speaking); return; }
    put(host, ui.title('Exams'), h('p', { class: 'sub' }, 'Loading exams'));
    const list = await App.data.available(), run = st.state.run, slots = [];
    for (let i = 1; i <= CONFIG.examSlots; i++) {
      const id = 'exam-' + String(i).padStart(2, '0'), ready = (list || []).some(e => e.id === id), tries = st.attemptsFor(id);
      if (run && run.exam === id) slots.push(ui.go('Exam ' + i, 'In progress: ' + App.runNote(run), () => App.go('exams', { resume: true }), { pill: 'Resume', on: true, lead: ui.dot(false) }));
      else if (tries.length) {
        const a = tries[tries.length - 1], b = st.bands(a), w = a.writing || {};
        slots.push(ui.go('Exam ' + i, 'Listening ' + bandText(b.listening) + ', Reading ' + bandText(b.reading) + ', Writing ' + (L.isBand(b.writing) ? f(b.writing) : w.t1 || w.t2 ? 'waiting for marking' : 'not written') + (tries.length > 1 ? '. ' + tries.length + ' attempts' : ''), () => App.go('exams', { result: a.id }), { pill: 'Estimated ' + bandText(b.overall), on: true, lead: ui.dot(true) }));
      } else slots.push(ui.go('Exam ' + i, ready ? 'Listening, Reading, Writing and Speaking practice' : '', () => App.go('exams', { start: id }), { pill: ready ? 'Ready' : 'Coming', on: ready, disabled: !ready, lead: ui.dot(false) }));
    }
    put(host, ui.title('Exams', 'Twenty full Academic exams in the real order and timing. Every score is saved, and every band is estimated.'),
      list ? null : ui.empty('The list of exams could not be loaded. Check the connection and open this page again. Your saved results are below.'),
      ui.sec('All exams', h('div', { class: 'stack snug' }, ui.group(slots), st.state.submissions.length ? App.writing.checkButton() : null)), App.formatInfo());
  };

  async function intro(host, id) {
    put(host, h('p', { class: 'sub' }, 'Loading exam'));
    const e = await App.data.exam(id), back = ui.back('All exams', () => App.go('exams'));
    if (!e) { put(host, back, ui.title(App.examName(id)), ui.empty('This exam could not be loaded. It may not be ready yet. Try another one.')); return; }
    const begin = silent => {
      const go = () => {
        st.state.run = { exam: id, section: 'listening', ready: true, left: 0, answers: { listening: {}, reading: {} }, texts: { t1: '', t2: '' }, silent, listen: null, subs: null, date: new Date().toISOString() };
        st.save(); App.go('exams', { resume: true, begin: true });
      };
      if (st.state.run) ui.ask({ title: 'Replace the exam in progress?', text: App.examName(st.state.run.exam) + ' is not finished. Starting this one deletes its answers.', yes: 'Start this one', danger: true }, go); else go();
    };
    const silentStart = kind => ui.btns(ui.btn('Start with transcripts', () => begin(true), kind));
    put(host, back, ui.title(App.examName(id), 'Allow about 2 hours 30 minutes in a quiet place. The clock cannot be paused inside a section. You can stop between sections and come back later.'),
      h('div', { class: 'two' }, App.formatInfo(), ui.sec('Before you begin', h('div', { class: 'stack snug' },
        h('div', { class: 'card' }, h('ul', { class: 'list' }, ['Use headphones and test the sound below.', 'The test rules come next. The clock starts after them.', 'Answers and explanations stay hidden until the whole exam is finished.', 'A blank answer scores nothing, so always write something.', 'If the page closes by accident, your answers and the time left are kept.'].map(t => h('li', {}, t)))),
        App.speech.ok ? [ui.btns(ui.btn('Continue to test rules', () => begin(false))), ui.details('No sound on this device?', h('p', { class: 'sub' }, 'You can read the transcripts instead of listening. The Listening result will be marked as read, not heard.'), silentStart('plain small'))]
          : [ui.empty('This browser has no speech, so the recordings cannot play. Use Chrome, Safari or Edge, or read the transcripts instead. A Listening result from transcripts is marked as such.'), silentStart()]))),
      App.soundCheck());
  }

  async function result(host, attId) {
    put(host, h('p', { class: 'sub' }, 'Loading result'));
    const a = st.state.attempts.find(x => x.id === attId), back = ui.back('All exams', () => App.go('exams'));
    if (!a) { put(host, back, ui.title('Result'), ui.empty('This result is no longer saved.')); return; }
    const e = await App.data.exam(a.exam), tries = st.attemptsFor(a.exam), w = a.writing || {}, day = x => App.niceDate(L.isoDay(new Date(x.date)));
    if (!host.isConnected) return;
    const top = h('div', { class: 'stack' });
    const drawTop = () => {
      const b = st.bands(a), have = L.SKILLS.filter(k => L.isBand(b[k])), none = L.SKILLS.filter(k => !L.isBand(b[k])), word = k => k === 'speaking' ? 'Speaking' : SECTION[k];
      const say = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0];
      const row = (name, raw, band, ...notes) => h('tr', {}, h('th', { scope: 'row' }, name, notes.filter(Boolean).map(n => h('span', { class: 'sub' }, n))), h('td', { class: 'num' }, raw), h('td', { class: 'num band' }, band));
      const marked = k => row(SECTION[k], a[k].raw + ' of ' + (a[k].total || 40), bandText(b[k]), a[k].ownTable ? 'Band table adjusted to the difficulty of this exam' : 'Standard band table', a[k].silent ? 'Answered from the transcript, so treat this band as practice' : '');
      put(top, ui.sec('Scores', h('div', { class: 'stack snug' }, h('div', { class: 'card' }, h('div', { class: 'scroll' }, h('table', { class: 'report' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Section'), h('th', { scope: 'col' }, 'Raw score'), h('th', { scope: 'col' }, 'Estimated band'))),
        h('tbody', {}, marked('listening'), marked('reading'),
          row('Writing', '–', bandText(b.writing), L.isBand(b.writing) ? 'Task 2 counts double' : !(w.t1 || w.t2) ? 'Nothing written' : !(w.t1 && w.t2) ? 'Needs both tasks for a band' : 'Waiting for marking'),
          row('Speaking', '–', bandText(b.speaking), L.isBand(b.speaking) ? 'Self-assessed' : 'Not rated yet')),
        h('tfoot', {}, h('tr', {}, h('th', { scope: 'row', colspan: '2' }, 'Overall estimated band'), h('td', { class: 'num band' }, bandText(b.overall)))))),
        h('p', { class: 'sub' }, none.length ? 'The average of ' + say(have.map(word)) + '. Still missing: ' + say(none.map(word)) + '.' : 'The average of all four skills, rounded the IELTS way. Speaking is self-assessed.')),
        ui.btns(ui.btn(a.speaking ? 'Change your speaking rating' : 'Rate your speaking', () => App.go('exams', { rate: a.id }), 'plain small')))));
    };
    drawTop(); document.addEventListener('ielts-marked', drawTop); App.onLeave(() => document.removeEventListener('ielts-marked', drawTop));
    const parts = [back, ui.title(App.examName(a.exam) + ' score report', 'IELTS Academic practice. Taken ' + day(a) + ' ' + new Date(a.date).getFullYear() + ', attempt ' + (tries.indexOf(a) + 1) + ' of ' + tries.length + '.'), top];
    if (tries.length > 1) parts.push(ui.sec('Attempts', ui.group(tries.map((t, i) => ui.go('Attempt ' + (i + 1) + (t.id === a.id ? ', shown here' : ''), day(t), () => App.go('exams', { result: t.id }), { pill: 'Estimated ' + bandText(st.bands(t).overall), on: t.id === a.id })))));
    if (e) parts.push(ui.sec('Practise this exam again', ui.btns(ui.btn('Retake this exam', () => App.go('exams', { start: a.exam })), ui.btn('Speaking practice', () => App.go('exams', { speaking: a.exam }), 'plain'))));
    parts.push(ui.sec('Writing', h('div', { class: 'stack' }, [1, 2].map(t => h('div', { class: 'stack snug' }, h('h3', {}, 'Task ' + t), w['t' + t] && st.sub(w['t' + t]) ? App.writing.panel(w['t' + t], e) : [h('p', { class: 'sub' }, 'Not written in this attempt.'), e ? App.writing.model(e.writing['task' + t]) : null])), App.writing.checkButton())));
    const notesOf = k => (a.notes || {})[k] ? ui.details('Your notes', h('p', { class: 'pre' }, a.notes[k])) : null;
    if (!e) parts.push(ui.empty('The questions could not be loaded just now, so the answer review is not shown. Your scores are safe.'));
    else {
      parts.push(section('Reading', a.reading.answers, e.reading.passages.map((p, i) => ({ name: 'Passage ' + (i + 1) + ': ' + p.title, groups: p.groups, more: ui.details('Show the passage', App.q.passage('', p.paragraphs, ((t) => (id, text) => t(i + id, text))(App.markedText((a.marks || {}).reading)))) })), notesOf('reading')),
        section('Listening', a.listening.answers, e.listening.parts.map(p => ({ name: 'Part ' + p.part, groups: p.groups, more: ui.details('Show the transcript', App.q.script(p, p.script)) })), notesOf('listening')));
    }
    put(host, parts);
  }

  /* every question with his answer, the right one and the reason */
  function section(name, answers, parts, notes) {
    const host = h('div', { class: 'stack' });
    const row = r => h('div', { class: 'q' }, h('p', {}, h('span', { class: 'qn' }, L.itemLabel(r.it)), App.q.text(r.g, r.it)),
      h('div', { class: 'fb ' + (r.ok ? 'ok' : 'no') }, h('span', {}, 'Your answer: ', h('b', { class: r.ok ? 'right' : 'wrong' }, App.q.given(r.g, r.it, r.v))), r.ok ? null : h('span', {}, 'Right answer: ', h('b', {}, App.q.correct(r.g, r.it))), h('span', { class: 'sub' }, r.it.why)));
    const draw = all => put(host, parts.map(p => {
      const rows = p.groups.flatMap(g => g.items.map(it => { const v = (answers || {})[L.itemKey(it)], got = L.markItem(g.type, it, v); return { g, it, v, got, ok: got === L.itemSize(it) }; }));
      const list = rows.filter(r => all || !r.ok);
      return h('div', { class: 'stack snug' }, h('h3', {}, p.name + ', ' + rows.reduce((n, r) => n + r.got, 0) + ' of ' + rows.reduce((n, r) => n + L.itemSize(r.it), 0)), p.more, list.length ? list.map(row) : h('p', { class: 'sub' }, 'Everything right here.'));
    }));
    draw(false);
    return ui.sec(name + ' answers', h('div', { class: 'stack' }, ui.seg('Which answers to show', [['wrong', 'Wrong answers'], ['all', 'All answers']], 'wrong', v => draw(v === 'all')), notes, host), null, 'Every wrong answer is already in your review queue.');
  }

  async function speakingPage(host, id) {
    put(host, h('p', { class: 'sub' }, 'Loading speaking practice'));
    const e = await App.data.exam(id), last = st.attemptsFor(id).slice(-1)[0], leave = () => App.go('exams', last ? { result: last.id } : null), back = ui.back('Back', leave);
    if (!host.isConnected) return;
    if (!e) { put(host, back, ui.title('Speaking practice'), ui.empty('This exam could not be loaded.')); return; }
    put(host, back, ui.title(App.examName(id) + ', Speaking practice', 'Not scored and not timed, except the Part 2 timers.'), App.speaking(e, leave, 'Finish practice'));
  }
})();

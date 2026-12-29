'use strict';
/* Writing submissions: saved here, marked elsewhere, results collected later. */
(() => {
  const ui = App.ui, { h, put } = ui, L = Logic, st = App.store, f = L.fmtBand;
  const busy = new Set();
  const newId = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return Array.from(a, b => b.toString(36).padStart(2, '0')).join(''); };
  const criteria = task => L.CRITERIA.map(([k, n]) => [k, k === 'ta' && task === 2 ? 'Task Response' : n]);
  const DAY = 'Results usually arrive within a day', LATER = 'It will send when you are back online';
  async function call(url, opts, read) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
    try { const r = await fetch(url, { ...opts, signal: c.signal }); return read ? await read(r) : null; } finally { clearTimeout(t); }
  }
  /* the form's reply cannot be read from another site, so a request that goes through counts as sent */
  const send = x => {
    const { id, exam, task, words, target, date, prompt, chart, text } = x;
    return call(CONFIG.markForm.url, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ [CONFIG.markForm.field]: JSON.stringify({ id, exam, task, words, target, date, prompt, chart: chart || undefined, text }) }) });
  };
  /* the marked result, or null while there is none (no file yet, offline, or a file that is not complete) */
  const fetchResult = id => call('marking/results/' + encodeURIComponent(id) + '.json', { cache: 'no-store' }, r => r.ok ? r.json() : null).then(r => r && r.status === 'done' ? L.cleanResult(r) : null).catch(() => null);
  const changed = () => document.dispatchEvent(new Event('ielts-marked'));

  const W = App.writing = {
    /* saves one task and returns its id, or null when nothing was written */
    add(exam, task, t, text) {
      if (!L.countWords(text)) return null;
      const sub = { id: newId(), exam, task, prompt: t.prompt, chart: t.chart || null, text, words: L.countWords(text), target: st.state.profile.target, date: new Date().toISOString(), sent: false, result: null };
      st.state.submissions.push(sub); st.save(); return sub.id;
    },
    waiting: () => st.state.submissions.filter(x => !x.result).length,
    /* sends what is unsent and looks for results. Returns how many new results arrived. */
    async sync() {
      let got = 0;
      await Promise.all(st.state.submissions.filter(x => !x.result && !busy.has(x.id)).map(async x => {
        busy.add(x.id);
        try {
          if (!x.sent) { await send(x); const cur = st.sub(x.id); if (cur) { cur.sent = true; st.save(); } return; }
          const res = await fetchResult(x.id), cur = st.sub(x.id);
          if (res && cur && !cur.result) { cur.result = res; got++; const b = st.newBadges(); st.save(); ui.toast(['Writing marked: ' + App.examName(cur.exam) + ' Task ' + cur.task, ...b].join('. ')); }
        } catch (e) { /* not sent: tried again next time */ } finally { busy.delete(x.id); }
      }));
      changed();
      return got;
    },
    status(x) {
      if (!x) return 'Not written';
      if (x.result) return 'Marked, estimated band ' + f(x.result.bands.overall);
      return x.sent ? 'Sent for marking. ' + DAY : 'Not sent yet. ' + LATER;
    },
    checkButton() {
      const note = h('span', { class: 'sub', role: 'status' });
      const b = ui.btn('Check for marking', async () => {
        b.disabled = true; note.textContent = 'Checking'; const n = await W.sync(); b.disabled = false;
        const open = st.state.submissions.filter(x => !x.result);
        note.textContent = n > 0 ? 'New marking arrived.' : open.some(x => !x.sent) ? 'Not sent yet. ' + LATER + '.' : open.length ? 'Nothing new yet. ' + DAY + '.' : 'Everything is marked.';
      }, 'plain small');
      return ui.btns(b, note);
    },
    forMarking(x) {
      const c = criteria(x.task).map(v => v[1]).join(', ');
      return ['Please mark this IELTS Academic Writing Task ' + x.task + ' answer as a strict, experienced examiner.', 'Give a band from 0 to 9 (half bands allowed) for each criterion: ' + c + ', and an overall band for the task.',
        'Then give: a short summary, line-level comments that each quote the exact words from the essay, and an improved version about half a band to one band higher that keeps the ideas.', 'The learner is aiming for band ' + f(x.target) + '. The answer has ' + x.words + ' words (minimum ' + (x.task === 1 ? 150 : 250) + ').', '', 'QUESTION', x.prompt + (x.chart ? '\n\n' + L.chartText(x.chart) : ''), '', 'ANSWER', x.text].join('\n');
    },
    /* everything about one submitted task; redraws itself when marking arrives */
    panel(id, exam) {
      const host = h('div', { class: 'stack' });
      let shown = !!(st.sub(id) && st.sub(id).result);
      const draw = () => { const x = st.sub(id); if (x) put(host, body(x, exam, () => { shown = true; draw(); })); };
      const again = () => { const x = st.sub(id); if (x && x.result && !shown) { shown = true; draw(); } else if (x && !x.result) { const p = host.querySelector('.state'); if (p) p.textContent = stateLine(x); } };
      draw();
      document.addEventListener('ielts-marked', again); App.onLeave(() => document.removeEventListener('ielts-marked', again));
      return host;
    },
    model(t) { return t ? ui.details('Band 7 model answer', h('p', { class: 'pre' }, t.model), h('h3', {}, 'Why it scores well'), h('ul', { class: 'list' }, (t.modelNotes || []).map(n => h('li', {}, n)))) : null; }
  };

  function stateLine(x) { const min = x.task === 1 ? 150 : 250; return W.status(x) + '. ' + x.words + ' words' + (x.words < min ? ', under the ' + min + ' minimum' : '') + '.'; }
  function body(x, exam, redraw) {
    const t = exam && exam.writing['task' + x.task], r = x.result;
    const out = [h('p', { class: 'sub state' }, stateLine(x))];
    if (r) {
      out.push(h('div', { class: 'card' }, h('div', { class: 'crit' }, criteria(x.task).map(([k, n]) => h('div', {}, h('b', { class: 'num' }, r.bands[k] === null ? '–' : f(r.bands[k])), h('span', {}, n)))), h('p', {}, h('b', {}, 'Estimated band for this task: ' + f(r.bands.overall))), r.summary ? h('p', { class: 'pre' }, r.summary) : null));
      const parts = L.highlight(x.text, r.comments);
      out.push(h('div', { class: r.comments.length ? 'two' : '' },
        h('div', { class: 'card' }, h('h3', {}, 'Your answer'), h('div', { class: 'pre', style: { 'line-height': 1.6 } }, parts.map(p => p.note === undefined ? p.text : h('mark', {}, p.text, h('sup', {}, ' ' + (p.note + 1)))))),
        r.comments.length ? h('div', { class: 'card' }, h('h3', {}, 'Comments'), r.comments.map((c, i) => h('div', { class: 'fb' }, h('span', { class: 'sub' }, h('span', { class: 'cnum' }, i + 1), c.quote ? '  “' + c.quote + '”' : ''), h('span', { class: 'pre' }, c.comment)))) : null));
      if (r.improved) out.push(ui.details('Improved version of your answer', h('p', { class: 'pre' }, r.improved)));
    } else {
      const copied = h('div', { class: 'stack' });
      out.push(ui.details('Your answer', h('p', { class: 'pre' }, x.text)), ui.btns(ui.btn('Copy for marking', () => ui.copy(W.forMarking(x), copied), 'plain small')), copied);
    }
    out.push(W.model(t));
    if (!r || r.manual) out.push(manual(x, redraw));
    return out;
  }
  function manual(x, redraw) {
    const list = Array.from({ length: 19 }, (_, i) => i / 2), sel = {};
    const err = h('p', { class: 'foot warn', role: 'status' }), sum = h('textarea', { rows: 3, 'aria-label': 'Summary, optional' });
    if (x.result) sum.value = x.result.summary;
    return ui.details(x.result ? 'Change the bands' : 'Enter bands by hand', h('p', { class: 'sub' }, 'If someone marked this for you, add the four bands here.'),
      h('div', { class: 'form' }, criteria(x.task).map(([k, n]) => { sel[k] = h('select', {}, h('option', { value: '' }, 'Choose'), list.map(b => h('option', { value: String(b) }, f(b)))); if (x.result && x.result.bands[k] !== null) sel[k].value = String(x.result.bands[k]); return h('label', {}, n, sel[k]); })),
      h('label', { class: 'sub' }, 'Summary, optional', sum), err,
      ui.btns(ui.btn('Save bands', () => {
        if (Object.values(sel).some(s => s.value === '')) { err.textContent = 'Choose all four bands first.'; return; }
        const bands = {}; Object.keys(sel).forEach(k => { bands[k] = Number(sel[k].value); });
        const cur = st.sub(x.id); cur.result = { ...L.cleanResult({ bands, summary: sum.value }), manual: true };
        const b = st.newBadges(); st.save(); ui.toast(['Bands saved', ...b].join('. ')); redraw(); changed();
      }, 'small')));
  }
})();

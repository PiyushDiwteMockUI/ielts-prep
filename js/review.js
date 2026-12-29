'use strict';
/* Spaced review of every wrong answer. Cards hold a reference; the question is read from the content files. */
(() => {
  const ui = App.ui, { h, put } = ui, L = Logic, st = App.store;

  /* reference -> {where, context, group, item} or {drill}; null when the content is not available */
  async function resolve(card) {
    const [kind, a, b, c] = card.ref.split('|');
    if (kind === 'drill') { const d = (await App.data.drills() || []).find(x => x.id === a); return d ? { drill: d, where: 'Drill, ' + L.CAT_NAMES[d.cat] } : null; }
    if (kind === 'lesson') {
      const l = (await App.data.lessons() || []).find(x => x.id === a), bl = l && l.blocks[Number(b)], hit = bl && L.findItem(bl.groups, c);
      if (!hit) return null;
      const lines = String(bl.script || '').split(/\n+/).filter(Boolean).map(t => ({ s: 'x', t }));
      return { ...hit, where: 'Lesson, ' + l.title, context: h('div', { class: 'stack' }, bl.passage ? h('div', { class: 'passage' }, App.ui.paras(bl.passage)) : null, bl.script ? h('div', { class: 'stack' }, App.speech.button('Play recording', () => ({ lines, speakers: [{ id: 'x' }], accent: bl.accent || 'en-GB' })), h('div', { class: 'passage' }, App.ui.paras(bl.script))) : null) };
    }
    if (kind !== 'exam') return null;
    const e = await App.data.exam(a); if (!e) return null;
    const reading = b === 'reading';
    for (const part of reading ? e.reading.passages : e.listening.parts) {
      const hit = L.findItem(part.groups, c); if (!hit) continue;
      if (reading) { const x = L.readingContext(part, hit.group, hit.item); return { ...hit, where: App.examName(a) + ', Reading, ' + part.title, context: x.whole ? h('div', { class: 'script box', tabindex: '0' }, App.q.passage('', x.paragraphs)) : App.q.passage('', x.paragraphs) }; }
      const x = L.listeningContext(part.script, hit.group, hit.item);
      return { ...hit, where: App.examName(a) + ', Listening part ' + part.part, context: h('div', { class: 'stack snug' }, App.speech.button('Hear this part again', () => ({ lines: x.lines, speakers: part.speakers, accent: part.accent })), h('div', { class: 'passage' }, App.q.script(part, x.lines, x.whole))) };
    }
    return null;
  }

  App.review = async host => {
    const cards = st.due(), all = cards.length; let n = 0, right = 0, seen = 0;
    const back = () => ui.back('Home', () => App.go('home'));
    if (!all) { put(host, back(), ui.title('Review'), ui.empty('Nothing is due today. Wrong answers from exams, lessons and drills come back here after 1, 3, 7, 14 and 30 days.')); return; }
    const head = h('div', { class: 'stack snug' }), stage = h('div', { class: 'stack' });
    put(host, back(), ui.title('Review', 'Answer each one again. A right answer moves it further away, a wrong one brings it back tomorrow.'), h('div', { class: 'stack' }, head, stage));
    const next = async () => {
      App.speech.stop();
      let card, q = null;
      while (n < all && !q) { card = cards[n++]; q = await resolve(card); }
      if (!host.isConnected) return;
      put(head, q ? h('div', {}, h('h2', {}, 'Card ' + n + ' of ' + all), h('p', { class: 'sub' }, q.where)) : null, ui.meter((q ? n - 1 : all) / all, 'Card ' + n + ' of ' + all));
      if (!q) { put(stage, seen ? h('div', { class: 'card' }, h('h2', {}, right + ' of ' + seen + ' right'), h('p', { class: 'sub' }, 'The next cards come back when they are due.'), ui.btns(ui.btn('Back to Home', () => App.go('home')))) : ui.empty('These cards could not be loaded. Check the connection and try again. Nothing was lost.')); return; }
      const foot = h('div', {});
      const done = ok => {
        const s = st.state, i = s.review.findIndex(c => c.ref === card.ref), after = L.reviewCard(card, ok, st.today());
        if (i >= 0) { if (after) s.review[i] = after; else { s.review.splice(i, 1); s.learned++; } }
        if (q.group) st.record(card.skill + '|' + q.group.type, ok); else st.record('drill|' + q.drill.cat, ok);
        seen++; if (ok) right++;
        App.mission.did('reviewed'); st.award(ok ? 5 : 2, 'review');
        const b = ui.btn(n < all ? 'Next card' : 'Finish', next);
        put(foot, h('p', { class: 'foot' }, after ? 'Back on ' + App.niceDate(after.due) + '.' : 'Learned. This one is out of the queue.'), ui.btns(b)); b.focus({ preventScroll: true });
      };
      put(stage, q.context || null,
        q.drill ? App.drill(q.drill, done).node : App.q.group({ ...q.group, title: q.group.title, items: [q.item] }, { mode: 'practice', onChecked: (g, it, got) => done(got === L.itemSize(it)) }), foot);
      window.scrollTo(0, 0);
    };
    await next();
  };
})();

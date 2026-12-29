'use strict';
/* Lessons. */
(() => {
  const ui = App.ui, { h, put } = ui, L = Logic, st = App.store;
  const SKILLS = [['exam', 'The exam'], ['listening', 'Listening'], ['reading', 'Reading'], ['writing', 'Writing'], ['speaking', 'Speaking']];

  App.views.learn = async (host, inner) => {
    put(host, ui.title('Learn'), h('p', { class: 'sub' }, 'Loading lessons'));
    const lessons = await App.data.lessons();
    if (!lessons) { put(host, ui.title('Learn'), ui.empty('The lessons could not be loaded. They may still be on their way, or the connection dropped. Open this page again in a moment.')); return; }
    const one = inner.lesson && lessons.find(l => l.id === inner.lesson);
    if (one) { lesson(host, one, lessons); return; }
    const done = st.state.lessons, n = lessons.filter(l => done[l.id]).length;
    put(host, ui.title('Learn', 'One strategy at a time, with a worked example, tips and practice.'),
      h('div', { class: 'card tight' }, h('b', {}, n + ' of ' + lessons.length + ' lessons done'), ui.meter(n / (lessons.length || 1))),
      SKILLS.map(([k, name]) => { const mine = lessons.filter(l => l.skill === k); return mine.length ? ui.sec(name, ui.group(mine.map(l => ui.go(l.title, l.summary, () => App.go('learn', { lesson: l.id }), { lead: ui.dot(!!done[l.id]), pill: l.minutes + ' min' })))) : null; }));
  };

  function lesson(host, l, all) {
    let right = 0, total = 0, answered = 0;
    const score = h('p', { class: 'sub', role: 'status' });
    const show = () => { score.textContent = total ? 'Practice: ' + right + ' right out of ' + answered + ' answered, ' + total + ' in this lesson.' : ''; };
    const block = (b, bi) => {
      if (b.type === 'p') return ui.paras(b.text).map(p => { p.style.setProperty('max-width', '68ch'); p.style.setProperty('line-height', '1.5'); return p; });
      if (b.type === 'h') return h('h2', {}, b.text);
      if (b.type === 'tips') return h('div', { class: 'card' }, h('h3', {}, b.title || 'Tips'), h('ul', { class: 'list' }, (b.items || []).map(t => h('li', {}, t))));
      if (b.type === 'example') return h('div', { class: 'card' }, h('h3', {}, b.title || 'Worked example'), b.passage ? h('div', { class: 'cue' }, ui.paras(b.passage)) : null, h('ol', { class: 'list' }, (b.steps || []).map(t => h('li', {}, t))));
      if (b.type === 'infographic') return App.charts.info(b);
      if (b.type !== 'practice') return null;
      const size = b.groups.reduce((a, g) => a + g.items.reduce((x, it) => x + L.itemSize(it), 0), 0); total += size;
      const lines = String(b.script || '').split(/\n+/).filter(Boolean).map(t => ({ s: 'x', t }));
      return h('section', { class: 'qs' }, h('h2', {}, 'Practice'),
        b.passage ? h('div', { class: 'passage' }, ui.paras(b.passage)) : null,
        b.script ? h('div', { class: 'stack', style: { gap: '10px' } }, App.speech.button('Play recording', () => ({ lines, speakers: [{ id: 'x', gender: '' }], accent: b.accent || 'en-GB' })), h('p', { class: 'foot' }, 'You can replay this one. In an exam you hear it once.'), ui.details('Show the transcript', ui.paras(b.script))) : null,
        b.groups.map(g => App.q.group(g, { mode: 'practice', onChecked: (gr, it, got) => {
          const sz = L.itemSize(it), ref = 'lesson|' + l.id + '|' + bi + '|' + L.itemKey(it), key = l.skill + '|' + gr.type;
          right += got; answered += sz; st.record(key, true, got); st.record(key, false, sz - got);
          if (got < sz) st.addReview(ref, l.skill);
          st.save(); show();
        } })));
    };
    const body = (l.blocks || []).map(block);
    const was = !!st.state.lessons[l.id];
    const finish = () => {
      const first = !st.state.lessons[l.id];
      st.state.lessons[l.id] = { date: st.today(), right, total: answered };
      App.mission.did('lesson'); st.award(first ? 30 : 10, 'lesson finished');
      const next = all.filter(x => x.skill === l.skill && !st.state.lessons[x.id])[0];
      put(end, h('div', { class: 'card' }, h('h2', {}, 'Lesson finished'), answered ? h('p', { class: 'sub' }, right + ' of ' + answered + ' practice answers right. Wrong ones are in your review queue.') : null,
        ui.btns(next ? ui.btn('Next: ' + next.title, () => App.go('learn', { lesson: next.id })) : null, ui.btn('All lessons', () => App.go('learn'), 'plain'))));
    };
    const end = h('div', { class: 'stack' }, score, ui.btns(ui.btn('Finish lesson', finish)));
    show();
    put(host, ui.back('All lessons', () => App.go('learn')), ui.title(l.title, l.summary), h('p', { class: 'sub' }, l.minutes + ' minutes' + (was ? ', done before' : '')), h('div', { class: 'stack', style: { 'max-width': '760px' } }, body, end));
  }
})();

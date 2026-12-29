'use strict';
/* Drill sets of ten. */
(() => {
  const ui = App.ui, { h, put } = ui, L = Logic, st = App.store;
  const ABOUT = { vocab: 'Academic words and what they mean', collocation: 'Words that go together', paraphrase: 'The same idea in other words', grammar: 'Accuracy for Writing and Speaking', spelling: 'Hear a word and type it' };
  const LEVELS = ['', 'around band 5.5', 'around band 6.5', 'around band 7.5'];
  const SECONDS = 20;
  const levelOf = cat => st.state.drills.levels[cat] || L.startLevel(st.currentBand());

  /* one drill question. done(right) runs once. Also used by the review screen. */
  App.drill = (d, done) => {
    const fb = h('div', {}); let over = false;
    const finish = (right, lateText) => {
      if (over) return; over = true;
      const ans = d.cat === 'spelling' ? d.answer : d.options[d.answer];
      put(fb, h('div', { class: 'fb ' + (right ? 'ok' : 'no'), role: 'status' }, h('b', { class: right ? 'right' : 'wrong' }, right ? 'Right' : lateText || 'Not right'), right && d.cat !== 'spelling' ? null : h('span', {}, 'Answer: ' + ans), h('span', { class: 'sub' }, d.why || d.hint || '')));
      done(right);
    };
    if (d.cat === 'spelling') {
      const inp = h('input', { type: 'text', class: 'gap', 'aria-label': 'Type the word', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
      const check = () => { if (over || !inp.value.trim()) return; inp.disabled = true; b.disabled = true; finish(inp.value.trim().toLowerCase().replace(/’/g, "'") === String(d.answer).toLowerCase()); };
      const b = ui.btn('Check', check, 'small');
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); check(); } });
      return { node: h('div', { class: 'card' }, h('h2', {}, 'Spell the word'), h('p', {}, 'Meaning: ' + d.hint), App.speech.button('Hear the word', () => ({ lines: [{ s: 'x', t: d.say }], speakers: [{ id: 'x', gender: '' }], accent: 'en-GB', rate: .85 })), h('div', { class: 'btns' }, inp, b), fb), late: () => { inp.disabled = true; b.disabled = true; finish(false, 'Time is up'); } };
    }
    const btns = [];
    const lock = i => btns.forEach(([b, k]) => { b.disabled = true; if (k === d.answer) b.classList.add('right'); else if (k === i) b.classList.add('wrong'); });
    const host = h('div', { class: 'group' }, L.shuffle(d.options.map((t, i) => [t, i])).map(([t, i]) => { const b = h('button', { type: 'button', class: 'go opt', onclick: () => { if (over) return; lock(i); finish(i === d.answer); } }, h('span', { class: 'txt' }, t)); btns.push([b, i]); return b; }));
    return { node: h('div', { class: 'stack', style: { gap: '12px' } }, h('h2', { class: 'pre' }, d.q), host, fb), late: () => { lock(-1); finish(false, 'Time is up'); } };
  };

  App.views.practise = async (host, inner) => {
    put(host, ui.title('Practise'), h('p', { class: 'sub' }, 'Loading drills'));
    const drills = await App.data.drills();
    if (!drills) { put(host, ui.title('Practise'), ui.empty('The drills could not be loaded. They may still be on their way, or the connection dropped. Open this page again in a moment.')); return; }
    if (inner.cat && drills.some(d => d.cat === inner.cat)) { set(host, drills, inner.cat); return; }
    const box = h('input', { type: 'checkbox', checked: st.state.drills.timer, onchange: () => { st.state.drills.timer = box.checked; st.save(); } });
    put(host, ui.title('Practise', 'Sets of 10. The level moves up when you score 8 or more, and down at 4 or fewer.'),
      ui.group(Object.keys(L.CAT_NAMES).map(c => { const mine = drills.filter(d => d.cat === c), seen = mine.filter(d => st.state.drills.seen[d.id] !== undefined).length; return ui.go(L.CAT_NAMES[c], ABOUT[c] + '. ' + seen + ' of ' + mine.length + ' seen', () => App.go('practise', { cat: c }), { pill: 'Level ' + levelOf(c), disabled: !mine.length }); })),
      h('div', { class: 'group checks' }, h('label', {}, box, h('span', {}, 'Timer, ' + SECONDS + ' seconds a question'))),
      h('p', { class: 'foot' }, st.state.drills.answered + ' drill answers so far. Wrong answers come back in your review queue.'));
  };

  function set(host, drills, cat) {
    const level = levelOf(cat), items = L.pickSet(drills, cat, level, st.state.drills.seen, 10);
    let n = 0, right = 0, streak = 0, best = 0, xp = 0, tick = 0;
    const stopTimer = () => { clearInterval(tick); tick = 0; };
    App.onLeave(stopTimer);
    const head = h('div', { class: 'stack', style: { gap: '8px' } }), stage = h('div', { class: 'stack' });
    const drawHead = () => put(head, h('div', { class: 'btns', style: { 'justify-content': 'space-between' } }, h('span', { class: 'sub num' }, 'Question ' + Math.min(n + 1, items.length) + ' of ' + items.length), h('span', { class: 'sub num' }, streak > 1 ? streak + ' in a row' : ''), h('span', { class: 'sub num' }, xp + ' XP')), ui.meter(n / items.length, n + ' of ' + items.length + ' answered'));
    const show = () => {
      if (n >= items.length) { end(); return; }
      const d = items[n], bar = h('div', {}), next = h('div', {});
      const q = App.drill(d, ok => {
        stopTimer(); const s = st.state;
        s.drills.seen[d.id] = ok ? 1 : 0; s.drills.answered++; st.record('drill|' + cat, ok);
        if (ok) { right++; streak++; best = Math.max(best, streak); xp += streak >= 3 ? 7 : 5; } else { streak = 0; st.addReview('drill|' + d.id, 'drill'); }
        st.save(); n++; drawHead();
        const b = ui.btn(n < items.length ? 'Next' : 'See result', show); put(next, ui.btns(b)); b.focus({ preventScroll: true });
      });
      drawHead(); put(stage, bar, q.node, next);
      if (st.state.drills.timer) {
        const until = Date.now() + SECONDS * 1000, draw = () => { const left = Math.max(0, until - Date.now()); put(bar, ui.meter(left / (SECONDS * 1000), Math.ceil(left / 1000) + ' seconds left', 'timer')); if (!left) { stopTimer(); q.late(); } };
        draw(); tick = setInterval(draw, 250);
      }
    };
    const end = () => {
      App.speech.stop();
      const to = L.nextLevel(level, right, items.length); st.state.drills.levels[cat] = to;
      App.mission.did('drill'); st.award(Math.max(5, xp), 'drill set finished');
      drawHead();
      put(stage, h('div', { class: 'card' }, h('h2', {}, right + ' of ' + items.length + ' right'), h('p', { class: 'sub' }, 'Longest run: ' + best + '. ' + (to > level ? 'Moving up to level ' + to + ', ' + LEVELS[to] + '.' : to < level ? 'Moving to level ' + to + ' to build it up again.' : 'Staying at level ' + to + ', ' + LEVELS[to] + '.')), right < items.length ? h('p', { class: 'sub' }, (items.length - right) + ' added to your review queue for tomorrow.') : null,
        ui.btns(ui.btn('Another set', () => App.go('practise', { cat })), ui.btn('All drills', () => App.go('practise'), 'plain'))));
    };
    put(host, ui.back('All drills', () => App.go('practise')), ui.title(L.CAT_NAMES[cat], 'Level ' + level + ', ' + LEVELS[level]), h('div', { class: 'stack', style: { 'max-width': '640px' } }, head, stage));
    show();
  }
})();

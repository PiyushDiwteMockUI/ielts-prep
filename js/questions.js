'use strict';
/* Draws every question type, for the exam (no feedback) and for practice (instant feedback). */
(() => {
  const { h, put } = App.ui, L = Logic;
  let uid = 0;
  const FIXED = { tfng: ['TRUE', 'FALSE', 'NOT GIVEN'], ynng: ['YES', 'NO', 'NOT GIVEN'] };
  const optText = (g, key) => { const o = (g.options || []).find(x => x.key === key); return o && o.text && o.text !== key ? key + ': ' + o.text : String(key); };
  const letterText = (it, k) => (it.options || []).find(o => o[0] === k) || k;
  const Q = {
    correct(g, it) {
      if (g.type === 'multi') return it.answers.map(a => letterText(it, a)).join('; ');
      if (g.type === 'gap') return it.answers[0] + (it.answers.length > 1 ? ' (also accepted: ' + it.answers.slice(1).join(', ') + ')' : '');
      return g.type === 'mcq' ? letterText(it, it.answer) : g.type === 'match' ? optText(g, it.answer) : it.answer;
    },
    given(g, it, v) {
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return 'No answer';
      if (g.type === 'multi') return v.map(a => letterText(it, a)).join('; ');
      return g.type === 'mcq' ? letterText(it, v) : g.type === 'match' ? optText(g, v) : String(v);
    },
    /* the question in words, for lists of answers */
    text: (g, it) => g.type === 'gap' ? [it.before, '______', it.after].filter(Boolean).join(' ') : it.q || '',
    feedback(g, it, v) {
      const got = L.markItem(g.type, it, v), all = got === L.itemSize(it);
      return h('div', { class: 'fb ' + (all ? 'ok' : 'no'), role: 'status' },
        h('b', { class: all ? 'right' : 'wrong' }, all ? 'Right' : got ? 'Half right' : 'Not right'),
        all && g.type !== 'gap' ? null : h('span', {}, 'Answer: ' + Q.correct(g, it)), h('span', { class: 'sub' }, it.why));
    },
    /* o: {mode:'exam'|'practice', answers, onAnswer(key,value), onChecked(group,item,marks,value), bare} */
    group(g, o) {
      const exam = o.mode === 'exam', name = 'q' + (++uid) + '-', ans = o.answers || {};
      const box = h('div', { class: 'qgroup' });
      if (g.title) box.append(h('h3', {}, g.title));
      box.append(h('p', { class: 'instr' }, g.instructions, g.type === 'gap' && g.wordLimit && !String(g.instructions).toUpperCase().includes(g.wordLimit.toUpperCase()) ? h('strong', {}, 'Write ' + g.wordLimit + ' for each answer.') : null));
      if (g.figure) box.append(App.charts.plan(g.figure) || '');
      if (g.type === 'match' && (!g.figure || g.options.some(x => x.text && x.text !== x.key))) box.append(h('div', { class: 'bank' }, g.options.map(x => h('div', {}, h('b', {}, x.key), x.text && x.text !== x.key ? x.text : ''))));
      const running = g.type === 'gap' && g.layout === 'summary' && g.items.length > 1;
      const para = running ? h('p', { class: 'q running', style: { display: 'block' } }) : null;
      if (para) box.append(para);
      g.items.forEach(it => {
        const key = L.itemKey(it), slot = h('div', { class: 'slot' }), inputs = [];
        let done = false;
        const num = h('span', { class: 'qn' }, L.itemLabel(it));
        const set = v => {
          if (exam) { o.onAnswer(key, v); return; }
          if (done) return;
          if (v === undefined || v === '' || (Array.isArray(v) && v.length < it.answers.length)) return;
          done = true; inputs.forEach(i => { i.disabled = true; });
          put(slot, Q.feedback(g, it, v));
          if (o.onChecked) o.onChecked(g, it, L.markItem(g.type, it, v), v);
        };
        if (g.type === 'gap') {
          const inp = h('input', { type: 'text', class: 'gap', 'aria-label': 'Answer ' + L.itemLabel(it), autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', id: name + key, value: ans[key] || '' });
          inputs.push(inp);
          inp.addEventListener(exam ? 'input' : 'change', () => set(inp.value.trim()));
          inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); set(inp.value.trim()); } });
          if (running) { para.append(it.before ? it.before + ' ' : '', h('span', { class: 'gapchip' }, num, inp), /^[.,;:)?]/.test(it.after || '') ? it.after : ' ' + (it.after || ''), ' '); if (!exam) box.append(slot); }
          else {
            const chk = exam ? null : h('button', { type: 'button', class: 'link', onclick: () => set(inp.value.trim()) }, 'Check'); if (chk) inputs.push(chk);
            box.append(h('div', { class: 'q' }, h('div', { class: 'gapline' }, num, it.before ? it.before + ' ' : '', inp, it.after ? ' ' + it.after : '', chk), slot));
          }
        } else if (g.type === 'match') {
          const sel = h('select', { id: name + key, 'aria-label': 'Answer ' + L.itemLabel(it) }, h('option', { value: '' }, 'Choose'), g.options.map(x => { const t = x.text && x.text !== x.key ? x.key + '  ' + x.text : x.key; return h('option', { value: x.key }, t.length > 60 ? t.slice(0, 58) + '…' : t); }));
          sel.value = ans[key] || ''; inputs.push(sel);
          sel.addEventListener('change', () => set(sel.value));
          box.append(h('div', { class: 'q' }, h('label', { for: name + key }, num, it.q), sel, slot));
        } else {
          const multi = g.type === 'multi', fixed = FIXED[g.type], opts = fixed || it.options;
          const host = h('div', { class: fixed ? 'seg' : 'opts' });
          opts.forEach(t => {
            const v = fixed ? t : t[0], cur = ans[key];
            const i = h('input', { type: multi ? 'checkbox' : 'radio', name: name + key, value: v, checked: multi ? (cur || []).includes(v) : cur === v });
            i.addEventListener('change', () => {
              if (!multi) { set(v); return; }
              const picks = inputs.filter(x => x.checked).map(x => x.value);
              if (picks.length > it.answers.length) { i.checked = false; return; }
              set(picks);
            });
            inputs.push(i); host.append(h('label', {}, i, h('span', {}, t)));
          });
          box.append(h('fieldset', { class: 'q', id: name + key }, h('legend', {}, num, it.q), host, slot));
        }
        if (o.register) o.register(key, inputs);
      });
      if (running && !exam) box.append(h('p', { class: 'foot' }, 'Press Enter or tap outside a gap to check it.'));
      return box;
    },
    script: (part, lines, boxed) => h('div', { class: 'script' + (boxed ? ' box' : ''), tabindex: boxed ? '0' : null }, lines.map(l => { const sp = (part.speakers || []).find(x => x.id === l.s); return App.ui.paras(l.t, sp ? h('b', {}, sp.name + ': ') : null); })),
    passage: (title, paras) => h('article', { class: 'passage' }, title ? h('h2', {}, title) : null, paras.map(p => App.ui.paras(p.text, p.label ? h('b', {}, p.label) : null)))
  };
  App.q = Q;
})();

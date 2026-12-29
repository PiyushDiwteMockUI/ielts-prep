'use strict';
/* Draws every question type, for the exam (no feedback) and for practice (instant feedback). */
(() => {
  const { h, put } = App.ui, L = Logic;
  let uid = 0;
  const FIXED = { tfng: ['TRUE', 'FALSE', 'NOT GIVEN'], ynng: ['YES', 'NO', 'NOT GIVEN'] };
  const optText = (g, key) => { const o = (g.options || []).find(x => x.key === key); return o && o.text && o.text !== key ? key + ': ' + o.text : String(key); };
  const PICK = { tfng: 'On screen, select TRUE, FALSE or NOT GIVEN for each statement.', ynng: 'On screen, select YES, NO or NOT GIVEN for each statement.' };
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
    text: (g, it) => g.type === 'gap' ? L.gapText(g, it) : it.q || '',
    feedback(g, it, v) {
      const got = L.markItem(g.type, it, v), all = got === L.itemSize(it);
      return h('div', { class: 'fb ' + (all ? 'ok' : 'no'), role: 'status' },
        h('b', { class: all ? 'right' : 'wrong' }, g.items.length > 1 && ['table', 'flow'].includes(g.layout) ? L.itemLabel(it) + ': ' : '', all ? 'Right' : got ? 'Half right' : 'Not right'),
        all && g.type !== 'gap' ? null : h('span', {}, 'Answer: ' + Q.correct(g, it)), h('span', { class: 'sub' }, it.why));
    },
    /* o: {mode:'exam'|'practice', answers, onAnswer(key,value), onChecked(group,item,marks,value), register(key,inputs)}
       exam only: mark(id,text) draws text that can be highlighted, flag(key,label) draws a review box, at = prefix for mark ids */
    group(g, o) {
      const exam = o.mode === 'exam', name = 'q' + (++uid) + '-', ans = o.answers || {}, at = (o.at || '') + 'g';
      const T = (id, text) => !text ? '' : o.mark ? o.mark(at + id, String(text)) : text, flag = (k, label, cls) => o.flag ? o.flag(k, label, cls) : null;
      const box = h('div', { class: 'qgroup' }), first = L.itemKey(g.items[0]);
      const nums = g.items.flatMap(it => it.n), last = nums[nums.length - 1];
      if (exam) box.append(h('h3', {}, nums.length > 1 ? 'Questions ' + nums[0] + ' to ' + last : 'Question ' + nums[0]));
      else if (g.title) box.append(h('h3', {}, T(first + 't', g.title)));
      box.append(h('p', { class: 'instr' }, T(first + 'i', g.instructions), PICK[g.type] ? h('span', { class: 'pick' }, PICK[g.type]) : null, g.type === 'gap' && g.wordLimit && !String(g.instructions).toUpperCase().includes(g.wordLimit.toUpperCase()) ? h('strong', {}, 'Write ' + g.wordLimit + ' for each answer.') : null));
      if (exam && g.title) box.append(h('h4', {}, T(first + 't', g.title)));
      if (g.figure) box.append(App.charts.plan(g.figure) || '');
      if (g.type === 'match' && (!g.figure || g.options.some(x => x.text && x.text !== x.key))) box.append(h('div', { class: 'bank' }, g.options.map(x => h('div', {}, h('b', {}, x.key), x.text && x.text !== x.key ? T(first + 'o' + x.key, x.text) : ''))));
      const running = g.type === 'gap' && g.layout === 'summary' && g.items.length > 1;
      const grid = g.type === 'gap' && g.layout === 'table' && g.table, flow = g.type === 'gap' && g.layout === 'flow' && Array.isArray(g.steps);
      const chips = {}, late = running || grid || flow; // late: gaps sit inside a drawing, so feedback and review boxes go below it
      const para = running ? h('p', { class: 'q running', style: { display: 'block' } }) : null;
      if (para) box.append(para);
      /* text with {n} in it -> words and gap boxes; a gap that is not part of this set (a review card shows one) stays a line */
      const drawn = (text, id) => L.splitGaps(text).map((p, i) => typeof p !== 'number' ? T(id + '-' + i, p) : g.items.some(it => L.itemKey(it) === p) ? (chips[p] = h('span', { class: 'gapchip' })) : h('span', { class: 'gapgone' }, '(' + p + ') ______'));
      if (grid) box.append(h('div', { class: 'q qtable', tabindex: '0', role: 'group', 'aria-label': g.title || 'Table to complete' }, h('table', {}, (g.table.headers || []).length ? h('thead', {}, h('tr', {}, g.table.headers.map((c, i) => h('th', { scope: 'col' }, T(first + 'h' + i, c))))) : null, h('tbody', {}, g.table.rows.map((r, y) => h('tr', {}, r.map((c, x) => h('td', {}, drawn(c, first + 'c' + y + '-' + x)))))))));
      if (flow) box.append(h('ol', { class: 'q qflow' }, g.steps.map((t, i) => h('li', {}, drawn(t, first + 's' + i)))));
      const flags = late && o.flag ? h('div', { class: 'flagrow', role: 'group', 'aria-label': 'Flag for review' }) : null;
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
          const inp = h('input', { type: 'text', class: 'gap', 'aria-label': 'Answer ' + L.itemLabel(it), autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', id: name + key, value: ans[key] || '', style: { '--w': L.gapWidth(g.wordLimit) + 'ch' } });
          inputs.push(inp);
          inp.addEventListener(exam ? 'input' : 'change', () => set(inp.value.trim()));
          inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); set(inp.value.trim()); } });
          if (running) para.append(T(key + 'b', it.before), it.before ? ' ' : '', h('span', { class: 'gapchip' }, num, inp), /^[.,;:)?]/.test(it.after || '') ? '' : ' ', T(key + 'a', it.after), ' ');
          else if (chips[key]) chips[key].append(num, inp);
          if (late) { if (exam) { if (flags) flags.append(flag(key, String(key), 'n')); } else box.append(slot); }
          else {
            const chk = exam ? null : h('button', { type: 'button', class: 'link', onclick: () => set(inp.value.trim()) }, 'Check'); if (chk) inputs.push(chk);
            box.append(h('div', { class: 'q' }, h('div', { class: 'gapline' }, num, T(key + 'b', it.before), it.before ? ' ' : '', inp, it.after ? ' ' : '', T(key + 'a', it.after), chk), slot, flag(key, L.itemLabel(it))));
          }
        } else if (g.type === 'match') {
          const sel = h('select', { id: name + key, 'aria-label': 'Answer ' + L.itemLabel(it) }, h('option', { value: '' }, 'Choose'), g.options.map(x => { const t = x.text && x.text !== x.key ? x.key + '  ' + x.text : x.key; return h('option', { value: x.key }, t.length > 60 ? t.slice(0, 58) + '…' : t); }));
          sel.value = ans[key] || ''; inputs.push(sel);
          sel.addEventListener('change', () => set(sel.value));
          box.append(h('div', { class: 'q' }, h('label', { for: name + key }, num, T(key + 'q', it.q)), sel, slot, flag(key, L.itemLabel(it))));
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
          box.append(h('fieldset', { class: 'q', id: name + key }, h('legend', {}, num, T(key + 'q', it.q)), host, slot, flag(key, L.itemLabel(it))));
        }
        if (o.register) o.register(key, inputs);
      });
      if (flags) box.append(flags);
      if (late && !exam) box.append(h('p', { class: 'foot' }, 'Press Enter or tap outside a gap to check it.'));
      return box;
    },
    script: (part, lines, boxed) => h('div', { class: 'script' + (boxed ? ' box' : ''), tabindex: boxed ? '0' : null }, lines.map(l => { const sp = (part.speakers || []).find(x => x.id === l.s); return App.ui.paras(l.t, sp ? h('b', {}, sp.name + ': ') : null); })),
    /* mark(id,text) is optional, as in group */
    passage: (title, paras, mark) => h('article', { class: 'passage' }, title ? h('h2', {}, title) : null, paras.map((p, i) => {
      const lead = p.label ? h('b', {}, p.label) : null;
      return mark ? String(p.text || '').split(/\n\s*\n/).filter(t => t.trim()).map((t, j) => h('p', { class: 'pre' }, j ? null : lead, mark('p' + i + '-' + j, t.trim()))) : App.ui.paras(p.text, lead);
    }))
  };
  App.q = Q;
})();

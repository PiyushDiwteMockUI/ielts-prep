'use strict';
/* Select-to-highlight for exam text. A block is one run of plain text with an id; its highlights are [start, end] ranges.
   Only the block's own text is redrawn, so answer boxes beside it are never touched. */
(() => {
  const { h, put } = App.ui, L = Logic;
  const runs = (text, list) => L.paint(text, list).map(r => r.on ? h('mark', { class: 'hl' }, r.text) : r.text);
  /* read-only copy, for the results screen */
  App.markedText = store => (id, text) => h('span', {}, runs(text, (store || {})[id]));

  App.marks = (store, changed) => {
    const blocks = {};
    const draw = id => put(blocks[id].node, runs(blocks[id].text, store[id]));
    const api = {
      block(id, text) { const node = h('span', { class: 'hlb', 'data-mark': id }); blocks[id] = { node, text }; draw(id); return node; },
      set(id, s, e, on) {
        if (!blocks[id]) return;
        const next = on ? L.addRange(store[id], s, e) : L.cutRange(store[id], s, e);
        if (next.length) store[id] = next; else delete store[id];
        draw(id); changed();
      },
      /* watches selections inside root until the returned function is called */
      watch(root) {
        if (!window.getSelection || !document.createRange) return () => {};
        let picked = [], down = false, timer = 0;
        const act = on => { const list = picked; hide(); window.getSelection().removeAllRanges(); list.forEach(p => api.set(p.id, p.s, p.e, on)); };
        const yes = h('button', { type: 'button', onclick: () => act(true) }, 'Highlight'), no = h('button', { type: 'button', onclick: () => act(false) }, 'Clear');
        const pop = h('div', { class: 'hlpop', role: 'group', 'aria-label': 'Highlight selected text', hidden: true, onpointerdown: e => e.preventDefault(), onmousedown: e => e.preventDefault() }, yes, no);
        document.body.append(pop);
        const hide = () => { pop.hidden = true; picked = []; };
        const place = r => {
          pop.hidden = false;
          const w = pop.offsetWidth, t = pop.offsetHeight, below = r.bottom + 10, floor = window.innerHeight - 90;
          pop.style.setProperty('left', Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px');
          pop.style.setProperty('top', (below + t < floor ? below : Math.max(8, r.top - t - 10)) + 'px');
        };
        const read = () => {
          const sel = window.getSelection();
          if (!sel.rangeCount || sel.isCollapsed) { hide(); return; }
          const range = sel.getRangeAt(0); picked = [];
          Object.keys(blocks).forEach(id => {
            const { node, text } = blocks[id];
            if (!node.isConnected || !node.offsetParent || !range.intersectsNode(node)) return;
            const upTo = (n, o) => { const r = document.createRange(); r.selectNodeContents(node); r.setEnd(n, o); return r.toString().length; };
            const s = node.contains(range.startContainer) ? upTo(range.startContainer, range.startOffset) : 0, e = node.contains(range.endContainer) ? upTo(range.endContainer, range.endOffset) : text.length;
            if (e > s) picked.push({ id, s, e });
          });
          if (!picked.length) { hide(); return; }
          yes.hidden = false; no.hidden = !picked.some(p => (store[p.id] || []).some(r => r[0] < p.e && r[1] > p.s));
          place(range.getBoundingClientRect());
        };
        /* wait for the drag to end, so the box never sits under a moving pointer */
        const later = () => { clearTimeout(timer); timer = setTimeout(() => { if (!down) read(); }, 180); };
        const press = e => { if (!pop.contains(e.target)) { down = true; pop.hidden = true; } }, lift = () => { down = false; later(); };
        const tap = e => {
          const m = e.target.closest && e.target.closest('mark.hl'), b = m && m.closest('.hlb');
          if (!m || !b || !window.getSelection().isCollapsed) return;
          const id = b.getAttribute('data-mark'), pre = document.createRange(); pre.selectNodeContents(b); pre.setEndBefore(m); const s = pre.toString().length;
          clearTimeout(timer); picked = [{ id, s, e: s + m.textContent.length }]; no.hidden = false; yes.hidden = true; place(m.getBoundingClientRect());
        };
        const key = e => { 
          if (pop.hidden) return;
          if (e.key === 'Escape') hide();
          else if (e.key === 'Tab' && !pop.contains(document.activeElement)) { e.preventDefault(); (yes.hidden ? no : yes).focus(); }
        };
        const on = [[document, 'selectionchange', later], [document, 'pointerdown', press], [document, 'pointerup', lift], [document, 'pointercancel', lift], [root, 'click', tap], [document, 'keydown', key], [window, 'scroll', hide]];
        on.forEach(([n, t, f]) => n.addEventListener(t, f, t === 'scroll'));
        return () => { clearTimeout(timer); on.forEach(([n, t, f]) => n.removeEventListener(t, f, t === 'scroll')); pop.remove(); };
      }
    };
    return api;
  };
})();

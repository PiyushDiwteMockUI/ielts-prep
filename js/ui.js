'use strict';
/* Small DOM helpers. Every string goes in as text, never as HTML. */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  function fill(node, kids) {
    kids.flat(Infinity).forEach(k => { if (k !== null && k !== undefined && k !== false) node.append(typeof k === 'object' ? k : document.createTextNode(String(k))); });
    return node;
  }
  function h(tag, props, ...kids) {
    const n = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else if (k === 'style') Object.entries(v).forEach(([a, b]) => n.style.setProperty(a, String(b)));
      else if (['value', 'checked', 'disabled', 'hidden', 'open', 'selected'].includes(k)) n[k] = v;
      else n.setAttribute(k, v === true ? '' : String(v));
    });
    return fill(n, kids);
  }
  function s(tag, attrs, ...kids) {
    const n = document.createElementNS(NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (v !== null && v !== undefined) n.setAttribute(k, String(v)); });
    return fill(n, kids);
  }
  const ui = {
    h, s,
    put(node, ...kids) { node.textContent = ''; return fill(node, kids); },
    btn: (label, onclick, kind, more) => h('button', { type: 'button', class: 'btn' + (kind ? ' ' + kind : ''), onclick, ...(more || {}) }, label),
    btns: (...kids) => h('div', { class: 'btns' }, kids),
    back: (label, onclick) => h('button', { type: 'button', class: 'link back', onclick }, label),
    title: (text, sub, extra) => h('div', { class: 'title' }, h('div', { class: 'row' }, h('h1', { tabindex: '-1' }, text), extra), sub ? h('p', {}, sub) : null),
    /* a section: heading, an optional plain line under it, the content, an optional note below */
    sec: (head, body, foot, lead) => h('div', { class: 'sec' }, head ? h('h2', { class: 'head' }, head) : null, lead ? h('p', { class: 'lead' }, lead) : null, body, foot ? h('p', { class: 'foot' }, foot) : null),
    group: (...kids) => h('div', { class: 'group' }, kids),
    /* tappable row */
    go: (title, sub, onclick, o) => h('button', { type: 'button', class: 'go', onclick, disabled: !!(o && o.disabled) }, o && o.lead, h('span', { class: 'txt' }, h('b', {}, title), sub ? h('span', { class: 'sub' }, sub) : null), o && o.pill ? h('span', { class: 'pill' + (o.on ? ' on' : '') }, o.pill) : null),
    row: (title, sub, end, lead) => h('div', { class: 'cell' }, lead, h('span', { class: 'txt' }, h('b', {}, title), sub ? h('span', { class: 'sub' }, sub) : null), end),
    dot: done => h('span', { class: 'dot' + (done ? ' done' : ''), role: 'img', 'aria-label': done ? 'Done' : 'Not done' }),
    meter(part, label, kind) { return h('div', { class: 'meter' + (kind ? ' ' + kind : ''), role: 'img', 'aria-label': label || Math.round(part * 100) + ' percent' }, h('i', { style: { width: Math.max(0, Math.min(1, part || 0)) * 100 + '%' } })); },
    /* text with blank lines -> one paragraph each */
    paras: (text, lead) => String(text || '').split(/\n\s*\n/).filter(t => t.trim()).map((t, i) => h('p', { class: 'pre' }, i ? null : lead, t.trim())),
    details: (label, ...kids) => h('details', {}, h('summary', {}, label), h('div', {}, kids)),
    empty: text => h('p', { class: 'warnbar' }, text),
    seg(label, items, on, pick) {
      const host = h('div', { class: 'seg', role: 'group', 'aria-label': label });
      const set = v => [...host.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
      items.forEach(([v, text]) => { const b = h('button', { type: 'button', onclick: () => { set(v); pick(v); } }, text); b.dataset.v = String(v); host.append(b); });
      set(on); host.pick = set; return host;
    },
    /* confirm box built in the page; returns {close} so a timeout can dismiss it */
    ask({ title, text, yes, no, danger, onNo }, onYes) {
      const d = h('dialog', { 'aria-label': title });
      const close = () => { if (d.open) d.close(); d.remove(); };
      fill(d, [h('div', { class: 'stack' }, h('h2', {}, title), h('p', { class: 'sub' }, text), h('div', { class: 'btns' },
        ui.btn(yes, () => { close(); onYes(); }, danger ? 'danger' : ''), ui.btn(no || 'Cancel', () => { close(); if (onNo) onNo(); }, 'plain')))]);
      d.addEventListener('close', () => d.remove());
      if (danger) d.querySelectorAll('button')[1].setAttribute('autofocus', ''); // Enter never deletes by accident
      document.body.append(d); d.showModal();
      return { close };
    },
    toast(text) {
      document.querySelectorAll('.toast').forEach(t => t.remove());
      const t = h('div', { class: 'toast', role: 'status' }, text); document.body.append(t);
      setTimeout(() => t.remove(), 4500);
    },
    async copy(text, host) {
      try { await navigator.clipboard.writeText(text); ui.toast('Copied'); return true; }
      catch (e) {
        const box = h('textarea', { rows: 8, readonly: true, 'aria-label': 'Text to copy' }); box.value = text;
        ui.put(host, h('p', { class: 'foot' }, 'Copying was blocked. Select all the text below and copy it.'), box); box.focus(); box.select(); return false;
      }
    },
    icon: { gear: () => s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M4 7h9M17 7h3M4 17h3M11 17h9' }), s('circle', { cx: 15, cy: 7, r: 2 }), s('circle', { cx: 9, cy: 17, r: 2 })) }
  };
  App.ui = ui;
})();

'use strict';
/* Speaking practice: questions, samples, timers and an optional recording kept in memory. Not scored. */
(() => {
  const ui = App.ui, { h, put } = ui, L = Logic, st = App.store;

  /* one recording per question; nothing is saved or sent */
  function recorder() {
    let rec = null, stream = null, url = null, gone = false;
    const drop = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
    const note = h('p', { class: 'foot', role: 'status' }), out = h('div', {});
    const btn = ui.btn('Record my answer', async () => {
      if (rec) { if (rec.state !== 'inactive') rec.stop(); return; }
      App.speech.stop(); note.textContent = '';
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { note.textContent = 'Recording is not available in this browser. You can still practise out loud.'; return; }
      btn.disabled = true;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (e) { note.textContent = 'The microphone is not available or was not allowed. You can still practise out loud.'; btn.disabled = false; return; }
      btn.disabled = false;
      if (gone) { drop(); return; }
      const bits = [];
      try { rec = new MediaRecorder(stream); } catch (e) { drop(); note.textContent = 'Recording did not start on this device.'; return; }
      rec.ondataavailable = ev => { if (ev.data.size) bits.push(ev.data); };
      rec.onstop = () => {
        const type = rec.mimeType; rec = null; drop(); btn.textContent = 'Record again';
        if (gone) return;
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(new Blob(bits, { type }));
        put(out, h('audio', { controls: true, src: url, style: { width: '100%' } }));
        note.textContent = 'This recording is not saved. It goes when you leave this question.';
      };
      rec.start(); btn.textContent = 'Stop recording'; note.textContent = 'Recording';
    }, 'plain small');
    return {
      node: h('div', { class: 'stack', style: { gap: '8px' } }, ui.btns(btn), out, note),
      end() { gone = true; if (rec && rec.state !== 'inactive') rec.stop(); drop(); if (url) URL.revokeObjectURL(url); url = null; }
    };
  }

  function sample(text, notes) {
    const box = h('div', {}); let open = false;
    const show = ui.btn('Show band 7 sample', () => {
      open = !open; show.textContent = open ? 'Hide sample' : 'Show band 7 sample';
      put(box, open ? h('div', { class: 'cue' }, h('p', { class: 'pre', style: { 'line-height': 1.5 } }, text), notes && notes.length ? [h('h3', {}, 'What makes it strong'), h('ul', { class: 'list' }, notes.map(n => h('li', {}, n)))] : null) : null);
    }, 'plain small');
    return h('div', { class: 'stack', style: { gap: '10px' } }, h('div', { class: 'btns' }, show, App.speech.button('Listen', () => ({ lines: [{ s: 'x', t: text }], speakers: [{ id: 'x' }], accent: 'en-GB' }))), box);
  }

  function countdown(label, secs) {
    let id = 0;
    const t = h('b', { class: 'time num', role: 'timer' }, L.clock(secs)), say = h('span', { class: 'sub', role: 'status' });
    const stop = () => { clearInterval(id); id = 0; b.textContent = label; };
    const b = ui.btn(label, () => {
      if (id) { stop(); t.textContent = L.clock(secs); return; }
      const until = Date.now() + secs * 1000; say.textContent = ''; b.textContent = 'Stop timer';
      id = setInterval(() => { const left = (until - Date.now()) / 1000; t.textContent = L.clock(left); if (left <= 0) { stop(); say.textContent = 'Time is up.'; } }, 250);
    }, 'plain small');
    return { node: h('div', { class: 'btns', style: { 'align-items': 'center' } }, t, b, say), stop: () => clearInterval(id) };
  }

  App.speaking = (e, onDone, doneLabel) => {
    const S = e.speaking, host = h('div', { class: 'stack' });
    const cards = [
      ...(S.part1 || []).map((q, i, a) => ({ part: 1, name: 'Part 1, question ' + (i + 1) + ' of ' + a.length, tip: 'Answer in two or three sentences, straight away.', ...q })),
      ...(S.part2 ? [{ part: 2, name: 'Part 2, the long turn' }] : []),
      ...(S.part3 || []).map((q, i, a) => ({ part: 3, name: 'Part 3, question ' + (i + 1) + ' of ' + a.length, tip: 'Give an opinion, a reason and an example, in four to six sentences.', ...q }))
    ];
    let at = 0, live = [];
    const clear = () => { live.forEach(x => x()); live = []; App.speech.stop(); };
    App.onLeave(clear);
    const move = n => { clear(); at = n; draw(); host.scrollIntoView({ block: 'nearest' }); };
    const finish = () => { clear(); st.award(20, 'speaking practice'); onDone(); };
    const seg = ui.seg('Speaking part', [[1, 'Part 1'], [2, 'Part 2'], [3, 'Part 3']], 1, p => { const i = cards.findIndex(c => c.part === Number(p)); if (i >= 0) move(i); });
    const stage = h('div', { class: 'stack' });
    function draw() {
      const c = cards[at], rec = recorder(); live.push(rec.end); seg.pick(c.part);
      let main;
      if (c.part === 2) {
        const p = S.part2, a = countdown('Start 1 minute preparation', 60), b = countdown('Start 2 minute talk', 120); live.push(a.stop, b.stop);
        main = [h('div', { class: 'cue' }, h('h2', {}, p.topic), h('p', {}, 'You should say:'), h('ul', { class: 'list' }, (p.points || []).map(t => h('li', {}, t)))), a.node, b.node, rec.node, sample(p.sample, p.notes)];
      } else main = [h('h2', {}, c.q), App.speech.button('Hear the question', () => ({ lines: [{ s: 'x', t: c.q }], speakers: [{ id: 'x' }], accent: 'en-GB' })), h('p', { class: 'sub' }, c.tip), rec.node, sample(c.sample)];
      put(stage, h('div', { class: 'card' }, h('p', { class: 'sub' }, c.name), main),
        ui.btns(at ? ui.btn('Previous', () => move(at - 1), 'plain') : null, at < cards.length - 1 ? ui.btn('Next question', () => move(at + 1)) : ui.btn(doneLabel, finish)));
    }
    put(host, seg, stage); draw();
    return host;
  };
})();

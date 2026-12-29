'use strict';
/* Text to speech: one place that talks, so anything can stop it. */
(() => {
  const synth = window.speechSynthesis || null, L = Logic;
  let run = null; // the current job
  const muted = /[?&]mute=1(?:&|$)/.test(location.search), MUTED_LINE = 300; // ?mute=1 never makes a sound, each line just takes a moment
  const keep = []; // some browsers drop utterances that nothing refers to
  const speech = {
    muted, ok: muted || !!(synth && window.SpeechSynthesisUtterance),
    voices: () => synth ? synth.getVoices() : [],
    stop() { if (run) { run.dead = true; clearTimeout(run.timer); run = null; } if (synth && !muted) synth.cancel(); keep.length = 0; },
    /* phones only allow speech after a tap, so a silent word is queued inside the tap that starts a section */
    unlock() { if (muted || !speech.ok) return; try { const u = new SpeechSynthesisUtterance('.'); u.volume = 0; synth.speak(u); } catch (e) { /* the recording screen reports a real failure */ } },
    /* lines: [{s,t}] spoken in order. volume: optional function, read before each sentence. on: {line(i), done(), fail()} */
    play({ lines, speakers, accent, from, rate, volume }, on) {
      speech.stop();
      if (!speech.ok) { on.fail(); return; }
      const job = run = { dead: false, timer: 0 };
      if (muted) {
        const step = i => { if (job.dead) return; if (i >= lines.length) { run = null; on.done(); return; } if (on.line) on.line(i); job.timer = setTimeout(() => step(i + 1), MUTED_LINE); };
        job.timer = setTimeout(() => step(from || 0), 0); return;
      }
      let cast = null, bad = 0;
      const jobs = [];
      lines.slice(from || 0).forEach((l, i) => L.chunks(l.t).forEach((t, k) => jobs.push({ i: i + (from || 0), first: !k, t, s: l.s })));
      const next = n => {
        if (job.dead) return;
        if (n >= jobs.length) { run = null; on.done(); return; }
        // voices can arrive late, so cast again until some are known
        if (!cast || !Object.values(cast).some(c => c.voice)) cast = L.castVoices(speakers, speech.voices(), accent);
        const j = jobs[n], c = cast[j.s] || Object.values(cast)[0] || { pitch: 1 }, u = new SpeechSynthesisUtterance(j.t);
        let settled = false, began = false;
        const end = good => {
          if (settled || job.dead) return;
          settled = true; clearTimeout(job.timer);
          bad = good ? 0 : bad + 1;
          if (bad >= 2) { job.dead = true; run = null; synth.cancel(); on.fail(); return; }
          job.timer = setTimeout(() => next(n + 1), j.first && jobs[n + 1] && jobs[n + 1].i !== j.i ? 250 : 60);
        };
        u.lang = c.voice ? c.voice.lang.replace('_', '-') : accent || 'en-GB';
        if (c.voice) u.voice = c.voice;
        u.pitch = c.pitch; u.rate = rate || .95; if (volume) u.volume = volume();
        u.onstart = () => { began = true; }; u.onend = () => end(true); u.onerror = () => end(false);
        keep.push(u); if (keep.length > 6) keep.shift();
        if (j.first && on.line) on.line(j.i);
        // if the browser never reports an end, move on instead of hanging
        job.timer = setTimeout(() => { end(began); if (!job.dead) synth.cancel(); }, (L.speakSeconds(j.t) * 1.8 + 6) * 1000);
        try { synth.resume(); synth.speak(u); } catch (e) { end(false); }
      };
      // a cancel straight before speak loses the first line in some browsers
      job.timer = setTimeout(() => next(0), 80);
    },
    say(text, o) { speech.play({ lines: [{ s: 'x', t: text }], speakers: [{ id: 'x', gender: (o && o.gender) || '' }], accent: (o && o.accent) || 'en-GB', rate: o && o.rate }, { done: (o && o.done) || (() => {}), fail: (o && o.fail) || (() => {}) }); },
    /* a play/stop button for practice material (replay allowed) */
    button(label, make) {
      const note = App.ui.h('span', { class: 'sub', role: 'status' });
      let on = false;
      const b = App.ui.btn(label, () => {
        if (on) { speech.stop(); done(); return; }
        on = true; b.textContent = 'Stop'; note.textContent = '';
        speech.play(make(), { done, fail: () => { done(); note.textContent = 'This browser could not speak. Try Chrome, Safari or Edge.'; } });
        run && (run.onStop = done);
      }, 'plain small');
      const done = () => { on = false; b.textContent = label; };
      if (!speech.ok) { b.disabled = true; note.textContent = 'This browser has no speech. Try Chrome, Safari or Edge.'; }
      return App.ui.h('div', { class: 'btns' }, b, note);
    }
  };
  const stop = speech.stop;
  speech.stop = () => { const cb = run && run.onStop; stop(); if (cb) cb(); };
  App.speech = speech;
  if (muted) { const m = document.getElementById('main'), n = App.ui.h('p', { class: 'mutenote' }, 'Sound off (test mode)'); if (m) m.prepend(n); else document.body.append(n); }
  window.addEventListener('pagehide', () => speech.stop());
})();

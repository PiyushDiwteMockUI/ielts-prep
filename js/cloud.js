'use strict';
/* Online backup under the learner's name. The sheet holds only scrambled text and an id; the name cannot be read from either.
   A device never writes until it has read the backup in this visit, so an empty or old device cannot silently replace a good copy. */
(() => {
  const ui = App.ui, { h, put } = ui, L = Logic, st = App.store;
  const META = 'ielts-trainer-v1-cloud', SALT = 'ielts-prep-backup-v1', ITERATIONS = 150000;
  const DEBOUNCE = 60000, EXAM_GAP = 180000, FRESH = 60000, KEEPALIVE_MAX = 60000, READ_BACK = [2000, 5000, 10000];
  const RULE = 'Use 2 to 40 letters or numbers. Spaces, hyphens, apostrophes and full stops are fine.';
  const FAILED = 'Could not check online. Check your connection and try again.';
  const HELP = 'Your name is your backup code. Type the same name on any device and your progress comes back.';

  /* ---------- scrambling ---------- */
  const b64 = bytes => { let bin = ''; for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const made = new Map();
  /* name -> {key, id}; slow on purpose, so kept once worked out */
  function derive(name) {
    const k = L.nameKey(name);
    if (!made.has(k)) {
      const p = (async () => {
        const enc = new TextEncoder(), base = await crypto.subtle.importKey('raw', enc.encode(k), 'PBKDF2', false, ['deriveBits']);
        const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(SALT), iterations: ITERATIONS }, base, 512));
        const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
        return { key, id: Array.from(bits.slice(52), b => b.toString(16).padStart(2, '0')).join('') };
      })();
      p.catch(() => made.delete(k));
      made.set(k, p);
    }
    return made.get(k);
  }
  async function through(stream, bytes) {
    const w = stream.writable.getWriter(), r = stream.readable.getReader(), parts = [];
    w.write(bytes).catch(() => {}); w.close().catch(() => {}); // a fault shows up on the reading side
    let size = 0;
    for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); size += value.length; }
    const out = new Uint8Array(size); let at = 0; parts.forEach(p => { out.set(p, at); at += p.length; });
    return out;
  }
  /* a copy is tied to its own id, so a row copied under another id cannot be opened */
  const gcm = (iv, id) => id ? { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(id) } : { name: 'AES-GCM', iv };
  /* state -> one flag byte, the 12 byte IV and the ciphertext, as base64url */
  async function pack(state, key, id) {
    let bytes = new TextEncoder().encode(JSON.stringify(state)), flag = 0;
    if (typeof CompressionStream === 'function') { try { bytes = await through(new CompressionStream('deflate-raw'), bytes); flag = 1; } catch (e) { /* kept uncompressed */ } }
    const iv = crypto.getRandomValues(new Uint8Array(12)), sealed = new Uint8Array(await crypto.subtle.encrypt(gcm(iv, id), key, bytes));
    const out = new Uint8Array(13 + sealed.length); out[0] = flag; out.set(iv, 1); out.set(sealed, 13);
    return b64(out);
  }
  async function unpack(payload, key, id) {
    const all = unb64(payload);
    let bytes = new Uint8Array(await crypto.subtle.decrypt(gcm(all.slice(1, 13), id), key, all.slice(13)));
    if (all[0] === 1) bytes = await through(new DecompressionStream('deflate-raw'), bytes);
    const s = JSON.parse(new TextDecoder().decode(bytes));
    if (!s || typeof s !== 'object' || !s.profile) throw new Error('not a backup');
    return st.clean(s);
  }

  /* ---------- the form and the sheet ---------- */
  async function call(url, opts, read) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
    try { const r = await fetch(url, { ...opts, signal: c.signal }); return read ? await read(r) : null; } finally { clearTimeout(t); }
  }
  /* the form's reply cannot be read from another site: reading the sheet afterwards is what proves it arrived */
  const post = (row, keepalive) => {
    const opts = { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ [CONFIG.backup.field]: row }) };
    return keepalive ? fetch(CONFIG.backup.url, { ...opts, keepalive: true }) : call(CONFIG.backup.url, opts);
  };
  const readRows = id => call('https://docs.google.com/spreadsheets/d/' + CONFIG.backup.sheet + '/gviz/tq?tqx=out:json&tq=' + encodeURIComponent("select A,B where B starts with '" + id + "|' order by A desc limit 40"),
    { cache: 'no-store' }, async r => { if (!r.ok) throw new Error('sheet ' + r.status); return L.sheetValues(await r.text()); });
  /* the newest backup for this id, or null when there is none. Throws when the answer cannot be trusted. */
  async function fetchBackup(k) {
    const sets = L.completeSets(await readRows(k.id), k.id);
    // the saved time inside the scrambled copy decides which is newest, never the label on the row; a time in the future is not believed
    let best = null; const limit = Date.now() + 86400000;
    for (const s of sets.slice(0, 8)) { try { const c = await unpack(s.payload, k.key, k.id); if (c.savedAt <= limit && (!best || c.savedAt > best.savedAt)) best = c; } catch (e) { /* damaged or not ours: skipped */ } }
    if (sets.length && !best) throw new Error('no copy could be opened'); // never treated as "no backup", which would allow overwriting it
    return best;
  }

  /* ---------- what this browser knows about the backup ---------- */
  let held = {};
  const meta = () => { try { return JSON.parse(localStorage.getItem(META)) || {}; } catch (e) { return held; } };
  const setMeta = m => { held = m; try { localStorage.setItem(META, JSON.stringify(m)); } catch (e) { /* kept for this visit only */ } };

  /* ---------- syncing ---------- */
  let session = null; // {name, id} once the backup has been read in this visit
  let timer = 0, seen = 0, lastPushAt = 0, lastPullAt = 0, pulling = null, queue = Promise.resolve(), started = false;
  const myName = () => st.state.profile.name;
  const sameName = (a, b) => L.nameKey(a) === L.nameKey(b);
  const ready = () => !!(st.state.setupDone && L.nameValid(myName()));
  const inExam = () => document.body.classList.contains('exam');
  const readThisVisit = () => { const m = meta(); return !!(session && session.name === L.nameKey(myName()) && m.id === session.id && m.pulledOk); };
  const changed = () => { st.showStatus(); document.dispatchEvent(new Event('ielts-cloud')); };
  const stopTimer = () => { clearTimeout(timer); timer = 0; };
  const later = ms => { stopTimer(); timer = setTimeout(() => { timer = 0; push(); }, ms); };
  const verified = (m, savedAt) => { m.lastPushedAt = savedAt; m.verifiedSavedAt = savedAt; m.lastVerifiedAt = Date.now(); };

  /* puts a copy from online on this device; it keeps its own saved time */
  function adopt(remote, name, id) {
    if (st.state.attempts.length || st.state.xp) { try { localStorage.setItem('ielts-trainer-v1-before-load', JSON.stringify(st.state)); } catch (e) { /* no room for the spare copy */ } }
    st.state = st.clean(remote); st.state.profile.name = name; seen = st.state.attempts.length;
    const m = { id, pulledOk: true }; verified(m, st.state.savedAt); setMeta(m);
    session = { name: L.nameKey(name), id }; stopTimer(); st.persist();
  }

  /* reads the backup and takes it when it is newer. True when this device may now write. */
  function pull() {
    if (pulling) return pulling;
    if (!ready() || inExam()) return Promise.resolve(false);
    const name = myName(), before = st.state.savedAt; // taken now: what happens while we wait must not make an old device look new
    pulling = (async () => {
      const k = await derive(name), remote = await fetchBackup(k);
      if (!sameName(myName(), name) || inExam()) return false; // never swap progress under a running exam
      let m = meta(); if (m.id !== k.id) m = { id: k.id, pulledOk: false };
      lastPullAt = Date.now();
      if (remote) {
        const untouched = !m.pulledOk && !st.state.attempts.length && !st.state.xp;
        if (remote.savedAt > before || (untouched && remote.savedAt !== before)) {
          adopt(remote, myName(), k.id); changed(); App.rerender(); ui.toast('Progress loaded from your online backup');
          return true;
        }
        if (remote.savedAt === before) verified(m, before);
        else { m.lastPushedAt = remote.savedAt; m.verifiedSavedAt = 0; }
      } else { m.lastPushedAt = 0; m.verifiedSavedAt = 0; }
      m.pulledOk = true; setMeta(m); session = { name: L.nameKey(name), id: k.id };
      if (st.state.savedAt !== m.lastPushedAt) later(DEBOUNCE);
      changed();
      return true;
    })().catch(() => false).finally(() => { pulling = null; });
    return pulling;
  }

  async function send(force, leaving) {
    if (!ready()) return false;
    if (!readThisVisit() && (leaving || !(await pull()))) return false;
    const m = meta(), savedAt = st.state.savedAt;
    if (!force && savedAt === m.lastPushedAt) return savedAt === m.verifiedSavedAt;
    if (!leaving && !force && inExam() && Date.now() - lastPushAt < EXAM_GAP) { later(lastPushAt + EXAM_GAP - Date.now()); return false; }
    const who = session, k = await derive(myName()), saveId = L.saveStamp(Date.now()), rows = L.backupRows(k.id, saveId, await pack(st.state, k.key, k.id));
    lastPushAt = Date.now();
    const record = fn => { if (session !== who) return false; const now = meta(); if (now.id !== who.id) return false; fn(now); setMeta(now); changed(); return true; };
    if (leaving) {
      // the page may be gone before a reply, so all parts go at once; browsers cap this at 64 KB, above that it waits for next time
      if (rows.join('').length > KEEPALIVE_MAX) return false;
      await Promise.all(rows.map(r => post(r, true)));
      record(now => { now.lastPushedAt = savedAt; });
      return false;
    }
    for (const r of rows) await post(r);
    record(now => { now.lastPushedAt = savedAt; });
    for (const wait of READ_BACK) {
      await new Promise(done => setTimeout(done, wait));
      try {
        const newest = L.completeSets(await readRows(k.id), k.id)[0];
        if (newest && newest.saveId === saveId) return record(now => verified(now, savedAt));
      } catch (e) { /* asked again */ }
    }
    record(now => { now.lastPushedAt = 0; }); // not confirmed: the next change or connection sends it again
    return false;
  }
  /* one upload at a time, and every failure is quiet: the status line says what is pending */
  function push(force) {
    const run = queue.then(() => send(force)).catch(() => false);
    queue = run; return run;
  }
  let leftWith = 0; // closing a page fires two events: one upload is enough
  const leaving = () => {
    const at = st.state.savedAt;
    if (!ready() || !readThisVisit() || at === meta().lastPushedAt || at === leftWith) return;
    leftWith = at; send(false, true).catch(() => {});
  };

  /* ---------- the name ---------- */
  /* this device's progress is the one to keep under the name */
  async function keep(name) {
    const k = await derive(name);
    st.state.profile.name = name; setMeta({ id: k.id, pulledOk: true, lastPushedAt: 0 }); session = { name: L.nameKey(name), id: k.id };
    if (st.state.setupDone) { st.save(); push(true); } else st.persist(); // nothing goes up before the plan is set up
    changed();
  }
  /* the lookup failed and he carries on: nothing is written until a later read succeeds */
  async function skip(name) {
    let id = ''; try { id = (await derive(name)).id; } catch (e) { /* this browser cannot scramble, so it stays on this device */ }
    st.state.profile.name = name; session = null; setMeta({ id, pulledOk: false });
    if (!st.state.savedAt && (st.state.attempts.length || st.state.xp)) st.state.savedAt = Date.now(); // progress from before backups existed
    st.persist(); changed();
  }
  function load(backup, name, id) { adopt(backup, name, id); changed(); }

  const lastSaved = ms => ms ? new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'on an unknown date';
  const holds = b => b.attempts.length + (b.attempts.length === 1 ? ' exam result' : ' exam results') + ', last saved ' + lastSaved(b.savedAt);

  /* looks a typed name up and settles which copy wins. o: {messages, done(), found(backup, name, id)} */
  let busy = false;
  async function connect(raw, o) {
    const name = L.nameClean(raw), note = (text, warn) => put(o.messages, h('p', { class: 'foot' + (warn ? ' warn' : '') }, text));
    if (!L.nameValid(name)) { note(RULE, true); return; }
    if (busy) return;
    if (myName() && sameName(name, myName())) { if (name !== myName()) { st.state.profile.name = name; st.save(); } o.done(); return; }
    busy = true; note('Checking');
    let k, backup;
    try { k = await derive(name); backup = await fetchBackup(k); }
    catch (e) {
      busy = false;
      put(o.messages, h('p', { class: 'foot warn' }, FAILED), ui.btns(ui.btn('Try again', () => connect(name, o), 'small'), ui.btn('Continue without checking', async () => { await skip(name); o.done(); }, 'plain small')));
      return;
    }
    busy = false;
    if (!o.messages.isConnected) return; // he has moved to another screen
    put(o.messages);
    if (!backup) { await keep(name); o.done(); return; }
    if (o.found) { o.found(backup, name, k.id); return; }
    ui.ask({ title: 'Load your online backup?', text: 'There is a backup for this name: ' + holds(backup) + '. Loading it replaces what is on this device. Keeping this device replaces the online copy.',
      yes: 'Load online backup', no: 'Keep this device’s progress', onNo: async () => { await keep(name); o.done(); } },
    () => { load(backup, name, k.id); o.done(); });
  }

  const nameInput = value => h('input', { type: 'text', id: 'name', value: value || '', maxlength: '40', 'aria-label': 'Your name', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'words', spellcheck: 'false' });
  /* field, button and whatever the lookup has to say */
  function nameBox(button, o) {
    const input = nameInput(o.value), messages = h('div', { class: 'stack snug', role: 'status' });
    return h('form', { class: 'namebox', novalidate: true, onsubmit: e => { e.preventDefault(); connect(input.value, { ...o, messages }); } },
      input, o.help ? h('p', { class: 'sub' }, o.help) : null, ui.btns(h('button', { type: 'submit', class: 'btn' }, button)), messages);
  }

  /* the first screen on a new device */
  function nameScreen(host) {
    const found = (backup, name, id) => put(host, ui.title('Welcome back, ' + name, 'Your backup holds ' + holds(backup) + '.'),
      ui.btns(ui.btn('Load my progress', () => { load(backup, name, id); App.go('home'); }),
        ui.btn('Start fresh with this name', () => ui.ask({ title: 'Start fresh?', text: 'Once you start studying, the online backup under this name is replaced by the new progress.', yes: 'Start fresh', danger: true }, async () => { await keep(name); App.go('home'); }), 'plain')));
    put(host, ui.title('What is your name?'), h('div', { class: 'card' }, nameBox('Continue', { help: HELP, done: () => App.go('home'), found })),
      ui.btns(ui.btn('I have a backup code', () => App.go('home', { settings: true }), 'plain small')));
  }

  /* for a device that was set up before names existed */
  const addNameCard = () => h('div', { class: 'card' }, h('h2', {}, 'Add your name to back up online'),
    nameBox('Back up online', { help: HELP, done: () => App.rerender() }));

  /* the Settings section */
  function panel() {
    const box = h('div', { class: 'stack snug' }), done = () => App.go('home', { settings: true });
    if (!myName()) { box.append(h('div', { class: 'card' }, nameBox('Back up online', { help: HELP, done }))); return box; }
    const status = h('p', {}), when = h('p', { class: 'sub' }), note = h('p', { class: 'foot', role: 'status' }), change = h('div', {});
    const draw = () => {
      const m = meta();
      status.textContent = statusText();
      when.textContent = m.lastVerifiedAt ? 'Last confirmed online backup: ' + new Date(m.lastVerifiedAt).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'No online backup has been confirmed yet.';
    };
    const now = ui.btn('Back up now', async () => {
      now.disabled = true; note.textContent = 'Backing up';
      const ok = await push(true);
      now.disabled = false; note.textContent = ok ? 'Backed up and checked.' : 'Could not confirm the backup. Check your connection and try again.';
    }, 'small');
    draw();
    document.addEventListener('ielts-cloud', draw); App.onLeave(() => document.removeEventListener('ielts-cloud', draw));
    box.append(h('div', { class: 'card' }, h('h3', {}, myName()), status, when,
      ui.btns(now, ui.btn('Change name', () => put(change, nameBox('Use this name', { help: 'The old online copy is not deleted.', done })), 'plain small')), note, change));
    return box;
  }

  /* "Backed up online" only when the copy online is known to hold this exact state */
  function statusText() {
    if (!myName()) return 'Saved on this device';
    const m = meta(), matches = !!m.pulledOk && m.verifiedSavedAt === st.state.savedAt && (!session || (session.name === L.nameKey(myName()) && m.id === session.id));
    return matches ? 'Backed up online' : 'Saved on this device, online backup pending';
  }

  App.cloud = {
    RULE, derive, pack, unpack, connect, keep, skip, nameInput, nameScreen, addNameCard, panel, statusText, pull, push,
    /* after every change the learner makes */
    saved() {
      const more = st.state.attempts.length > seen; seen = st.state.attempts.length;
      if (!ready() || st.state.savedAt === meta().lastPushedAt) return;
      if (more) later(0); // a finished exam goes up at once
      else if (!inExam()) later(DEBOUNCE);
      else if (!timer) later(Math.max(DEBOUNCE, lastPushAt + EXAM_GAP - Date.now()));
    },
    start() {
      seen = st.state.attempts.length;
      if (!started) {
        started = true;
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') leaving();
          else if (Date.now() - lastPullAt > FRESH || st.state.savedAt !== meta().verifiedSavedAt) pull(); // another device may have moved on, or the last upload is unchecked
        });
        window.addEventListener('pagehide', leaving);
      }
      return pull();
    },
    online() { return pull().then(ok => { if (ok) push(); }); },
    forget() { stopTimer(); session = null; seen = 0; held = {}; try { localStorage.removeItem(META); } catch (e) { /* nothing kept */ } }
  };
})();

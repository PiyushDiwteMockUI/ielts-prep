'use strict';
/* Settings: details, online backup, offline backup code, restore, reset. */
(() => {
  const ui = App.ui, { h, put } = ui, st = App.store;
  App.settings = host => {
    const out = h('div', { class: 'stack' }), msg = h('p', { class: 'foot', role: 'status' });
    const code = h('textarea', { rows: 4, 'aria-label': 'Backup code to restore', placeholder: 'Paste a backup code here', spellcheck: 'false' });
    const backup = () => {
      const text = st.exportCode(), box = h('textarea', { rows: 5, readonly: true, 'aria-label': 'Your backup code' }); box.value = text;
      put(out, box, ui.btns(ui.btn('Copy code', async () => { try { await navigator.clipboard.writeText(text); ui.toast('Backup code copied'); } catch (e) { box.focus(); box.select(); ui.toast('Copying was blocked. The code is selected, copy it by hand'); } }, 'small')), h('p', { class: 'foot' }, 'Keep it in a note or an email to yourself. It holds all scores, essays and your review queue.'));
    };
    const restore = () => {
      let s; try { s = st.readCode(code.value); } catch (e) { msg.textContent = 'That code could not be read. Copy the whole code and try again.'; return; }
      if (s.profile && !s.profile.name) s.profile.name = st.state.profile.name; // an older code has no name in it
      ui.ask({ title: 'Replace progress on this device?', text: 'The backup has ' + (Array.isArray(s.attempts) ? s.attempts.length : 0) + ' exam results. What is on this device now will be overwritten, and so will your online backup if you have one.', yes: 'Restore', danger: true }, () => { st.replace(s); App.go('home'); ui.toast('Progress restored'); });
    };
    const name = st.state.profile.name;
    const sub = !st.canSave ? 'This browser is not saving progress.' : name ? 'Progress is saved on this device and backed up online under your name.' : 'Progress is saved in this browser only. Add your name to back it up online.';
    put(host, ui.back('Home', () => App.go('home')), ui.title('Settings', sub),
      h('div', { class: 'stack wide' },
        ui.sec('Your plan', ui.group(ui.go('Change my details', 'Target band, test date, study time and weak areas', () => App.go('home', { edit: true })), ui.go('Calibrate', 'Add official practice results to correct your estimated bands', () => App.go('home', { calibrate: true })))),
        name || st.state.setupDone ? ui.sec('Online backup', App.cloud.panel()) : null,
        ui.sec('Offline backup code', h('div', { class: 'stack snug' }, ui.btns(ui.btn('Show backup code', backup, 'plain')), out), null, 'The offline option. Use it when you have no connection, or as a second copy.'),
        ui.sec('Restore from code (offline)', h('div', { class: 'stack snug' }, code, ui.btns(ui.btn('Restore', restore, 'plain')), msg)),
        ui.sec('Start again', ui.btns(ui.btn('Reset everything', () => ui.ask({ title: 'Delete all progress?', text: name ? 'Scores, essays, XP, the review queue and your name are deleted from this device. Your last online backup is kept: typing your name again brings it back.' : 'Scores, essays, XP and the review queue on this device are deleted. This cannot be undone unless you have a backup code.', yes: 'Delete everything', danger: true }, () => { App.cloud.forget(); st.reset(); App.go('home'); }), 'danger')))));
  };
})();

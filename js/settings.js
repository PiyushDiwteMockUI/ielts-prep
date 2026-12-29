'use strict';
/* Settings: details, backup, restore, reset. */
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
      ui.ask({ title: 'Replace progress on this device?', text: 'The backup has ' + (Array.isArray(s.attempts) ? s.attempts.length : 0) + ' exam results. What is on this device now will be overwritten.', yes: 'Restore', danger: true }, () => { st.replace(s); App.go('home'); ui.toast('Progress restored'); });
    };
    put(host, ui.back('Home', () => App.go('home')), ui.title('Settings', st.canSave ? 'Saved on this device. Progress lives in this browser only, so back it up before you change device.' : 'This browser is not saving progress.'),
      h('div', { class: 'stack', style: { 'max-width': '640px' } },
        ui.group(ui.go('Change my details', 'Target band, test date, study time and weak areas', () => App.go('home', { edit: true })), ui.go('Calibrate', 'Add official practice results to correct your estimated bands', () => App.go('home', { calibrate: true }))),
        ui.sec('Back up progress', h('div', { class: 'stack', style: { gap: '10px' } }, ui.btns(ui.btn('Back up progress', backup, 'plain')), out)),
        ui.sec('Restore from code', h('div', { class: 'stack', style: { gap: '10px' } }, code, ui.btns(ui.btn('Restore', restore, 'plain')), msg)),
        ui.sec('Start again', ui.btns(ui.btn('Reset everything', () => ui.ask({ title: 'Delete all progress?', text: 'Scores, essays, XP and the review queue on this device are deleted. This cannot be undone unless you have a backup code.', yes: 'Delete everything', danger: true }, () => { st.reset(); App.go('home'); }), 'danger')))));
  };
})();

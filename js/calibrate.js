'use strict';
/* Results from official practice tests, and the correction they give to the bands on Home. */
(() => {
  const ui = App.ui, { h, put } = ui, L = Logic, st = App.store, f = L.fmtBand;
  const NAME = { listening: 'Listening', reading: 'Reading', writing: 'Writing', speaking: 'Speaking' };
  const BANDS = Array.from({ length: 19 }, (_, i) => (18 - i) / 2);
  const signed = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(1);

  App.calibrate = host => {
    const err = h('p', { class: 'foot warn', role: 'status' });
    const date = h('input', { type: 'date', id: 'cal-date', max: st.today(), value: st.today() }), source = h('input', { type: 'text', id: 'cal-source', maxlength: '80', autocomplete: 'off' });
    const bandPick = (k, label) => h('select', { id: 'cal-' + k + '-band', 'aria-label': label }, h('option', { value: '' }, 'Band'), BANDS.map(b => h('option', { value: String(b) }, 'Band ' + f(b))));
    const band = {}, raw = {};
    L.SKILLS.forEach(k => { band[k] = bandPick(k, NAME[k] + ' band'); });
    ['listening', 'reading'].forEach(k => { raw[k] = h('input', { type: 'text', inputmode: 'numeric', id: 'cal-' + k + '-raw', class: 'raw', maxlength: '2', autocomplete: 'off', 'aria-label': NAME[k] + ', right answers out of 40' }); });
    const field = k => h('div', { class: 'cell' }, h('span', {}, NAME[k]), h('span', { class: 'pairing' }, raw[k] ? [raw[k], h('span', { class: 'sub' }, 'of 40, or')] : null, band[k]));
    const add = () => {
      const o = { id: 'o' + Date.now().toString(36), date: date.value, source: source.value.trim() };
      if (!/^\d{4}-\d\d-\d\d$/.test(o.date) || o.date > st.today()) { err.textContent = 'Choose the date you sat the test. It cannot be in the future.'; date.focus(); return; }
      for (const k of L.SKILLS) {
        const r = raw[k] ? raw[k].value.trim() : '';
        if (r) {
          if (!/^\d{1,2}$/.test(r) || Number(r) > 40) { err.textContent = NAME[k] + ' needs a whole number from 0 to 40.'; raw[k].focus(); return; }
          o[k + 'Raw'] = Number(r);
        }
        if (band[k].value !== '') o[k] = Number(band[k].value); else if (r) o[k] = L.rawToBand(k, Number(r));
      }
      if (!L.SKILLS.some(k => L.isBand(o[k]))) { err.textContent = 'Enter at least one score or band.'; return; }
      st.state.official.push(o); st.state.official.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); st.save();
      ui.toast('Official result saved'); App.go('home', { calibrate: true });
    };
    const c = st.calibration(), list = st.state.official;
    const toggle = h('input', { type: 'checkbox', checked: st.state.prefs.adjust, onchange: () => { st.state.prefs.adjust = toggle.checked; st.save(); } });
    const need = c.ready ? 'The gap is the average difference between each official result and your two app results nearest to it in date. It is rounded to the nearest half band and never moves a band by more than 1.0.'
      : 'The correction needs at least one official result and two finished exams in this app. You have ' + c.official + ' official and ' + c.exams + (c.exams === 1 ? ' exam' : ' exams') + ' so far.';
    put(host, ui.back('Home', () => App.go('home')), ui.title('Calibrate', 'App exams can run easier or harder than the real test. Add results from official practice tests you sat elsewhere, and the bands on Home are corrected to match.'),
      h('div', { class: 'stack', style: { 'max-width': '640px' } },
        ui.sec('Your gap', h('div', { class: 'card' }, h('table', { class: 'report' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Skill'), h('th', { scope: 'col' }, 'Average gap'), h('th', { scope: 'col' }, 'Correction'))),
          h('tbody', {}, L.SKILLS.map(k => { const x = c.skills[k]; return h('tr', {}, h('th', { scope: 'row' }, NAME[k]), h('td', { class: 'num' }, x.gap === null ? '–' : signed(x.gap)), h('td', { class: 'num' }, x.gap === null || !c.ready ? 'Not yet' : x.fix ? signed(x.fix) : 'None')); }))), h('p', { class: 'sub' }, need))),
        h('div', { class: 'sec' }, h('div', { class: 'group checks' }, h('label', {}, toggle, h('span', {}, 'Adjust the bands on Home'))), h('p', { class: 'foot' }, 'Results pages always show the band from that exam, without the correction.')),
        ui.sec('Add an official result', h('div', { class: 'stack', style: { gap: '12px' } }, ui.group(h('div', { class: 'cell' }, h('label', { for: 'cal-date' }, 'Date'), date), h('div', { class: 'cell' }, h('label', { for: 'cal-source' }, 'Source'), source), L.SKILLS.map(field)), err, ui.btns(ui.btn('Save result', add))), 'Every skill is optional. If you enter both a score and a band, the band is used. A score alone is converted with the standard table.'),
        list.length ? ui.sec('Official results', ui.group(list.map(o => h('div', { class: 'cell' }, h('span', { class: 'txt' }, h('b', {}, o.source || 'Official practice test'), h('span', { class: 'sub' }, App.niceDate(o.date) + '. ' + L.SKILLS.filter(k => L.isBand(o[k])).map(k => NAME[k] + ' ' + f(o[k]) + (L.isBand(o[k + 'Raw']) ? ' (' + o[k + 'Raw'] + ' of 40)' : '')).join(', '))),
          h('button', { type: 'button', class: 'link', 'aria-label': 'Remove ' + (o.source || 'result') + ', ' + App.niceDate(o.date), onclick: () => ui.ask({ title: 'Remove this result?', text: 'The correction is worked out again without it.', yes: 'Remove', danger: true }, () => { st.state.official = st.state.official.filter(x => x.id !== o.id); st.save(); App.go('home', { calibrate: true }); }) }, 'Remove'))))) : null));
  };
})();

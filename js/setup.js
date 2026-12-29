'use strict';
/* Setup form with the live plan. Shown first, and again from Settings. */
App.views = {};
(() => {
  const { h, put } = App.ui, L = Logic, st = App.store;
  const BANDS = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9], MINUTES = [20, 30, 45, 60, 90], f = L.fmtBand;
  const today = () => L.fromIso(st.today());
  const nice = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  App.niceDate = iso => nice(L.fromIso(iso));
  const select = (id, opts, cur) => { const s = h('select', { id }, opts.map(([v, t]) => h('option', { value: String(v) }, t))); s.value = String(cur); return s; };
  const choice = (type, name, value, label, on) => h('label', {}, h('input', { type, name, value: String(value), checked: on, id: name + '-' + String(value).replace(/\W+/g, '-').toLowerCase() }), h('span', {}, label));

  App.setup = host => {
    const s = st.state, editing = s.setupDone, p = { ...s.profile, weak: s.profile.weak.slice() };
    const level = select('level', [['unknown', 'Not sure yet'], ...BANDS.slice(0, 9).map(b => [b, 'About band ' + f(b)])], p.level);
    const target = select('target', BANDS.slice(2).map(b => [b, 'Band ' + f(b)]), p.target);
    const minBand = select('minBand', [[0, 'No minimum'], ...BANDS.slice(2, 10).map(b => [b, 'Band ' + f(b)])], p.minBand);
    const date = h('input', { type: 'date', id: 'date', min: L.addIso(st.today(), 1), value: p.date });
    const mins = h('div', { class: 'seg', id: 'minutes' }, MINUTES.map(m => choice('radio', 'minutes', m, m + ' min', m === p.minutes)));
    const weak = h('div', { class: 'group checks', id: 'weak' }, L.WEAK.map(w => choice('checkbox', 'weak', w, w, p.weak.includes(w))));
    const plan = h('aside', { class: 'plan', 'aria-live': 'polite' });
    const picked = host => [...host.querySelectorAll('input')].filter(i => i.checked).map(i => i.value);

    const read = () => {
      p.test = 'academic';
      p.level = level.value === 'unknown' ? 'unknown' : Number(level.value);
      p.target = Number(target.value); p.minBand = Number(minBand.value);
      if (date.value) p.date = date.value;
      const m = picked(mins)[0]; if (m) p.minutes = Number(m);
      p.weak = picked(weak); draw();
    };
    const stat = (n, t) => h('div', { class: 'stat' }, h('b', { class: 'num' }, n), h('span', {}, t));
    function draw() {
      const x = L.buildPlan(p, today()), tones = ['var(--tint-3)', 'var(--tint-2)', 'var(--tint)'];
      const mission = Math.min(20, p.minutes), rest = p.minutes - mission;
      const items = ['Daily mission, ' + (mission < 20 ? mission : '15 to 20') + ' minutes: review due mistakes, then one drill.'];
      if (rest > 0) items.push('Then ' + rest + ' minutes on one lesson or timed practice set.');
      if (p.weak.length) items.push('Extra sessions each week for: ' + p.weak.join(', ') + '.');
      if (p.minBand) items.push('No skill is left below band ' + f(p.minBand) + ': the weakest skill always goes first.');
      put(plan, h('h2', {}, (x.sprint ? 'Sprint plan to band ' : 'Plan to band ') + f(p.target)),
        h('div', { class: 'stats' }, stat(x.days, 'days to test'), stat(x.hours, 'study hours'), stat(x.mocks, 'full exams planned')),
        h('div', { class: 'bar', 'aria-hidden': 'true' }, x.phases.map(ph => h('span', { style: { flex: ph.days + ' 0 0' } }))),
        h('ol', { class: 'phases' }, x.phases.map((ph, i) => ph.days ? h('li', {}, h('i', { style: { background: tones[i] } }), h('div', {}, h('h3', {}, ph.name + ' · ' + nice(ph.start) + ' to ' + nice(ph.end)), h('p', { class: 'sub' }, ph.what))) : null)),
        h('div', {}, h('h3', {}, 'A typical day'), h('ul', { class: 'list' }, items.map(t => h('li', {}, t)))),
        h('p', { class: 'foot' + (x.tight ? ' warn' : '') }, x.verdict));
    }
    const cell = (id, label, input) => h('div', { class: 'cell' }, h('label', { for: id }, label), input);
    const name = editing ? App.cloud.nameInput(s.profile.name) : null, nameMsg = h('div', { class: 'stack snug', role: 'status' });
    const form = h('form', { class: 'stack', id: 'setup', novalidate: true, oninput: read, onsubmit: e => {
      e.preventDefault(); read();
      if (L.buildPlan(p, today()).days === 0) { date.focus(); return; }
      const was = st.state.profile.name, typed = name ? L.nameClean(name.value) : '';
      if (typed && typed !== was && !L.nameValid(typed)) { put(nameMsg, h('p', { class: 'foot warn' }, App.cloud.RULE)); name.focus(); return; }
      p.name = was;
      st.state.profile = p; st.state.setupDone = true; st.save();
      if (typed && typed !== was) App.cloud.connect(typed, { messages: nameMsg, done: () => App.go('home') });
      else App.go('home');
    } },
    name ? h('div', { class: 'sec namebox' }, h('h2', { class: 'head' }, 'Your name'), name, nameMsg, h('p', { class: 'foot' }, 'Your name is your backup code.')) : null,
    h('div', { class: 'sec' }, h('h2', { class: 'head' }, 'Your bands'), h('div', { class: 'group' }, cell('level', 'Current level', level), cell('target', 'Target overall', target), cell('minBand', 'Minimum per section', minBand))),
    h('div', { class: 'sec' }, h('h2', { class: 'head' }, 'Test day'), h('div', { class: 'group' }, cell('date', 'Date', date)),
      h('div', { class: 'links', 'aria-label': 'Quick choices', role: 'group' }, [4, 8, 12].map(w => h('button', { type: 'button', class: 'link', onclick: () => { date.value = L.addIso(st.today(), w * 7); read(); } }, 'In ' + w + ' weeks')))),
    h('fieldset', { class: 'sec' }, h('legend', {}, h('h2', {}, 'Study time each day')), mins),
    h('fieldset', { class: 'sec' }, h('legend', {}, h('h2', {}, 'What feels hardest right now?')), h('p', { class: 'lead' }, 'Pick any that apply. These get extra sessions each week.'), weak),
    h('div', { class: 'btns' }, h('button', { class: 'btn', type: 'submit' }, editing ? 'Save changes' : 'Save plan and continue'), editing ? App.ui.btn('Cancel', () => App.go('home'), 'plain') : null));
    draw();
    put(host, App.ui.title(editing ? 'Change your details' : 'Set up your study plan', 'Tell the app about your IELTS Academic test. It builds a plan that fits the days you have left, then your first full exam sets your starting band.'),
      h('div', { class: 'cols' }, form, plan), editing ? null : App.ui.btns(App.ui.btn('I have a backup code', () => App.go('home', { settings: true }), 'plain small')));
  };
})();

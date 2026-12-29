'use strict';
/* Home: progress, daily mission, bands, what to work on, exam format, badges, sound check. */
(() => {
  const ui = App.ui, { h, put } = ui, L = Logic, st = App.store, f = L.fmtBand;
  const cap = s => s[0].toUpperCase() + s.slice(1);

  /* ---------- daily mission ---------- */
  const mission = App.mission = {
    today() {
      const s = st.state;
      if (!s.mission || s.mission.date !== st.today()) { s.mission = { date: st.today(), target: Math.min(10, st.due().length), reviewed: 0, drill: false, lesson: false, paid: false }; st.persist(); } // not progress, so it must not look newer than the online copy
      return s.mission;
    },
    steps() { const m = mission.today(); return { review: m.reviewed >= m.target || !st.due().length, drill: m.drill, lesson: m.lesson }; },
    /* what: 'reviewed' | 'drill' | 'lesson'. Call before awarding XP for the activity. */
    did(what) {
      const m = mission.today();
      if (what === 'reviewed') m.reviewed++; else m[what] = true;
      const x = mission.steps();
      if (!m.paid && x.review && x.drill && x.lesson) { m.paid = true; st.bonus = 50; }
    }
  };

  /* ---------- where a weakness leads ---------- */
  function lessonFor(key, lessons) {
    const [skill, type] = key.split('|'), mine = (lessons || []).filter(l => l.skill === skill), done = st.state.lessons;
    const byType = mine.filter(l => skill === 'writing' ? new RegExp('task ?' + type, 'i').test(l.title) : l.blocks.some(b => b.type === 'practice' && b.groups.some(g => g.type === type)));
    const pool = type && byType.length ? byType : mine;
    return pool.find(l => !done[l.id]) || pool[0] || null;
  }
  App.nextLesson = lessons => {
    if (!lessons || !lessons.length) return null;
    for (const w of L.weakest(st.state.stats, st.state.profile.weak, 6)) { const l = w.key.startsWith('drill') ? null : lessonFor(w.key, lessons); if (l && !st.state.lessons[l.id]) return l; }
    return lessons.find(l => !st.state.lessons[l.id]) || lessons[0];
  };

  /* ---------- sound check ---------- */
  const ACCENTS = [
    ['British', 'en-GB', 'Good morning. The library opens at half past eight on weekdays.'],
    ['Australian', 'en-AU', 'The ferry to the island leaves from wharf three every forty minutes.'],
    ['North American', 'en-US', 'Please hand in your assignment at the front desk by Thursday.']
  ];
  App.soundCheck = () => {
    const box = h('div', { class: 'group' }), note = h('p', { class: 'foot', role: 'status' });
    const draw = () => {
      const voices = App.speech.voices();
      put(box, ACCENTS.map(([label, lang, line]) => {
        const v = L.castVoices([{ id: 'x' }], voices, lang).x.voice, exact = v && v.lang.replace('_', '-') === lang;
        return h('button', { type: 'button', class: 'cell tap', disabled: !App.speech.ok, onclick: () => { note.textContent = ''; App.speech.say(line, { accent: lang, fail: () => { note.textContent = 'This browser blocked speech. Listening can show the transcript instead.'; } }); } },
          h('b', {}, label), h('span', { class: exact ? 'ok' : 'no' }, exact ? 'Available, tap to hear' : 'Not on this device'), h('span', { class: 'sub' }, exact ? v.name : 'A similar English voice will be used instead.'));
      }));
      note.textContent = App.speech.ok ? (voices.length ? '' : 'Looking for voices on this device') : 'This browser has no speech. Listening practice will not work here; try Chrome, Safari or Edge.';
    };
    draw();
    if (window.speechSynthesis && window.speechSynthesis.addEventListener) {
      window.speechSynthesis.addEventListener('voiceschanged', draw);
      App.onLeave(() => window.speechSynthesis.removeEventListener('voiceschanged', draw));
    }
    return h('div', { class: 'sec' }, h('h2', { class: 'head' }, 'Listening sound check'), h('p', { class: 'lead' }, 'The real test uses several accents. Tap each one to hear what this device can speak. Recordings in mock tests play once only.'), box, note);
  };

  App.formatInfo = () => ui.sec('Exam format', App.charts.split('', [
    { label: 'Listening', value: 30, show: '30 min', note: '4 parts, 40 questions, each recording played once' },
    { label: 'Reading', value: 60, show: '60 min', note: '3 passages, 40 questions' },
    { label: 'Writing', value: 60, show: '60 min', note: 'Task 1 report of 150 words or more, Task 2 essay of 250 words or more. Task 2 counts double' },
    { label: 'Speaking', value: 14, show: '11 to 14 min', note: '3 parts with an examiner. Practice and self-rating only in this app' }
  ]), null, 'The four parts and how long each one takes.');

  App.views.home = async (host, inner) => {
    if (inner.settings) { App.settings(host); return; }
    if (inner.calibrate) { App.calibrate(host); return; }
    if (!st.state.setupDone && !st.state.profile.name && !inner.edit) { App.cloud.nameScreen(host); return; }
    if (!st.state.setupDone || inner.edit) { App.setup(host); return; }
    if (inner.review) { await App.review(host); return; }
    const s = st.state, p = s.profile, days = L.buildPlan(p, L.fromIso(st.today())).days, xp = L.levelFromXp(s.xp), streak = st.streakNow(), due = st.due().length;
    const m = mission.today(), step = mission.steps(), nDone = [step.review, step.drill, step.lesson].filter(Boolean).length;
    const widget = (big, small, cls, extra) => h('div', { class: 'widget' }, h('b', { class: 'num' + (cls || '') }, big), h('span', {}, small), extra);
    const examBox = h('div', {}), workBox = h('div', {});
    const lessonGo = async () => { const l = App.nextLesson(await App.data.lessons()); App.go('learn', l ? { lesson: l.id } : null); };
    const shown = st.shownHistory(), hist = shown.list, last = k => { const v = hist.map(x => x[k]).filter(L.isBand); return v.length ? v[v.length - 1] : null; };
    const facts = st.facts();

    put(host,
      ui.title('Your plan to band ' + f(p.target), 'IELTS Academic, test on ' + App.niceDate(p.date) + ', ' + p.minutes + ' minutes a day', h('button', { type: 'button', class: 'icon', 'aria-label': 'Settings', onclick: () => App.go('home', { settings: true }) }, ui.icon.gear())),
      p.name ? null : App.cloud.addNameCard(),
      ui.sec('Your progress', h('div', { class: 'widgets' }, widget('Level ' + xp.level, xp.into + ' of ' + xp.need + ' XP', '', ui.meter(xp.into / xp.need, 'Progress to the next level')), widget(streak + (streak === 1 ? ' day' : ' days'), 'streak', ' streak'), widget(days, 'days to test'))),
      days === 0 ? ui.empty('Your test date has passed or is today. Change it in Settings to refresh the plan.') : null,
      h('div', { class: 'two' },
        h('div', { class: 'stack' },
          ui.sec("Today's mission", h('div', { class: 'stack snug' }, ui.meter(nDone / 3, nDone + ' of 3 steps done'), ui.group(
            ui.go('Review mistakes', due ? due + ' due now' : m.reviewed ? 'All done for today' : 'Nothing due today', () => App.go('home', { review: true }), { lead: ui.dot(step.review), disabled: !due }),
            ui.go('One drill set', step.drill ? 'Done' : '10 quick questions', () => App.go('practise'), { lead: ui.dot(step.drill) }),
            ui.go('One lesson', step.lesson ? 'Done' : 'Chosen from your weakest areas', lessonGo, { lead: ui.dot(step.lesson) }))), null, nDone === 3 ? 'Mission complete. The next one starts tomorrow.' : '15 to 20 minutes. Finish all three for 50 extra XP.'),
          ui.sec('Review queue', ui.group(ui.go('Review due: ' + due, s.review.length ? s.review.length + ' in the queue. Mistakes come back after 1, 3, 7, 14 and 30 days' : 'Every wrong answer lands here and comes back until it sticks', () => App.go('home', { review: true }), { disabled: !due }))),
          workBox),
        h('div', { class: 'stack' }, examBox,
          ui.sec('Estimated bands', ui.group(['listening', 'reading', 'writing', 'speaking', 'overall'].map(k => h('div', { class: 'bandrow' }, h('span', {}, cap(k)), h('b', { class: 'num' }, last(k) === null ? '–' : f(last(k))), App.charts.trend(hist.map(x => x[k]), p.target, cap(k)))), ui.go('Calibrate', st.state.official.length ? 'Your official practice results, and the correction' : 'Match these bands to official practice tests', () => App.go('home', { calibrate: true }))),
            (shown.on ? 'These are adjusted to your official practice results. ' : '') + (hist.length ? 'Each dot is one exam, oldest on the left. The dashed line is your target. Speaking is your own rating.' : 'Your first exam fills this in. The dashed line is your target.')))),
      App.formatInfo(),
      ui.sec('Badges', h('div', { class: 'card' }, h('div', { class: 'badges' }, L.BADGES.map(b => { const got = !!s.badges[b.id], now = facts[b.fact] || 0; return h('div', { class: 'badge' }, App.charts.badge(got), h('b', {}, b.title), h('small', {}, got ? 'Earned ' + App.niceDate(s.badges[b.id]) : b.goal > 1 ? Math.min(now, b.goal) + ' of ' + b.goal : 'Not yet')); })))),
      App.soundCheck());

    const [exams, lessons] = await Promise.all([App.data.available(), App.data.lessons()]);
    const list = exams || [], next = list.find(e => !st.attemptsFor(e.id).length) || list[0];
    if (s.run) put(examBox, ui.sec('Exam in progress', h('div', { class: 'card' }, h('h3', {}, App.examName(s.run.exam)), h('p', { class: 'sub' }, App.runNote(s.run)), ui.btns(ui.btn('Resume exam', () => App.go('exams', { resume: true }))))));
    else if (next) {
      const first = !s.attempts.length, again = st.attemptsFor(next.id).length;
      put(examBox, ui.sec('Next exam', h('div', { class: 'card' }, h('h3', {}, App.examName(next.id)), h('p', { class: 'sub' }, again ? 'You have done every exam that is ready. Take this one again, or wait for new ones.' : 'Listening, Reading and Writing take about 2 hours 30 minutes. Every score is saved.'), ui.btns(ui.btn(again ? 'Retake exam' : 'Start ' + App.examName(next.id).toLowerCase(), () => App.go('exams', { start: next.id })))), null, first ? 'Exam 1 of 20, your baseline.' : null));
    } else put(examBox, ui.sec('Next exam', ui.empty(exams ? 'The exams are still being added. Lessons and drills are ready to use.' : 'The exams could not be loaded. Check the connection and open this page again.')));
    const top = L.weakest(s.stats, p.weak, 3);
    put(workBox, ui.sec('Work on next', top.length ? ui.group(top.map(w => {
      const drill = w.key.startsWith('drill|'), l = drill ? null : lessonFor(w.key, lessons);
      return ui.go(w.name, w.said ? 'You said this feels hard' : w.wrong + ' of your last ' + w.total + ' answers were wrong', () => drill ? App.go('practise', { cat: w.key.split('|')[1] }) : App.go('learn', l ? { lesson: l.id } : null), { pill: drill ? 'Drill' : 'Lesson' });
    })) : ui.empty('Finish an exam, a lesson or a drill set and this list fills in from your wrong answers.'), null, top.length ? 'Your weakest areas, from your answers and your setup.' : null));
  };
})();

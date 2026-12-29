'use strict';
/* Speaking self-assessment: one statement per criterion, chosen by the learner after hearing himself and the sample. */
(() => {
  const ui = App.ui, { h, put } = ui, L = Logic, st = App.store;
  /* short descriptions in our own words, from band 5 to band 8 */
  const SAYS = {
    fc: {
      5: 'I keep going, but I slow down, repeat myself or restart often. I lean on a few linking words such as "and", "but" and "because".',
      6: 'I am willing to talk at length. I sometimes lose the thread, hesitate or repeat, and my linking words are not always right.',
      7: 'I talk at length without much effort. I pause now and then to find a word, and my linking is varied and mostly natural.',
      8: 'I talk easily and rarely repeat or correct myself. My pauses are to think about the idea, and each point follows the last.'
    },
    lr: {
      5: 'I can cover familiar and less familiar topics, but I reuse the same words and struggle to explain a word I do not know.',
      6: 'I have enough words to discuss a topic in detail. Some choices are wrong, but the meaning is clear, and I can usually rephrase.',
      7: 'I use a wide range, with some less common words and phrases. A few choices sound slightly off. I rephrase without trouble.',
      8: 'I pick precise words quickly and use less common phrases and idioms well, with only an occasional slip.'
    },
    gra: {
      5: 'My simple sentences are fairly accurate. I try longer ones, but they usually have mistakes and can be hard to follow.',
      6: 'I mix simple and longer sentences. Longer ones often have mistakes, but these rarely stop someone understanding me.',
      7: 'I use a range of longer sentences, and many sentences have no mistakes. A few errors keep coming back.',
      8: 'I use many different structures with ease. Most sentences have no mistakes, and the rest are small slips.'
    },
    p: {
      5: 'I can usually be understood, but some words need repeating, and my rhythm or stress is often flat or uneven.',
      6: 'I can be understood throughout. Some words or sounds are unclear at times, and I use stress and intonation only in places.',
      7: 'I am easy to understand. I use stress and intonation to show meaning most of the time, with a few unclear sounds.',
      8: 'I am very easy to understand. I use rhythm, stress and intonation well throughout, and my accent hardly affects clarity.'
    }
  };
  App.rateSpeaking = async (host, attId) => {
    const a = st.state.attempts.find(x => x.id === attId), leave = () => App.go('exams', { result: attId });
    if (!a) { App.go('exams'); return; }
    const pick = { ...(a.speaking || {}) }, live = h('p', { class: 'foot', role: 'status' });
    const e = await App.data.exam(a.exam); if (!host.isConnected) return;
    const tell = () => { const b = L.speakingBand(pick), left = L.SPEAKING.filter(c => !L.isBand(pick[c[0]])).length; live.textContent = b === null ? left + ' of 4 still to choose.' : 'Speaking band ' + L.fmtBand(b) + ', self-assessed. This is the average of the four, rounded down to a half band.'; save.disabled = b === null; };
    const save = ui.btn('Save my rating', () => { a.speaking = pick; const b = st.newBadges(); st.save(); ui.toast(['Speaking rating saved', ...b].join('. ')); leave(); });
    const sets = L.SPEAKING.map(([k, name]) => h('fieldset', { class: 'sec' }, h('legend', {}, name), h('div', { class: 'group checks says' }, [5, 6, 7, 8].map(n => {
      const i = h('input', { type: 'radio', name: 'rate-' + k, value: String(n), checked: pick[k] === n, onchange: () => { pick[k] = n; tell(); } });
      return h('label', {}, i, h('span', {}, h('b', { class: 'num' }, n), h('span', {}, SAYS[k][n])));
    }))));
    const p2 = e && e.speaking.part2;
    put(host, ui.back('Back to results', leave), ui.title('Rate your speaking', App.examName(a.exam) + '. Optional. Think about your recordings beside the band 7 samples, then choose the statement that fits you best in each group. If you are between two, choose the lower one.'),
      h('div', { class: 'stack', style: { 'max-width': '760px' } }, p2 && p2.sample ? ui.details('Read the Part 2 band 7 sample again', h('p', { class: 'pre' }, p2.sample)) : null, sets, live,
        ui.btns(save, ui.btn(a.speaking ? 'Cancel' : 'Skip and see results', leave, 'plain')), a.speaking ? ui.btns(ui.btn('Remove my rating', () => { delete a.speaking; st.save(); leave(); }, 'danger small')) : null));
    tell();
  };
})();

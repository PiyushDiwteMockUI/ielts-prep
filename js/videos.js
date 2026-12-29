'use strict';
/* Video list. A player is only loaded after a tap, and never starts by itself. */
(() => {
  const ui = App.ui, { h, s, put } = ui;
  const NAMES = { listening: 'Listening', reading: 'Reading', writing: 'Writing', writing1: 'Writing Task 1', writing2: 'Writing Task 2', speaking: 'Speaking', strategy: 'Test strategy', exam: 'The exam', vocabulary: 'Vocabulary', vocab: 'Vocabulary', grammar: 'Grammar' };
  App.views.videos = async host => {
    put(host, ui.title('Videos'), h('p', { class: 'sub' }, 'Loading videos'));
    const all = await App.data.videos();
    const list = (all || []).filter(v => v && /^[\w-]{6,20}$/.test(v.id));
    if (!list.length) { put(host, ui.title('Videos'), ui.empty('The videos could not be loaded. They may still be on their way, or the connection dropped. Open this page again in a moment.')); return; }
    const order = [...Object.keys(NAMES), ...list.map(v => v.skill)].filter((k, i, a) => a.indexOf(k) === i && list.some(v => v.skill === k));
    const card = v => {
      const slot = h('div', {}), url = 'https://www.youtube.com/watch?v=' + v.id;
      slot.append(h('button', { type: 'button', class: 'frame', 'aria-label': 'Load video: ' + v.title, onclick: () => put(slot, h('iframe', { class: 'frame', src: 'https://www.youtube-nocookie.com/embed/' + v.id + '?rel=0', title: v.title, allow: 'encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin', loading: 'lazy' })) }, s('svg', { viewBox: '0 0 54 54', 'aria-hidden': 'true' }, s('path', { d: 'M20 14l22 13-22 13z' }))));
      return h('article', { class: 'card vid' }, slot, h('div', { class: 'body' }, h('h3', {}, v.title), h('span', { class: 'sub' }, v.channel), h('p', { class: 'sub' }, v.why), h('a', { href: url, target: '_blank', rel: 'noopener' }, 'Watch on YouTube')));
    };
    put(host, ui.title('Videos', 'Well-rated lessons from YouTube. Tap a card to load the player, then press play.'), order.map(k => ui.sec(NAMES[k] || k, h('div', { class: 'vids' }, list.filter(v => v.skill === k).map(card)))));
  };
})();

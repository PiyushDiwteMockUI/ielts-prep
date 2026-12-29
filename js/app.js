'use strict';
/* Routing and start up. */
(() => {
  const { put, h } = App.ui, ROUTES = ['home', 'learn', 'practise', 'exams', 'videos'];
  let pending = null, cleanups = [];
  App.onLeave = fn => cleanups.push(fn);
  const routeNow = () => { const r = location.hash.slice(1); return ROUTES.includes(r) ? r : 'home'; };

  function render(route, inner) {
    const fns = cleanups; cleanups = [];
    fns.forEach(f => { try { f(); } catch (e) { console.warn(e); } });
    App.speech.stop();
    document.querySelectorAll('dialog').forEach(d => d.remove());
    document.querySelectorAll('.tab').forEach(t => { if (t.dataset.route === route) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
    // each render gets its own host, so a slow load can never draw over a newer screen
    const host = h('div', { class: 'stack' });
    put(document.getElementById('view'), host);
    App.store.showStatus();
    window.scrollTo(0, 0);
    Promise.resolve().then(() => App.views[route](host, inner || {})).then(() => {
      const t = host.querySelector('h1'); if (t && host.isConnected && App.started) t.focus({ preventScroll: true });
      App.started = true;
    }).catch(e => { console.warn(e); put(host, App.ui.title('This screen could not open'), App.ui.empty('Your progress is safe. Go back to Home and try again.'), App.ui.btns(App.ui.btn('Go to Home', () => App.go('home')))); });
  }
  /* inner screens (a lesson, a result) live in memory, the hash only names the section */
  App.go = (route, inner) => {
    if (location.hash === '#' + route) { render(route, inner); return; }
    pending = { route, inner }; location.hash = route;
  };
  App.rerender = () => render(routeNow());
  window.addEventListener('hashchange', () => { const r = routeNow(), p = pending; pending = null; render(r, p && p.route === r ? p.inner : null); });

  function start(restored) {
    App.store.load();
    if (restored && restored.profile) App.store.state = { ...App.store.state, ...restored };
    document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => App.go(t.dataset.route)));
    window.addEventListener('storage', e => { if (e.key === 'ielts-trainer-v1' && e.newValue && !document.body.classList.contains('exam')) App.store.load(); });
    // the backup reads the saved time before the first screen draws; writing is synced only once the newest copy is in
    const pulled = App.cloud.start();
    render(routeNow());
    pulled.then(() => App.writing.sync());
    window.addEventListener('online', () => App.cloud.online().then(() => App.writing.sync()));
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => App.store.state);
  }
  if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start); else start({});
})();

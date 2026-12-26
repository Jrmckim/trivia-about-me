// Picks the screen from the link:
//   (nothing)                the front page: make a game, or put one on a TV
//   ?g=<code>                a player's phone
//   ?g=<code>&host=<key>     the TV
//   ?g=<code>&me=<key>       the phone of the person the game is about ("the star")
//   &seat=2                  a second player in the same browser (for rehearsing alone with several tabs)
// The links the game hands out are shorter, with the code as the address: /jen-k7x2mq?me=<key>.
// No file has that name, so the host serves 404.html, which sends the visitor here with ?g=.

import { html, render, useState, useEffect } from '../vendor/preact-htm.js';
import { config } from './config.js';
import { createLocalStore } from './store-local.js';
import { createSupabaseStore } from './store-supabase.js';
import { Host } from './host.js';
import { Player } from './player.js';
import { Star } from './star.js';
import { Home } from './home.js';
import { Notice, setMediaSource } from './ui.js';
import { who } from './subject.js';
import { show, questions } from '../content/questions.js';
import { withExtras } from './questions.js';

const SITE = 'Trivia About Me';
const params = new URLSearchParams(location.search);
const code = (params.get('g') || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
const hostKey = params.get('host');
const starKey = params.get('me');
const seat = (params.get('seat') || '').replace(/[^a-z0-9]/gi, '');
const role = !code ? 'home' : hostKey ? 'host' : starKey ? 'star' : 'player';
const forced = params.get('backend');
const local = forced === 'local' || config.backend !== 'supabase';

// Every link the game hands out is built here, so demo mode carries through all of them.
const base = location.origin + location.pathname.replace(/[^/]*$/, '');
const short = config.shortLinks !== false && location.protocol !== 'file:';
const linkTo = (c, parts = {}) => {
  const q = new URLSearchParams(short || !c ? parts : { g: c, ...parts });
  if (forced) q.set('backend', forced);
  return base + (short && c ? c : '') + (q.toString() ? '?' + q : '');
};
const links = {
  home: linkTo(''),
  join: (c) => linkTo(c),
  tv: (c, key) => linkTo(c, { host: key }),
  star: (c, key) => linkTo(c, { me: key }),
};
// Show the short form in the address bar too, so a copied address reads as the person's own.
if (short && code && params.has('g')) {
  params.delete('g');
  history.replaceState(null, '', base + code + (params.toString() ? '?' + params : '') + location.hash);
}

document.documentElement.dataset.role = role;

// Put the star's name into the wording: "{name}" in any text becomes their name.
const named = (value, name) =>
  typeof value === 'string'
    ? value.replaceAll('{name}', name)
    : Array.isArray(value)
      ? value.map((v) => named(v, name))
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, named(v, name)]))
        : value;

// The questions and wording live in content/questions.js; the store only holds what changes
// during a game. Stitch the two together so the screens see one game.
const withContent = (s, name) => {
  const meta = named(show, name);
  const base = named(questions, name);
  return {
    ...s,
    load: async (c, k) => {
      const r = await s.load(c, k);
      if (!r || !r.role) return null;
      const prep = r.prep || {};
      return { ...r, prep, base, questions: withExtras(base, prep) };
    },
    watch: (c, cb) => s.watch(c, ({ game, players }) => cb({ game: game && { ...game, title: meta.title, meta }, players })),
  };
};

function App() {
  const [store, setStore] = useState(null);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    (async () => {
      try {
        const s = local ? createLocalStore() : createSupabaseStore(config);
        await s.init();
        if (role === 'home') return setStore(s);
        // The name comes first: every screen's wording depends on it.
        const game = await s.getGame(code);
        if (!game) return setFailed('missing');
        who.name = game.name || 'them';
        who.from = game.from || '';
        who.cover = !!game.cover;
        const label = { host: 'TV', star: 'Your game' }[role] || (seat ? `Player ${seat}` : '');
        document.title = (label ? label + ' | ' : '') + `${who.name} Trivia`;
        setMediaSource(s, code);
        setStore(withContent(s, who.name));
      } catch (e) {
        console.error(e);
        setFailed('offline');
      }
    })();
  }, []);

  if (failed === 'missing') return html`<${Notice} title="No game found">Check the link. If someone sent it to you, ask them to send it again. <a href=${links.home}>Make a game of your own</a><//>`;
  if (failed && role === 'home') return html`<section class="star-card home-card home-maker"><p class="error">Can't reach the game maker. Check your internet connection, then reload this page.</p></section>`;
  if (failed) return html`<${Notice} title="Can't reach the game">Check your internet connection, then reload this page.<//>`;
  // The front page is already on screen as plain HTML; its form appears when the store is ready.
  if (!store)
    return role === 'home'
      ? html`<section class="star-card home-card home-maker is-waiting"><p class="star-hint">Getting the gift maker ready.</p></section>`
      : html`<${Notice} title=${SITE}>Loading.<//>`;
  if (role === 'home') return html`<${Home} store=${store} links=${links} demo=${local} />`;
  if (role === 'host') return html`<${Host} store=${store} code=${code} hostKey=${hostKey} joinUrl=${links.join(code)} homeUrl=${links.home} />`;
  if (role === 'star') return html`<${Star} store=${store} code=${code} starKey=${starKey} joinUrl=${links.join(code)} tvUrl=${(key) => links.tv(code, key)} homeUrl=${links.home} />`;
  return html`<${Player} store=${store} code=${code} seat=${seat} homeUrl=${links.home} />`;
}

// The front page's words are plain HTML in index.html, and its working parts go inside them.
// A game takes the whole screen, so the front page's words come out.
const landing = document.getElementById('landing');
const mount = role === 'home' ? document.getElementById('app') : document.getElementById('game');
if (role === 'home') mount.textContent = '';
else landing?.remove();
render(html`<${App} />`, mount);

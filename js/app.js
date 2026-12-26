// Picks the screen from the link:
//   (nothing)                the front page: make a game, or put one on a TV
//   ?g=<code>                a player's phone
//   ?g=<code>&host=<key>     the TV
//   ?g=<code>&me=<key>       the phone of the person the game is about ("the star")
//   &seat=2                  a second player in the same browser (for rehearsing alone with several tabs)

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
const base = location.origin + location.pathname;
const linkTo = (parts) => {
  const q = new URLSearchParams(parts);
  if (forced) q.set('backend', forced);
  return base + (q.toString() ? '?' + q : '');
};
const links = {
  home: linkTo({}),
  join: (c) => linkTo({ g: c }),
  tv: (c, key) => linkTo({ g: c, host: key }),
  star: (c, key) => linkTo({ g: c, me: key }),
};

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
  if (failed) return html`<${Notice} title="Can't reach the game">Check your internet connection, then reload this page.<//>`;
  if (!store) return html`<${Notice} title=${SITE}>Loading.<//>`;
  if (role === 'home') return html`<${Home} store=${store} links=${links} demo=${local} />`;
  if (role === 'host') return html`<${Host} store=${store} code=${code} hostKey=${hostKey} joinUrl=${links.join(code)} />`;
  if (role === 'star') return html`<${Star} store=${store} code=${code} starKey=${starKey} joinUrl=${links.join(code)} tvUrl=${(key) => links.tv(code, key)} homeUrl=${links.home} />`;
  return html`<${Player} store=${store} code=${code} seat=${seat} />`;
}

render(html`<${App} />`, document.getElementById('app'));

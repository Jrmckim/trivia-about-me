// The front page. Someone makes a game about themself here; a laptop joins a game as its TV here.

import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { Edge } from './ui.js';
import { readLS, writeLS } from './util.js';

// Games made on this device, newest first, so the way back in is never lost with a closed tab.
const MINE = 'mt:mine';
export const myGames = () => (readLS(MINE, []) || []).filter((g) => g && g.code && g.key);
export const rememberGame = (g) => writeLS(MINE, [g, ...myGames().filter((x) => x.code !== g.code)].slice(0, 8));

export function Home({ store, links, demo }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tv, setTv] = useState(null); // null = closed, otherwise what has been typed
  const [tvError, setTvError] = useState('');
  const mine = myGames();
  // Put the cursor in the TV code box as soon as it opens.
  const tvBox = useRef(null);
  const tvOpen = tv !== null;
  useEffect(() => {
    if (tvOpen) tvBox.current?.focus();
  }, [tvOpen]);

  const make = async (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n || busy) return;
    setBusy(true);
    setError('');
    try {
      const g = await store.create(n);
      if (!g?.code) throw new Error('refused');
      rememberGame({ code: g.code, key: g.starKey, name: n, at: Date.now() });
      location.href = links.star(g.code, g.starKey);
    } catch {
      setError("That didn't work. Check your connection and try again.");
      setBusy(false);
    }
  };

  // The TV code is the game's code and the TV's key, as shown on the star's phone: abc234-wxyz5678
  const openTv = async (e) => {
    e.preventDefault();
    const [c, key] = tv.toLowerCase().replace(/[^a-z0-9-]/g, '').split('-');
    setTvError('');
    try {
      const s = c && key ? await store.load(c, key) : null;
      if (s?.role !== 'host') return setTvError('That code does not match a game. Check it against the phone and try again.');
      location.href = links.tv(c, key);
    } catch {
      setTvError("Can't reach the game. Check the internet connection and try again.");
    }
  };

  return html`
    <div class="star home">
      <${Edge} />
      <main class="star-main">
        <section class="star-card home-card">
          <h1 class="wordmark">Trivia About Me</h1>
          <p class="home-pitch">A game show where your friends and family compete to prove who knows you best.</p>
          <ol class="home-steps">
            <li>You answer a few questions about yourself, in secret. About 10 minutes.</li>
            <li>Everyone joins on their phones and the questions go up on a TV.</li>
            <li>You run the game from your phone. About 20 minutes.</li>
          </ol>
          <form class="home-make" onSubmit=${make}>
            <label class="field">
              <span>Your first name</span>
              <input value=${name} onInput=${(e) => setName(e.target.value)} maxlength="24" autocomplete="given-name" autocapitalize="words" placeholder="The name everyone calls you" />
            </label>
            ${error && html`<p class="error">${error}</p>`}
            <button class="btn" disabled=${!name.trim() || busy}>${busy ? 'Making your game' : name.trim() ? `Make ${name.trim()} Trivia` : 'Make my game'}</button>
          </form>
          ${demo && html`<p class="star-hint">Demo mode: a game made here stays in this browser, so it cannot be joined from other phones yet.</p>`}
        </section>

        ${mine.length > 0 &&
        html`
          <section class="star-card home-card">
            <h2 class="home-sub">Carry on with a game you made</h2>
            <ul class="home-mine">
              ${mine.map((g) => html`<li key=${g.code}><a class="btn btn-second" href=${links.star(g.code, g.key)}>${g.name} Trivia</a></li>`)}
            </ul>
          </section>
        `}

        <section class="star-card home-card">
          <h2 class="home-sub">Putting a game on the TV?</h2>
          ${tv === null
            ? html`<button type="button" class="btn btn-second" onClick=${() => setTv('')}>Type the TV code</button>`
            : html`
                <form class="home-make" onSubmit=${openTv}>
                  <label class="field">
                    <span>The TV code from the phone running the game</span>
                    <input ref=${tvBox} value=${tv} onInput=${(e) => setTv(e.target.value)} autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="abc234-wxyz5678" />
                  </label>
                  ${tvError && html`<p class="error">${tvError}</p>`}
                  <button class="btn" disabled=${!tv.includes('-')}>Open the game on this screen</button>
                </form>
              `}
        </section>
      </main>
    </div>
  `;
}

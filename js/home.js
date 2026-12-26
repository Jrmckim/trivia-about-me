// The front page's working parts: make a game as a gift, make one about yourself, find a game
// you made, or turn a laptop into a game's TV. The words around them (what this is, how it works,
// the questions people ask) are plain HTML in index.html, so they can be read without running this.

import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import { Snap } from './ui.js';
import { readLS, writeLS, photoFrom } from './util.js';
import { openCard } from './card.js';

// Games made on this device, newest first, so the way back in is never lost with a closed tab.
const MINE = 'mt:mine';
export const myGames = () => (readLS(MINE, []) || []).filter((g) => g && g.code && g.key);
export const rememberGame = (g) => writeLS(MINE, [g, ...myGames().filter((x) => x.code !== g.code)].slice(0, 8));
export const forgetGame = (code) => {
  writeLS(MINE, myGames().filter((x) => x.code !== code));
  writeLS(GIFTS, myGifts().filter((x) => x.code !== code));
};

// Gifts made on this device: just enough to find the link again, or print its card, if it was not
// sent straight away.
const GIFTS = 'mt:gifts';
const myGifts = () => (readLS(GIFTS, []) || []).filter((g) => g && g.code && g.key && g.name);
const rememberGift = (g) => writeLS(GIFTS, [g, ...myGifts().filter((x) => x.code !== g.code)].slice(0, 12));

const shown = (url) => url.replace(/^https?:\/\//, '');

// Send a link with the phone's share sheet, or copy it where there is none.
function useShare() {
  const [copied, setCopied] = useState('');
  const copy = async (what, url) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(what);
      setTimeout(() => setCopied(''), 2500);
    } catch {
      setCopied('');
    }
  };
  const share = async (what, data) => {
    try {
      if (navigator.share) return await navigator.share(data);
      await copy(what, data.url);
    } catch {
      /* the share sheet was closed */
    }
  };
  return { copied, copy, share };
}

// What the person will see when they open their link. It fills in as the giver types.
const Preview = ({ name, from, photo }) => html`
  <div class="gift-preview">
    <${Snap} src=${photo} alt=${name ? `Photo of ${name}` : ''}><span>Their photo</span><//>
    <div>
      <p class=${'wordmark gift-title' + (name ? '' : ' is-blank')}>${name || 'Their name'} Trivia</p>
      <p class="gift-from">${from ? `A gift from ${from}` : 'A gift from you'}</p>
    </div>
  </div>
`;

// A photo small enough to store: 900 pixels on its longer side, or smaller if it is still too big.
const coverFrom = async (file) => {
  for (const max of [900, 640, 420]) {
    const data = await photoFrom(file, max);
    if (data.length < 500000) return data;
  }
  throw new Error('too big');
};

function GiftForm({ store, links, demo, onMade }) {
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = useRef(null);
  const n = name.trim();
  const f = from.trim();

  const pick = async (e) => {
    const chosen = e.target.files?.[0];
    e.target.value = '';
    if (!chosen) return;
    setError('');
    try {
      setPhoto(await coverFrom(chosen));
    } catch {
      setError("That file didn't open as a photo. Try another one.");
    }
  };

  const make = async (e) => {
    e.preventDefault();
    if (!n || !f || busy) return;
    setBusy(true);
    setError('');
    try {
      const g = await store.gift({ name: n, from: f, note: note.trim(), photo });
      if (!g?.code) throw new Error('refused');
      rememberGift({ code: g.code, key: g.starKey, name: n, from: f, note: note.trim(), at: Date.now() });
      onMade({ code: g.code, name: n, from: f, note: note.trim(), photo, url: links.star(g.code, g.starKey) });
    } catch {
      setError("That didn't work. Check your connection and try again.");
      setBusy(false);
    }
  };

  return html`
    <form class="home-make" onSubmit=${make}>
      <${Preview} name=${n} from=${f} photo=${photo} />
      <label class="field">
        <span>Who is it for?</span>
        <input value=${name} onInput=${(e) => setName(e.target.value)} maxlength="24" autocapitalize="words" autocomplete="off" placeholder="Mom, Dad, Priya" />
        <small>What everyone calls them. It goes in the title and in their link.</small>
      </label>
      <div class="field">
        <span>A photo of them</span>
        <input ref=${file} type="file" accept="image/*" class="visually-hidden" onChange=${pick} tabindex="-1" aria-hidden="true" />
        <button type="button" class="btn btn-second" onClick=${() => file.current?.click()}>${photo ? 'Choose a different photo' : 'Choose a photo'}</button>
        <small>Optional. It is what makes the page feel like theirs.</small>
      </div>
      <label class="field">
        <span>Your name</span>
        <input value=${from} onInput=${(e) => setFrom(e.target.value)} maxlength="24" autocapitalize="words" autocomplete="given-name" placeholder="So they know who it is from" />
      </label>
      <label class="field">
        <span>A note for them (optional)</span>
        <textarea value=${note} onInput=${(e) => setNote(e.target.value)} maxlength="280" rows="3" placeholder="Happy birthday! Answer honestly. We are all playing on Saturday."></textarea>
      </label>
      ${error && html`<p class="error">${error}</p>`}
      <button class="btn" disabled=${!n || !f || busy}>${busy ? 'Making it' : n ? `Make ${n} Trivia` : 'Make their game'}</button>
      <p class="star-hint">Their first name, the photo and your note are kept so their link can greet them, and for nothing else. No account, no email address.</p>
      ${demo && html`<p class="star-hint">Demo mode: a game made here stays in this browser, so the link only opens on this device.</p>`}
    </form>
  `;
}

// The gift is made. This is the one moment the giver has the link in front of them.
function GiftReady({ gift, onAgain }) {
  const { copied, copy, share } = useShare();
  const text = 'I made you something: a trivia game that is all about you. Open this to set it up, and then we all play.';
  return html`
    <div class="home-make gift-ready">
      <h2 class="home-sub">${gift.name} Trivia is ready</h2>
      <${Preview} name=${gift.name} from=${gift.from} photo=${gift.photo} />
      <p>Send ${gift.name} this link. It is the key to the game, so send it only to ${gift.name}.</p>
      <p class="gift-link">${shown(gift.url)}</p>
      <button type="button" class="btn" onClick=${() => share('link', { title: `${gift.name} Trivia`, text, url: gift.url })}>${copied === 'link' ? 'Link copied' : `Send it to ${gift.name}`}</button>
      <button type="button" class="btn btn-second" onClick=${() => copy('copy', gift.url)}>${copied === 'copy' ? 'Link copied' : 'Copy the link'}</button>
      <button type="button" class="btn btn-second" onClick=${() => openCard(gift)}>Print a card</button>
      <p class="star-hint">The card is one page with the link on it as a square to scan. Tuck it into an envelope, or hand it over.</p>
      <ol class="home-steps">
        <li>${gift.name} opens it, sees your note, and answers ten questions in secret. About 10 minutes.</li>
        <li>${gift.name} invites everyone with a link, or a code to scan.</li>
        <li>You all play together, with the questions up on a TV. About 25 minutes.</li>
      </ol>
      <button type="button" class="btn-quiet" onClick=${onAgain}>Make another one</button>
    </div>
  `;
}

function SelfForm({ store, links, demo }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const n = name.trim();
  const make = async (e) => {
    e.preventDefault();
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
  return html`
    <form class="home-make" onSubmit=${make}>
      <p>You answer ten questions about yourself in secret. Then your friends and family play to prove who knows you best.</p>
      <label class="field">
        <span>Your first name</span>
        <input value=${name} onInput=${(e) => setName(e.target.value)} maxlength="24" autocomplete="given-name" autocapitalize="words" placeholder="The name everyone calls you" />
      </label>
      ${error && html`<p class="error">${error}</p>`}
      <button class="btn" disabled=${!n || busy}>${busy ? 'Making your game' : n ? `Make ${n} Trivia` : 'Make my game'}</button>
      ${demo && html`<p class="star-hint">Demo mode: a game made here stays in this browser, so it cannot be joined from other phones yet.</p>`}
    </form>
  `;
}

export function Home({ store, links, demo }) {
  const [mode, setMode] = useState('gift'); // 'gift' or 'me'
  const [made, setMade] = useState(null);
  const [tv, setTv] = useState(null); // null = closed, otherwise what has been typed
  const [tvError, setTvError] = useState('');
  const { copied, copy } = useShare();
  const mine = myGames();
  const gifts = myGifts().filter((g) => g.code !== made?.code);
  // Put the cursor in the TV code box as soon as it opens.
  const tvBox = useRef(null);
  const tvOpen = tv !== null;
  useEffect(() => {
    if (tvOpen) tvBox.current?.focus();
  }, [tvOpen]);
  // The form is taller than the finished gift that replaces it, so without this a phone is left
  // looking at the bottom of the card, with the heading and the link above the screen. Bring the
  // top of the card into view when the gift appears, and again when "Make another one" brings
  // the form back.
  const maker = useRef(null);
  const ready = !!made;
  const settled = useRef(false);
  useEffect(() => {
    if (!settled.current) return void (settled.current = true);
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    maker.current?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  }, [ready]);
  // Count the visit, once a day for each browser. Nothing about the visitor is sent.
  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    if (readLS('mt:visit') === today) return;
    writeLS('mt:visit', today);
    store.visit?.().catch(() => {});
  }, []);

  // The TV code is the game's code and the TV's key, as shown on the star's phone: jen-abc234-wxyz5678
  const openTv = async (e) => {
    e.preventDefault();
    const typed = tv.toLowerCase().replace(/[^a-z0-9-]/g, '');
    const cut = typed.lastIndexOf('-');
    const [c, key] = [typed.slice(0, cut), typed.slice(cut + 1)];
    setTvError('');
    try {
      const s = cut > 0 && key ? await store.load(c, key) : null;
      if (s?.role !== 'host') return setTvError('That code does not match a game. Check it against the phone and try again.');
      location.href = links.tv(c, key);
    } catch {
      setTvError("Can't reach the game. Check the internet connection and try again.");
    }
  };

  return html`
    <section ref=${maker} class="star-card home-card home-maker">
      ${made
        ? html`<${GiftReady} gift=${made} onAgain=${() => setMade(null)} />`
        : html`
            <div class="seg" role="group" aria-label="Who the game is about">
              <button type="button" class=${mode === 'gift' ? 'is-on' : ''} aria-pressed=${mode === 'gift'} onClick=${() => setMode('gift')}>A gift for someone</button>
              <button type="button" class=${mode === 'me' ? 'is-on' : ''} aria-pressed=${mode === 'me'} onClick=${() => setMode('me')}>A game about me</button>
            </div>
            ${mode === 'gift'
              ? html`<${GiftForm} store=${store} links=${links} demo=${demo} onMade=${setMade} />`
              : html`<${SelfForm} store=${store} links=${links} demo=${demo} />`}
          `}
    </section>

    ${(mine.length > 0 || gifts.length > 0) &&
    html`
      <section class="star-card home-card">
        ${mine.length > 0 &&
        html`
          <h2 class="home-sub">Carry on with a game you made</h2>
          <ul class="home-mine">
            ${mine.map((g) => html`<li key=${g.code}><a class="btn btn-second" href=${links.star(g.code, g.key)}>${g.name} Trivia</a></li>`)}
          </ul>
        `}
        ${gifts.length > 0 &&
        html`
          <h2 class="home-sub">Gifts you made here</h2>
          <ul class="home-mine">
            ${gifts.map(
              (g) => html`
                <li key=${g.code}>
                  <button type="button" class="btn btn-second" onClick=${() => copy(g.code, links.star(g.code, g.key))}>${copied === g.code ? 'Link copied' : `Copy the link to ${g.name} Trivia`}</button>
                  <button type="button" class="btn-quiet" onClick=${() => openCard({ name: g.name, from: g.from, note: g.note, url: links.star(g.code, g.key) })}>Print a card for ${g.name}</button>
                </li>
              `
            )}
          </ul>
        `}
      </section>
    `}

    <section class="star-card home-card" id="tv">
      <h2 class="home-sub">Putting a game on the TV?</h2>
      ${tv === null
        ? html`<button type="button" class="btn btn-second" onClick=${() => setTv('')}>Type the TV code</button>`
        : html`
            <form class="home-make" onSubmit=${openTv}>
              <label class="field">
                <span>The TV code from the phone running the game</span>
                <input ref=${tvBox} value=${tv} onInput=${(e) => setTv(e.target.value)} autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="jen-abc234-wxyz5678" />
              </label>
              ${tvError && html`<p class="error">${tvError}</p>`}
              <button class="btn" disabled=${!tv.includes('-')}>Open the game on this screen</button>
            </form>
          `}
    </section>
  `;
}

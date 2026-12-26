// Hooks and small components shared by the TV, the phones and the star's screen.

import { html, useState, useEffect, useMemo, useRef } from '../vendor/preact-htm.js';
import { avatarSvg } from './avatars.js';
import { resultWords, drawResult, siteName } from './result.js';

// Selfies are too big to send with every update, so each screen fetches them once and keeps them
// here. A player whose face is a selfie has a short code beginning "ph" where a drawn face has its id.
const photos = new Map();
export const isPhoto = (id) => typeof id === 'string' && id.startsWith('ph');
export const rememberPhoto = (id, url) => isPhoto(id) && url && photos.set(id, url);

// Photos the star uploaded for their own questions. Each is stored on its own and named by a short
// id beginning "m_"; a screen fetches one the first time it has to show it, then keeps it here.
const media = new Map();
let mediaFrom = null;
export const setMediaSource = (store, code) => (mediaFrom = { store, code });
export const isMedia = (src) => typeof src === 'string' && src.startsWith('m_');
export const rememberMedia = (id, url) => isMedia(id) && url && media.set(id, url);

// A picture that is either an ordinary address or one of those uploaded photos.
export function Pic({ src, class: cls, alt = '' }) {
  const [, setSeen] = useState(0);
  useEffect(() => {
    if (!isMedia(src) || media.has(src) || !mediaFrom) return;
    let dead = false;
    let tries = 0;
    const get = () =>
      mediaFrom.store
        .media(mediaFrom.code, src)
        .then((url) => {
          if (!url) throw new Error('not there yet');
          media.set(src, url);
          if (!dead) setSeen((n) => n + 1);
        })
        .catch(() => !dead && tries++ < 6 && setTimeout(get, 1500));
    get();
    return () => {
      dead = true;
    };
  }, [src]);
  const url = isMedia(src) ? media.get(src) : src;
  return url ? html`<img class=${cls} src=${url} alt=${alt} />` : html`<span class=${'pic-wait ' + (cls || '')} aria-hidden="true"></span>`;
}

export function useGame(store, code) {
  const [snap, setSnap] = useState({ game: null, players: [], loaded: false });
  const [, setSeen] = useState(0);
  const asked = useRef(0);
  useEffect(() => {
    const missing = snap.players.some((p) => isPhoto(p.emoji) && !photos.has(p.emoji));
    if (!missing || !store.photos || Date.now() - asked.current < 3000) return;
    asked.current = Date.now();
    store
      .photos(code)
      .then((list) => {
        (list || []).forEach((x) => rememberPhoto(x.emoji, x.photo));
        setSeen((n) => n + 1);
      })
      .catch(() => {});
  }, [snap.players]);
  useEffect(
    () =>
      store.watch(code, ({ game, players }) =>
        setSnap((old) => {
          // Never step backwards if an older read lands after a newer one.
          if (old.game && game && game.updated < old.game.updated) return { ...old, players };
          return { game, players, loaded: true };
        })
      ),
    [store, code]
  );
  return snap;
}

// The shared clock, re-read every `ms` so countdowns tick.
export function useNow(store, ms = 250) {
  const [now, setNow] = useState(store.now());
  useEffect(() => {
    const t = setInterval(() => setNow(store.now()), ms);
    return () => clearInterval(t);
  }, [store, ms]);
  return now;
}

export function QR({ text, label }) {
  const svg = useMemo(() => {
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let path = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${c + 2} ${r + 2}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 4} ${n + 4}" shape-rendering="crispEdges" role="img" aria-label="${label || 'QR code'}"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#2b2622"/></svg>`;
  }, [text]);
  return html`<div class="qr" dangerouslySetInnerHTML=${{ __html: svg }}></div>`;
}

// The woven gold band that frames every screen.
export const Edge = ({ flip }) => html`<div class=${'edge' + (flip ? ' edge-flip' : '')} aria-hidden="true"></div>`;

export const SHAPES = ['▲', '◆', '●', '■', '★', '⬟'];
export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

// A player's face: the selfie they took when they joined, or a drawn face if they skipped it.
export function Avatar({ id, title }) {
  const svg = useMemo(() => (isPhoto(id) ? '' : avatarSvg(id)), [id]);
  if (isPhoto(id)) return html`<span class="av av-photo" title=${title}>${photos.has(id) && html`<img src=${photos.get(id)} alt="" />`}</span>`;
  return html`<span class="av" title=${title} dangerouslySetInnerHTML=${{ __html: svg }}></span>`;
}

// Face and name together, inline in a sentence or a list.
export const Who = ({ player }) => html`<span class="who"><${Avatar} id=${player?.emoji} /><span>${player?.name || 'Someone'}</span></span>`;

export const Chip = ({ player, children }) => html`
  <span class="chip"><${Avatar} id=${player?.emoji} /><span class="chip-name">${player?.name || 'Someone'}</span>${children}</span>
`;

// Tap items in order. Tap a numbered item again to take it (and everything after it) back out.
export function RankPicker({ items, value, onChange, top, bottom }) {
  const order = value || [];
  const tap = (k) => {
    const at = order.indexOf(k);
    onChange(at >= 0 ? order.slice(0, at) : [...order, k]);
  };
  return html`
    <div class="rank">
      <p class="rank-how">Tap them in order. 1 is “${top}”, ${items.length} is “${bottom}”.</p>
      <ul class="rank-list">
        ${items.map((it) => {
          const at = order.indexOf(it.k);
          return html`
            <li key=${it.k}>
              <button type="button" class=${'rank-item' + (at >= 0 ? ' is-set' : '')} onClick=${() => tap(it.k)} aria-pressed=${at >= 0}>
                <span class="rank-num">${at >= 0 ? at + 1 : ''}</span>
                ${it.av && html`<${Avatar} id=${it.av} />`}
                <span class="rank-text">${it.text}</span>
              </button>
            </li>
          `;
        })}
      </ul>
      ${order.length > 0 && html`<button type="button" class="btn-quiet" onClick=${() => onChange([])}>Start over</button>`}
    </div>
  `;
}

export function Confetti({ count = 46 }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 6,
        dur: 5 + Math.random() * 5,
        size: 0.6 + Math.random() * 0.9,
        hue: i % 4,
        spin: Math.random() * 360,
      })),
    [count]
  );
  return html`
    <div class="confetti" aria-hidden="true">
      ${bits.map(
        (b, i) => html`<i key=${i} class=${'petal petal-' + b.hue} style=${`left:${b.left}%;animation-delay:-${b.delay}s;animation-duration:${b.dur}s;font-size:${b.size}em;--spin:${b.spin}deg`}></i>`
      )}
    </div>
  `;
}

export const Notice = ({ title, children }) => html`
  <main class="notice">
    <${Edge} />
    <div class="notice-body">
      <h1>${title}</h1>
      <p>${children}</p>
    </div>
  </main>
`;

// A taped-in snapshot: the photo of the person the game is about. `src` is an address, a photo's
// id, or nothing, which leaves an empty frame.
export const Snap = ({ src, alt = '', class: cls = '', children }) => html`
  <figure class=${'snap ' + cls + (src ? '' : ' is-empty')}>${src ? html`<${Pic} src=${src} alt=${alt} />` : children}</figure>
`;
// The id every game keeps its cover photo under.
export const COVER = 'm_cover';

// Shown on every phone when a game is over: pass the front page on, so someone else gets a game.
// With a `result` (see js/result.js) there is a picture of it to post. Where the phone can share
// a picture, the button sends that; anywhere else it shares words and the link, as it does with
// no result, and the picture can be saved instead.
export function ShareCta({ url, onShared, result }) {
  const [copied, setCopied] = useState(false);
  const [pic, setPic] = useState(null);
  const words = result ? resultWords(result) : null;
  // Draw the picture as soon as the result is known, so it is ready the moment the button is tapped.
  useEffect(() => {
    if (!result) return;
    let dead = false;
    let src = '';
    drawResult(result, url)
      .then((blob) => {
        if (dead || !blob) return;
        const file = new File([blob], 'trivia-result.png', { type: 'image/png' });
        let sends = false;
        try {
          sends = !!navigator.share && !!navigator.canShare?.({ files: [file] });
        } catch {
          /* this browser cannot say, so it cannot send one */
        }
        src = URL.createObjectURL(blob);
        setPic({ file, src, sends });
      })
      .catch(() => {});
    return () => {
      dead = true;
      if (src) URL.revokeObjectURL(src);
      setPic(null);
    };
  }, [url, result?.name, result?.place, result?.score, result?.players, result?.star]);

  const text = words ? `${words.lead} ${words.ask}` : 'We just played a trivia game that was all about one of us. You can make one for someone you love. It is free.';
  const share = async () => {
    onShared?.();
    if (pic?.sends) {
      try {
        // The address goes in the words: a link sent beside a picture can take the picture's place.
        return await navigator.share({ files: [pic.file], title: words.title, text: `${text} ${url}` });
      } catch (e) {
        if (e?.name === 'AbortError') return; // the share sheet was closed
      }
    }
    try {
      if (navigator.share) return await navigator.share({ title: words?.title || 'Trivia About Me', text, url });
      await navigator.clipboard.writeText(words ? `${text} ${url}` : url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* the share sheet was closed */
    }
  };
  return html`
    <aside class="share-cta">
      <h2>Share this with someone for free!</h2>
      ${pic && html`<img class="share-pic" src=${pic.src} width="1080" height="1350" alt=${`A picture to post. ${words.title}. ${text} ${siteName(url)}`} />`}
      <p>Make a game about your mom, your dad or anyone you love. It takes a minute.</p>
      <button type="button" class="btn" onClick=${share}>${copied ? (words ? 'Copied. Paste it anywhere' : 'Link copied') : words ? 'Share my result' : 'Share the link'}</button>
      ${pic && !pic.sends && html`<a class="btn btn-second share-save" href=${pic.src} download=${pic.file.name}>Save the picture</a>`}
      <p class="share-url">${siteName(url)}</p>
    </aside>
  `;
}

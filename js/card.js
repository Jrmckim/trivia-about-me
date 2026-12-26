// A gift card to print: one page, to hand over or tuck into an envelope. It carries the person's
// name, who the gift is from, the note, and the gift's link as a square to scan.
//
// It takes over the page while it is open, so what prints is what is on screen. One size fits
// Letter and A4, and nothing on it depends on colour.

import { html, render, useEffect, useRef } from '../vendor/preact-htm.js';
import { QR } from './ui.js';

const shown = (url) => url.replace(/^https?:\/\//, '');

function Card({ gift, onClose }) {
  const first = useRef(null);
  useEffect(() => {
    first.current?.focus();
    const key = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  const note = (gift.note || '').trim();
  return html`
    <div class="card-view">
      <div class="card-bar">
        <button ref=${first} type="button" class="btn" onClick=${() => window.print()}>Print the card</button>
        <button type="button" class="btn btn-second" onClick=${onClose}>Back</button>
        <p class="star-hint">One page, on Letter or A4 paper, and fine in black and white. The square is the key to the game, so the card goes only to ${gift.name}.</p>
      </div>
      <article class="card-sheet">
        <p class=${'card-for' + (gift.name.length > 12 ? ' is-long' : '')}>For ${gift.name}</p>
        <h1 class="card-head">You’ve been given a game show about <em>YOU</em></h1>
        ${note && html`<blockquote class=${'card-note' + (note.length > 200 ? ' is-longest' : note.length > 110 ? ' is-long' : '')}><p>${note}</p></blockquote>`}
        ${gift.from && html`<p class="card-from">${note ? `From ${gift.from}` : `A gift from ${gift.from}`}</p>`}
        <div class="card-how">
          <${QR} text=${gift.url} label="A square to scan with a phone camera. It opens the gift." />
          <div>
            <h2>How to open it</h2>
            <ol>
              <li>Point your phone’s camera at the square. Tap the link.</li>
              <li>Answer ten questions about yourself, in secret.</li>
              <li>Invite everyone. We all play to see who knows you best.</li>
            </ol>
          </div>
        </div>
        <p class="card-link">Or type this into your phone:<b>${shown(gift.url)}</b></p>
        <p class="card-foot">The square is the key to your game, so keep this card to yourself. Made for free at ${location.host}</p>
      </article>
    </div>
  `;
}

// `gift` is { name, from, note, url }. The front page steps aside until the card is closed.
export function openCard(gift) {
  if (document.getElementById('card-root')) return;
  const root = document.createElement('div');
  root.id = 'card-root';
  // No page margins, which also keeps the browser from printing the date and address around the card.
  const page = document.createElement('style');
  page.textContent = '@page { margin: 0; }';
  const was = scrollY;
  const close = () => {
    render(null, root);
    root.remove();
    page.remove();
    document.documentElement.classList.remove('card-open');
    scrollTo(0, was);
  };
  document.head.appendChild(page);
  document.body.appendChild(root);
  document.documentElement.classList.add('card-open');
  render(html`<${Card} gift=${gift} onClose=${close} />`, root);
  scrollTo(0, 0);
}

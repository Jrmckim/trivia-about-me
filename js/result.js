// The picture a player can post when a game ends: their place, their score and the game's title,
// with the site's address on it. It is drawn on the phone itself and sent nowhere until the
// player shares it. Only the first name in the game's title goes on it: no selfie, no answers.
//
// A result is { name, place, score, players } for a player, or { name, star: true, players } for
// the person the game is about, who has no place.

import { ordinal } from './util.js';

const W = 1080;
const H = 1350;
const INK = '#2b2622';
const INK_SOFT = '#5f564c';
const PAPER = '#f3ead8';
const CARD = '#fffdf7';
const TAPE = '#f1d47a';
const TAPE_DARK = '#e6c25c';
const PENCIL = '#b23a26';
const PEN = '#2a4b9b';
const DISPLAY = '"Caveat Brush", "Bradley Hand", "Segoe Print", cursive';
const BODY = '"Courier Prime", "Courier New", Courier, monospace';

// When the game is named for what the family calls someone, the question is about the reader's
// own: "Mom Trivia" asks who knows YOUR mom best. Any other name asks who knows YOU best.
const FAMILY = new Set(
  'mom mum mam mommy mummy mama mamma mother dad daddy dada papa father pop pops grandma grandpa grandmother grandfather granny grandad granddad gran grammy gramps nana nan nanny nonna nonno abuela abuelo oma opa auntie aunty aunt uncle sister brother wife husband'.split(' ')
);

// The words on the picture, which are also what is said about it to a screen reader and what
// goes out with it as text.
export function resultWords({ name, place, star }) {
  const title = `${name} Trivia`;
  if (star) return { title, lead: `We just played ${title}, and it was all about me.`, ask: 'Who knows YOU best?' };
  // "Grandma Jo" counts as grandma.
  const kin = name.trim().toLowerCase().split(/\s+/)[0];
  return {
    title,
    lead: place === 1 ? `I won ${title}.` : `I came ${ordinal(place)} in ${title}.`,
    ask: FAMILY.has(kin) ? `Who knows YOUR ${kin} best?` : 'Who knows YOU best?',
  };
}

// The site's address as people say it: no "https", no demo-mode extras.
export const siteName = (url) => url.replace(/^https?:\/\//, '').replace(/\?.*$/, '').replace(/\/$/, '');

// Draws the picture and hands it back as a PNG, or as nothing if this browser cannot make one.
export async function drawResult(result, url) {
  const words = resultWords(result);
  const site = siteName(url);
  const count = result.players > 1 ? `${result.players} players` : '';
  const big = result.star ? 'me' : ordinal(result.place);
  const over = result.star ? 'It was all about' : 'I came';
  const under = result.star ? (count ? `${count} tried to prove it` : '') : `${(result.score || 0).toLocaleString()} points`;
  const small = result.star ? '' : count ? `out of ${count}` : '';

  // The page's own fonts, fetched for exactly these words before anything is drawn with them.
  const said = [words.title, words.ask, big, over, under, small, site].join(' ');
  await Promise.all([document.fonts.load(`100px ${DISPLAY}`, said), document.fonts.load(`700 40px ${BODY}`, said), document.fonts.load(`40px ${BODY}`, said)]).catch(() => {});

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  if (!c) return null;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';

  // The largest size, up to `size`, at which `text` fits in `max` pixels.
  const fit = (text, size, family, max, weight = '') => {
    let s = size;
    do c.font = `${weight} ${s}px ${family}`;
    while (c.measureText(text).width > max && (s -= 4) > 24);
    return s;
  };

  // Dot-grid paper, with a strip of tape along the top.
  c.fillStyle = PAPER;
  c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgb(43 38 34 / 0.16)';
  for (let y = 22; y < H; y += 44) {
    for (let x = 22; x < W; x += 44) {
      c.beginPath();
      c.arc(x, y, 2.3, 0, Math.PI * 2);
      c.fill();
    }
  }
  const EDGE = 40;
  c.fillStyle = TAPE;
  c.fillRect(0, 0, W, EDGE);
  c.fillStyle = TAPE_DARK;
  for (let x = -EDGE; x < W + EDGE; x += 48) {
    c.beginPath();
    c.moveTo(x, EDGE);
    c.lineTo(x + EDGE, 0);
    c.lineTo(x + EDGE + 24, 0);
    c.lineTo(x + 24, EDGE);
    c.fill();
  }
  c.strokeStyle = 'rgb(43 38 34 / 0.4)';
  c.lineWidth = 3;
  c.setLineDash([12, 9]);
  c.beginPath();
  c.moveTo(0, EDGE);
  c.lineTo(W, EDGE);
  c.stroke();
  c.setLineDash([]);

  // The game's title, handwritten, with a swipe of highlighter under it.
  c.save();
  c.translate(W / 2, 196);
  c.rotate((-1.5 * Math.PI) / 180);
  const titleSize = fit(words.title, 128, DISPLAY, 900);
  const titleWide = c.measureText(words.title).width;
  c.fillStyle = TAPE;
  c.fillRect(-titleWide / 2 - 16, -titleSize * 0.3, titleWide + 32, titleSize * 0.36);
  c.fillStyle = INK;
  c.fillText(words.title, 0, 0);
  c.restore();

  // A card taped to the page, with the result on it.
  const box = { w: 800, h: 590, y: 300 };
  c.save();
  c.translate(W / 2, box.y + box.h / 2);
  c.rotate((1.5 * Math.PI) / 180);
  c.fillStyle = 'rgb(43 38 34 / 0.2)';
  c.fillRect(-box.w / 2 + 16, -box.h / 2 + 16, box.w, box.h);
  c.fillStyle = CARD;
  c.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
  c.strokeStyle = INK;
  c.lineWidth = 6;
  c.strokeRect(-box.w / 2, -box.h / 2, box.w, box.h);
  c.fillStyle = INK;
  c.font = `700 52px ${BODY}`;
  c.fillText(over, 0, -box.h / 2 + 104);
  fit(big, 330, DISPLAY, box.w - 120);
  c.fillStyle = PENCIL;
  c.fillText(big, 0, 104);
  if (under) {
    c.fillStyle = INK;
    fit(under, 54, BODY, box.w - 100, '700');
    c.fillText(under, 0, small ? 192 : 214);
  }
  if (small) {
    c.fillStyle = INK_SOFT;
    c.font = `38px ${BODY}`;
    c.fillText(small, 0, 246);
  }
  // the piece of tape holding it on
  c.rotate((-5 * Math.PI) / 180);
  c.fillStyle = 'rgb(241 212 122 / 0.9)';
  c.fillRect(-120, -box.h / 2 - 34, 240, 58);
  c.restore();

  // The question for whoever sees it, with YOU and YOUR in red pencil. On one line if it fits
  // at a good size; otherwise on two lines of about the same length.
  const ask = words.ask.split(' ');
  let askSize = fit(words.ask, 104, DISPLAY, 960);
  let lines = [ask];
  if (askSize < 84) {
    askSize = 100;
    c.font = `${askSize}px ${DISPLAY}`;
    const wide = (list) => c.measureText(list.join(' ')).width;
    let best = Infinity;
    for (let i = 1; i < ask.length; i++) {
      const longer = Math.max(wide(ask.slice(0, i)), wide(ask.slice(i)));
      if (longer < best) [best, lines] = [longer, [ask.slice(0, i), ask.slice(i)]];
    }
    if (best > 960) askSize = fit(lines[wide(lines[0]) > wide(lines[1]) ? 0 : 1].join(' '), 100, DISPLAY, 960);
  }
  const gap = c.measureText(' ').width;
  c.textAlign = 'left';
  lines.forEach((line, i) => {
    let x = (W - c.measureText(line.join(' ')).width) / 2;
    const y = (lines.length > 1 ? 1016 : 1068) + i * askSize * 0.98;
    for (const word of line) {
      c.fillStyle = /^YOU/.test(word) ? PENCIL : INK;
      c.fillText(word, x, y);
      x += c.measureText(word).width + gap;
    }
  });
  c.textAlign = 'center';

  // Where to get one.
  c.fillStyle = INK;
  c.font = `36px ${BODY}`;
  c.fillText('Make a game about someone you love. Free.', W / 2, 1214);
  c.fillStyle = PEN;
  fit(site, 60, BODY, 960, '700');
  c.fillText(site, W / 2, 1290);

  return new Promise((done) => canvas.toBlob(done, 'image/png'));
}

// What a question needs from the star, what the players see, and how answers score.
//
// Question shapes (kept in the secret part of the game, never sent to phones early):
//   { id, type: 'mc',     prompt, prep: 'write' }                  the star types the truth + 3 fakes
//   { id, type: 'mc',     prompt, prep: 'pick', options: [...] }   the star picks the true option
//   { id, type: 'mc',     prompt, prep: 'one', pool: [...] }       the star types only the truth; three fakes are drawn from
//                                                                  `pool`, a list of common answers. `style` evens out how the
//                                                                  truth and the fakes are written: 'lower', 'title' or 'emoji'
//   { id, type: 'mc',     prompt, prep: 'lie' }                    the star types two truths and a lie, players spot the lie
//   { id, type: 'mc',     prompt, options: [...], answer: 2 }      fixed answer (e.g. real vs AI photo)
//   { id, type: 'rank',   prompt, items: [...], top, bottom }      the star puts the items in order
//   { id, type: 'rank',   prompt, items: 'players', top, bottom }  the star ranks the people playing, live, on their phone;
//                                                                  each player guesses their own place in their order
//   { id, type: 'number', prompt, unit, format }                   the star gives a number, closest wins
//   { id, type: 'short',  prompt, image }                          everyone writes an answer, the star picks a favourite live
//   { id, type: 'number', prompt, prep: 'photo' }                  the star uploads a photo and gives the number that goes with it
//   { id, type: 'short',  prompt, prep: 'photo', named: true }      the star uploads a photo and names who is in it; `{who}` in the
//                                                                  prompt becomes that name
//   { id, type: 'short',  prompt, draw: true }                    everyone draws on their phone instead of writing; the star
//                                                                  picks a favourite drawing the same way
//   { id, type: 'short',  prompt, secret: true, secretPrompt }     a surprise for the star: `prompt` is a decoy for the TV and
//                                                                  their phone, the players answer `secretPrompt`, nobody scores
// An option is a string or { text, image }. Optional on any question: time (seconds),
// prepPrompt (how the question is worded to the star), prepHint, note (a line shown under the question),
// after (a line the TV shows once the answer is up).

import { clamp, shuffleSeeded, fmtNum } from './util.js';
import { who } from './subject.js';

export const DEFAULT_TIME = { mc: 20, rank: 45, number: 30, short: 60 };
const SELF_RANK_TIME = 40;
export const TYPE_LABEL = {
  mc: 'Multiple choice',
  rank: 'Put them in order',
  number: 'Closest guess wins',
  short: 'The best answer wins',
};

// Years and similar read wrong with a thousands comma: set format: 'year' on the question.
export const fmtFor = (q) => (n) => (q.format === 'year' ? String(n) : fmtNum(n));

export const normOpt = (o) => (typeof o === 'string' ? { text: o } : { text: o.text || '', image: o.image || '' });

export const MAX_EXTRA = 5;

// Questions the star wrote themself. They are kept with their answers, under `_extra`, and their answer
// to each one is saved under its id like any other answer.
export const extraQuestions = (prep) =>
  (Array.isArray(prep?._extra) ? prep._extra : [])
    .filter((e) => e && typeof e.id === 'string' && typeof e.prompt === 'string' && (e.type === 'mc' || e.type === 'number'))
    .slice(0, MAX_EXTRA)
    .map((e) => ({ id: e.id, type: e.type, prompt: e.prompt, byStar: true, ...(e.type === 'mc' ? { prep: 'write' } : {}), ...(e.format ? { format: e.format } : {}) }));

// Their questions are played just before the last one, so the game still ends on our closer.
export function withExtras(questions, prep) {
  const extra = extraQuestions(prep);
  return extra.length ? [...questions.slice(0, -1), ...extra, ...questions.slice(-1)] : questions;
}

// A ranking of the people playing. the star does it live on their phone while each player guesses
// their own place, so there is nothing for their to answer beforehand.
export const ranksPlayers = (q) => q.type === 'rank' && q.items === 'players';

// Their live ranking counts only if it places exactly the people the question was asked about.
export function liveOrder(pub, value) {
  const ks = (pub?.items || []).map((it) => it.k);
  const order = Array.isArray(value?.order) ? value.order : null;
  return order && order.length === ks.length && ks.every((k) => order.includes(k)) ? order : null;
}

// One key per moment of the game, so a tap on the star's phone can only ever move the game on once.
export const stateKeyOf = (state) => `${state.phase}:${state.qi}:${state.startsAt}`;

// The final scores go up one row at a time, last place first. This is how many rows are up.
const FINAL_FIRST = 2500;
const FINAL_STEP = 1600;
export const finalShown = (state, n, now) => (state.at ? clamp(Math.floor((now - state.at - FINAL_FIRST) / FINAL_STEP) + 1, 0, n) : n);

// Questions where the star gives only the real answer. The truth and the pool are written the same
// way, so the real one does not stand out by its capital letters.
const TIDY = {
  lower: (s) => s.toLowerCase(),
  title: (s) => s.toLowerCase().replace(/(^|[\s(-])([a-z])/g, (m, gap, c) => gap + c.toUpperCase()),
};
export const tidyAnswer = (q, s) => (TIDY[q.style] || ((x) => x))(String(s || '').trim().replace(/\s+/g, ' '));
// Ignores the invisible parts of an emoji (its variation mark and skin tone), so a thumbs-up is a thumbs-up.
const plain = (s) => s.toLowerCase().replace(/[\uFE0F\u{1F3FB}-\u{1F3FF}]/gu, '').trim();
const letters = (s) => plain(s).replace(/[^a-z0-9]/g, '');
// Three fakes from the pool, never one that says the same thing as the truth. The same truth always
// gets the same three, so every screen agrees without anything extra being stored.
export function fakesFor(q, truth) {
  const t = tidyAnswer(q, truth);
  const same = (o) => plain(o) === plain(t) || (letters(t).length >= 4 && letters(o).length >= 4 && (letters(o).includes(letters(t)) || letters(t).includes(letters(o))));
  const pool = [...new Set((q.pool || []).map((o) => tidyAnswer(q, o)))].filter((o) => !same(o));
  return shuffleSeeded(pool, q.id + ':' + plain(t)).slice(0, 3);
}

// A question that asks the star for a photo of their own. The photo is stored on its own and the
// answer keeps only its short id (see Pic in ui.js).
export const wantsPhoto = (q) => q.prep === 'photo';

// The star chose to leave this question out of their game.
export const skipped = (p) => !!p && p.skip === true;

export function needsPrep(q) {
  if (wantsPhoto(q)) return true;
  if (q.type === 'mc') return q.prep === 'write' || q.prep === 'pick' || q.prep === 'lie' || q.prep === 'one';
  if (q.type === 'rank') return !ranksPlayers(q);
  if (q.type === 'number') return q.answer === undefined;
  return false;
}

export function prepValid(q, p) {
  if (!needsPrep(q)) return true;
  if (!p || skipped(p)) return false;
  if (wantsPhoto(q)) {
    if (typeof p.photo !== 'string' || !p.photo) return false;
    if (q.named && !(typeof p.name === 'string' && p.name.trim())) return false;
    if (q.type !== 'number') return true;
  }
  if (q.type === 'mc' && q.prep === 'write') {
    const all = [p.truth, ...(p.decoys || [])].map((s) => (s || '').trim().toLowerCase());
    return all.length === 4 && all.every(Boolean) && new Set(all).size === 4;
  }
  if (q.type === 'mc' && q.prep === 'one') return typeof p.truth === 'string' && !!p.truth.trim() && fakesFor(q, p.truth).length === 3;
  if (q.type === 'mc' && q.prep === 'lie') {
    const all = [p.lie, ...(Array.isArray(p.truths) ? p.truths : [])].map((s) => (typeof s === 'string' ? s : '').trim().toLowerCase());
    return all.length === 3 && all.every(Boolean) && new Set(all).size === 3;
  }
  if (q.type === 'mc') return Number.isInteger(p.correct) && p.correct >= 0 && p.correct < q.options.length;
  if (q.type === 'rank') {
    return Array.isArray(p.order) && p.order.length === q.items.length && new Set(p.order).size === q.items.length;
  }
  if (q.type === 'number') return typeof p.value === 'number' && Number.isFinite(p.value);
  return true;
}

// The right answer for a question, or null if the star hasn't given it yet.
export function truthOf(q, prep) {
  const p = prep?.[q.id];
  if (!prepValid(q, p)) return null;
  if (q.type === 'mc') {
    if (q.prep === 'write') return { options: [p.truth, ...p.decoys].map((s) => ({ text: s.trim() })), correct: 0 };
    if (q.prep === 'lie') return { options: [p.lie, ...p.truths].map((s) => ({ text: s.trim() })), correct: 0 };
    if (q.prep === 'one') return { options: [tidyAnswer(q, p.truth), ...fakesFor(q, p.truth)].map((text) => ({ text })), correct: 0 };
    return { options: q.options.map(normOpt), correct: q.prep === 'pick' ? p.correct : q.answer };
  }
  if (q.type === 'rank') return ranksPlayers(q) ? { self: true } : { order: p.order };
  if (q.type === 'number') return { value: q.answer !== undefined ? q.answer : p.value };
  return {};
}

export const playable = (questions, prep) => questions.filter((q) => truthOf(q, prep));

// the star's answer in words, for their review screen and their view during the game.
export function truthText(q, prep) {
  const t = truthOf(q, prep);
  if (!t) return '';
  if (q.type === 'mc') return t.options[t.correct].text || 'Photo ' + (t.correct + 1);
  if (q.type === 'rank') return t.self ? '' : t.order.map((k) => q.items[k]).join(', then ');
  if (q.type === 'number') return fmtFor(q)(t.value) + (q.unit ? ' ' + q.unit : '');
  if (q.named) return prep[q.id].name.trim();
  return '';
}

// What gets published to every phone when the question starts. No answers in here.
export function publicQuestion(q, prep, seed, players = []) {
  const t = truthOf(q, prep);
  const pub = { id: q.id, type: q.type, prompt: q.prompt, time: q.time || (ranksPlayers(q) ? SELF_RANK_TIME : DEFAULT_TIME[q.type]) };
  if (q.byStar) pub.byStar = true;
  if (q.prep === 'lie') pub.label = 'Spot the lie';
  if (ranksPlayers(q)) pub.label = 'Guess your own spot';
  if (q.type === 'short') pub.label = `${who.name} picks the best ${q.draw ? 'drawing' : 'answer'}`;
  if (q.draw) pub.draw = true;
  if (q.note) pub.note = q.note;
  if (q.after) pub.after = q.after;
  if (q.style === 'emoji') pub.big = true;
  if (q.image) pub.image = q.image;
  if (wantsPhoto(q)) {
    pub.image = prep[q.id].photo;
    if (q.named) pub.prompt = q.prompt.replace('{who}', prep[q.id].name.trim());
  }
  if (q.type === 'mc') {
    const opts = t.options.map((o, k) => ({ k, ...o }));
    pub.options = q.keepOrder ? opts : shuffleSeeded(opts, seed + q.id);
  }
  if (q.type === 'rank') {
    // Everyone who is in the game when the question goes up, in the order they joined.
    let items = t.self ? players.map((p) => ({ k: p.id, text: p.name, av: p.emoji })) : q.items.map((text, k) => ({ k, text }));
    let tries = 0;
    while (!t.self && tries < 5 && (tries === 0 || items.every((it, i) => it.k === t.order[i]))) items = shuffleSeeded(items, seed + q.id + tries++);
    pub.items = items;
    if (t.self) {
      pub.self = true;
      // How the question is worded on the star's own phone, where they do the ranking.
      pub.starPrompt = q.prepPrompt || q.prompt;
    }
    pub.top = q.top || 'Most';
    pub.bottom = q.bottom || 'Least';
  }
  if (q.type === 'number') {
    pub.unit = q.unit || '';
    if (q.format) pub.format = q.format;
  }
  if (q.type === 'short') pub.max = q.max || 90;
  if (q.type === 'short' && q.secret) {
    // Only the players' phones show this. The TV and the star's phone show `prompt`, the decoy.
    pub.secret = true;
    pub.secretPrompt = q.secretPrompt || '';
  }
  return pub;
}

// Written answers pop up on the TV one at a time before the star chooses. This is how many are up.
const CARD_FIRST = 1200;
const CARD_STEP = 2400;
export function cardsShown(state, now) {
  const n = (state.shortAnswers || []).length;
  return state.judgingAt ? clamp(Math.floor((now - state.judgingAt - CARD_FIRST) / CARD_STEP) + 1, 0, n) : n;
}

// In the surprise round the TV first says the question was fake, then the answers go up one by one.
const SECRET_FIRST = 4500;
const SECRET_STEP = 3200;
export function secretShown(state, now) {
  const n = (state.reveal?.answers || []).length;
  return state.revealAt ? clamp(Math.floor((now - state.revealAt - SECRET_FIRST) / SECRET_STEP) + 1, 0, n) : n;
}

// Short answers in a stable anonymous order. `k` is what the star picks.
export function shortList(answers, seed) {
  const clean = answers
    .filter((a) => typeof a.value === 'string' && a.value.trim())
    .map((a) => ({ pid: a.pid, text: a.value.trim() }));
  return shuffleSeeded(clean.sort((a, b) => a.pid.localeCompare(b.pid)), String(seed)).map((a, k) => ({ ...a, k }));
}

// How far apart two orderings are, 0 (reversed) to 1 (identical).
export function rankCloseness(truth, guess) {
  const n = truth.length;
  if (!Array.isArray(guess) || guess.length !== n) return 0;
  let dist = 0;
  truth.forEach((k, i) => {
    const j = guess.indexOf(k);
    dist += j < 0 ? n : Math.abs(i - j);
  });
  const max = Math.floor((n * n) / 2);
  return max ? clamp(1 - dist / max, 0, 1) : 1;
}

const NUMBER_TIERS = [1000, 750, 500, 300, 200];
const SELF_RANK_POINTS = [1000, 500, 250];

// Scores one finished question. Returns { reveal, results } where results[pid] = { points, ok, tag }.
export function scoreQuestion({ q, pub, prep, answers, players, startsAt, endsAt, pick }) {
  const t = truthOf(q, prep) || {};
  const mine = answers.filter((a) => a.qid === q.id && a.pid !== 'star');
  const results = {};
  players.forEach((p) => (results[p.id] = { points: 0, ok: false, tag: 'No answer' }));
  let reveal = {};

  if (q.type === 'mc') {
    const picks = {};
    mine.forEach((a) => {
      picks[a.pid] = a.value;
      const ok = a.value === t.correct;
      const speed = clamp((endsAt - a.at) / (endsAt - startsAt), 0, 1);
      results[a.pid] = { points: ok ? 600 + Math.round(400 * speed) : 0, ok, tag: ok ? 'Correct' : 'Wrong' };
    });
    reveal = { correct: t.correct, picks };
  }

  if (q.type === 'rank') {
    const guesses = {};
    // For a ranking of the players, `pick` is the order the star made on their phone during the question.
    const order = t.self ? liveOrder(pub, pick) : t.order;
    if (t.self && order) players.forEach((p) => !order.includes(p.id) && (results[p.id] = { points: 0, ok: false, tag: 'Sat this one out' }));
    mine.forEach((a) => {
      guesses[a.pid] = a.value;
      if (!order) return void (results[a.pid] = { points: 0, ok: false, tag: 'No score' });
      if (t.self) {
        // Each player guessed their own place in the star's order.
        const place = order.indexOf(a.pid) + 1;
        if (!place) return;
        if (!Number.isInteger(a.value)) return void (results[a.pid] = { points: 0, ok: false, tag: 'No score' });
        const off = Math.abs(a.value - place);
        results[a.pid] = { points: SELF_RANK_POINTS[off] || 0, ok: off === 0, tag: off === 0 ? 'Spot on' : 'Off by ' + off };
        return;
      }
      const c = rankCloseness(order, a.value);
      results[a.pid] = { points: Math.round(1000 * c), ok: c === 1, tag: c === 1 ? 'Perfect order' : Math.round(c * 100) + '% match' };
    });
    reveal = { order: order || [], guesses };
  }

  if (q.type === 'number') {
    const guesses = {};
    const rows = mine
      .filter((a) => typeof a.value === 'number' && Number.isFinite(a.value))
      .map((a) => ({ pid: a.pid, value: a.value, dist: Math.abs(a.value - t.value) }))
      .sort((a, b) => a.dist - b.dist);
    let tier = -1;
    let prev = null;
    rows.forEach((r) => {
      if (r.dist !== prev) tier++;
      prev = r.dist;
      guesses[r.pid] = r.value;
      results[r.pid] = {
        points: NUMBER_TIERS[tier] || 100,
        ok: tier === 0,
        // The number they guessed, not how far off it was.
        tag: (r.dist === 0 ? 'Exactly right: ' : tier === 0 ? 'Closest: ' : 'Guessed ') + fmtFor(q)(r.value),
      };
    });
    reveal = { value: t.value, guesses };
  }

  if (q.type === 'short') {
    const list = shortList(mine, startsAt);
    if (q.secret) {
      // The surprise round: everything they wrote is shown with their names, and nobody scores.
      players.forEach((p) => (results[p.id] = { points: 0, ok: true, tag: `For ${who.name}` }));
      return { reveal: { secret: true, winner: null, pick: null, answers: list }, results, pub };
    }
    const won = list.find((a) => a.k === pick);
    list.forEach((a) => (results[a.pid] = { points: 0, ok: false, tag: 'Not this time' }));
    if (won) results[won.pid] = { points: 1000, ok: true, tag: `${who.name}'s pick` };
    reveal = { winner: won ? won.pid : null, pick: won ? won.k : null, answers: list };
  }

  return { reveal, results, pub };
}

// Demo backend: every game lives in this browser's localStorage, and tabs talk to each other over
// a BroadcastChannel. Same interface as store-supabase.js. Nothing leaves this device, so a demo
// game can only be played across tabs of one browser.

import { randomCode, slugOf } from './util.js';

const K = (code, part) => `mt:${code}:${part}`;
const read = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

export function createLocalStore() {
  const bc = new BroadcastChannel('trivia-about-me');
  const listeners = new Set();
  const fire = () => listeners.forEach((fn) => fn());
  const changed = () => {
    bc.postMessage(1);
    fire();
  };
  bc.onmessage = fire;
  window.addEventListener('storage', fire);

  const secret = (code) => read(K(code, 'secret'));
  const isHost = (code, key) => !!key && secret(code)?.hostKey === key;
  const isStarOrHost = (code, key) => isHost(code, key) || (!!key && secret(code)?.starKey === key);

  // The person's name goes into the code, so their link reads as theirs: jen-k7x2mq.
  const make = (name, game = {}, extra = {}) => {
    const slug = slugOf(name);
    const fresh = () => (slug ? slug + '-' : '') + randomCode(6);
    let code = fresh();
    while (read(K(code, 'game'))) code = fresh();
    const keys = { hostKey: randomCode(8), starKey: randomCode(20) };
    write(K(code, 'game'), { code, name: name.trim().slice(0, 24), state: { phase: 'lobby' }, updated: Date.now(), from: null, cover: false, ...game });
    write(K(code, 'secret'), { ...keys, prep: {}, ...extra });
    write(K(code, 'players'), []);
    write(K(code, 'answers'), []);
    changed();
    return { code, ...keys };
  };

  return {
    now: () => Date.now(),
    async init() {},

    // A new game about `name`. The answer holds the two keys: one for the TV, one for the star's phone.
    async create(name) {
      return make(name);
    },
    // The same, made as a gift: `from` is the giver's name; `note` and `photo` are optional.
    async gift({ name, from, note, photo }) {
      if (photo && !String(photo).startsWith('data:image/')) return null;
      const g = make(name, { from: (from || '').trim().slice(0, 24) || 'Someone', cover: !!photo }, { note: (note || '').trim().slice(0, 280) || null });
      if (photo) write(K(g.code, 'media:m_cover'), photo);
      return g;
    },
    async visit() {},
    async shared() {},
    async seen(code, key) {
      return secret(code)?.starKey === key;
    },
    // The star erases the game and everything in it.
    async remove(code, key) {
      if (!key || secret(code)?.starKey !== key) return false;
      Object.keys(localStorage).filter((k) => k.startsWith(`mt:${code}:`)).forEach((k) => localStorage.removeItem(k));
      changed();
      return true;
    },
    async getGame(code) {
      return read(K(code, 'game'), null);
    },
    watch(code, cb) {
      const push = () => cb({ game: read(K(code, 'game'), null), players: read(K(code, 'players'), []).map(({ photo, ...p }) => p) });
      listeners.add(push);
      push();
      return () => listeners.delete(push);
    },
    async load(code, key) {
      const s = secret(code);
      if (!s || !key) return null;
      if (s.hostKey === key) return { role: 'host', prep: s.prep };
      // The star also gets the TV's key, so their phone can say how to put the game on the TV.
      return s.starKey === key ? { role: 'star', prep: s.prep, hostKey: s.hostKey, note: s.note || null } : null;
    },
    async savePrep(code, key, prep) {
      if (!isStarOrHost(code, key)) return false;
      write(K(code, 'secret'), { ...secret(code), prep });
      changed();
      return true;
    },
    async putMedia(code, key, id, data) {
      if (!isStarOrHost(code, key) || !String(data).startsWith('data:image/')) return false;
      write(K(code, 'media:' + id), data);
      return true;
    },
    // A player's drawing, kept like a photo under an id their phone made up.
    async putDrawing(code, pid, id, data) {
      if (!read(K(code, 'players'), []).some((p) => p.id === pid) || !String(data).startsWith('data:image/')) return false;
      write(K(code, 'media:' + id), data);
      return true;
    },
    async media(code, id) {
      return read(K(code, 'media:' + id), null);
    },
    async setState(code, key, state) {
      if (!isHost(code, key)) return false;
      write(K(code, 'game'), { ...read(K(code, 'game')), state, updated: Date.now() });
      changed();
      return true;
    },
    async join(code, player) {
      if (!read(K(code, 'game'))) return false;
      const list = read(K(code, 'players'), []).filter((p) => p.id !== player.id);
      const old = read(K(code, 'players'), []).find((p) => p.id === player.id);
      list.push({ id: player.id, name: player.name.slice(0, 24), emoji: player.emoji, photo: player.photo || null, joined: old?.joined || Date.now() });
      list.sort((a, b) => a.joined - b.joined);
      write(K(code, 'players'), list);
      changed();
      return true;
    },
    async photos(code) {
      return read(K(code, 'players'), []).filter((p) => p.photo).map((p) => ({ emoji: p.emoji, photo: p.photo }));
    },
    async answer(code, qid, pid, value) {
      const state = read(K(code, 'game')).state;
      if (state.phase !== 'question' || state.q?.id !== qid) return 'late';
      const list = read(K(code, 'answers'), []);
      if (list.some((a) => a.qid === qid && a.pid === pid)) return 'dup';
      list.push({ qid, pid, value, at: Date.now() });
      write(K(code, 'answers'), list);
      changed();
      return 'ok';
    },
    async answers(code, key) {
      return isHost(code, key) ? read(K(code, 'answers'), []) : [];
    },
    async starPick(code, key, qid, value) {
      if (!isStarOrHost(code, key)) return false;
      const list = read(K(code, 'answers'), []).filter((a) => !(a.qid === qid && a.pid === 'star'));
      list.push({ qid, pid: 'star', value, at: Date.now() });
      write(K(code, 'answers'), list);
      changed();
      return true;
    },
    async kick(code, key, pid) {
      if (!isHost(code, key)) return false;
      write(K(code, 'players'), read(K(code, 'players'), []).filter((p) => p.id !== pid));
      changed();
      return true;
    },
    async reset(code, key, wipePrep) {
      if (!isHost(code, key)) return false;
      write(K(code, 'players'), []);
      write(K(code, 'answers'), []);
      write(K(code, 'game'), { ...read(K(code, 'game')), state: { phase: 'lobby' }, updated: Date.now() });
      if (wipePrep) write(K(code, 'secret'), { ...secret(code), prep: {} });
      changed();
      return true;
    },
  };
}

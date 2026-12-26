// Small shared helpers.

export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'p' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// Deterministic string hash (FNV-1a) so shuffles can be recomputed after a reload.
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function shuffleSeeded(list, seed) {
  return list
    .map((item, i) => ({ item, key: hash(seed + ':' + i) }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.item);
}

export const readLS = (key, fallback = null) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export const writeLS = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: the game still works for this visit */
  }
};

export const fmtNum = (n) =>
  Number.isInteger(n) ? n.toLocaleString() : Number(n.toFixed(2)).toLocaleString();

export const plural = (n, one, many) => (n === 1 ? one : many || one + 's');

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// Players ranked by score, ties share a place.
export function rankPlayers(players, scores = {}) {
  const rows = players
    .map((p) => ({ ...p, score: scores[p.id] || 0 }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  let place = 0;
  let prev = null;
  rows.forEach((r, i) => {
    if (r.score !== prev) place = i + 1;
    r.place = place;
    prev = r.score;
  });
  return rows;
}

// Turns a photo from the phone's camera into a small square picture, as text that can be stored
// with the player. Cropped a little above centre, where the face usually is in a selfie.
export async function selfieFrom(file, size = 192) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('not a photo'));
      i.src = url;
    });
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const side = Math.min(w, h);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d').drawImage(img, (w - side) / 2, (h - side) * 0.35, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.72);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Shrinks any photo to at most `max` pixels on its longer side, as text that can be stored.
export async function photoFrom(file, max = 1000) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('not a photo'));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.74);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Letters and digits that are hard to mix up when read off one screen and typed into another.
const PLAIN = 'abcdefghjkmnpqrstuvwxyz23456789';
export const randomCode = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => PLAIN[b % PLAIN.length]).join('');

// A name in plain letters, for the game's link: "José Ángel" makes joseangel.
export const slugOf = (name) =>
  String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12);

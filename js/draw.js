// A drawing pad for a phone. A finger draws; the picture comes out as text that can be stored.

import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';

const SIZE = 480; // the picture is always this many pixels square, whatever the phone
const PAPER = '#fffdf7';
const INKS = [
  ['#2b2622', 'Black'],
  ['#b23a26', 'Red'],
  ['#2a4b9b', 'Blue'],
  ['#3f7d3a', 'Green'],
  ['#e0a526', 'Yellow'],
  ['#8a5a3c', 'Brown'],
];
const THIN = 7;
const THICK = 20;

// `pad` is a ref the parent reads the finished picture from: pad.current.data().
// `onMarks` is told how many strokes are on the page, so the parent knows when there is something to send.
export function DrawPad({ pad, onMarks, disabled }) {
  const canvas = useRef(null);
  const strokes = useRef([]);
  const live = useRef(null);
  const [ink, setInk] = useState(INKS[0][0]);
  const [width, setWidth] = useState(THIN);
  const [marks, setMarks] = useState(0);

  const ctx = () => canvas.current.getContext('2d');
  const segment = (c, s, from) => {
    c.strokeStyle = c.fillStyle = s.ink;
    c.lineWidth = s.w;
    c.lineCap = c.lineJoin = 'round';
    if (s.pts.length === 1) {
      c.beginPath();
      c.arc(s.pts[0][0], s.pts[0][1], s.w / 2, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.beginPath();
    c.moveTo(...s.pts[Math.max(0, from - 1)]);
    for (let i = Math.max(1, from); i < s.pts.length; i++) c.lineTo(...s.pts[i]);
    c.stroke();
  };
  const repaint = () => {
    const c = ctx();
    c.fillStyle = PAPER;
    c.fillRect(0, 0, SIZE, SIZE);
    strokes.current.forEach((s) => segment(c, s, 0));
  };
  const count = () => {
    setMarks(strokes.current.length);
    onMarks?.(strokes.current.length);
  };

  useEffect(() => {
    repaint();
    pad.current = {
      // Line drawings are small as PNG. A page scribbled solid is smaller as JPEG.
      data: () => {
        const png = canvas.current.toDataURL('image/png');
        return png.length < 200000 ? png : canvas.current.toDataURL('image/jpeg', 0.8);
      },
    };
  }, []);

  const at = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * SIZE), Math.round(((e.clientY - r.top) / r.height) * SIZE)];
  };
  const down = (e) => {
    if (disabled) return;
    e.preventDefault();
    try {
      canvas.current.setPointerCapture(e.pointerId);
    } catch {
      /* some browsers refuse; drawing still works while the finger stays on the page */
    }
    live.current = { ink, w: width, pts: [at(e)] };
    strokes.current.push(live.current);
    segment(ctx(), live.current, 0);
    count();
  };
  const move = (e) => {
    const s = live.current;
    if (!s) return;
    e.preventDefault();
    const p = at(e);
    const last = s.pts[s.pts.length - 1];
    if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 2) return;
    s.pts.push(p);
    segment(ctx(), s, s.pts.length - 1);
  };
  const up = () => (live.current = null);
  const undo = () => {
    strokes.current.pop();
    repaint();
    count();
  };
  const clear = () => {
    strokes.current = [];
    repaint();
    count();
  };

  return html`
    <div class="pad">
      <canvas
        ref=${canvas}
        class="pad-page"
        width=${SIZE}
        height=${SIZE}
        aria-label="Your drawing"
        onPointerDown=${down}
        onPointerMove=${move}
        onPointerUp=${up}
        onPointerCancel=${up}
        onPointerLeave=${up}
      ></canvas>
      <div class="pad-tools">
        <div class="pad-inks" role="group" aria-label="Colour">
          ${INKS.map(
            ([hex, name]) => html`<button type="button" key=${hex} class=${'pad-ink' + (ink === hex ? ' is-on' : '')} style=${`--ink-c:${hex}`} aria-label=${name} aria-pressed=${ink === hex} onClick=${() => setInk(hex)}></button>`
          )}
        </div>
        <button type="button" class=${'pad-tool' + (width === THICK ? ' is-on' : '')} aria-pressed=${width === THICK} onClick=${() => setWidth(width === THICK ? THIN : THICK)}>Thick pen</button>
        <button type="button" class="pad-tool" disabled=${!marks} onClick=${undo}>Undo</button>
        <button type="button" class="pad-tool" disabled=${!marks} onClick=${clear}>Clear</button>
      </div>
    </div>
  `;
}

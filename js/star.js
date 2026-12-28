// The phone of the person the game is about ("the star"). First they give their answers and photos,
// then they invite everyone, then they run the game: they start it, move it on after each answer,
// pick their favourite written answers and rank the players.

import { html, useState, useEffect } from '../vendor/preact-htm.js';
import { useGame, Edge, QR, RankPicker, Notice, Who, Pic, Snap, COVER, ShareCta, rememberMedia, LETTERS, useNow } from './ui.js';
import { needsPrep, prepValid, wantsPhoto, skipped, truthText, truthOf, normOpt, playable, extraQuestions, withExtras, MAX_EXTRA, cardsShown, liveOrder, stateKeyOf, fakesFor } from './questions.js';

const prepSteps = (base) => base.filter(needsPrep);
const stepValid = (q, prep) => prepValid(q, prep[q.id]);
// Answered, or deliberately left out of the game.
const settled = (q, prep) => stepValid(q, prep) || skipped(prep[q.id]);

// When the star's answer to a question is a photo, this is that photo.
const pickedPhoto = (q, prep) => {
  if (wantsPhoto(q)) return stepValid(q, prep) ? prep[q.id].photo : '';
  const t = q.type === 'mc' && needsPrep(q) ? truthOf(q, prep) : null;
  return t ? t.options[t.correct].image || '' : '';
};
import { uid, photoFrom } from './util.js';
import { rememberGame, forgetGame } from './home.js';
import { who } from './subject.js';

// The giver's name, or nothing: a gift made without one is stored as from "Someone".
const giverOf = (w) => (w.from && w.from !== 'Someone' ? w.from : '');

export function Star({ store, code, starKey, joinUrl, tvUrl, homeUrl }) {
  const { game, players, loaded } = useGame(store, code);
  const [secret, setSecret] = useState(null);
  const [denied, setDenied] = useState(false);
  const [prep, setPrep] = useState({});
  const [step, setStep] = useState(-1); // -1 welcome, 0..n-1 questions, n their own question, n+1 review
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(null); // null, 'new', or the id of one of their own questions
  const [saveError, setSaveError] = useState('');
  const [goFor, setGoFor] = useState({ key: '', at: 0 });
  const [gone, setGone] = useState(false);
  const now = useNow(store, 500);
  const state = game?.state || { phase: 'lobby' };
  const stateKey = stateKeyOf(state);

  useEffect(() => {
    store
      .load(code, starKey)
      .then((s) => {
        if (!s) return setDenied(true);
        if (s.role !== 'star') return setDenied(true);
        setSecret(s);
        setPrep(s.prep || {});
        // Keep the way back in on this phone, in case the tab is closed.
        rememberGame({ code, key: starKey, name: who.name, at: Date.now() });
        // For a gift, note once that it was opened.
        if (who.from) store.seen?.(code, starKey).catch(() => {});
      })
      .catch(() => setDenied(true));
  }, []);

  if (gone) return html`<${Notice} title="Your game is deleted">Your answers, the photos and everyone's guesses are gone. <a href=${homeUrl}>Go to the front page</a><//>`;
  if (denied) return html`<${Notice} title="This link isn't right">Open the link from when you made your game. <a href=${homeUrl}>Go to the front page</a><//>`;
  if (!loaded || !secret) return html`<${Notice} title="Opening your game">One moment.<//>`;

  const qs = prepSteps(secret.base);
  const giver = giverOf(who);
  const photoCount = qs.filter(wantsPhoto).length;
  const own = extraQuestions(prep);

  // Ask the TV to move the game on. The request names this exact moment, so it can only count once.
  const going = goFor.key === stateKey;
  const go = async () => {
    setGoFor({ key: stateKey, at: store.now() });
    try {
      if (!(await store.starPick(code, starKey, '_go:' + stateKey, store.now()))) throw new Error('refused');
    } catch {
      setGoFor({ key: '', at: 0 });
    }
  };
  const control = { go, going, stuck: going && now - goFor.at > 6000 };
  const save = async (next) => {
    setPrep(next);
    setSaveError('');
    try {
      const ok = await store.savePrep(code, starKey, next);
      if (!ok) throw new Error('refused');
      return true;
    } catch {
      setSaveError("That didn't save. Check your connection and tap the button again.");
      return false;
    }
  };

  const saveOwn = async (q, answer) => {
    const list = prep._extra || [];
    const _extra = list.some((x) => x.id === q.id) ? list.map((x) => (x.id === q.id ? q : x)) : [...list, q];
    if (await save({ ...prep, _extra, [q.id]: answer })) setAdding(null);
  };
  // Photos are stored one by one, apart from the answers, and an answer keeps only the photo's id.
  const upload = async (dataUrl) => {
    const id =
      'm_' +
      uid()
        .replace(/[^a-z0-9]/gi, '')
        .slice(0, 20);
    if (!(await store.putMedia(code, starKey, id, dataUrl))) throw new Error('refused');
    rememberMedia(id, dataUrl);
    return id;
  };
  // Erase the whole game, for good.
  const erase = async () => {
    if (!confirm(`Delete ${who.name} Trivia? Your answers, the photos and everyone's guesses are erased, and this cannot be undone.`)) return;
    try {
      if (!(await store.remove(code, starKey))) throw new Error('refused');
      forgetGame(code);
      setGone(true);
    } catch {
      setSaveError("That didn't delete. Check your connection and try again.");
    }
  };
  const keeps = html`<${Keeps} onErase=${erase} error=${saveError} />`;
  const removeOwn = async (id) => {
    const { [id]: gone, ...rest } = prep;
    if (await save({ ...rest, _extra: (prep._extra || []).filter((x) => x.id !== id) })) setAdding(null);
  };

  let body;
  if (state.phase !== 'lobby') {
    body = html`<${Judge} store=${store} code=${code} starKey=${starKey} state=${state} questions=${withExtras(secret.base, prep)} prep=${prep} game=${game} players=${players} control=${control} keeps=${keeps} homeUrl=${homeUrl} />`;
  } else if (prep._done && !editing && qs.every((q) => settled(q, prep))) {
    body = html`<${Done} joinUrl=${joinUrl} tvUrl=${tvUrl(secret.hostKey)} tvCode=${code + '-' + secret.hostKey} homeUrl=${homeUrl} players=${players} control=${control} onEdit=${() => (setEditing(true), setStep(qs.length + 1))} keeps=${keeps} />`;
  } else if (adding) {
    const q = own.find((x) => x.id === adding);
    body = html`<${OwnQuestion} key=${adding} q=${q} answer=${q && prep[q.id]} error=${saveError} onCancel=${() => setAdding(null)} onSave=${saveOwn} onRemove=${removeOwn} />`;
  } else if (step < 0 && !prep._done) {
    body = html`
      <section class="star-card star-welcome">
        <div class="gift-hero">
          ${who.cover && html`<${Snap} src=${COVER} alt=${`Photo of ${who.name}`} />`}
          <div>
            <h1 class="wordmark">${who.name} Trivia</h1>
            ${who.from && html`<p class="gift-from">${giver ? `A gift from ${giver}` : 'A gift for you'}</p>`}
          </div>
        </div>
        ${secret.note && html`<blockquote class="gift-note"><p>${secret.note}</p><footer>${giver}</footer></blockquote>`}
        <p>${who.from ? `${giver || 'Someone'} made you a game show, and the subject is you.` : 'This is a game show, and the subject is you.'}</p>
        <p>Everyone will compete to prove who knows you best. First, the game needs your answers.</p>
        <p>${qs.length} quick questions${photoCount ? `, ${['', 'one', 'two', 'three', 'four', 'five'][photoCount] || 'some'} with a photo` : ''}. Skip any you like. Nobody sees your answers until the game.</p>
        <button class="btn" onClick=${() => setStep(firstOpen(qs, prep))}>Start my answers</button>
        <p class="star-hint">You can stop and come back. This phone remembers.</p>
        ${keeps}
      </section>
    `;
  } else if (step >= 0 && step < qs.length) {
    const q = qs[step];
    body = html`
      <${PrepStep}
        key=${q.id}
        q=${q}
        index=${step}
        total=${qs.length}
        initial=${prep[q.id]}
        error=${saveError}
        onBack=${() => setStep(step - 1)}
        upload=${upload}
        onNext=${async (p) => (await save({ ...prep, [q.id]: p })) && setStep(editing ? qs.length + 1 : step + 1)}
        onSkip=${async () => (await save({ ...prep, [q.id]: { skip: true } })) && setStep(editing ? qs.length + 1 : step + 1)}
      />
    `;
  } else if (step === qs.length) {
    // Its own screen, so adding a question is a choice they makes rather than a button they scrolls past.
    body = html`
      <section class="star-card">
        <p class="star-progress">One more thing</p>
        <h1>${own.length ? 'Do you want to add another question?' : 'Do you want to ask everyone a question of your own?'}</h1>
        <p class="star-hint">Something only you know the answer to. They pick from four answers, or guess a number.</p>
        ${
          own.length > 0 &&
          html`
          <ol class="review">
            ${own.map(
              (q) => html`
                <li key=${q.id}>
                  <button type="button" onClick=${() => setAdding(q.id)}>
                    <span class="review-q">${q.prompt}</span>
                    <span class="review-a">${truthText(q, prep)}</span>
                  </button>
                </li>
              `,
            )}
          </ol>
        `
        }
        ${
          own.length < MAX_EXTRA
            ? html`<button type="button" class="btn" onClick=${() => setAdding('new')}>${own.length ? 'Yes, add another' : 'Yes, add a question'}</button>`
            : html`<p class="star-hint">That is the most you can add.</p>`
        }
        <button type="button" class="btn btn-second" onClick=${() => setStep(qs.length + 1)}>${own.length ? "No, that's all" : "No, I don't want to add one"}</button>
        <button type="button" class="btn-quiet" onClick=${() => setStep(qs.length - 1)}>Back</button>
      </section>
    `;
  } else {
    const missing = qs.filter((q) => !settled(q, prep));
    const rounds = playable(withExtras(secret.base, prep), prep).length;
    body = html`
      <section class="star-card">
        <h1>Check your answers</h1>
        <p>Tap any answer to change it. ${missing.length === 0 && `Your game has ${rounds} rounds.`}</p>
        <ol class="review">
          ${qs.map(
            (q, i) => html`
              <li key=${q.id}>
                <button type="button" onClick=${() => setStep(i)}>
                  <span class="review-q">${q.prepPrompt || q.prompt}</span>
                  ${pickedPhoto(q, prep) && html`<${Pic} class="review-img" src=${pickedPhoto(q, prep)} alt="The photo you picked" />`}
                  ${
                    skipped(prep[q.id])
                      ? html`<span class="review-a is-skipped">Skipped. This one is left out of your game.</span>`
                      : (!pickedPhoto(q, prep) || truthText(q, prep)) &&
                        html`<span class=${'review-a' + (stepValid(q, prep) ? '' : ' is-missing')}>${truthText(q, prep) ? (q.prep === 'lie' ? 'Your lie: ' : '') + truthText(q, prep) : 'Not answered yet'}</span>`
                  }
                </button>
              </li>
            `,
          )}
        </ol>
        <h2 class="review-head">Questions of your own</h2>
        ${own.length === 0 && html`<p class="star-hint">You chose not to add one. You can still change your mind.</p>`}
        ${
          own.length > 0 &&
          html`
          <ol class="review">
            ${own.map(
              (q) => html`
                <li key=${q.id}>
                  <button type="button" onClick=${() => setAdding(q.id)}>
                    <span class="review-q">${q.prompt}</span>
                    <span class="review-a">${truthText(q, prep)}</span>
                  </button>
                </li>
              `,
            )}
          </ol>
        `
        }
        ${
          own.length < MAX_EXTRA
            ? html`<button type="button" class="btn-add" onClick=${() => setAdding('new')}>${own.length ? 'Add another question' : 'Add a question of your own'}</button>`
            : html`<p class="star-hint">That is the most you can add.</p>`
        }
        ${saveError && html`<p class="error">${saveError}</p>`}
        <button class="btn" disabled=${missing.length > 0} onClick=${async () => (await save({ ...prep, _done: true })) && setEditing(false)}>
          ${missing.length ? `${missing.length} left to answer or skip` : 'Seal my answers'}
        </button>
      </section>
    `;
  }

  return html`
    <div class="star">
      <${Edge} />
      <main class="star-main">${body}</main>
    </div>
  `;
}

// Where they picks up: their first unanswered question, or the screen after the last one.
const firstOpen = (qs, prep) => {
  const i = qs.findIndex((q) => !settled(q, prep));
  return i < 0 ? qs.length : i;
};

function PrepStep({ q, index, total, initial, error, upload, onBack, onNext, onSkip }) {
  const blank = q.type !== 'mc' ? {} : q.prep === 'write' ? { truth: '', decoys: ['', '', ''] } : q.prep === 'one' ? { truth: '' } : q.prep === 'lie' ? { truths: ['', ''], lie: '' } : {};
  const [p, setP] = useState(initial && !skipped(initial) ? initial : blank);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [numText, setNumText] = useState(initial?.value !== undefined ? String(initial.value) : '');
  const thisYear = new Date().getFullYear();
  const badYear = q.format === 'year' && p.value !== undefined && !(Number.isInteger(p.value) && p.value >= 1850 && p.value <= thisYear);
  const ok = prepValid(q, p) && !badYear;
  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAdding(true);
    setPhotoError('');
    try {
      const id = await upload(await photoFrom(file));
      setP((old) => ({ ...old, photo: id }));
    } catch {
      setPhotoError("That photo didn't go through. Try again, or choose a different one.");
    }
    setAdding(false);
  };
  const skip = async () => {
    setBusy(true);
    await onSkip();
    setBusy(false);
  };
  const next = async () => {
    setBusy(true);
    await onNext(p);
    setBusy(false);
  };
  // Updates build on the latest answer, so filling several boxes quickly never drops one.
  const setDecoy = (i, v) => setP((old) => ({ ...old, decoys: old.decoys.map((d, j) => (j === i ? v : d)) }));
  const typed = q.prep === 'write' ? [p.truth, ...p.decoys] : q.prep === 'lie' ? [p.lie, ...p.truths] : [];
  const dupes = typed.length > 0 && typed.every((s) => s.trim()) && !prepValid(q, p);

  return html`
    <section class="star-card">
      <p class="star-progress">Question ${index + 1} of ${total}</p>
      <progress class="star-bar" max=${total} value=${index + 1}></progress>
      <h1>${q.prepPrompt || q.prompt}</h1>
      ${q.prepHint && html`<p class="star-hint">${q.prepHint}</p>`}
      ${q.note && html`<p class="star-hint">${q.note}</p>`}

      ${
        wantsPhoto(q) &&
        html`
        <div class="shot">
          ${p.photo ? html`<${Pic} class="shot-img" src=${p.photo} alt="The photo you chose" />` : html`<span class="shot-blank" aria-hidden="true"></span>`}
          <label class=${'btn btn-second shot-btn' + (adding ? ' is-busy' : '')}>
            <input type="file" accept="image/*" disabled=${adding} onChange=${pickPhoto} />
            ${adding ? 'Adding your photo' : p.photo ? 'Choose a different photo' : 'Choose a photo'}
          </label>
          ${photoError && html`<p class="error">${photoError}</p>`}
        </div>
        ${
          q.named &&
          html`
          <label class="field">
            <span>${q.nameLabel || 'Their name'}</span>
            <input value=${p.name || ''} onInput=${(e) => setP((old) => ({ ...old, name: e.target.value }))} maxlength="24" autocapitalize="words" />
          </label>
        `
        }
      `
      }

      ${
        q.type === 'mc' &&
        q.prep === 'write' &&
        html`
        <label class="field">
          <span>Your real answer</span>
          <input value=${p.truth} onInput=${(e) => setP((old) => ({ ...old, truth: e.target.value }))} maxlength="60" />
        </label>
        ${p.decoys.map(
          (d, i) => html`
            <label class="field" key=${i}>
              <span>Fake answer ${i + 1}</span>
              <input value=${d} onInput=${(e) => setDecoy(i, e.target.value)} maxlength="60" />
            </label>
          `,
        )}
        ${dupes && html`<p class="error">Two of these are the same. Make all four different.</p>`}
      `
      }

      ${
        q.type === 'mc' &&
        q.prep === 'one' &&
        html`
        <label class="field">
          <span>Your real answer</span>
          <input class=${q.style === 'emoji' ? 'is-emoji' : ''} value=${p.truth || ''} onInput=${(e) => setP({ truth: e.target.value })} maxlength=${q.style === 'emoji' ? 16 : 60} />
        </label>
        <p class="star-hint">${(p.truth || '').trim() ? `The game adds three fakes. Everyone will choose between yours and: ${fakesFor(q, p.truth).join(q.style === 'emoji' ? '  ' : ', ')}.` : 'You only give the real answer. The game adds three fakes.'}</p>
      `
      }

      ${
        q.type === 'mc' &&
        q.prep === 'lie' &&
        html`
        ${p.truths.map(
          (t, i) => html`
            <label class="field" key=${i}>
              <span>True thing ${i + 1}</span>
              <textarea rows="2" maxlength="80" value=${t} onInput=${(e) => setP((old) => ({ ...old, truths: old.truths.map((x, j) => (j === i ? e.target.value : x)) }))}></textarea>
            </label>
          `,
        )}
        <label class="field field-lie">
          <span>Your lie</span>
          <textarea rows="2" maxlength="80" value=${p.lie} onInput=${(e) => setP((old) => ({ ...old, lie: e.target.value }))}></textarea>
        </label>
        ${dupes && html`<p class="error">Two of these are the same. Make all three different.</p>`}
      `
      }

      ${
        q.type === 'mc' &&
        q.prep === 'pick' &&
        html`
        <div class=${'choices' + (q.options.some((o) => normOpt(o).image) ? ' choices-photos' + (q.options.length > 2 ? ' is-big' : '') : '')}>
          ${q.options.map(normOpt).map(
            (o, i) => html`
              <button type="button" key=${i} class=${'choice' + (p.correct === i ? ' is-on' : '')} aria-pressed=${p.correct === i} onClick=${() => setP({ correct: i })}>
                ${o.image ? html`<img src=${o.image} alt=${'Photo ' + LETTERS[i]} />` : null}
                ${o.text ? html`<span>${o.text}</span>` : null}
              </button>
            `,
          )}
        </div>
      `
      }

      ${
        q.type === 'rank' &&
        html`<${RankPicker} items=${q.items.map((text, k) => ({ k, text }))} value=${p.order || []} onChange=${(order) => setP({ order })} top=${q.top || 'Most'} bottom=${q.bottom || 'Least'} />`
      }

      ${
        q.type === 'number' &&
        html`
        <label class="field">
          <span>${q.answerLabel || 'Your answer'}${q.unit ? ` (${q.unit})` : ''}</span>
          <input
            inputmode="decimal"
            value=${numText}
            onInput=${(e) => {
              const text = e.target.value;
              const n = Number(text.replace(/,/g, ''));
              setNumText(text);
              // Keep whatever else belongs to this answer, such as its photo.
              setP(({ value, ...rest }) => (text.trim() !== '' && Number.isFinite(n) ? { ...rest, value: n } : rest));
            }}
          />
        </label>
        ${badYear && html`<p class="error">Type the year as four digits, like 1987.</p>`}
      `
      }

      ${error && html`<p class="error">${error}</p>`}
      <div class="star-nav">
        <button type="button" class="btn-quiet" onClick=${onBack}>Back</button>
        <button type="button" class="btn" disabled=${!ok || busy || adding} onClick=${next}>${busy ? 'Saving' : 'Save and continue'}</button>
      </div>
      <button type="button" class="btn-quiet star-skip" disabled=${busy || adding} onClick=${skip}>Not for you? Skip this one</button>
    </section>
  `;
}

// the star writes a question of their own: the question, how the family answers it, and the right answer.
function OwnQuestion({ q, answer, error, onCancel, onSave, onRemove }) {
  const [prompt, setPrompt] = useState(q?.prompt || '');
  const [type, setType] = useState(q?.type || 'mc');
  const [truth, setTruth] = useState(answer?.truth || '');
  const [decoys, setDecoys] = useState(answer?.decoys || ['', '', '']);
  const [numText, setNumText] = useState(answer?.value !== undefined ? String(answer.value) : '');
  const [busy, setBusy] = useState(false);

  const num = Number(numText.replace(/,/g, ''));
  const p = type === 'mc' ? { truth, decoys } : numText.trim() !== '' && Number.isFinite(num) ? { value: num } : {};
  const shape = type === 'mc' ? { type, prep: 'write' } : { type };
  const ok = prompt.trim().length >= 5 && prepValid(shape, p);
  const dupes = type === 'mc' && [truth, ...decoys].every((s) => s.trim()) && !prepValid(shape, p);
  const looksLikeYear = type === 'number' && Number.isInteger(num) && num >= 1900 && num <= 2100;

  const run = async (fn) => {
    setBusy(true);
    await fn();
    setBusy(false);
  };
  const submit = () =>
    run(() =>
      onSave(
        { id: q?.id || 'star-' + uid(), type, prompt: prompt.trim(), ...(looksLikeYear ? { format: 'year' } : {}) },
        type === 'mc' ? { truth: truth.trim(), decoys: decoys.map((d) => d.trim()) } : p,
      ),
    );

  return html`
    <section class="star-card">
      <p class="star-progress">A question of your own</p>
      <h1>${q ? 'Change your question' : 'Ask them something'}</h1>
      <label class="field">
        <span>Your question</span>
        <textarea rows="2" maxlength="110" value=${prompt} onInput=${(e) => setPrompt(e.target.value)} placeholder="What was the name of my first pet?"></textarea>
      </label>
      <fieldset class="kind">
        <legend>How do they answer?</legend>
        <div class="choices">
          <button type="button" class=${'choice' + (type === 'mc' ? ' is-on' : '')} aria-pressed=${type === 'mc'} onClick=${() => setType('mc')}><span>They pick from four answers</span></button>
          <button type="button" class=${'choice' + (type === 'number' ? ' is-on' : '')} aria-pressed=${type === 'number'} onClick=${() => setType('number')}><span>They guess a number, closest wins</span></button>
        </div>
      </fieldset>

      ${
        type === 'mc' &&
        html`
        <label class="field">
          <span>The real answer</span>
          <input value=${truth} onInput=${(e) => setTruth(e.target.value)} maxlength="60" />
        </label>
        ${decoys.map(
          (d, i) => html`
            <label class="field" key=${i}>
              <span>Fake answer ${i + 1}</span>
              <input value=${d} onInput=${(e) => setDecoys((old) => old.map((x, j) => (j === i ? e.target.value : x)))} maxlength="60" />
            </label>
          `,
        )}
        ${dupes && html`<p class="error">Two of these are the same. Make all four different.</p>`}
      `
      }
      ${
        type === 'number' &&
        html`
        <label class="field">
          <span>The real answer</span>
          <input inputmode="decimal" value=${numText} onInput=${(e) => setNumText(e.target.value)} />
        </label>
      `
      }

      ${error && html`<p class="error">${error}</p>`}
      <div class="star-nav">
        <button type="button" class="btn-quiet" onClick=${onCancel}>Cancel</button>
        <button type="button" class="btn" disabled=${!ok || busy} onClick=${submit}>${busy ? 'Saving' : q ? 'Save my question' : 'Add this question'}</button>
      </div>
      ${q && html`<button type="button" class="btn-quiet" disabled=${busy} onClick=${() => run(() => onRemove(q.id))}>Remove this question</button>`}
    </section>
  `;
}

// The button that moves the game on. The TV does the work, so if it is closed nothing happens.
const GoButton = ({ label, control, disabled }) => html`
  <button class="btn star-go" disabled=${disabled || control.going} onClick=${control.go}>${control.going ? 'One moment' : label}</button>
  ${control.stuck && html`<p class="star-hint">Nothing happening? Check that the game is open on the TV.</p>`}
`;

// What is stored, said plainly, with the way to erase it.
function Keeps({ onErase, error }) {
  return html`
    <details class="keeps">
      <summary>What is kept, and how to delete it</summary>
      <p>Your first name, answers and photos${who.from ? `, and what ${giverOf(who) || 'the giver'} added` : ''}. Players' first names and selfies.</p>
      <p>Only people with the link can see it. No account, no adverts.</p>
      <p>Deleted 45 days after the game was last used. Or now:</p>
      ${error && html`<p class="error">${error}</p>`}
      <button type="button" class="btn btn-second btn-danger" onClick=${onErase}>Delete this game</button>
    </details>
  `;
}

function Done({ joinUrl, tvUrl, tvCode, homeUrl, players, control, onEdit, keeps }) {
  const [copied, setCopied] = useState('');
  const share = async (what, data) => {
    try {
      if (navigator.share) return await navigator.share(data);
      await navigator.clipboard.writeText(data.url);
      setCopied(what);
    } catch {
      /* the share sheet was closed */
    }
  };
  const invite = html`
    <p>${players.length ? 'Anyone still to join can scan this, or you can send them the link.' : 'Now invite everyone. Send them the link, or let them scan this.'}</p>
    <${QR} text=${joinUrl} label="Scan to join the game" />
    <button class="btn btn-second" onClick=${() => share('join', { title: `${who.name} Trivia`, text: 'Join my trivia game. It is all about me.', url: joinUrl })}>
      ${copied === 'join' ? 'Link copied' : 'Send the link to everyone'}
    </button>
  `;
  return html`
    <section class="star-card star-done">
      <h1>Your answers are sealed</h1>
      ${!players.length && invite}
      <h2 class="star-sub">${players.length ? `${players.length} in the game` : 'Nobody has joined yet'}</h2>
      ${players.length > 0 && html`<div class="star-joined">${players.map((p) => html`<${Who} key=${p.id} player=${p} />`)}</div>`}
      <${GoButton} label=${players.length ? 'Start the game' : 'Waiting for players'} control=${control} disabled=${!players.length} />
      <p class="star-hint">Keep this page open: you run the game from this phone. Start when everyone is in and the TV is on.</p>

      <div class="tv-how">
        <h2 class="star-sub">Put the game on the TV</h2>
        <p>On a laptop plugged into the TV, open <b>${homeUrl
          .replace(/^https?:\/\//, '')
          .replace(/\?.*$/, '')
          .replace(/\/$/, '')}</b>, choose “Type the TV code”, and type this:</p>
        <p class="tv-code">${tvCode}</p>
        <button class="btn btn-second" onClick=${() => share('tv', { title: `${who.name} Trivia on the TV`, text: 'Open this on the laptop plugged into the TV.', url: tvUrl })}>
          ${copied === 'tv' ? 'Link copied' : 'Or send the TV link to that laptop'}
        </button>
        <p class="star-hint">Keep the TV code to yourself. Whoever has it can run the game.</p>
      </div>

      ${players.length > 0 && invite}
      <button class="btn-quiet" onClick=${onEdit}>Change my answers</button>
      ${keeps}
    </section>
  `;
}

function Judge({ store, code, starKey, state, questions, prep, game, players, control, keeps, homeUrl }) {
  // the star's choice belongs to one question. Keeping the question with it means a choice from the
  // last question can never leak into the next one.
  const [picked, setPicked] = useState({ key: '', value: null });
  const [sentFor, setSentFor] = useState('');
  const [error, setError] = useState('');
  const key = state.q ? state.q.id + ':' + state.startsAt : '';
  const now = useNow(store, 250);
  const choice = picked.key === key ? picked.value : null;
  const setChoice = (value) => setPicked({ key, value });
  const full = state.q ? playable(questions, prep).find((q) => q.id === state.q.id) : null;
  const mine = full && needsPrep(full) && full.type === 'mc' ? truthOf(full, prep)?.correct : undefined;
  const self = !!state.q?.self;
  const said = full && needsPrep(full) && !self && full.type !== 'short' && !(full.type === 'mc' && pickedPhoto(full, prep)) ? truthText(full, prep) : '';
  const saidLabel = full?.prep === 'lie' ? 'Your lie' : 'You said';
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  // A ranking round: they puts the people playing in order, right now, while they guess their spot.
  const myOrder = self ? state.reveal?.order || (Array.isArray(choice) ? choice : []) : [];
  const orderList = html`<ol class="star-order">${myOrder.map((id, i) => html`<li key=${id}><span>${i + 1}</span><${Who} player=${byId[id]} /></li>`)}</ol>`;
  const ranking = () => {
    if (sentFor === key)
      return html`<section class="star-card"><h1>Locked in</h1><p>Your order goes up on the TV as soon as everyone has guessed their spot. Be ready to defend it.</p>${orderList}</section>`;
    const order = Array.isArray(choice) ? choice : [];
    return html`
      <section class="star-card">
        <p class="star-progress">Question ${state.qi + 1} of ${state.total}</p>
        <h1>${state.q.starPrompt || state.q.prompt}</h1>
        <ol class="star-steps">
          <li>Tap your ${state.q.top.toLowerCase()}.</li>
          <li>Keep tapping, in order, until everyone has a number.</li>
          <li>Tap “This is my order”.</li>
        </ol>
        <p class="star-hint">Each of them is guessing the number you give them. Be ready to defend it.</p>
        <${RankPicker} items=${state.q.items} value=${order} onChange=${setChoice} top=${state.q.top} bottom=${state.q.bottom} />
        ${error && html`<p class="error">${error}</p>`}
        <button class="btn" disabled=${!liveOrder(state.q, { order })} onClick=${pick}>This is my order</button>
      </section>
    `;
  };

  const pick = async () => {
    setError('');
    try {
      const ok = await store.starPick(code, starKey, state.q.id, self ? { order: choice } : choice);
      if (!ok) throw new Error('refused');
      setSentFor(key);
    } catch {
      setError("That didn't send. Tap the button again.");
    }
  };

  if (self && (state.phase === 'question' || state.phase === 'judging')) return ranking();
  if (state.phase === 'judging') {
    if (sentFor === key) return html`<section class="star-card"><h1>Chosen</h1><p>Look at the TV to see who wrote it.</p></section>`;
    const up = cardsShown(state, now);
    const allUp = up >= (state.shortAnswers || []).length;
    return html`
      <section class="star-card">
        <p class="star-progress">You are the judge</p>
        <h1>${state.q.prompt}</h1>
        ${state.q.image && html`<${Pic} class="star-pic" src=${state.q.image} />`}
        <p class="star-hint">${allUp ? `Tap your favourite. You won't see who ${state.q.draw ? 'drew' : 'wrote'} it until you choose.` : `The ${state.q.draw ? 'drawings' : 'answers'} are going up on the TV one at a time. ${state.q.draw ? 'Watch' : 'Read'} along.`}</p>
        <div class=${'choices' + (state.q.draw ? ' choices-drawings' : '')}>
          ${(state.shortAnswers || [])
            .slice(0, up)
            .map(
              (a) =>
                html`<button type="button" key=${a.k} class=${'choice' + (choice === a.k ? ' is-on' : '')} aria-pressed=${choice === a.k} onClick=${() => setChoice(a.k)}>${state.q.draw ? html`<${Pic} src=${a.text} alt="A drawing" />` : html`<span>${a.text}</span>`}</button>`,
            )}
        </div>
        ${error && html`<p class="error">${error}</p>`}
        <button class="btn" disabled=${choice === null || !allUp} onClick=${pick}>This one is my favourite</button>
      </section>
    `;
  }
  if (state.phase === 'question') {
    const photos = state.q.type === 'mc' && state.q.options.some((o) => o.image);
    return html`
      <section class="star-card">
        <p class="star-progress">Question ${state.qi + 1} of ${state.total}</p>
        <h1>${state.q.prompt}</h1>
        ${
          state.q.type === 'short'
            ? html`<p>${state.q.draw ? 'They are all drawing you right now. Strike a pose. You pick your favourite next.' : 'They are writing their answers. You pick your favourite next.'}</p>${state.q.image && html`<${Pic} class="star-pic" src=${state.q.image} />`}`
            : photos
              ? html`
                  <p>${mine === undefined ? 'They are choosing between these right now.' : 'They are guessing which one you picked.'}</p>
                  <div class=${'star-photos' + (state.q.options.length > 2 ? ' is-grid' : '')}>
                    ${state.q.options.map(
                      (o, i) => html`
                        <figure key=${o.k} class=${o.k === mine ? 'is-mine' : ''}>
                          <img src=${o.image} alt=${'Photo ' + LETTERS[i]} />
                          <figcaption>${LETTERS[i]}${o.k === mine ? ', your pick' : ''}</figcaption>
                        </figure>
                      `,
                    )}
                  </div>
                `
              : html`<p>They are answering now.</p>${state.q.image && html`<${Pic} class="star-pic" src=${state.q.image} />`}${said && html`<p class="star-said">${saidLabel}: <b>${said}</b></p>`}`
        }
      </section>
    `;
  }
  if (state.phase === 'final') {
    return html`<section class="star-card"><h1 class="wordmark">That's the game</h1><p>The scores are going up on the TV.</p><p>${game.meta?.closing || 'Thank you for playing.'}</p><${ShareCta} url=${homeUrl} result=${{ name: who.name, star: true, players: players.length }} onShared=${() => store.shared?.().catch(() => {})} />${keeps}</section>`;
  }
  // The answer is up on the TV. Nothing moves until the star says so.
  const last = state.qi >= state.total - 1;
  if (state.reveal?.secret) {
    return html`
      <section class="star-card">
        <h1>Look at the TV</h1>
        <p>This one is for you.</p>
        <p class="star-hint">Take your time. Tap when you are ready to see the scores.</p>
        <${GoButton} label=${last ? 'Show the final scores' : 'Next question'} control=${control} />
      </section>
    `;
  }
  const won = state.reveal?.answers?.find((a) => a.k === state.reveal.pick);
  return html`
    <section class="star-card">
      <p class="star-progress">Question ${state.qi + 1} of ${state.total}</p>
      <h1>The answer is on the TV</h1>
      ${said && html`<p class="star-said">${saidLabel}: <b>${said}</b></p>`}
      ${won && (state.q.draw ? html`<p>Your favourite:</p><${Pic} class="star-pic star-drawing" src=${won.text} alt="The drawing you picked" />` : html`<p class="star-said">Your favourite: <b>${won.text}</b></p>`)}
      ${self && myOrder.length > 0 && html`<p>Your list. The stickers on the TV show where they each thought they were.</p>${orderList}`}
      <p class="star-hint">Take your time. Tap when the room is ready to move on.</p>
      <${GoButton} label=${last ? 'Show the final scores' : 'Next question'} control=${control} />
    </section>
  `;
}

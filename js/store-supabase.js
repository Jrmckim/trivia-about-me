// Real backend. Nothing is read from the database directly: every call goes through a database
// function that needs the game's code, or one of its keys. See supabase/schema.sql.

export function createSupabaseStore(cfg) {
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let offset = 0; // server clock minus this device's clock, so every countdown agrees

  async function rpc(fn, args) {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data;
  }

  async function syncClock() {
    try {
      const t0 = Date.now();
      const server = Number(await rpc('mt_now'));
      const t1 = Date.now();
      offset = server - (t0 + t1) / 2;
    } catch {
      /* keep the last offset */
    }
  }

  // Each screen listens on its game's channel. When anything changes, whoever changed it sends a
  // one-word nudge, and every screen fetches the game again straight away.
  const channels = new Map();
  const nudge = (code) => {
    const ch = channels.get(code);
    if (ch) ch.send({ type: 'broadcast', event: 'changed', payload: {} }).catch(() => {});
  };
  // Run a change, then tell the other screens.
  const then = async (code, call) => {
    const out = await call;
    nudge(code);
    return out;
  };

  return {
    now: () => Date.now() + offset,
    async init() {
      await syncClock();
      setInterval(syncClock, 60000);
    },
    async getGame(code) {
      return (await rpc('mt_watch', { p_code: code }))?.game || null;
    },

    // Nudges when they arrive, plus a steady poll so a dropped socket or a phone waking from sleep
    // never leaves anyone stuck on an old screen.
    watch(code, cb) {
      let dead = false;
      let running = false;
      let again = false;
      const pull = async () => {
        if (dead) return;
        if (running) {
          again = true;
          return;
        }
        running = true;
        try {
          const now = await rpc('mt_watch', { p_code: code });
          if (!dead) cb({ game: now?.game || null, players: now?.players || [] });
        } catch {
          /* offline for a moment: the next poll retries */
        }
        running = false;
        if (again) {
          again = false;
          pull();
        }
      };
      const channel = sb.channel('mt-' + code, { config: { broadcast: { self: false } } }).on('broadcast', { event: 'changed' }, pull).subscribe();
      channels.set(code, channel);
      const timer = setInterval(pull, 2000);
      const wake = () => document.visibilityState === 'visible' && pull();
      document.addEventListener('visibilitychange', wake);
      pull();
      return () => {
        dead = true;
        clearInterval(timer);
        document.removeEventListener('visibilitychange', wake);
        channels.delete(code);
        sb.removeChannel(channel);
      };
    },

    // A new game about `name`: { code, hostKey, starKey }.
    create: (name) => rpc('mt_start', { p_name: name }),
    // The same, made as a gift: `from` is the giver's name; `note` and `photo` are optional.
    gift: ({ name, from, note, photo }) => rpc('mt_gift', { p_name: name, p_from: from, p_note: note || null, p_photo: photo || null }),
    // Someone opened the front page. Adds one to a daily total and sends nothing about them.
    visit: () => rpc('mt_visit', {}),
    // Someone tapped the share button when a game ended. Adds one to a daily total.
    shared: () => rpc('mt_shared', {}),
    // The person a gift is for has opened it.
    seen: (code, key) => rpc('mt_seen', { p_code: code, p_key: key }),
    // The star erases the game and everything in it.
    remove: (code, key) => then(code, rpc('mt_delete', { p_code: code, p_key: key })),
    load: (code, key) => rpc('mt_load', { p_code: code, p_key: key }),
    savePrep: (code, key, prep) => then(code, rpc('mt_save_prep', { p_code: code, p_key: key, p_prep: prep })),
    putMedia: (code, key, id, data) => rpc('mt_media_put', { p_code: code, p_key: key, p_id: id, p_data: data }),
    putDrawing: (code, pid, id, data) => rpc('mt_draw_put', { p_code: code, p_pid: pid, p_id: id, p_data: data }),
    media: (code, id) => rpc('mt_media_get', { p_code: code, p_id: id }),
    setState: (code, key, state) => then(code, rpc('mt_set_state', { p_code: code, p_key: key, p_state: state })),
    join: (code, player) => then(code, rpc('mt_join', { p_code: code, p_id: player.id, p_name: player.name, p_emoji: player.emoji, p_photo: player.photo || null })),
    // Selfies, fetched only when a screen meets a face it has not seen yet.
    photos: async (code) => (await rpc('mt_photos', { p_code: code })) || [],
    answer: (code, qid, pid, value) => rpc('mt_answer', { p_code: code, p_qid: qid, p_pid: pid, p_value: value }),
    answers: async (code, key) => (await rpc('mt_answers', { p_code: code, p_key: key })) || [],
    starPick: (code, key, qid, value) => rpc('mt_star_pick', { p_code: code, p_key: key, p_qid: qid, p_value: value }),
    kick: (code, key, pid) => then(code, rpc('mt_kick', { p_code: code, p_key: key, p_pid: pid })),
    reset: (code, key, wipePrep) => then(code, rpc('mt_reset', { p_code: code, p_key: key, p_wipe_prep: !!wipePrep })),
  };
}

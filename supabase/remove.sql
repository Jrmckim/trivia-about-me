-- Removes everything Trivia About Me added to the database. This deletes every game and the usage counts.
drop view if exists public.mt_usage;
drop function if exists public.mt_now(), public.mt_rand(int), public.mt_role(text, text), public.mt_count(text),
  public.mt_mark(text, text, text), public.mt_new(text, boolean), public.mt_create(text), public.mt_start(text),
  public.mt_gift(text, text, text, text), public.mt_visit(), public.mt_shared(), public.mt_seen(text, text), public.mt_delete(text, text),
  public.mt_watch(text), public.mt_photos(text), public.mt_load(text, text), public.mt_save_prep(text, text, jsonb),
  public.mt_media_put(text, text, text, text), public.mt_draw_put(text, text, text, text), public.mt_media_get(text, text),
  public.mt_set_state(text, text, jsonb),
  public.mt_join(text, text, text, text, text), public.mt_answer(text, text, text, jsonb), public.mt_answers(text, text),
  public.mt_star_pick(text, text, text, jsonb), public.mt_kick(text, text, text), public.mt_reset(text, text, boolean);
drop table if exists public.mt_stats, public.mt_media, public.mt_answers, public.mt_players, public.mt_secrets, public.mt_games;

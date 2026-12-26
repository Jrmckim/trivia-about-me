-- Trivia About Me: tables and functions. Run once in a Supabase project. Safe to run again.
--
-- The questions themselves live in the code (content/questions.js). This holds only what changes:
-- each game's name, the star's answers and photos, who joined, what they guessed, and where the
-- game is up to. It also keeps a daily count of how much the site is used: numbers only, with
-- nothing in them about any person or any game.
--
-- Nothing here can be read or written directly. Every table has row level security on and no
-- policies, so the only way in is through the functions below, and each one needs the game's code
-- (to play) or one of its two keys (the TV's, or the star's). A game is visible only to someone
-- who was given its link.

create table if not exists public.mt_games (
  code    text primary key,
  name    text   not null,
  state   jsonb  not null default '{"phase":"lobby"}'::jsonb,
  created bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  updated bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint
);

create table if not exists public.mt_secrets (
  code      text primary key references public.mt_games(code) on delete cascade,
  host_key  text  not null,
  star_key  text  not null,
  prep      jsonb not null default '{}'::jsonb,  -- the star's answers
  removed   jsonb not null default '[]'::jsonb   -- ids of players removed from the TV; they stay out until a reset
);

create table if not exists public.mt_players (
  game   text   not null references public.mt_games(code) on delete cascade,
  id     text   not null,
  name   text   not null,
  emoji  text   not null default '🙂',
  photo  text,  -- a small selfie as a data: URL; emoji then holds its short code
  joined bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  primary key (game, id)
);

create table if not exists public.mt_answers (
  game  text   not null references public.mt_games(code) on delete cascade,
  qid   text   not null,
  pid   text   not null,
  value jsonb  not null,
  at    bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  primary key (game, qid, pid)
);

-- Photos the star uploads for their own questions, each as a data: URL under a random id.
create table if not exists public.mt_media (
  game text not null references public.mt_games(code) on delete cascade,
  id   text not null,
  data text not null,
  primary key (game, id)
);

-- A game given as a gift: who it is from, whether they added a photo of the person (kept with the
-- photos as 'm_cover'), and the note they wrote, which only the person it is for can read.
alter table public.mt_games   add column if not exists gift_from text;
alter table public.mt_games   add column if not exists cover boolean not null default false;
alter table public.mt_secrets add column if not exists gift_note text;
-- Things that are counted once per game (opened, answers finished, started, finished).
alter table public.mt_secrets add column if not exists marks jsonb not null default '{}'::jsonb;

-- How much the site is used: one row per day and kind of event, holding a number and nothing else.
create table if not exists public.mt_stats (
  day   date   not null,
  event text   not null,
  n     bigint not null default 0,
  primary key (day, event)
);

alter table public.mt_games   enable row level security;
alter table public.mt_secrets enable row level security;
alter table public.mt_players enable row level security;
alter table public.mt_answers enable row level security;
alter table public.mt_media   enable row level security;
alter table public.mt_stats   enable row level security;
revoke all on public.mt_games, public.mt_secrets, public.mt_players, public.mt_answers, public.mt_media, public.mt_stats from anon, authenticated;

-- The totals, to read in the Supabase dashboard: select * from mt_usage;
create or replace view public.mt_usage with (security_invoker = true) as
  select event,
         sum(n)::bigint as total,
         coalesce(sum(n) filter (where day > (now() at time zone 'utc')::date - 7), 0)::bigint  as last_7_days,
         coalesce(sum(n) filter (where day > (now() at time zone 'utc')::date - 30), 0)::bigint as last_30_days,
         min(day) as first_day,
         max(day) as last_day
  from public.mt_stats group by event;
revoke all on public.mt_usage from anon, authenticated;

create or replace function public.mt_now() returns bigint
language sql volatile set search_path = '' as $$
  select (extract(epoch from clock_timestamp()) * 1000)::bigint;
$$;

-- n random characters that are hard to mix up when read off one screen and typed into another.
create or replace function public.mt_rand(n int) returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + (get_byte(b, i) % 31), 1), '')
  from (select sha256((gen_random_uuid()::text || gen_random_uuid()::text)::bytea) as b) x,
       generate_series(0, least(n, 32) - 1) as i;
$$;

-- Adds one to today's count of an event. Counting must never get in the way of a game, so any
-- failure here is swallowed.
create or replace function public.mt_count(p_event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.mt_stats (day, event, n) values ((now() at time zone 'utc')::date, p_event, 1)
  on conflict (day, event) do update set n = public.mt_stats.n + 1;
exception when others then null;
end $$;

-- Counts an event the first time it happens in a game, and never again for that game.
create or replace function public.mt_mark(p_code text, p_mark text, p_event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.mt_secrets set marks = marks || jsonb_build_object(p_mark, true) where code = p_code and not marks ? p_mark;
  if found then perform public.mt_count(p_event); end if;
exception when others then null;
end $$;

create or replace function public.mt_role(p_code text, p_key text) returns text
language sql stable security definer set search_path = '' as $$
  select case when s.host_key = p_key then 'host' when s.star_key = p_key then 'star' end
  from public.mt_secrets s where s.code = p_code;
$$;

-- A new game about p_name. Returns its code and its two keys. Old games are cleared out here too:
-- anything untouched for 45 days goes, with its answers, selfies and photos.
-- With p_named the person's name goes into the code, so their link reads as theirs.
create or replace function public.mt_new(p_name text, p_named boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := left(trim(coalesce(p_name, '')), 24);
  -- The name goes into the link, in plain letters: "José" makes jose-k7x2mq.
  v_slug text := left(regexp_replace(lower(translate(v_name,
                   'ÀÁÂÃÄÅàáâãäåÈÉÊËèéêëÌÍÎÏìíîïÒÓÔÕÖòóôõöÙÚÛÜùúûüÇçÑñ',
                   'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')), '[^a-z0-9]', '', 'g'), 12);
  v_code text;
  v_host text := public.mt_rand(8);
  v_star text := public.mt_rand(20);
begin
  if length(v_name) = 0 then return null; end if;
  delete from public.mt_games where updated < public.mt_now() - 45::bigint * 86400000;
  -- A brake on someone making games in bulk.
  if (select count(*) from public.mt_games where created > public.mt_now() - 3600000) >= 300 then return null; end if;
  loop
    v_code := case when p_named and v_slug <> '' then v_slug || '-' else '' end || public.mt_rand(6);
    exit when not exists (select 1 from public.mt_games where code = v_code);
  end loop;
  insert into public.mt_games (code, name) values (v_code, v_name);
  insert into public.mt_secrets (code, host_key, star_key) values (v_code, v_host, v_star);
  perform public.mt_count('game_made');
  return jsonb_build_object('code', v_code, 'hostKey', v_host, 'starKey', v_star);
end $$;

-- Someone making a game about themself.
create or replace function public.mt_start(p_name text) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select public.mt_new(p_name, true);
$$;

-- The same, with a code that is random letters only. Kept for phones still running an older copy of the site.
create or replace function public.mt_create(p_name text) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select public.mt_new(p_name, false);
$$;

-- A game made as a gift for p_name, from p_from, with an optional note and photo of them.
-- Returns what mt_start returns: the giver passes the star's link on, and the game is theirs.
create or replace function public.mt_gift(p_name text, p_from text, p_note text, p_photo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb;
  v_code text;
  v_photo boolean := p_photo is not null;
begin
  if v_photo and (p_photo not like 'data:image/%' or length(p_photo) > 550000) then return null; end if;
  v := public.mt_new(p_name, true);
  if v is null then return null; end if;
  v_code := v->>'code';
  update public.mt_games set gift_from = coalesce(nullif(left(trim(coalesce(p_from, '')), 24), ''), 'Someone'), cover = v_photo where code = v_code;
  update public.mt_secrets set gift_note = nullif(left(trim(coalesce(p_note, '')), 280), '') where code = v_code;
  if v_photo then insert into public.mt_media (game, id, data) values (v_code, 'm_cover', p_photo); end if;
  perform public.mt_count('gift_made');
  return v;
end $$;

-- Someone opened the front page. Their browser sends this once a day, and nothing about them.
create or replace function public.mt_visit() returns void
language sql volatile security definer set search_path = '' as $$
  select public.mt_count('visit');
$$;

-- Someone tapped the share button when a game ended.
create or replace function public.mt_shared() returns void
language sql volatile security definer set search_path = '' as $$
  select public.mt_count('share_tapped');
$$;

-- The person a gift is for has opened it. Counted once.
create or replace function public.mt_seen(p_code text, p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is distinct from 'star' then return false; end if;
  if exists (select 1 from public.mt_games where code = p_code and gift_from is not null) then
    perform public.mt_mark(p_code, 'opened', 'gift_opened');
  end if;
  return true;
end $$;

-- The star erases their game: the answers, photos, players and everything else, at once.
create or replace function public.mt_delete(p_code text, p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is distinct from 'star' then return false; end if;
  delete from public.mt_games where code = p_code;
  perform public.mt_count('game_deleted');
  return true;
end $$;

-- What every screen follows: where the game is up to, and who is in it. Null if there is no such game.
create or replace function public.mt_watch(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'game', jsonb_build_object('code', g.code, 'name', g.name, 'state', g.state, 'updated', g.updated, 'from', g.gift_from, 'cover', g.cover),
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'emoji', p.emoji, 'joined', p.joined) order by p.joined)
                         from public.mt_players p where p.game = g.code), '[]'::jsonb))
  from public.mt_games g where g.code = p_code;
$$;

-- Selfies, fetched only when a screen meets a face it has not seen yet.
create or replace function public.mt_photos(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('emoji', p.emoji, 'photo', p.photo)), '[]'::jsonb)
  from public.mt_players p where p.game = p_code and p.photo is not null;
$$;

-- The star also gets the TV's key, so their phone can say how to put the game on the TV.
create or replace function public.mt_load(p_code text, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', public.mt_role(p_code, p_key), 'prep', s.prep)
         || case when public.mt_role(p_code, p_key) = 'star' then jsonb_build_object('hostKey', s.host_key, 'note', s.gift_note) else '{}'::jsonb end
  from public.mt_secrets s
  where s.code = p_code and public.mt_role(p_code, p_key) is not null;
$$;

create or replace function public.mt_save_prep(p_code text, p_key text, p_prep jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is null or pg_column_size(p_prep) > 100000 then return false; end if;
  update public.mt_secrets set prep = p_prep where code = p_code;
  update public.mt_games set updated = public.mt_now() where code = p_code;
  if p_prep->'_done' = 'true'::jsonb then perform public.mt_mark(p_code, 'sealed', 'answers_finished'); end if;
  return true;
end $$;

-- One of the star's photos. At most 12 a game, each under about 400 KB.
create or replace function public.mt_media_put(p_code text, p_key text, p_id text, p_data text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is null then return false; end if;
  if p_id !~ '^m_[a-z0-9]{8,32}$' or p_data not like 'data:image/%' or length(p_data) > 550000 then return false; end if;
  if (select count(*) from public.mt_media where game = p_code) >= 12 then
    -- Make room by dropping photos no answer points at any more.
    delete from public.mt_media m where m.game = p_code and m.id <> 'm_cover'
      and not exists (select 1 from public.mt_secrets s where s.code = p_code and s.prep::text like '%' || m.id || '%');
    if (select count(*) from public.mt_media where game = p_code) >= 12 then return false; end if;
  end if;
  insert into public.mt_media (game, id, data) values (p_code, p_id, p_data)
  on conflict (game, id) do update set data = excluded.data;
  return true;
end $$;

-- A player's drawing for a drawing round. It is kept with the photos, under an id their phone makes
-- up, and only while a drawing round is open. Drawings are cleared when the game is reset.
create or replace function public.mt_draw_put(p_code text, p_pid text, p_id text, p_data text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_id !~ '^m_draw_[a-z0-9]{8,32}$' or p_data not like 'data:image/%' or length(p_data) > 300000 then return false; end if;
  if not exists (select 1 from public.mt_players where game = p_code and id = p_pid) then return false; end if;
  if not exists (select 1 from public.mt_games where code = p_code
                 and state->>'phase' = 'question' and state->'q'->>'draw' = 'true') then return false; end if;
  if (select count(*) from public.mt_media where game = p_code and id like 'm\_draw\_%') >= 80 then return false; end if;
  insert into public.mt_media (game, id, data) values (p_code, p_id, p_data)
  on conflict (game, id) do update set data = excluded.data;
  return true;
end $$;

-- Anyone in the game can fetch a photo once they know its id, which a question only gives away when it starts.
create or replace function public.mt_media_get(p_code text, p_id text) returns text
language sql stable security definer set search_path = '' as $$
  select m.data from public.mt_media m where m.game = p_code and m.id = p_id;
$$;

create or replace function public.mt_set_state(p_code text, p_key text, p_state jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is distinct from 'host' or pg_column_size(p_state) > 200000 then return false; end if;
  update public.mt_games set state = p_state, updated = public.mt_now() where code = p_code;
  if p_state->>'phase' <> 'lobby' then perform public.mt_mark(p_code, 'started', 'game_started'); end if;
  if p_state->>'phase' = 'final' then perform public.mt_mark(p_code, 'finished', 'game_finished'); end if;
  return true;
end $$;

-- A player's face is either a drawn one (p_emoji is its id) or a selfie (p_photo holds the
-- picture and p_emoji a short code for it).
create or replace function public.mt_join(p_code text, p_id text, p_name text, p_emoji text, p_photo text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_new boolean;
begin
  if not exists (select 1 from public.mt_games where code = p_code) then return false; end if;
  if p_id = 'star' or length(p_id) > 64 or length(trim(p_name)) = 0 then return false; end if;
  if exists (select 1 from public.mt_secrets where code = p_code and removed ? p_id) then return false; end if;
  if (select count(*) from public.mt_players where game = p_code) >= 40
     and not exists (select 1 from public.mt_players where game = p_code and id = p_id) then return false; end if;
  v_new := not exists (select 1 from public.mt_players where game = p_code and id = p_id);
  insert into public.mt_players (game, id, name, emoji, photo)
  values (p_code, p_id, left(trim(p_name), 24), left(coalesce(p_emoji, '🙂'), 8),
          case when p_photo like 'data:image/%' and length(p_photo) <= 60000 then p_photo end)
  on conflict (game, id) do update set name = excluded.name, emoji = excluded.emoji, photo = excluded.photo;
  if v_new then perform public.mt_count('player_joined'); end if;
  return true;
end $$;

-- 'ok' = recorded, 'dup' = this player already answered, 'late' = the question is closed.
create or replace function public.mt_answer(p_code text, p_qid text, p_pid text, p_value jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if pg_column_size(p_value) > 2000 then return 'late'; end if;
  if not exists (select 1 from public.mt_players where game = p_code and id = p_pid) then return 'late'; end if;
  if not exists (select 1 from public.mt_games where code = p_code
                 and state->>'phase' = 'question' and state->'q'->>'id' = p_qid) then return 'late'; end if;
  insert into public.mt_answers (game, qid, pid, value) values (p_code, p_qid, p_pid, p_value)
  on conflict do nothing;
  get diagnostics n = row_count;
  return case when n = 1 then 'ok' else 'dup' end;
end $$;

create or replace function public.mt_answers(p_code text, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('qid', a.qid, 'pid', a.pid, 'value', a.value, 'at', a.at)), '[]'::jsonb)
  from public.mt_answers a
  where a.game = p_code and public.mt_role(p_code, p_key) = 'host';
$$;

-- What the star does on their phone during the game: move it on, pick a favourite, rank the players.
create or replace function public.mt_star_pick(p_code text, p_key text, p_qid text, p_value jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is null or pg_column_size(p_value) > 8000 then return false; end if;
  insert into public.mt_answers (game, qid, pid, value) values (p_code, left(p_qid, 120), 'star', p_value)
  on conflict (game, qid, pid) do update set value = excluded.value, at = public.mt_now();
  return true;
end $$;

create or replace function public.mt_kick(p_code text, p_key text, p_pid text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is distinct from 'host' then return false; end if;
  delete from public.mt_players where game = p_code and id = p_pid;
  update public.mt_secrets set removed = removed || to_jsonb(p_pid)
  where code = p_code and not removed ? p_pid and jsonb_array_length(removed) < 200;
  return true;
end $$;

create or replace function public.mt_reset(p_code text, p_key text, p_wipe_prep boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is distinct from 'host' then return false; end if;
  delete from public.mt_answers where game = p_code;
  delete from public.mt_players where game = p_code;
  update public.mt_games set state = '{"phase":"lobby"}'::jsonb, updated = public.mt_now() where code = p_code;
  update public.mt_secrets set removed = '[]'::jsonb where code = p_code;
  delete from public.mt_media where game = p_code and id like 'm\_draw\_%';
  if p_wipe_prep then
    update public.mt_secrets set prep = '{}'::jsonb where code = p_code;
    delete from public.mt_media where game = p_code and id <> 'm_cover';
  end if;
  return true;
end $$;

-- The five helpers are for the functions above only. Everything else is callable by a visitor to
-- the site, and by nobody else: the game has no sign-in, so the signed-in role gets nothing.
revoke all on function public.mt_role(text, text), public.mt_rand(int), public.mt_count(text), public.mt_mark(text, text, text),
  public.mt_new(text, boolean) from public, anon, authenticated;
revoke all on function
  public.mt_now(), public.mt_create(text), public.mt_start(text), public.mt_gift(text, text, text, text), public.mt_visit(), public.mt_shared(), public.mt_seen(text, text), public.mt_delete(text, text),
  public.mt_watch(text), public.mt_photos(text),
  public.mt_load(text, text), public.mt_save_prep(text, text, jsonb),
  public.mt_media_put(text, text, text, text), public.mt_draw_put(text, text, text, text), public.mt_media_get(text, text),
  public.mt_set_state(text, text, jsonb), public.mt_join(text, text, text, text, text),
  public.mt_answer(text, text, text, jsonb), public.mt_answers(text, text),
  public.mt_star_pick(text, text, text, jsonb), public.mt_kick(text, text, text),
  public.mt_reset(text, text, boolean)
from public, authenticated;
grant execute on function
  public.mt_now(), public.mt_create(text), public.mt_start(text), public.mt_gift(text, text, text, text), public.mt_visit(), public.mt_shared(), public.mt_seen(text, text), public.mt_delete(text, text),
  public.mt_watch(text), public.mt_photos(text),
  public.mt_load(text, text), public.mt_save_prep(text, text, jsonb),
  public.mt_media_put(text, text, text, text), public.mt_draw_put(text, text, text, text), public.mt_media_get(text, text),
  public.mt_set_state(text, text, jsonb), public.mt_join(text, text, text, text, text),
  public.mt_answer(text, text, text, jsonb), public.mt_answers(text, text),
  public.mt_star_pick(text, text, text, jsonb), public.mt_kick(text, text, text),
  public.mt_reset(text, text, boolean)
to anon;

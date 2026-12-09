-- ONE TO BEYOND · Supabase schema
-- Supabase → SQL Editor → New query → paste everything → Run.
-- Safe to run again (it only creates what is missing and refreshes policies).

-- ============================================================
-- Admins
-- ============================================================
create table if not exists public.admins (
  email text primary key check (email = lower(email))
);
alter table public.admins enable row level security;

-- Access-code login account + the first admin's Google address.
insert into public.admins (email) values
  ('admin@onetobeyond.org'),
  ('wonshon@wharton.upenn.edu')
on conflict do nothing;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.admins where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

drop policy if exists "admins manage admins" on public.admins;
create policy "admins manage admins" on public.admins
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, delete on public.admins to authenticated;

-- ============================================================
-- Letters: drafts (admin only) and published copies (public)
-- ============================================================
create table if not exists public.letter_drafts (
  id          text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  text
);
create table if not exists public.letters_published (
  id            text primary key references public.letter_drafts (id) on delete cascade,
  data          jsonb not null,
  published_at  timestamptz not null default now()
);
create table if not exists public.site_settings (
  key    text primary key,
  value  jsonb not null
);
alter table public.letter_drafts     enable row level security;
alter table public.letters_published enable row level security;
alter table public.site_settings     enable row level security;

drop policy if exists "admin drafts" on public.letter_drafts;
create policy "admin drafts" on public.letter_drafts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public reads published" on public.letters_published;
create policy "public reads published" on public.letters_published for select using (true);
drop policy if exists "admin publishes" on public.letters_published;
create policy "admin publishes" on public.letters_published
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public reads settings" on public.site_settings;
create policy "public reads settings" on public.site_settings for select using (true);
drop policy if exists "admin settings" on public.site_settings;
create policy "admin settings" on public.site_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.letters_published, public.site_settings to anon, authenticated;
grant select, insert, update, delete on public.letter_drafts, public.letters_published, public.site_settings to authenticated;

-- ============================================================
-- 마음 나눔 (comments): Google sign-in, public or private
-- ============================================================
create table if not exists public.posts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 30),
  body        text not null check (char_length(btrim(body)) between 2 and 1200),
  kind        text not null default 'sharing' check (kind in ('sharing', 'prayer')),
  visibility  text not null default 'public'  check (visibility in ('public', 'private')),
  letter_id   text not null check (char_length(letter_id) <= 100),
  created_at  timestamptz not null default now()
);
create index if not exists posts_letter_created on public.posts (letter_id, created_at desc);
alter table public.posts enable row level security;

drop policy if exists "read public, own, or admin" on public.posts;
create policy "read public, own, or admin" on public.posts
  for select using (visibility = 'public' or user_id = auth.uid() or public.is_admin());
drop policy if exists "signed-in users write as themselves" on public.posts;
create policy "signed-in users write as themselves" on public.posts
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "authors edit own" on public.posts;
create policy "authors edit own" on public.posts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "authors or admins delete" on public.posts;
create policy "authors or admins delete" on public.posts
  for delete to authenticated using (user_id = auth.uid() or public.is_admin());

grant select on public.posts to anon, authenticated;
grant insert, update, delete on public.posts to authenticated;

-- ============================================================
-- Address book, groups, send log (admin only)
-- ============================================================
create table if not exists public.contact_groups (
  name text primary key check (char_length(btrim(name)) between 1 and 40)
);
create table if not exists public.contacts (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default '' check (char_length(name) <= 60),
  email       text not null unique check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  note        text not null default '' check (char_length(note) <= 2000),
  groups      text[] not null default '{}',
  source      text not null default 'admin' check (source in ('admin', 'subscribe')),
  is_new      boolean not null default false,
  created_at  timestamptz not null default now()
);
create table if not exists public.sends (
  id               uuid primary key default gen_random_uuid(),
  letter_id        text,
  subject          text not null,
  message          text not null default '',
  recipient_count  int  not null default 0,
  sent_count       int  not null default 0,
  status           text not null default 'sent',
  error            text,
  created_at       timestamptz not null default now()
);
alter table public.contact_groups enable row level security;
alter table public.contacts       enable row level security;
alter table public.sends          enable row level security;

drop policy if exists "admin groups" on public.contact_groups;
create policy "admin groups" on public.contact_groups
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin contacts" on public.contacts;
create policy "admin contacts" on public.contacts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin sends" on public.sends;
create policy "admin sends" on public.sends
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.contact_groups, public.contacts, public.sends to authenticated;
revoke all on public.contact_groups, public.contacts, public.sends from anon;

-- Public "새 소식 받기" form: can add an address, can never read the list.
create or replace function public.subscribe(p_name text, p_email text)
returns void
language plpgsql security definer set search_path = public
as $$
declare e text := lower(btrim(p_email));
begin
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(e) > 200 then
    raise exception 'invalid email';
  end if;
  insert into public.contacts (name, email, source, is_new, groups)
  values (left(btrim(coalesce(p_name, '')), 60), e, 'subscribe', true, '{}')
  on conflict (email) do nothing;
end;
$$;
revoke all on function public.subscribe(text, text) from public;
grant execute on function public.subscribe(text, text) to anon, authenticated;

-- ============================================================
-- Photo storage: public read, admin upload
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac'])
on conflict (id) do nothing;

drop policy if exists "media public read" on storage.objects;
create policy "media public read" on storage.objects for select using (bucket_id = 'media');
drop policy if exists "media admin insert" on storage.objects;
create policy "media admin insert" on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_admin());
drop policy if exists "media admin update" on storage.objects;
create policy "media admin update" on storage.objects for update to authenticated using (bucket_id = 'media' and public.is_admin());
drop policy if exists "media admin delete" on storage.objects;
create policy "media admin delete" on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_admin());

-- ============================================================
-- 편지 아래 "한 줄 마음" (2026-12, supabase/2026-12-letter-notes.sql)
-- ============================================================
create table if not exists public.letter_notes (
  id          uuid primary key default gen_random_uuid(),
  letter_id   text not null check (char_length(letter_id) between 1 and 100),
  name        text not null check (char_length(btrim(name)) between 1 and 20),
  body        text not null check (char_length(btrim(body)) between 1 and 120),
  reply       text check (reply is null or char_length(reply) <= 300),
  replied_at  timestamptz,
  hearted     boolean not null default false,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists letter_notes_letter_created on public.letter_notes (letter_id, created_at desc);
alter table public.letter_notes enable row level security;

drop policy if exists "read visible notes or admin" on public.letter_notes;
create policy "read visible notes or admin" on public.letter_notes
  for select using (not hidden or public.is_admin());
drop policy if exists "admin manages notes" on public.letter_notes;
create policy "admin manages notes" on public.letter_notes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.letter_notes to anon, authenticated;
grant update, delete on public.letter_notes to authenticated;
revoke insert on public.letter_notes from anon, authenticated;

create or replace function public.add_letter_note(p_letter text, p_name text, p_body text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  b text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
  new_id uuid;
begin
  if not exists (select 1 from public.letters_published where id = p_letter) then
    raise exception 'unknown letter';
  end if;
  if char_length(n) not between 1 and 20 then raise exception 'name length'; end if;
  if char_length(b) not between 1 and 120 then raise exception 'body length'; end if;
  -- 같은 글을 10분 안에 다시 올리면 무시
  if exists (select 1 from public.letter_notes
             where letter_id = p_letter and name = n and body = b
               and created_at > now() - interval '10 minutes') then
    return null;
  end if;
  -- 한 편지에 1분에 8개 넘게 올라오면 잠시 막기 (도배 방지)
  if (select count(*) from public.letter_notes
      where letter_id = p_letter and created_at > now() - interval '1 minute') >= 8 then
    raise exception 'too many';
  end if;
  insert into public.letter_notes (letter_id, name, body) values (p_letter, n, b) returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.add_letter_note(text, text, text) from public;
grant execute on function public.add_letter_note(text, text, text) to anon, authenticated;

-- ============================================================
-- 하트·아멘 갯수 함께 보기 (2026-12-09, supabase/2026-12-reactions.sql)
-- ============================================================
create table if not exists public.reactions (
  key        text primary key check (char_length(key) between 3 and 200),
  letter_id  text not null,
  count      integer not null default 0 check (count >= 0),
  updated_at timestamptz not null default now()
);
create index if not exists reactions_letter on public.reactions (letter_id);
alter table public.reactions enable row level security;

drop policy if exists "anyone reads reactions" on public.reactions;
create policy "anyone reads reactions" on public.reactions for select using (true);
drop policy if exists "admin manages reactions" on public.reactions;
create policy "admin manages reactions" on public.reactions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.reactions to anon, authenticated;
grant update, delete on public.reactions to authenticated;
revoke insert on public.reactions from anon, authenticated;

create or replace function public.react(p_letter text, p_key text, p_delta integer)
returns integer
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  if p_delta not in (1, -1) then raise exception 'bad delta'; end if;
  if not exists (select 1 from public.letters_published where id = p_letter) then raise exception 'unknown letter'; end if;
  if p_key !~ '^(likes|amens):' or position(p_letter in p_key) = 0 or char_length(p_key) > 200 then raise exception 'bad key'; end if;
  insert into public.reactions as r (key, letter_id, count) values (p_key, p_letter, greatest(p_delta, 0))
  on conflict (key) do update set count = greatest(r.count + p_delta, 0), updated_at = now()
  returning count into n;
  return n;
end;
$$;
revoke all on function public.react(text, text, integer) from public;
grant execute on function public.react(text, text, integer) to anon, authenticated;

-- 마음 남기기 500자·줄바꿈 (2026-12-09, supabase/2026-12-notes-500.sql) — 위 120자 정의를 덮어씀
alter table public.letter_notes drop constraint if exists letter_notes_body_check;
alter table public.letter_notes add constraint letter_notes_body_check
  check (char_length(btrim(body)) between 1 and 500);

create or replace function public.add_letter_note(p_letter text, p_name text, p_body text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  -- 줄바꿈은 남기고(빈 줄은 최대 1줄), 나머지 공백은 하나로
  b text := btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(p_body, ''), '\r', '', 'g'), '[ \t]+', ' ', 'g'), '\n( ?\n)+', E'\n\n', 'g'), E' \n');
  new_id uuid;
begin
  if not exists (select 1 from public.letters_published where id = p_letter) then
    raise exception 'unknown letter';
  end if;
  if char_length(n) not between 1 and 20 then raise exception 'name length'; end if;
  if char_length(b) not between 1 and 500 then raise exception 'body length'; end if;
  -- 같은 글을 10분 안에 다시 올리면 무시
  if exists (select 1 from public.letter_notes
             where letter_id = p_letter and name = n and body = b
               and created_at > now() - interval '10 minutes') then
    return null;
  end if;
  -- 한 편지에 1분에 8개 넘게 올라오면 잠시 막기 (도배 방지)
  if (select count(*) from public.letter_notes
      where letter_id = p_letter and created_at > now() - interval '1 minute') >= 8 then
    raise exception 'too many';
  end if;
  insert into public.letter_notes (letter_id, name, body) values (p_letter, n, b) returning id into new_id;
  return new_id;
end;
$$;


-- 기도의 등불 (2026-12-09)
-- 기도제목 아래 밤하늘: 방문자가 ‘기도했어요’를 누르면 등불이 하나 켜지고, 모두가 함께 봐요.
-- Supabase → SQL Editor → New query → 이 파일 전체를 붙여넣고 → Run. 여러 번 실행해도 안전해요.
--
-- 편지마다·날짜마다(아비장 시간 = UTC) 몇 개 켜졌는지만 세요. 누가 켰는지는 저장하지 않아요
-- (각자 브라우저가 기억해서 한 사람이 하루에 한 번만 켜게 함).

create table if not exists public.prayer_lights (
  letter_id  text not null,
  day        date not null,
  count      integer not null default 0 check (count >= 0),
  updated_at timestamptz not null default now(),
  primary key (letter_id, day)
);
alter table public.prayer_lights enable row level security;

drop policy if exists "anyone reads prayer lights" on public.prayer_lights;
create policy "anyone reads prayer lights" on public.prayer_lights for select using (true);
drop policy if exists "admin manages prayer lights" on public.prayer_lights;
create policy "admin manages prayer lights" on public.prayer_lights
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.prayer_lights to anon, authenticated;
grant update, delete on public.prayer_lights to authenticated;
revoke insert on public.prayer_lights from anon, authenticated;

-- 오늘(UTC) 등불 하나 켜기. 돌려주는 값: 오늘 켜진 수.
create or replace function public.light_prayer(p_letter text)
returns integer
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  if not exists (select 1 from public.letters_published where id = p_letter) then raise exception 'unknown letter'; end if;
  insert into public.prayer_lights as p (letter_id, day, count) values (p_letter, (now() at time zone 'utc')::date, 1)
  on conflict (letter_id, day) do update set count = p.count + 1, updated_at = now()
  returning count into n;
  return n;
end;
$$;
revoke all on function public.light_prayer(text) from public;
grant execute on function public.light_prayer(text) to anon, authenticated;

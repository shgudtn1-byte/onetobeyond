-- 편지 아래 "한 줄 마음" (2026-12)
-- Supabase → SQL Editor → New query → 이 파일 전체를 붙여넣고 → Run.
-- 여러 번 실행해도 안전해요. schema.sql 맨 아래에도 같은 내용이 들어 있어요.
--
-- 방문자: 로그인 없이 이름과 한 줄(120자)을 남길 수 있고, 숨기지 않은 글은 누구나 읽어요.
-- 관리자: 답글, 하트, 숨기기, 삭제.
-- 방문자는 표에 직접 쓸 수 없고 add_letter_note() 함수로만 남겨요 (길이 검사, 도배 방지).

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

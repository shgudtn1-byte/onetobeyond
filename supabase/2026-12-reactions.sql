-- 하트·아멘 갯수를 모든 방문자가 함께 보기 (2026-12-09)
-- Supabase → SQL Editor → New query → 이 파일 전체를 붙여넣고 → Run.
-- 여러 번 실행해도 안전해요. schema.sql 맨 아래에도 같은 내용이 들어 있어요.
--
-- key 예: 'likes:letter-20261109-4nex:story:0', 'likes:letter:first-letter', 'amens:first-letter:prayer:2'
-- 방문자는 표에 직접 쓸 수 없고 react() 함수로 +1/-1만 해요. 누가 눌렀는지는 저장하지 않아요
-- (각자 브라우저가 기억해서 한 사람이 한 번만 누르게 함).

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

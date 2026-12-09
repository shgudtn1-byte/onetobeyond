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

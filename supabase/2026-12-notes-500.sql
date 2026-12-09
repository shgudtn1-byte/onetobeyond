-- 마음 남기기: 120자 → 500자, 줄바꿈 허용 (2026-12-09)
-- 120자에서 글이 끊겨 두 번 나눠 남기는 분들이 있어서 늘림.
-- Supabase → SQL Editor → New query → 이 파일 전체를 붙여넣고 → Run. 여러 번 실행해도 안전해요.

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

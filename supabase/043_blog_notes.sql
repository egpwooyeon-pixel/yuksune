-- 43단계: 신청자 블로그 메모 (슈퍼멤버스 등에서 운영자가 확인한 순위·상위 %·분야별 비율) — 운영자만 입력·조회
-- · application_notes 표는 직접 읽고 쓸 수 없고(정책 없음), 운영자 전용 함수 admin_blog_notes / admin_save_blog_note / admin_delete_blog_note 로만 다뤄요.
-- · 값은 운영자가 직접 확인해 적은 참고용 메모예요. 우리 사이트가 정확성을 보증하지 않아요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (004 의 is_admin(), 019 이후) 여러 번 실행해도 안전해요.
create table if not exists public.application_notes (
  application_id uuid primary key references public.applications(id) on delete cascade,
  rank_no bigint check (rank_no is null or rank_no between 1 and 1000000000),
  top_pct numeric(5,2) check (top_pct is null or top_pct between 0 and 100),
  field_ratios jsonb not null default '[]'::jsonb,
  memo text check (memo is null or char_length(memo) <= 300),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.application_notes enable row level security;
revoke all on public.application_notes from anon, authenticated;

create or replace function public.admin_blog_notes()
returns table (application_id uuid, rank_no bigint, top_pct numeric, field_ratios jsonb, memo text, updated_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select n.application_id, n.rank_no, n.top_pct, n.field_ratios, n.memo, n.updated_at from public.application_notes n order by n.updated_at desc limit 2000;
end $$;
revoke all on function public.admin_blog_notes() from public, anon;
grant execute on function public.admin_blog_notes() to authenticated;

create or replace function public.admin_save_blog_note(p_application uuid, p_rank bigint, p_top numeric, p_ratios jsonb, p_memo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb := '[]'::jsonb; e jsonb; nm text; pc numeric; mm text := nullif(left(btrim(coalesce(p_memo, '')), 300), '');
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.applications where id = p_application) then return jsonb_build_object('error', 'not_found'); end if;
  if p_rank is not null and (p_rank < 1 or p_rank > 1000000000) then return jsonb_build_object('error', 'bad_rank'); end if;
  if p_top is not null and (p_top < 0 or p_top > 100) then return jsonb_build_object('error', 'bad_top'); end if;
  if jsonb_typeof(coalesce(p_ratios, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_ratios, '[]'::jsonb)) > 8 then return jsonb_build_object('error', 'bad_ratios'); end if;
  for e in select * from jsonb_array_elements(coalesce(p_ratios, '[]'::jsonb)) loop
    nm := left(btrim(coalesce(e->>'name', '')), 20);
    begin pc := (e->>'pct')::numeric; exception when others then return jsonb_build_object('error', 'bad_ratios'); end;
    if nm = '' or pc is null or pc < 0 or pc > 100 then return jsonb_build_object('error', 'bad_ratios'); end if;
    r := r || jsonb_build_array(jsonb_build_object('name', nm, 'pct', pc));
  end loop;
  if p_rank is null and p_top is null and r = '[]'::jsonb and mm is null then return jsonb_build_object('error', 'empty'); end if;
  insert into public.application_notes as n (application_id, rank_no, top_pct, field_ratios, memo, updated_by, updated_at)
  values (p_application, p_rank, p_top, r, mm, auth.uid(), now())
  on conflict (application_id) do update set rank_no = excluded.rank_no, top_pct = excluded.top_pct, field_ratios = excluded.field_ratios, memo = excluded.memo, updated_by = excluded.updated_by, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_save_blog_note(uuid, bigint, numeric, jsonb, text) from public, anon;
grant execute on function public.admin_save_blog_note(uuid, bigint, numeric, jsonb, text) to authenticated;

create or replace function public.admin_delete_blog_note(p_application uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.application_notes where application_id = p_application;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_delete_blog_note(uuid) from public, anon;
grant execute on function public.admin_delete_blog_note(uuid) to authenticated;

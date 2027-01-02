-- 62단계: 업체 소개 글(AI 블로그) 초안 + 운영자 검수·승인
-- · 초안은 Edge Function `ai-blog-generate`(운영자 전용)가 홈페이지 주소 하나로 만들어요. 브라우저는 읽기만(운영자), 쓰기는 서버 함수(service_role)와 아래 승인 함수만 해요.
-- · AI 가 쓴 글은 **초안**이에요. 승인(approve)은 운영자가 검수 메모(5자 이상)를 남겨야 하고, 자동 검사에서 "차단" 항목이 있으면 할 수 없어요.
-- · 승인만으로는 공개되지 않아요. 승인된 글을 `node tools/export-ai-blog.mjs` 로 파일로 내보내고 사람이 확인해 커밋해야 사이트에 올라가요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (008, 021 이후: is_admin 함수 필요) 아직 실제 Supabase 에서 실행해 검증하지 않은 초안입니다.

create table if not exists public.ai_blog_drafts (
  id bigint generated always as identity primary key,
  status text not null default 'draft' check (status in ('draft', 'approved', 'rejected')),
  url text not null default '' check (char_length(url) <= 600),      -- 읽은 홈페이지 주소 (홈페이지가 없으면 플레이스 주소 또는 빈 값)
  business jsonb not null check (jsonb_typeof(business) = 'object' and pg_column_size(business) <= 8000),
  source_text text not null default '' check (char_length(source_text) <= 8000),      -- 글을 쓸 때 읽은 홈페이지 글(자동 검사 기준)
  article jsonb not null check (jsonb_typeof(article) = 'object' and pg_column_size(article) <= 60000),
  lint jsonb not null default '[]'::jsonb,
  blocking int not null default 0 check (blocking >= 0),
  model text,
  created_by uuid,
  created_at timestamptz not null default now(),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) <= 1000),
  exported_at timestamptz
);
create index if not exists ai_blog_drafts_status_idx on public.ai_blog_drafts (status, created_at desc);
create index if not exists ai_blog_drafts_owner_idx on public.ai_blog_drafts (created_by, created_at desc);
alter table public.ai_blog_drafts enable row level security;
revoke all on public.ai_blog_drafts from anon, authenticated;
drop policy if exists "ai블로그 초안: 운영자만 조회" on public.ai_blog_drafts;
create policy "ai블로그 초안: 운영자만 조회" on public.ai_blog_drafts for select to authenticated using (public.is_admin());
grant select on public.ai_blog_drafts to authenticated;

create or replace function public.review_ai_blog_draft(p_id bigint, p_action text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare d public.ai_blog_drafts;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_action not in ('approve', 'reject') then raise exception 'bad_action'; end if;
  if p_note is null or char_length(btrim(p_note)) < 5 then raise exception 'note_required'; end if;
  select * into d from public.ai_blog_drafts where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if d.status <> 'draft' then raise exception 'not_draft'; end if;
  if p_action = 'approve' and d.blocking > 0 then raise exception 'blocking_issues'; end if;
  update public.ai_blog_drafts set status = case p_action when 'approve' then 'approved' else 'rejected' end,
    reviewed_by = auth.uid(), reviewed_at = now(), review_note = btrim(p_note) where id = p_id;
end $$;
revoke all on function public.review_ai_blog_draft(bigint, text, text) from public, anon;
grant execute on function public.review_ai_blog_draft(bigint, text, text) to authenticated;

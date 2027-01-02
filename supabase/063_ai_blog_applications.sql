-- 63단계: AI 블로그 제작 신청 (회원이 신청 → 운영자가 사업자등록증 확인 후 승인 → 초안 자동 생성 + 쪽지)
-- · 회원은 apply_ai_blog 로만 신청하고 자기 신청만 읽어요. 승인(초안 생성·쪽지 발송)은 Edge Function `ai-blog-generate` 가 운영자 권한으로 해요.
-- · 반려는 reject_ai_blog_application(운영자, 사유 5자 이상) + 쪽지로 알려요.
-- · 사업자등록증 파일은 기존 비공개 버킷 business-docs 에 올리고, 여기에는 경로만 저장해요(경로는 반드시 본인 id 폴더).
-- Supabase > SQL Editor 에 붙여넣고 Run. (033, 058, 062 이후) 아직 실제 Supabase 에서 실행해 검증하지 않은 초안입니다.

create table if not exists public.ai_blog_applications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  business_name text not null check (char_length(business_name) between 1 and 60),
  homepage_url text not null default '' check (char_length(homepage_url) <= 300),
  place_url text not null default '' check (char_length(place_url) <= 300),
  doc_path text not null check (char_length(doc_path) between 5 and 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  draft_id bigint,
  reject_reason text check (reject_reason is null or char_length(reject_reason) <= 500),
  gen_error text,
  created_at timestamptz not null default now(),
  reviewed_by uuid,
  reviewed_at timestamptz,
  doc_deleted_at timestamptz,                           -- 사업자등록증 파일을 지운 시각 (처리일로부터 6개월 뒤 삭제)
  check (homepage_url <> '' or place_url <> '')
);
create index if not exists ai_blog_apps_user_idx on public.ai_blog_applications (user_id, created_at desc);
create index if not exists ai_blog_apps_status_idx on public.ai_blog_applications (status, created_at desc);
alter table public.ai_blog_applications enable row level security;
revoke all on public.ai_blog_applications from anon, authenticated;
grant select on public.ai_blog_applications to authenticated;
drop policy if exists "ai블로그 신청: 본인 또는 운영자 조회" on public.ai_blog_applications;
create policy "ai블로그 신청: 본인 또는 운영자 조회" on public.ai_blog_applications for select to authenticated using (user_id = auth.uid() or public.is_admin());

alter table public.ai_blog_drafts add column if not exists application_id bigint;

create or replace function public.apply_ai_blog(p_name text, p_homepage text, p_place text, p_doc_path text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(p_name, '')); h text := btrim(coalesce(p_homepage, '')); pl text := btrim(coalesce(p_place, '')); d text := btrim(coalesce(p_doc_path, '')); new_id bigint;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'login_required'); end if;
  if char_length(n) < 1 or char_length(n) > 60 then return jsonb_build_object('error', 'bad_name'); end if;
  if h = '' and pl = '' then return jsonb_build_object('error', 'need_url'); end if;
  if (h <> '' and h !~ '^https?://[^ ]{4,290}$') or (pl <> '' and pl !~ '^https://(m\.place|place|map|m\.map|pcmap)\.naver\.com/[^ ]*$|^https://naver\.me/[A-Za-z0-9]+$') then return jsonb_build_object('error', 'bad_url'); end if;
  if d !~ ('^' || auth.uid()::text || '/[^ ]+$') then return jsonb_build_object('error', 'bad_doc'); end if;        -- 본인 폴더의 파일만
  if exists (select 1 from public.ai_blog_applications where user_id = auth.uid() and status = 'pending') then return jsonb_build_object('error', 'already_pending'); end if;
  insert into public.ai_blog_applications (user_id, business_name, homepage_url, place_url, doc_path) values (auth.uid(), n, h, pl, d) returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end $$;
revoke all on function public.apply_ai_blog(text, text, text, text) from public, anon;
grant execute on function public.apply_ai_blog(text, text, text, text) to authenticated;

create or replace function public.reject_ai_blog_application(p_id bigint, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r text := btrim(coalesce(p_reason, '')); a public.ai_blog_applications;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'forbidden'); end if;
  if char_length(r) < 5 or char_length(r) > 500 then return jsonb_build_object('error', 'bad_reason'); end if;
  select * into a from public.ai_blog_applications where id = p_id and status = 'pending' for update;
  if not found then return jsonb_build_object('error', 'not_pending'); end if;
  update public.ai_blog_applications set status = 'rejected', reject_reason = r, reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  insert into public.admin_messages (to_user, subject, body, sent_by)
    values (a.user_id, 'AI 블로그 제작 신청 결과 안내', 'AI읽는 블로그제작 신청이 승인되지 않았어요.' || E'\n\n' || '사유: ' || r || E'\n\n' || '내용을 확인해 다시 신청해 주세요.', auth.uid());
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.reject_ai_blog_application(bigint, text) from public, anon;
grant execute on function public.reject_ai_blog_application(bigint, text) to authenticated;

-- 사업자등록증은 승인·반려 처리일로부터 6개월이 지나면 삭제해요. (운영자 화면의 '6개월 지난 서류 삭제' 버튼이 아래 두 함수로 대상 확인 → 파일 삭제 → 기록)
create or replace function public.ai_blog_docs_due()
returns table (id bigint, doc_path text) language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query select a.id, a.doc_path from public.ai_blog_applications a
    where a.status in ('approved', 'rejected') and a.reviewed_at < now() - interval '6 months' and a.doc_deleted_at is null order by a.id limit 200;
end $$;
revoke all on function public.ai_blog_docs_due() from public, anon;
grant execute on function public.ai_blog_docs_due() to authenticated;

create or replace function public.ai_blog_docs_mark_deleted(p_ids bigint[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'forbidden'); end if;
  update public.ai_blog_applications set doc_deleted_at = now() where id = any(p_ids) and doc_deleted_at is null and status in ('approved', 'rejected') and reviewed_at < now() - interval '6 months';
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'count', n);
end $$;
revoke all on function public.ai_blog_docs_mark_deleted(bigint[]) from public, anon;
grant execute on function public.ai_blog_docs_mark_deleted(bigint[]) to authenticated;

-- 44단계: 관리자 화면에서 페이지별 검색 제목(title)·설명(description)·대표 이미지를 바꿀 수 있게
-- · seo_settings: 누구나 읽고(화면이 불러다 적용), 운영자만 바꿀 수 있어요.
-- · 값이 없는 페이지는 각 페이지 파일에 적힌 기본 제목·설명이 그대로 쓰여요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (004 의 is_admin() 이후) 여러 번 실행해도 안전해요.
create table if not exists public.seo_settings (
  page text primary key check (page ~ '^[a-z0-9-]{1,40}$'),     -- 파일 이름(예: campaigns, pay-ai, board)
  title text check (title is null or char_length(title) <= 120),
  description text check (description is null or char_length(description) <= 300),
  og_image text check (og_image is null or (char_length(og_image) <= 300 and og_image ~* '^https://')),
  updated_at timestamptz not null default now()
);
alter table public.seo_settings enable row level security;
drop policy if exists "SEO: 누구나 조회" on public.seo_settings;
drop policy if exists "SEO: 운영자 추가" on public.seo_settings;
drop policy if exists "SEO: 운영자 수정" on public.seo_settings;
drop policy if exists "SEO: 운영자 삭제" on public.seo_settings;
create policy "SEO: 누구나 조회" on public.seo_settings for select to anon, authenticated using (true);
create policy "SEO: 운영자 추가" on public.seo_settings for insert to authenticated with check (public.is_admin());
create policy "SEO: 운영자 수정" on public.seo_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "SEO: 운영자 삭제" on public.seo_settings for delete to authenticated using (public.is_admin());
grant select on public.seo_settings to anon, authenticated;
grant insert, update, delete on public.seo_settings to authenticated;

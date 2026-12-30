-- 체험단 추가 사진 (대표 이미지 외에 최대 9장). Supabase > SQL Editor 에 붙여넣고 Run.
-- 이 SQL 을 실행하기 전에도 사이트는 정상 동작합니다 (추가 사진 항목만 저장되지 않고 안내가 나옵니다).
alter table public.campaigns
  add column if not exists photo_urls text[] not null default '{}';

alter table public.campaigns drop constraint if exists campaigns_photo_urls_max;
alter table public.campaigns
  add constraint campaigns_photo_urls_max check (coalesce(array_length(photo_urls, 1), 0) <= 9);

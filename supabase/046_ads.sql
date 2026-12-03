-- 46단계: 광고 관리 — 체험단 목록 왼쪽 광고 카드를 관리자 화면에서 올리고·바꾸고·끄기
-- · ads: 광고 한 건(이미지, 이동 주소, 보여줄 대상, 노출 기간, 순서, 켜기/끄기). 주소가 비어 있으면 눌러도 아무 일도 없어요.
-- · 보여줄 대상: 'influencer'(승인된 인플루언서와 운영자만) / 'all'(모두). 대상 규칙은 DB가 정해서, 대상이 아닌 사람에게는 광고 정보 자체가 안 내려가요.
-- · 이미지는 공개 저장소 'ad-images' 에 운영자만 올릴 수 있어요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (004 의 is_admin(), 028 의 my_community() 이후) 여러 번 실행해도 안전해요.
create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 60),                       -- 관리용 이름이자 이미지 설명(alt)
  image_url text not null check (char_length(image_url) <= 400 and (image_url ~* '^https://' or image_url ~ '^assets/[A-Za-z0-9._/-]+$')),
  link_url text check (link_url is null or (char_length(link_url) <= 400 and link_url ~* '^https://')),
  audience text not null default 'influencer' check (audience in ('influencer', 'all')),
  active boolean not null default true,
  sort int not null default 100 check (sort between 0 and 100000),
  starts_on date,
  ends_on date,
  created_at timestamptz not null default now(),
  check (starts_on is null or ends_on is null or starts_on <= ends_on)
);
alter table public.ads enable row level security;
drop policy if exists "광고: 대상 회원 조회" on public.ads;
drop policy if exists "광고: 운영자 추가" on public.ads;
drop policy if exists "광고: 운영자 수정" on public.ads;
drop policy if exists "광고: 운영자 삭제" on public.ads;
create policy "광고: 대상 회원 조회" on public.ads for select to anon, authenticated using (
  public.is_admin() or (
    active
    and (starts_on is null or starts_on <= (now() at time zone 'Asia/Seoul')::date)
    and (ends_on is null or ends_on >= (now() at time zone 'Asia/Seoul')::date)
    and (audience = 'all' or (audience = 'influencer' and public.my_community() = 'influencer'))
  ));
create policy "광고: 운영자 추가" on public.ads for insert to authenticated with check (public.is_admin());
create policy "광고: 운영자 수정" on public.ads for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "광고: 운영자 삭제" on public.ads for delete to authenticated using (public.is_admin());
grant select on public.ads to anon, authenticated;
grant insert, update, delete on public.ads to authenticated;

-- 이미지 저장소 (공개 읽기, 올리기·지우기는 운영자만)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ad-images', 'ad-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "광고 이미지: 운영자만 올리기" on storage.objects;
drop policy if exists "광고 이미지: 운영자만 지우기" on storage.objects;
create policy "광고 이미지: 운영자만 올리기" on storage.objects for insert to authenticated with check (bucket_id = 'ad-images' and public.is_admin());
create policy "광고 이미지: 운영자만 지우기" on storage.objects for delete to authenticated using (bucket_id = 'ad-images' and public.is_admin());

-- 처음 한 번: 지금 쓰던 SNSGUZO 카드를 광고로 등록 (인플루언서 전용, 주소 없음)
insert into public.ads (title, image_url, audience, sort)
select 'SNSGUZO 인스타그램 팔로워·좋아요', 'assets/snsguzo-card.png', 'influencer', 10
where not exists (select 1 from public.ads);

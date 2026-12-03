-- 53단계: 광고를 '광고주·사업자 회원'에게만 보여주기 + 첫 광고(클립 배너) 등록
-- · 보여줄 대상에 'advertiser'(광고주·대행사·사업자로 가입한 회원, 운영자) 추가
-- · 광고주(사업자) 판정: 승인된 광고주이거나, 승인된 대행사이거나, 가입 유형이 '개인사업자'이면서 인플루언서가 아닌 회원
-- · 대상이 아닌 사람에게는 광고 정보 자체가 안 내려가요(서버가 걸러요).
-- Supabase > SQL Editor 에 붙여넣고 Run. (046, 047 이후) 여러 번 실행해도 안전해요.
create or replace function public.is_advertiser() returns boolean
language sql security definer stable set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.profiles p where p.id = auth.uid()
      and (p.business_status = 'approved' or p.community = 'agency'
           or (p.community is distinct from 'influencer'
               and coalesce((select u.raw_user_meta_data ->> 'kind' from auth.users u where u.id = auth.uid()), '') = 'business')))
$$;
grant execute on function public.is_advertiser() to anon, authenticated;

alter table public.ads drop constraint if exists ads_audience_check;
alter table public.ads add constraint ads_audience_check check (audience in ('influencer', 'advertiser', 'all'));

drop policy if exists "광고: 대상 회원 조회" on public.ads;
create policy "광고: 대상 회원 조회" on public.ads for select to anon, authenticated using (
  public.is_admin() or (
    active
    and (starts_on is null or starts_on <= (now() at time zone 'Asia/Seoul')::date)
    and (ends_on is null or ends_on >= (now() at time zone 'Asia/Seoul')::date)
    and (audience = 'all'
         or (audience = 'influencer' and public.my_community() = 'influencer')
         or (audience = 'advertiser' and public.is_advertiser()))
  ));

-- 클릭 집계도 같은 대상 규칙으로
create or replace function public.ad_click(p_ad uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not exists (select 1 from public.ads a where a.id = p_ad and a.active and a.link_url is not null
      and (a.starts_on is null or a.starts_on <= k) and (a.ends_on is null or a.ends_on >= k)
      and (a.audience = 'all'
           or (a.audience = 'influencer' and (public.is_admin() or public.my_community() = 'influencer'))
           or (a.audience = 'advertiser' and public.is_advertiser()))) then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.ad_click_daily as d (ad_id, day, clicks) values (p_ad, k, 1)
  on conflict (ad_id, day) do update set clicks = d.clicks + 1;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.ad_click(uuid) from public;
grant execute on function public.ad_click(uuid) to anon, authenticated;

-- 첫 광고: 클립 배너 (광고주·사업자 회원용, 이동 주소 없음 — 관리자 '광고 관리'에서 나중에 넣을 수 있어요)
insert into public.ads (title, image_url, audience, sort)
select '클립 영상 광고 배너', 'assets/ad-clip.jpg', 'advertiser', 5
where not exists (select 1 from public.ads where image_url = 'assets/ad-clip.jpg');

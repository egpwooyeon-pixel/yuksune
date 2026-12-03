-- 47단계: 광고 클릭 수 세기 (관리자 광고 관리 화면에서 오늘 / 최근 7일 / 누적 보기)
-- · 누른 사람의 정보는 저장하지 않고, 광고별·날짜별 '숫자'만 올려요. (한국 날짜 기준)
-- · 지금 그 사람에게 보이는 광고(켜짐·기간 안·대상이 맞음)만 셀 수 있어요. 숫자 표는 직접 읽고 쓸 수 없고 함수로만 다뤄요.
-- · 누구나 함수를 부를 수 있어서 일부러 여러 번 눌러 부풀릴 수는 있어요. 참고용 수치예요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (046 이후) 여러 번 실행해도 안전해요.
create table if not exists public.ad_click_daily (
  ad_id uuid not null references public.ads(id) on delete cascade,
  day date not null,
  clicks int not null default 0 check (clicks >= 0),
  primary key (ad_id, day)
);
alter table public.ad_click_daily enable row level security;
revoke all on public.ad_click_daily from anon, authenticated;

create or replace function public.ad_click(p_ad uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not exists (select 1 from public.ads a where a.id = p_ad and a.active and a.link_url is not null
      and (a.starts_on is null or a.starts_on <= k) and (a.ends_on is null or a.ends_on >= k)
      and (a.audience = 'all' or (a.audience = 'influencer' and (public.is_admin() or public.my_community() = 'influencer')))) then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.ad_click_daily as d (ad_id, day, clicks) values (p_ad, k, 1)
  on conflict (ad_id, day) do update set clicks = d.clicks + 1;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.ad_click(uuid) from public;
grant execute on function public.ad_click(uuid) to anon, authenticated;

create or replace function public.admin_ad_stats()
returns table (ad_id uuid, today bigint, last7 bigint, total bigint)
language plpgsql security definer set search_path = public as $$
declare k date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select d.ad_id, coalesce(sum(d.clicks) filter (where d.day = k), 0)::bigint, coalesce(sum(d.clicks) filter (where d.day > k - 7), 0)::bigint, coalesce(sum(d.clicks), 0)::bigint
    from public.ad_click_daily d group by d.ad_id;
end $$;
revoke all on function public.admin_ad_stats() from public, anon;
grant execute on function public.admin_ad_stats() to authenticated;

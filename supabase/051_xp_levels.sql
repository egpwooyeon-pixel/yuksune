-- 51단계: 인플루언서 경험치·레벨 (1단계: 경험치와 레벨, 2단계: 광고주 화면에 레벨 표시)
-- · 광고주(또는 운영자)가 후기를 '확인 완료'로 처리하면 그 회원 신청에 경험치 +100. 신청 한 건당 한 번만 올라요.
-- · 회원 신청만 해당 (비회원 신청은 계정과 연결하지 않아 쌓이지 않아요). 본인이 올린 체험단은 제외,
--   같은 광고주에게서는 한 달(한국 날짜)에 최대 3건(300점)까지만 올라요 (서로 짜고 올리는 것을 줄이기 위함).
-- · 레벨: Lv1 새싹 0 / Lv2 성장 100 / Lv3 실력자 300 / Lv4 프로 600 / Lv5 베테랑 1,000
-- · 레벨은 선정을 자동으로 바꾸지 않아요. 광고주 신청자 표에 레벨이 보이고, 선정은 광고주가 판단해요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (032, 035 이후) 여러 번 실행해도 안전해요.
create table if not exists public.influencer_xp (
  application_id uuid primary key references public.applications(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  owner_id uuid not null,
  xp int not null default 100 check (xp between 0 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists influencer_xp_user_idx on public.influencer_xp (user_id);
alter table public.influencer_xp enable row level security;
revoke all on public.influencer_xp from anon, authenticated;

create or replace function public.xp_level(x int) returns int language sql immutable as $$
  select case when coalesce(x, 0) >= 1000 then 5 when x >= 600 then 4 when x >= 300 then 3 when x >= 100 then 2 else 1 end
$$;
create or replace function public.xp_level_name(l int) returns text language sql immutable as $$
  select case l when 5 then '베테랑' when 4 then '프로' when 3 then '실력자' when 2 then '성장' else '새싹' end
$$;
create or replace function public.xp_next(x int) returns int language sql immutable as $$
  select case when coalesce(x, 0) >= 1000 then null when x >= 600 then 1000 when x >= 300 then 600 when x >= 100 then 300 else 100 end
$$;
grant execute on function public.xp_level(int), public.xp_level_name(int), public.xp_next(int) to anon, authenticated;

-- 경험치 지급 (내부용: 직접 부를 수 없고 후기 확인 트리거만 불러요)
create or replace function public.award_xp(p_app uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare a record; k date := (now() at time zone 'Asia/Seoul')::date; m0 timestamptz;
begin
  select ap.applicant_id, c.owner_id into a from public.applications ap join public.campaigns c on c.id = ap.campaign_id where ap.id = p_app;
  if not found or a.applicant_id is null or a.applicant_id = a.owner_id then return false; end if;      -- 비회원·본인 체험단은 제외
  m0 := (date_trunc('month', k::timestamp) at time zone 'Asia/Seoul');
  if (select count(*) from public.influencer_xp x where x.user_id = a.applicant_id and x.owner_id = a.owner_id and x.created_at >= m0) >= 3 then return false; end if;   -- 같은 광고주 월 3건 상한
  insert into public.influencer_xp (application_id, user_id, owner_id, xp) values (p_app, a.applicant_id, a.owner_id, 100) on conflict (application_id) do nothing;
  return found;
end $$;
revoke all on function public.award_xp(uuid) from public, anon, authenticated;

create or replace function public.review_xp_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.award_xp(new.application_id); return new; end $$;
drop trigger if exists review_xp_after on public.review_submissions;
create trigger review_xp_after after update of review_status on public.review_submissions
  for each row when (old.review_status is distinct from 'confirmed' and new.review_status = 'confirmed')
  execute function public.review_xp_trigger();

-- 내 경험치·레벨 (마이페이지)
create or replace function public.my_level() returns jsonb
language plpgsql security definer stable set search_path = public as $$
declare t int; n int;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'login_required'); end if;
  select coalesce(sum(xp), 0)::int, count(*)::int into t, n from public.influencer_xp where user_id = auth.uid();
  return jsonb_build_object('xp', t, 'level', public.xp_level(t), 'name', public.xp_level_name(public.xp_level(t)), 'next', public.xp_next(t), 'done', n);
end $$;
revoke all on function public.my_level() from public, anon;
grant execute on function public.my_level() to authenticated;

-- 신청자 레벨: 그 체험단의 광고주(또는 운영자)만. 운영자는 p_campaign 을 비우면 전체
create or replace function public.applicant_levels(p_campaign uuid default null)
returns table (application_id uuid, xp int, level int, level_name text)
language plpgsql security definer stable set search_path = public as $$
begin
  if p_campaign is null then
    if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  elsif not public.is_admin() and not exists (select 1 from public.campaigns c where c.id = p_campaign and c.owner_id = auth.uid()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select a.id, coalesce(x.t, 0), public.xp_level(coalesce(x.t, 0)), public.xp_level_name(public.xp_level(coalesce(x.t, 0)))
  from public.applications a
  left join (select ix.user_id, sum(ix.xp)::int as t from public.influencer_xp ix group by ix.user_id) x on x.user_id = a.applicant_id
  where a.applicant_id is not null and (p_campaign is null or a.campaign_id = p_campaign)
  limit 3000;
end $$;
revoke all on function public.applicant_levels(uuid) from public, anon;
grant execute on function public.applicant_levels(uuid) to authenticated;

-- 운영자: 잘못 올라간 경험치 회수
create or replace function public.admin_revoke_xp(p_application uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.influencer_xp where application_id = p_application;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_revoke_xp(uuid) from public, anon;
grant execute on function public.admin_revoke_xp(uuid) to authenticated;

-- 이미 '확인 완료'된 후기는 같은 규칙으로 한 번 반영
do $$ declare r record; begin
  for r in select application_id from public.review_submissions where review_status = 'confirmed' order by updated_at loop perform public.award_xp(r.application_id); end loop;
end $$;

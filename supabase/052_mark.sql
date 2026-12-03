-- 52단계: '우리들' 마크 — 인플루언서가 자기 블로그에 마크를 달고, 마크로 첫 방문이 들어오면 경험치 +50
-- · member_mark: 회원별 마크 링크 코드(ref)와 방문 수. 마크 링크 주소 끝에 ?m=코드 가 붙어요.
-- · 경험치 +50 은 '마크를 단 블로그에서 우리들체험단으로 첫 방문이 들어왔을 때' 한 번만 (본인 방문은 제외). 마크가 실제로 달려 있다는 증거 대신으로 쓰는 규칙이라,
--   직접 눌러서 얻을 수는 있어요(점수가 작고 한 번뿐). 소유 인증은 아니에요.
-- · 경험치 합계(my_level, applicant_levels)가 후기 경험치(influencer_xp)와 마크 보너스(xp_bonus)를 함께 더하도록 바뀌어요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (051 이후) 여러 번 실행해도 안전해요.
create table if not exists public.member_mark (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  ref text not null unique check (ref ~ '^[a-z0-9]{8}$'),
  visits int not null default 0,
  first_visit_at timestamptz,
  last_visit_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.xp_bonus (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('mark')),
  xp int not null check (xp between 0 and 1000),
  created_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.member_mark enable row level security;
alter table public.xp_bonus enable row level security;
revoke all on public.member_mark, public.xp_bonus from anon, authenticated;

-- 총 경험치 (후기 + 보너스)
create or replace function public.xp_total(u uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce((select sum(xp) from public.influencer_xp where user_id = u), 0)::int + coalesce((select sum(xp) from public.xp_bonus where user_id = u), 0)::int
$$;
revoke all on function public.xp_total(uuid) from public, anon, authenticated;

create or replace function public.my_level() returns jsonb
language plpgsql security definer stable set search_path = public as $$
declare t int; n int;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'login_required'); end if;
  t := public.xp_total(auth.uid());
  select count(*)::int into n from public.influencer_xp where user_id = auth.uid();
  return jsonb_build_object('xp', t, 'level', public.xp_level(t), 'name', public.xp_level_name(public.xp_level(t)), 'next', public.xp_next(t), 'done', n);
end $$;
revoke all on function public.my_level() from public, anon;
grant execute on function public.my_level() to authenticated;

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
  select a.id, public.xp_total(a.applicant_id), public.xp_level(public.xp_total(a.applicant_id)), public.xp_level_name(public.xp_level(public.xp_total(a.applicant_id)))
  from public.applications a
  where a.applicant_id is not null and (p_campaign is null or a.campaign_id = p_campaign)
  limit 3000;
end $$;
revoke all on function public.applicant_levels(uuid) from public, anon;
grant execute on function public.applicant_levels(uuid) to authenticated;

-- 내 마크 정보 (없으면 코드를 만들어요). 인플루언서(승인)와 운영자만.
create or replace function public.get_my_mark() returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r record; code text; tries int := 0;
begin
  if uid is null then return jsonb_build_object('error', 'login_required'); end if;
  if not (public.is_admin() or coalesce(public.my_community(), '') = 'influencer') then return jsonb_build_object('error', 'not_influencer'); end if;   -- 커뮤니티가 비어 있어도(null) 막힘
  select * into r from public.member_mark where user_id = uid;
  if not found then
    loop
      code := substr(md5(gen_random_uuid()::text), 1, 8);   -- 영문 소문자·숫자 8자 (추측하기 어려운 무작위 코드)
      begin
        insert into public.member_mark (user_id, ref) values (uid, code) returning * into r; exit;
      exception when unique_violation then tries := tries + 1; if tries > 5 then raise; end if;
      end;
    end loop;
  end if;
  return jsonb_build_object('ref', r.ref, 'visits', r.visits, 'first_visit_at', r.first_visit_at,
    'bonus', exists (select 1 from public.xp_bonus where user_id = uid and kind = 'mark'));
end $$;
revoke all on function public.get_my_mark() from public, anon;
grant execute on function public.get_my_mark() to authenticated;

-- 마크 링크로 방문이 들어왔을 때 (누구나 호출 가능, 방문 수 +1). 첫 방문이면 주인에게 경험치 +50 (한 번, 본인 방문 제외)
create or replace function public.mark_visit(p_ref text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if p_ref is null or p_ref !~ '^[a-z0-9]{8}$' then return jsonb_build_object('ok', false); end if;
  select * into r from public.member_mark where ref = p_ref;
  if not found or r.user_id = auth.uid() then return jsonb_build_object('ok', false); end if;   -- 없는 코드·본인 방문은 세지 않음
  update public.member_mark set visits = visits + 1, last_visit_at = now(), first_visit_at = coalesce(first_visit_at, now()) where user_id = r.user_id;
  if r.first_visit_at is null then
    insert into public.xp_bonus (user_id, kind, xp) values (r.user_id, 'mark', 50) on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.mark_visit(text) from public;
grant execute on function public.mark_visit(text) to anon, authenticated;

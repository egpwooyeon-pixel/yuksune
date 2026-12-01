-- 40단계: 배송형 체험단은 배송 주소를 꼭 받기
-- · 신청서(applications)에 받는 분 이름·우편번호·주소·상세주소 칸 추가. 배송형이면 주소 없이는 신청이 안 들어와요
--   (회원 간편 신청과 비회원 신청 모두 DB 가 막아요).
-- · 배송 주소는 개인정보라서 연락처처럼 광고주에게는 '선정한 신청자'만 보여요. 신청자 본인도 직접 목록에서 읽지 못해요(함수로만).
-- · 회원은 마지막으로 쓴 배송지를 기억해 다음 배송형 신청에 미리 채워져요 (member_ship, 본인만 조회).
-- Supabase > SQL Editor 에 붙여넣고 Run. (019, 035, 037 이후) 여러 번 실행해도 안전해요. 로컬 PostgreSQL 에서만 검증.

alter table public.applications
  add column if not exists ship_name text check (ship_name is null or char_length(ship_name) <= 30),
  add column if not exists ship_zip text check (ship_zip is null or char_length(ship_zip) <= 10),
  add column if not exists ship_addr text check (ship_addr is null or char_length(ship_addr) <= 150),
  add column if not exists ship_addr2 text check (ship_addr2 is null or char_length(ship_addr2) <= 100);

-- 배송형 체험단에는 주소 없이 신청할 수 없게 (비회원 신청 포함, 새로 들어오는 신청에만 적용)
create or replace function public.require_ship_address() returns trigger
language plpgsql security definer set search_path = public as $$
declare m text;
begin
  select mode into m from public.campaigns where id = new.campaign_id;
  if m = '배송형' and (new.ship_name is null or char_length(btrim(new.ship_name)) < 2 or new.ship_addr is null or char_length(btrim(new.ship_addr)) < 5 or new.ship_addr2 is null or btrim(new.ship_addr2) = '') then
    raise exception 'ship_address_required' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists applications_require_ship on public.applications;
create trigger applications_require_ship before insert on public.applications for each row execute function public.require_ship_address();

-- 내 배송지 (본인만 읽기, 쓰기는 apply_simple 함수로만)
create table if not exists public.member_ship (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  name text, zip text, addr text, addr2 text, updated_at timestamptz not null default now()
);
alter table public.member_ship enable row level security;
drop policy if exists "배송지: 본인만 조회" on public.member_ship;
create policy "배송지: 본인만 조회" on public.member_ship for select using (user_id = auth.uid());
revoke insert, update, delete on public.member_ship from anon, authenticated;
grant select on public.member_ship to authenticated;

-- 광고주 신청자 목록: 배송 주소는 '선정된' 신청자만 채워서 돌려줌 (연락처와 같은 규칙)
drop function if exists public.owner_applications(uuid);
create function public.owner_applications(cid uuid)
returns table (id uuid, campaign_id uuid, message text, status text, created_at timestamptz,
               applicant_name text, contact text, kakao_id text, email text, notified_at timestamptz,
               followers bigint, channel_url text,
               visit_date date, visit_time text, party_size int,
               is_naver_influencer boolean, clip_ok boolean, mission_agreed boolean,
               ship_name text, ship_zip text, ship_addr text, ship_addr2 text)
language sql security definer set search_path = public as $$
  select a.id, a.campaign_id, a.message, a.status, a.created_at, a.applicant_name,
         case when a.status = 'selected' then a.contact end,
         case when a.status = 'selected' then a.kakao_id end,
         case when a.status = 'selected' then a.email end,
         a.notified_at, a.followers,
         a.channel_url, a.visit_date, a.visit_time, a.party_size,
         a.is_naver_influencer, a.clip_ok, a.mission_agreed,
         case when a.status = 'selected' then a.ship_name end,
         case when a.status = 'selected' then a.ship_zip end,
         case when a.status = 'selected' then a.ship_addr end,
         case when a.status = 'selected' then a.ship_addr2 end
  from public.applications a
  where a.campaign_id = cid
    and exists (select 1 from public.campaigns c where c.id = cid and c.owner_id = auth.uid())
  order by a.created_at desc
$$;
revoke all on function public.owner_applications(uuid) from public, anon;
grant execute on function public.owner_applications(uuid) to authenticated;

-- 회원 간편 신청: 배송형이면 받는 분·주소 필수
create or replace function public.apply_simple(p_campaign uuid, p_channel text, p_phone text, p_answers jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  c public.campaigns%rowtype;
  s public.member_sns%rowtype;
  a jsonb := coalesce(p_answers, '{}'::jsonb);
  ph text := public.clean_phone(p_phone);
  ship_n text; ship_z text; ship_a text; ship_b text;
  nick text; vt text; times text; vd date; party int; fol bigint; inf boolean; clp boolean;
  allowed text[]; new_id uuid; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if uid is null then return jsonb_build_object('error', 'login_required'); end if;
  select * into c from public.campaigns where id = p_campaign;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if c.status <> 'open' or c.deadline < today then return jsonb_build_object('error', 'closed'); end if;

  allowed := case c.type when '블로그' then array['naver_blog'] when '인스타' then array['instagram'] when '구매평' then array['naver_blog','instagram'] else array[]::text[] end;
  if p_channel is null or not (p_channel = any(allowed)) then return jsonb_build_object('error', 'channel_not_allowed'); end if;

  select * into s from public.member_sns where user_id = uid and platform = p_channel;
  if not found then return jsonb_build_object('error', 'sns_required'); end if;
  if ph is null then return jsonb_build_object('error', 'phone_required'); end if;

  if coalesce(a->>'consent', '') <> 'true' or coalesce(a->>'reuse', '') <> 'true' then return jsonb_build_object('error', 'consent_required'); end if;
  if nullif(btrim(coalesce(c.mission, '')), '') is not null and coalesce(a->>'mission', '') <> 'true' then return jsonb_build_object('error', 'mission_required'); end if;

  -- 배송형: 받는 분 이름과 배송 주소는 꼭 받음 (서버에서 다시 확인)
  ship_n := nullif(left(btrim(coalesce(a->>'ship_name', '')), 30), '');
  ship_z := nullif(left(regexp_replace(coalesce(a->>'ship_zip', ''), '[^0-9-]', '', 'g'), 10), '');
  ship_a := nullif(left(btrim(coalesce(a->>'ship_addr', '')), 150), '');
  ship_b := nullif(left(btrim(coalesce(a->>'ship_addr2', '')), 100), '');
  if c.mode = '배송형' and (ship_n is null or char_length(ship_n) < 2 or ship_a is null or char_length(ship_a) < 5 or ship_b is null) then
    return jsonb_build_object('error', 'ship_required');
  end if;
  if c.mode <> '배송형' then ship_n := null; ship_z := null; ship_a := null; ship_b := null; end if;

  if p_channel = 'naver_blog' and c.type = '블로그' then
    if coalesce(a->>'influencer','') not in ('true','false') or coalesce(a->>'clip','') not in ('true','false') then return jsonb_build_object('error', 'blog_answers_required'); end if;
    inf := (a->>'influencer')::boolean; clp := (a->>'clip')::boolean;
  end if;
  if p_channel = 'instagram' then
    if coalesce(a->>'followers', '') !~ '^[0-9]{1,10}$' or (a->>'followers')::bigint > 1000000000 then
      if s.followers is null then return jsonb_build_object('error', 'followers_required'); end if;
      fol := s.followers;
    else
      fol := (a->>'followers')::bigint;
    end if;
  end if;

  -- 방문 날짜·시간·인원은 간편 신청에서 받지 않음 (방문 일정은 선정 후 광고주와 조율)

  select coalesce(nullif(btrim(nickname), ''), '회원') into nick from public.profiles where id = uid;
  if not found then return jsonb_build_object('error', 'no_profile'); end if;
  update public.profiles set phone = ph where id = uid and phone is distinct from ph;

  begin
    insert into public.applications (campaign_id, applicant_id, status, message, via, applied_channel, sns_verified, answers,
        applicant_name, contact, channel_url, followers, visit_date, visit_time, party_size, is_naver_influencer, clip_ok,
        mission_agreed, consent_at, reuse_consent_at, ship_name, ship_zip, ship_addr, ship_addr2)
    values (c.id, uid, 'applied', nullif(left(btrim(coalesce(a->>'message', '')), 500), ''), 'simple', p_channel, s.verified,
        jsonb_build_object('followers', fol, 'visit_date', vd, 'visit_time', vt, 'party', party, 'influencer', inf, 'clip', clp),
        nick, regexp_replace(ph, '^(\d{3})(\d{3,4})(\d{4})$', '\1-\2-\3'), s.url, fol, vd, vt, party, inf, clp,
        nullif(btrim(coalesce(c.mission, '')), '') is not null, now(), now(), ship_n, ship_z, ship_a, ship_b)
    returning id into new_id;
  exception when unique_violation then
    return jsonb_build_object('error', 'duplicate');
  end;
  if p_channel = 'instagram' and fol is not null then   -- 다음 캠페인에서는 다시 안 쓰도록 프로필에 기억 (이미 낸 신청서의 값은 그대로)
    update public.member_sns set followers = fol where user_id = uid and platform = 'instagram' and followers is distinct from fol;
  end if;
  if ship_a is not null then   -- 다음 배송형 신청에서 다시 쓰지 않도록 내 배송지 기억 (본인만 읽을 수 있음)
    insert into public.member_ship (user_id, name, zip, addr, addr2, updated_at) values (uid, ship_n, ship_z, ship_a, ship_b, now())
    on conflict (user_id) do update set name = excluded.name, zip = excluded.zip, addr = excluded.addr, addr2 = excluded.addr2, updated_at = now();
  end if;
  return jsonb_build_object('ok', true, 'application_id', new_id);
end $$;
grant execute on function public.apply_simple(uuid, text, text, jsonb) to authenticated;

-- 49단계: 배송형 체험단 — 광고주가 택배사·송장번호를 입력하고, 선정된 체험단이 마이페이지에서 확인
-- · applications 에 택배사(courier)·송장번호(tracking_no)·최초 입력 시각(shipped_at) 칸 추가
-- · 입력은 함수 set_shipping 으로만: 그 체험단의 광고주(또는 운영자)가, 배송형이고 '선정된' 신청자에게만. 택배사는 아래 7곳 중 하나.
-- · 신청자 본인은 자기 신청의 택배사·송장번호를 읽을 수 있고(마이페이지), 광고주·운영자 목록 함수에도 같이 나와요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (019, 040, 041 이후) 여러 번 실행해도 안전해요.
alter table public.applications
  add column if not exists courier text check (courier is null or courier in ('CJ대한통운','롯데택배','한진택배','우체국택배','로젠택배','쿠팡로지스틱스','경동택배')),
  add column if not exists tracking_no text check (tracking_no is null or tracking_no ~ '^[0-9]{8,20}$'),
  add column if not exists shipped_at timestamptz;
grant select (courier, tracking_no, shipped_at) on public.applications to authenticated;

create or replace function public.set_shipping(p_application uuid, p_courier text, p_tracking text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a record; digits text := regexp_replace(coalesce(p_tracking, ''), '[^0-9]', '', 'g');
begin
  if uid is null then return jsonb_build_object('error', 'login_required'); end if;
  select ap.status, c.owner_id, c.mode into a from public.applications ap join public.campaigns c on c.id = ap.campaign_id where ap.id = p_application;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if a.owner_id <> uid and not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if a.mode <> '배송형' then return jsonb_build_object('error', 'not_shipping_campaign'); end if;
  if a.status <> 'selected' then return jsonb_build_object('error', 'not_selected'); end if;
  if p_courier is null and btrim(coalesce(p_tracking, '')) = '' then          -- 둘 다 비우면 입력 취소
    update public.applications set courier = null, tracking_no = null, shipped_at = null where id = p_application;
    return jsonb_build_object('ok', true, 'cleared', true);
  end if;
  if p_courier is null or p_courier not in ('CJ대한통운','롯데택배','한진택배','우체국택배','로젠택배','쿠팡로지스틱스','경동택배') then return jsonb_build_object('error', 'bad_courier'); end if;
  if digits !~ '^[0-9]{8,20}$' then return jsonb_build_object('error', 'bad_tracking'); end if;
  update public.applications set courier = p_courier, tracking_no = digits, shipped_at = coalesce(shipped_at, now()) where id = p_application;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.set_shipping(uuid, text, text) from public, anon;
grant execute on function public.set_shipping(uuid, text, text) to authenticated;

-- 광고주 신청자 목록에 택배 정보 추가
drop function if exists public.owner_applications(uuid);
create function public.owner_applications(cid uuid)
returns table (id uuid, campaign_id uuid, message text, status text, created_at timestamptz,
               applicant_name text, contact text, kakao_id text, email text, notified_at timestamptz,
               followers bigint, channel_url text,
               visit_date date, visit_time text, party_size int,
               is_naver_influencer boolean, clip_ok boolean, mission_agreed boolean,
               ship_name text, ship_zip text, ship_addr text, ship_addr2 text,
               courier text, tracking_no text, shipped_at timestamptz)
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
         case when a.status = 'selected' then a.ship_addr2 end,
         a.courier, a.tracking_no, a.shipped_at
  from public.applications a
  where a.campaign_id = cid
    and exists (select 1 from public.campaigns c where c.id = cid and c.owner_id = auth.uid())
  order by a.created_at desc
$$;
revoke all on function public.owner_applications(uuid) from public, anon;
grant execute on function public.owner_applications(uuid) to authenticated;

-- 운영자 전체 보기에도 택배 정보 추가
drop function if exists public.admin_application_details(uuid, int);
create function public.admin_application_details(p_campaign uuid default null, lim int default 500)
returns table (id uuid, created_at timestamptz, status text, campaign_id uuid, campaign_title text, biz text, mode text, type text, owner_name text,
               applicant_id uuid, applicant_name text, contact text, kakao_id text, email text, channel_url text, followers bigint,
               via text, applied_channel text, sns_verified boolean, visit_date date, visit_time text, party_size int,
               is_naver_influencer boolean, clip_ok boolean, mission_agreed boolean, message text, consent_at timestamptz,
               ship_name text, ship_zip text, ship_addr text, ship_addr2 text,
               courier text, tracking_no text, shipped_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select a.id, a.created_at, a.status, a.campaign_id, c.title, c.biz, c.mode, c.type, p.nickname,
         a.applicant_id, a.applicant_name, a.contact, a.kakao_id, a.email, a.channel_url, a.followers,
         a.via, a.applied_channel, a.sns_verified, a.visit_date, a.visit_time, a.party_size,
         a.is_naver_influencer, a.clip_ok, a.mission_agreed, a.message, a.consent_at,
         a.ship_name, a.ship_zip, a.ship_addr, a.ship_addr2, a.courier, a.tracking_no, a.shipped_at
  from public.applications a
  join public.campaigns c on c.id = a.campaign_id
  left join public.profiles p on p.id = c.owner_id
  where (p_campaign is null or a.campaign_id = p_campaign)
  order by a.created_at desc
  limit greatest(1, least(coalesce(lim, 500), 2000));
end $$;
revoke all on function public.admin_application_details(uuid, int) from public, anon;
grant execute on function public.admin_application_details(uuid, int) to authenticated;

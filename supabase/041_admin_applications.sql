-- 41단계: 운영자(마스터 계정)는 모든 체험단의 신청 정보를 전부 볼 수 있게
-- · 운영자(profiles.role = 'admin')만 호출 가능한 함수 admin_application_details. 연락처·카카오톡·이메일·배송 주소까지
--   선정 여부와 관계없이 전부 돌려줘요. 일반 회원·광고주는 호출해도 오류(forbidden)예요.
-- · 광고주 화면(owner_applications)의 '선정 후 공개' 규칙은 그대로예요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (004 의 is_admin(), 019, 035, 040 이후) 여러 번 실행해도 안전해요.
create or replace function public.admin_application_details(p_campaign uuid default null, lim int default 500)
returns table (id uuid, created_at timestamptz, status text, campaign_id uuid, campaign_title text, biz text, mode text, type text, owner_name text,
               applicant_id uuid, applicant_name text, contact text, kakao_id text, email text, channel_url text, followers bigint,
               via text, applied_channel text, sns_verified boolean, visit_date date, visit_time text, party_size int,
               is_naver_influencer boolean, clip_ok boolean, mission_agreed boolean, message text, consent_at timestamptz,
               ship_name text, ship_zip text, ship_addr text, ship_addr2 text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select a.id, a.created_at, a.status, a.campaign_id, c.title, c.biz, c.mode, c.type, p.nickname,
         a.applicant_id, a.applicant_name, a.contact, a.kakao_id, a.email, a.channel_url, a.followers,
         a.via, a.applied_channel, a.sns_verified, a.visit_date, a.visit_time, a.party_size,
         a.is_naver_influencer, a.clip_ok, a.mission_agreed, a.message, a.consent_at,
         a.ship_name, a.ship_zip, a.ship_addr, a.ship_addr2
  from public.applications a
  join public.campaigns c on c.id = a.campaign_id
  left join public.profiles p on p.id = c.owner_id
  where (p_campaign is null or a.campaign_id = p_campaign)
  order by a.created_at desc
  limit greatest(1, least(coalesce(lim, 500), 2000));
end $$;
revoke all on function public.admin_application_details(uuid, int) from public, anon;
grant execute on function public.admin_application_details(uuid, int) to authenticated;

-- 054: 운영자 회원 목록에 '가입할 때 고른 유형'(개인사업자/인플루언서/대행사)과 현재 커뮤니티 상태를 함께 보여줌.
-- 가입 유형은 가입 화면에서 회원이 고른 값(auth.users 의 가입 정보)이고, 실제 권한은 승인 상태가 정함. 여러 번 실행해도 안전함.
drop function if exists public.admin_members(text, int, int, text);
create function public.admin_members(p_search text, p_lim int, p_off int, p_status text default null)
returns table (id uuid, nickname text, email text, role text, business_status text, business_doc_path text, business_note text, created_at timestamptz,
               business_no text, business_ceo text, business_phone text, signup_kind text, community text, community_req text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query
  select p.id, p.nickname, u.email::text, p.role, p.business_status, p.business_doc_path, p.business_note, p.created_at, p.business_no, p.business_ceo, p.business_phone,
         nullif(u.raw_user_meta_data ->> 'kind', '')::text, p.community, p.community_req
  from public.profiles p join auth.users u on u.id = p.id
  where (p_search is null or p_search = '' or p.nickname ilike '%' || p_search || '%' or u.email ilike '%' || p_search || '%'
         or p.business_no like '%' || regexp_replace(p_search, '\D', '', 'g') || '%' or p.business_phone like '%' || regexp_replace(p_search, '\D', '', 'g') || '%')
    and (p_status is null or p_status = '' or p.business_status = p_status)
  order by (p.business_status = 'pending') desc, p.created_at desc
  limit least(greatest(p_lim, 1), 200) offset greatest(p_off, 0);
end $$;
revoke all on function public.admin_members(text, int, int, text) from public, anon;
grant execute on function public.admin_members(text, int, int, text) to authenticated;

-- 회원 한 명이 지금까지 신청한 체험단 목록 (운영자 전용). 회원 목록에서 '신청 내역'을 눌렀을 때 보임
create or replace function public.admin_member_applications(p_user uuid)
returns table (application_id uuid, campaign_id uuid, title text, biz text, type text, mode text, status text, applied_at timestamptz, applied_channel text, campaign_status text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query
  select a.id, a.campaign_id, c.title, c.biz, c.type, c.mode, a.status, a.created_at, a.applied_channel, c.status
  from public.applications a left join public.campaigns c on c.id = a.campaign_id
  where a.applicant_id = p_user
  order by a.created_at desc
  limit 100;
end $$;
revoke all on function public.admin_member_applications(uuid) from public, anon;
grant execute on function public.admin_member_applications(uuid) to authenticated;

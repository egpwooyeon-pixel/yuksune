-- 60단계: 운영자 회원 목록에 '광고주 / 인플루언서 / 대행사' 탭(가입 유형 필터)과 인원 수 (054 이후)
-- · 광고주 = 가입할 때 개인사업자를 골랐거나, 사업자 인증이 진행 중/완료된 회원
-- · 인플루언서·대행사 = 가입 때 고른 유형이거나, 커뮤니티 승인/신청 중인 회원
-- Supabase > SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 안전해요.
drop function if exists public.admin_members(text, int, int, text);
drop function if exists public.admin_members(text, int, int, text, text);
create function public.admin_members(p_search text, p_lim int, p_off int, p_status text default null, p_kind text default null)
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
    and (p_kind is null or p_kind = ''
         or (p_kind = 'business'   and (u.raw_user_meta_data ->> 'kind' = 'business' or p.business_status in ('approved', 'pending')))
         or (p_kind = 'influencer' and (u.raw_user_meta_data ->> 'kind' = 'influencer' or p.community = 'influencer' or p.community_req = 'influencer'))
         or (p_kind = 'agency'     and (u.raw_user_meta_data ->> 'kind' = 'agency' or p.community = 'agency' or p.community_req = 'agency')))
  order by (p.business_status = 'pending') desc, p.created_at desc
  limit least(greatest(p_lim, 1), 200) offset greatest(p_off, 0);
end $$;
revoke all on function public.admin_members(text, int, int, text, text) from public, anon;
grant execute on function public.admin_members(text, int, int, text, text) to authenticated;

create or replace function public.admin_member_counts()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select jsonb_build_object(
    'all', count(*),
    'business',   count(*) filter (where u.raw_user_meta_data ->> 'kind' = 'business' or p.business_status in ('approved', 'pending')),
    'influencer', count(*) filter (where u.raw_user_meta_data ->> 'kind' = 'influencer' or p.community = 'influencer' or p.community_req = 'influencer'),
    'agency',     count(*) filter (where u.raw_user_meta_data ->> 'kind' = 'agency' or p.community = 'agency' or p.community_req = 'agency'))
  into r from public.profiles p join auth.users u on u.id = p.id;
  return r;
end $$;
revoke all on function public.admin_member_counts() from public, anon;
grant execute on function public.admin_member_counts() to authenticated;

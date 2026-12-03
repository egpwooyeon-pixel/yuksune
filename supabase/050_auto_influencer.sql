-- 50단계: 블로그·인스타 주소를 등록하면 운영자 승인 없이 바로 인플루언서로 등록
-- · save_sns(035) 가 주소를 저장한 뒤, 인플루언서(community = 'influencer')로 자동 등록해요. (소유 인증은 아니에요)
-- · 건드리지 않는 경우: 이미 인플루언서·대행사인 회원, 대행사 가입 신청 중인 회원, 승인된 광고주. 같은 주소를 다른 회원이 이미 등록했으면 자동 등록하지 않고 운영자가 확인해요.
-- · 운영자는 관리자 화면 '커뮤니티 가입 신청 → 승인된 회원'에서 언제든 해제할 수 있어요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (028, 034, 035 이후) 여러 번 실행해도 안전해요.

-- 프로필 보호 규칙: 인플루언서 자동 등록(save_sns)만 community 를 바꿀 수 있고, 그 밖에는 034 와 같아요.
create or replace function public.protect_profile() returns trigger
language plpgsql as $$
declare is_admin boolean;
begin
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') into is_admin;
  if auth.uid() is not null and not is_admin then
    new.role := old.role;
    new.business_note := old.business_note;
    if coalesce(current_setting('app.infl_self', true), '') <> '1' then new.community := old.community; end if;   -- save_sns 가 인플루언서 자동 등록을 할 때만 허용
    if coalesce(current_setting('app.biz_self', true), '') <> '1' then
      new.business_status := old.business_status;
      new.business_no := old.business_no;
      new.business_ceo := old.business_ceo;
      new.business_phone := old.business_phone;
      new.business_doc_path := old.business_doc_path;
    end if;
    if new.community_req = 'agency' then
      if new.community_doc_path is null then raise exception 'agency_doc_required'; end if;
      if old.community = 'agency' or old.community_req = 'agency' then new.community_doc_path := old.community_doc_path; end if;
    else
      new.community_doc_path := old.community_doc_path;
    end if;
  end if;
  if new.community_req is null then new.community_req_at := null;
  elsif new.community_req is distinct from old.community_req then new.community_req_at := now();
  end if;
  return new;
end $$;

create or replace function public.save_sns(p_platform text, p_value text, p_followers bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v text := btrim(coalesce(p_value, '')); h text; u text; m text[]; became boolean := false; dup boolean := false; cm text; cr text; bs text;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'login_required'); end if;
  if p_platform = 'naver_blog' then
    v := regexp_replace(v, '^https?://', '', 'i');
    if v ~* '^(m\.)?blog\.naver\.com/' then
      m := regexp_match(v, '[?&]blogId=([A-Za-z0-9_-]{2,40})', 'i');
      if m is null then m := regexp_match(v, '^(?:m\.)?blog\.naver\.com/([A-Za-z0-9_-]{2,40})(?:[/?#]|$)', 'i'); end if;
      h := lower(m[1]);
    elsif v ~ '^[A-Za-z0-9_-]{2,40}$' then
      h := lower(v);
    end if;
    if h is null or h in ('postview.naver','postlist.naver','prologue','myblog.naver') then return jsonb_build_object('error', 'bad_blog'); end if;
    u := 'https://blog.naver.com/' || h;
  elsif p_platform = 'instagram' then
    v := regexp_replace(v, '^@', '');
    if v ~* '^(https?://)?(www\.)?instagram\.com/' then
      m := regexp_match(v, '^(?:https?://)?(?:www\.)?instagram\.com/([A-Za-z0-9._]{1,30})(?:[/?#]|$)', 'i');
      h := lower(m[1]);
    elsif v ~ '^[A-Za-z0-9._]{1,30}$' then
      h := lower(v);
    end if;
    if h is null or h in ('p','reel','reels','explore','accounts','stories','direct') then return jsonb_build_object('error', 'bad_instagram'); end if;
    u := 'https://www.instagram.com/' || h || '/';
  else
    return jsonb_build_object('error', 'bad_platform');
  end if;
  if p_followers is not null and (p_followers < 0 or p_followers > 1000000000) then return jsonb_build_object('error', 'bad_followers'); end if;
  insert into public.member_sns as s (user_id, platform, url, handle, followers, verified, verified_via, updated_at)
  values (auth.uid(), p_platform, u, h, p_followers, false, null, now())
  on conflict (user_id, platform) do update
    set url = excluded.url, handle = excluded.handle,
        followers = coalesce(excluded.followers, s.followers),
        verified = false, verified_via = null, updated_at = now();
  -- 블로그·인스타 주소를 등록하면 운영자 승인 없이 바로 인플루언서로 등록 (소유 인증은 아님).
  -- 이미 승인된 유형(인플루언서·대행사)이 있거나, 대행사 신청 중이거나, 승인된 광고주면 건드리지 않아요.
  -- 같은 주소를 다른 회원이 이미 등록했으면 자동 등록하지 않고 운영자 확인으로 남겨요.
  select community, community_req, business_status into cm, cr, bs from public.profiles where id = auth.uid();
  if cm is null and cr is distinct from 'agency' and bs is distinct from 'approved' then
    select exists (select 1 from public.member_sns o where o.platform = p_platform and o.handle = h and o.user_id <> auth.uid()) into dup;
    if not dup then
      perform set_config('app.infl_self', '1', true);
      update public.profiles set community = 'influencer', community_req = null where id = auth.uid();
      perform set_config('app.infl_self', '', true);
      became := true;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'url', u, 'handle', h, 'influencer', became, 'duplicate', dup);
end $$;
grant execute on function public.save_sns(text, text, bigint) to authenticated;

-- (선택) 이미 주소를 등록해 둔 기존 회원도 인플루언서로 만들려면 아래 줄의 앞쪽 -- 를 지우고 실행하세요. 실행하지 않으면 새로 등록하는 사람부터 적용돼요.
-- update public.profiles p set community = 'influencer', community_req = null
--  where p.community is null and p.community_req is distinct from 'agency' and p.business_status is distinct from 'approved'
--    and exists (select 1 from public.member_sns s where s.user_id = p.id)
--    and not exists (select 1 from public.member_sns s join public.member_sns o on o.platform = s.platform and o.handle = s.handle and o.user_id <> s.user_id where s.user_id = p.id);

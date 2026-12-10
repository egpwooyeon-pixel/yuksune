-- 57단계: 메일로 초대한 사장님은 사업자 인증 없이 바로 체험단을 등록할 수 있게 하는 '초대 코드'
-- · 운영자가 초대 코드를 만들고, 메일 링크에 붙여 보냅니다: https://(사이트)/register.html?invite=코드
-- · 링크로 들어와 가입(로그인)하면 광고주 인증이 자동으로 '승인'돼요. (사업자등록번호·대표자 입력 없음)
-- · 안전장치: 코드마다 사용 횟수 제한 · 만료일 · 끄기(active=false) 가 있어요. 코드가 새어 나가면 끄면 됩니다.
-- · 이미 '제한(rejected)' 된 계정에는 적용되지 않아요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (033 이후) 맨 아래 결과 표에 만들어진 코드가 나옵니다. 아직 실제 실행해 검증하지 않은 초안입니다.

create table if not exists public.biz_invites (
  code text primary key,
  label text,
  max_uses int check (max_uses is null or max_uses > 0),
  uses int not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.biz_invite_uses (
  id bigint generated always as identity primary key,
  code text not null,
  user_id uuid not null,
  used_at timestamptz not null default now()
);
alter table public.biz_invites enable row level security;
alter table public.biz_invite_uses enable row level security;
drop policy if exists "초대코드: 운영자만" on public.biz_invites;
create policy "초대코드: 운영자만" on public.biz_invites for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "초대사용: 운영자만 조회" on public.biz_invite_uses;
create policy "초대사용: 운영자만 조회" on public.biz_invite_uses for select to authenticated using (public.is_admin());

create or replace function public.redeem_biz_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c text := lower(btrim(coalesce(p_code, ''))); st text; hit text;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'login_required'); end if;
  if c = '' or char_length(c) > 64 then return jsonb_build_object('error', 'bad_code'); end if;
  select business_status into st from public.profiles where id = auth.uid();
  if st is null then return jsonb_build_object('error', 'no_profile'); end if;
  if st = 'approved' then return jsonb_build_object('ok', true, 'already', true); end if;
  if st = 'rejected' then return jsonb_build_object('error', 'rejected'); end if;
  update public.biz_invites set uses = uses + 1
   where lower(code) = c and active and (expires_at is null or expires_at > now()) and (max_uses is null or uses < max_uses)
   returning code into hit;
  if hit is null then return jsonb_build_object('error', 'bad_code'); end if;
  insert into public.biz_invite_uses (code, user_id) values (hit, auth.uid());
  perform set_config('app.biz_self', '1', true);
  update public.profiles set business_status = 'approved', business_note = null where id = auth.uid();
  perform set_config('app.biz_self', '', true);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.redeem_biz_invite(text) from public, anon;
grant execute on function public.redeem_biz_invite(text) to authenticated;

-- 메일용 초대 코드 1개 만들기 (최대 3000명, 30일 뒤 만료). 나중에 끄려면: update public.biz_invites set active = false where code = '코드';
insert into public.biz_invites (code, label, max_uses, expires_at)
select substr(md5(random()::text || clock_timestamp()::text), 1, 10), '메일 초대 1차', 3000, now() + interval '30 days'
where not exists (select 1 from public.biz_invites where label = '메일 초대 1차')
;
select code as "메일 링크에 붙일 코드", max_uses as "최대 사용", expires_at as "만료일", active as "사용 가능" from public.biz_invites order by created_at desc;

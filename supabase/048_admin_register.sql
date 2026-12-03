-- 48단계: 운영자도 광고주 인증 없이 체험단을 등록할 수 있게
-- · 체험단의 주인(owner)은 등록한 운영자 계정이 돼요. 그래서 신청자 선정·후기 확인은 그 운영자 계정이 해요
--   (관리자 신청 현황에서도 선정·탈락을 처리할 수 있어요).
-- · 일반 회원·미인증 광고주는 그대로 막혀 있어요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (012, 004 이후) 여러 번 실행해도 안전해요.
drop policy if exists "캠페인: 운영자가 승인한 광고주만 등록" on public.campaigns;
create policy "캠페인: 운영자가 승인한 광고주만 등록" on public.campaigns for insert to authenticated
  with check (owner_id = auth.uid()
    and (public.is_admin() or exists (select 1 from public.profiles where id = auth.uid() and business_status = 'approved'))
    and not public.is_suspended(auth.uid()));

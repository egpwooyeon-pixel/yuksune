-- 42단계: 최고 관리자(운영자)도 광고주와 함께 신청자 선정·탈락을 처리할 수 있게
-- · 운영자(profiles.role = 'admin')만 호출 가능한 함수 admin_set_application_status. 일반 회원·광고주는 호출해도 오류(forbidden).
-- · 광고주 화면과 같은 값(applied 대기 / selected 선정 / rejected 탈락)을 같은 표(applications.status)에 저장하므로
--   광고주와 운영자 중 누가 바꿔도 양쪽 화면에 똑같이 반영돼요. 마지막으로 바꾼 쪽이 이겨요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (004 의 is_admin() 이후) 여러 번 실행해도 안전해요.
create or replace function public.admin_set_application_status(p_id uuid, p_status text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cur text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status not in ('applied', 'selected', 'rejected') then return jsonb_build_object('error', 'bad_status'); end if;
  select status into cur from public.applications where id = p_id;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  update public.applications set status = p_status where id = p_id;
  return jsonb_build_object('ok', true, 'status', p_status, 'was', cur);
end $$;
revoke all on function public.admin_set_application_status(uuid, text) from public, anon;
grant execute on function public.admin_set_application_status(uuid, text) to authenticated;

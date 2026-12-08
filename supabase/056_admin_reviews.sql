-- 56단계: 운영자 '신청 현황'에서 후기 링크를 낸 사람을 표시하고 눌러서 볼 수 있게 함 (운영자 전용)
-- · admin_reviews(): 후기를 제출한 모든 신청의 주소·상태를 돌려줘요. 운영자가 아니면 막혀요.
-- Supabase > SQL Editor 에 붙여넣고 Run. (032 이후) 여러 번 실행해도 안전해요.
create or replace function public.admin_reviews()
returns table (application_id uuid, url text, review_status text, revision_note text, submitted_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query
    select s.application_id, s.url, s.review_status, s.revision_note, s.submitted_at
    from public.review_submissions s
    order by s.submitted_at desc
    limit 5000;
end $$;
revoke all on function public.admin_reviews() from public, anon;
grant execute on function public.admin_reviews() to authenticated;

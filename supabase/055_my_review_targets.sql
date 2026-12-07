-- 55단계: 후기 제출을 '로그인 회원 전용 흐름'으로도 받음 (비회원은 기존 이름·연락처 방식 그대로)
-- · my_review_targets(): 내 계정으로 신청해서 '선정된' 체험단만 돌려줘요. 선정되지 않았거나 다른 사람 신청은 보이지 않아요.
-- · submit_my_review(): 로그인한 본인의 선정된 신청에만 후기 주소를 제출·수정해요. 마감일 지남·광고주 확인 완료 후에는 막아요(기존 규칙 그대로).
-- Supabase > SQL Editor 에 붙여넣고 Run. (032 이후) 여러 번 실행해도 안전해요.
create or replace function public.my_review_targets()
returns table (application_id uuid, campaign_id uuid, title text, biz text, mode text, review_deadline date, closed boolean,
               submitted boolean, url text, review_status text, revision_note text, selected_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.id, c.id, c.title, c.biz, c.mode, c.review_deadline,
         (c.review_deadline is not null and c.review_deadline < (now() at time zone 'Asia/Seoul')::date),
         (r.application_id is not null), r.url, r.review_status, r.revision_note, a.created_at
  from public.applications a
  join public.campaigns c on c.id = a.campaign_id
  left join public.review_submissions r on r.application_id = a.id
  where a.applicant_id = auth.uid() and auth.uid() is not null and a.status = 'selected'
  order by (r.review_status = 'confirmed') nulls first, c.review_deadline nulls last, a.created_at desc
  limit 100
$$;
revoke all on function public.my_review_targets() from public, anon;
grant execute on function public.my_review_targets() to authenticated;

create or replace function public.submit_my_review(p_campaign uuid, p_url text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare app uuid; u text := public.review_clean_url(p_url); dl date; cur text;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'login_required'); end if;
  select a.id into app from public.applications a
   where a.campaign_id = p_campaign and a.applicant_id = auth.uid() and a.status = 'selected' limit 1;
  if app is null then return jsonb_build_object('error', 'not_found'); end if;
  if u is null then return jsonb_build_object('error', 'bad_url'); end if;
  select review_deadline into dl from public.campaigns where id = p_campaign;
  if dl is not null and dl < (now() at time zone 'Asia/Seoul')::date then return jsonb_build_object('error', 'deadline_passed'); end if;
  select review_status into cur from public.review_submissions where application_id = app;
  if cur = 'confirmed' then return jsonb_build_object('error', 'already_confirmed'); end if;
  insert into public.review_submissions (application_id, campaign_id, url) values (app, p_campaign, u)
  on conflict (application_id) do update set url = excluded.url, review_status = 'submitted', revision_note = null, updated_at = now();
  return jsonb_build_object('ok', true, 'status', 'submitted', 'url', u, 'resubmitted', cur is not null);
end $$;
revoke all on function public.submit_my_review(uuid, text) from public, anon;
grant execute on function public.submit_my_review(uuid, text) to authenticated;

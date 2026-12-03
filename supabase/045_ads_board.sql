-- 45단계: 인플루언서 전용 '광고' 게시판 (승인된 인플루언서와 운영자만 보고, 글은 운영자만 씀)
-- · 광고 게시판(ads)은 community = 'influencer' 로 승인된 회원과 운영자만 읽을 수 있어요. 댓글은 읽을 수 있는 사람이 달 수 있어요.
-- · 글쓰기는 운영자만 (광고 소식을 운영자가 올리는 방식).
-- Supabase > SQL Editor 에 붙여넣고 Run. (027, 028 이후) 여러 번 실행해도 안전해요.
alter table public.posts drop constraint if exists posts_board_check;
alter table public.posts add constraint posts_board_check
  check (board in ('notice','place','ecom','influencer','agency','review','free','tips','profit','ads'));

create or replace function public.can_read_board(b text) returns boolean
language sql security definer stable set search_path = public as $$
  select case b
    when 'ads' then public.is_admin() or public.my_community() = 'influencer'
    else b not in ('influencer','agency') or public.is_admin() or public.my_community() = b
  end
$$;

drop policy if exists "글: 로그인 회원 작성 (공지는 운영자만)" on public.posts;
create policy "글: 로그인 회원 작성 (공지는 운영자만)" on public.posts for insert to authenticated
  with check (author_id = auth.uid() and (is_notice = false or public.is_admin()) and (board not in ('notice','ads') or public.is_admin()) and public.can_read_board(board));

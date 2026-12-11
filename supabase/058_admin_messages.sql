-- 58단계: 운영자 → 회원 쪽지 (제목·주소가 잘못 등록된 체험단 등을 알릴 때)
-- · 운영자만 보낼 수 있고(admin_send_message), 받은 사람은 자기 쪽지만 읽을 수 있어요. 쪽지는 수정·삭제할 수 없고, 읽음 표시만 가능해요.
-- · 운영자는 보낸 쪽지를 모두 볼 수 있어요(admin_sent_messages).
-- Supabase > SQL Editor 에 붙여넣고 Run. (004 이후) 여러 번 실행해도 안전해요.
create table if not exists public.admin_messages (
  id uuid primary key default gen_random_uuid(),
  to_user uuid not null references public.profiles(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  subject text not null check (char_length(subject) between 1 and 80),
  body text not null check (char_length(body) between 1 and 2000),
  sent_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists admin_messages_to_idx on public.admin_messages (to_user, created_at desc);
alter table public.admin_messages enable row level security;
revoke all on public.admin_messages from anon, authenticated;
grant select on public.admin_messages to authenticated;
drop policy if exists "쪽지: 받은 사람만 읽기" on public.admin_messages;
create policy "쪽지: 받은 사람만 읽기" on public.admin_messages for select using (to_user = auth.uid());

create or replace function public.admin_send_message(p_to uuid, p_subject text, p_body text, p_campaign uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s text := btrim(coalesce(p_subject, '')); b text := btrim(coalesce(p_body, '')); new_id uuid;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'forbidden'); end if;
  if char_length(s) < 1 or char_length(s) > 80 then return jsonb_build_object('error', 'bad_subject'); end if;
  if char_length(b) < 1 or char_length(b) > 2000 then return jsonb_build_object('error', 'bad_body'); end if;
  if p_to is null or not exists (select 1 from public.profiles where id = p_to) then return jsonb_build_object('error', 'no_user'); end if;
  insert into public.admin_messages (to_user, campaign_id, subject, body, sent_by)
    values (p_to, p_campaign, s, b, auth.uid()) returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end $$;
revoke all on function public.admin_send_message(uuid, text, text, uuid) from public, anon;
grant execute on function public.admin_send_message(uuid, text, text, uuid) to authenticated;

-- 받은 사람이 '읽음' 표시 (자기 쪽지만)
create or replace function public.my_message_read(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  update public.admin_messages set read_at = now() where id = p_id and to_user = auth.uid() and read_at is null;
  return true;
end $$;
revoke all on function public.my_message_read(uuid) from public, anon;
grant execute on function public.my_message_read(uuid) to authenticated;

-- 운영자: 보낸 쪽지 목록 (받은 사람 닉네임·읽음 여부)
create or replace function public.admin_sent_messages(p_campaign uuid default null)
returns table (id uuid, to_user uuid, to_nick text, campaign_id uuid, subject text, created_at timestamptz, read_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query
    select m.id, m.to_user, p.nickname, m.campaign_id, m.subject, m.created_at, m.read_at
    from public.admin_messages m left join public.profiles p on p.id = m.to_user
    where p_campaign is null or m.campaign_id = p_campaign
    order by m.created_at desc limit 300;
end $$;
revoke all on function public.admin_sent_messages(uuid) from public, anon;
grant execute on function public.admin_sent_messages(uuid) to authenticated;

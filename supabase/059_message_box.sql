-- 59단계: 쪽지함 — 받은 사람이 쪽지를 지울 수 있게 하고, '모두 읽음' 처리 추가 (058 이후)
-- · 지운 쪽지는 받은 사람 화면에서만 사라져요(운영자 '보낸 쪽지' 기록은 남아요).
-- Supabase > SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 안전해요.
alter table public.admin_messages add column if not exists deleted_at timestamptz;

drop policy if exists "쪽지: 받은 사람만 읽기" on public.admin_messages;
create policy "쪽지: 받은 사람만 읽기" on public.admin_messages for select
  using (to_user = auth.uid() and deleted_at is null);

create or replace function public.my_message_delete(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  update public.admin_messages set deleted_at = now(), read_at = coalesce(read_at, now())
    where id = p_id and to_user = auth.uid() and deleted_at is null;
  return found;
end $$;
revoke all on function public.my_message_delete(uuid) from public, anon;
grant execute on function public.my_message_delete(uuid) to authenticated;

create or replace function public.my_message_read_all()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then return 0; end if;
  update public.admin_messages set read_at = now() where to_user = auth.uid() and read_at is null and deleted_at is null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.my_message_read_all() from public, anon;
grant execute on function public.my_message_read_all() to authenticated;

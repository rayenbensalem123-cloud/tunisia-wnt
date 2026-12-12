-- 0033: access fixes for camps, player account status and medical files. Safe to re-run.

-- 1. Camps: no access without signing in.
drop policy if exists camps_select_anon on public.camps;
revoke all on public.camps from anon;

-- 2. A player card only counts once the account is approved.
create or replace function public.current_member_id()
returns bigint language sql stable security definer set search_path = public as $$
  select member_id from profiles
  where id = auth.uid() and role = 'player' and status = 'active';
$$;

alter policy club_reports_select_own on public.club_match_reports
  using (member_id = public.my_member_id() or public.has_perm_or_admin('viewClubReports'));
alter policy club_reports_insert_own on public.club_match_reports
  with check (member_id = public.my_member_id() or public.has_perm_or_admin('addPlayer') or public.has_perm_or_admin('editPlayer'));
alter policy club_reports_update_own on public.club_match_reports
  using (member_id = public.my_member_id() or public.has_perm_or_admin('editPlayer'))
  with check (member_id = public.my_member_id() or public.has_perm_or_admin('editPlayer'));
alter policy club_reports_delete_own on public.club_match_reports
  using (member_id = public.my_member_id() or public.has_perm_or_admin('addPlayer') or public.has_perm_or_admin('editPlayer'));

-- 3. Medical files: only medical staff and the player concerned.
alter policy members_storage_read on storage.objects using (
  bucket_id = 'members' and public.current_active_user() and
  case when name like 'medical/%' then
    public.has_permission('viewMedical') or exists (
      select 1 from public.medical_files f
      where f.file_path = objects.name and f.member_id = public.current_member_id())
  else
    public.has_permission('viewMedical')
    or public.is_own_passport(name) or not public.is_member_passport(name)
  end
);


-- Performance-only follow-up for the registration baseline.
-- The public RPC functions intentionally retain SECURITY DEFINER: clients cannot write
-- profile tables directly, and each RPC derives the caller from auth.uid().
create index if not exists profiles_track_id_idx on public.profiles (track_id);

drop policy if exists read_own on public.profiles;
create policy read_own on public.profiles
  for select to authenticated
  using (user_id = (select auth.uid()));

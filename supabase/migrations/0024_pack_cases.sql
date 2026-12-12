-- Cases: folders for packs. Each player can make cases on their Packs page and
-- put their own packs and the default packs in them (a pack can be in several
-- cases). When choosing a league's packs, picking a case ticks all its packs.
-- The default packs' owner's cases are shown to everyone, read-only, like the
-- default packs themselves.

create table public.pack_cases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.pack_cases (owner_id);

create table public.pack_case_packs (
  case_id uuid not null references public.pack_cases (id) on delete cascade,
  pack_type_id uuid not null references public.pack_types (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (case_id, pack_type_id)
);
create index on public.pack_case_packs (pack_type_id);

create function public.owns_case(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pack_cases where id = c and owner_id = auth.uid())
$$;

create function public.can_see_case(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pack_cases pc
                  where pc.id = c and (pc.owner_id = auth.uid() or pc.owner_id = public.default_packs_owner()))
$$;

alter table public.pack_cases enable row level security;
create policy "see your own and the default cases" on public.pack_cases
  for select to authenticated using (owner_id = auth.uid() or owner_id = public.default_packs_owner());
create policy "make your own cases" on public.pack_cases
  for insert to authenticated with check (owner_id = auth.uid());
create policy "change your own cases" on public.pack_cases
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "delete your own cases" on public.pack_cases
  for delete to authenticated using (owner_id = auth.uid());

alter table public.pack_case_packs enable row level security;
create policy "see the packs in cases you can see" on public.pack_case_packs
  for select to authenticated using (public.can_see_case(case_id));
-- Only your own packs and the default packs go in your cases.
create policy "fill your own cases" on public.pack_case_packs
  for insert to authenticated
  with check (public.owns_case(case_id) and (public.owns_pack(pack_type_id) or public.is_default_pack(pack_type_id)));
create policy "empty your own cases" on public.pack_case_packs
  for delete to authenticated using (public.owns_case(case_id));

revoke all on public.pack_cases, public.pack_case_packs from anon;
grant select, insert, update, delete on public.pack_cases to authenticated;
grant select, insert, delete on public.pack_case_packs to authenticated;
revoke execute on function public.owns_case(uuid), public.can_see_case(uuid) from public, anon;
grant execute on function public.owns_case(uuid), public.can_see_case(uuid) to authenticated;

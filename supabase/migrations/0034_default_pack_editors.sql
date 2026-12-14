-- A second editor for the default packs.
--
-- The default packs stay the packs of one account (site_config.default_packs_owner).
-- Accounts listed in default_pack_editors can change them exactly like their
-- owner, and a pack or case they create is filed under the owner's account, so
-- it is a default pack (or case) for everyone straight away. Everyone else still
-- keeps their own private packs and can't change the default ones.
--
-- This adds tremblayk19 (found by display name or by the part of the email
-- before the @). The last statement lists the editors: check his name is there.
-- To add someone else later, in the SQL Editor:
--   insert into public.default_pack_editors (user_id)
--   select id from public.profiles where display_name = '<their name>';

create table if not exists public.default_pack_editors (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.default_pack_editors enable row level security;
revoke all on public.default_pack_editors from anon, authenticated;

insert into public.default_pack_editors (user_id)
select p.id from public.profiles p left join auth.users u on u.id = p.id
 where lower(p.display_name) = 'tremblayk19' or lower(split_part(u.email, '@', 1)) = 'tremblayk19'
on conflict do nothing;

-- Whether this account can change the default packs: their owner or an editor.
create or replace function public.is_default_editor(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select u is not null and (
    u = (select default_packs_owner from public.site_config)
    or exists (select 1 from public.default_pack_editors e where e.user_id = u))
$$;

-- Whether the signed-in player can act for an owner's packs and cases: their
-- own, or the default packs' owner's if they are a default pack editor.
create or replace function public.acts_as(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select o = auth.uid()
      or (o = (select default_packs_owner from public.site_config) and public.is_default_editor(auth.uid()))
$$;

-- The account whose packs are "your packs": the default packs' owner for an
-- editor, otherwise yourself.
create or replace function public.pack_owner() returns uuid
language sql stable security definer set search_path = '' as $$
  select case when public.is_default_editor(auth.uid()) and (select default_packs_owner from public.site_config) is not null
              then (select default_packs_owner from public.site_config) else auth.uid() end
$$;

revoke execute on function public.is_default_editor(uuid), public.acts_as(uuid), public.pack_owner() from public, anon;
grant execute on function public.is_default_editor(uuid), public.acts_as(uuid), public.pack_owner() to authenticated;

-- An editor's new packs and cases go under the owner's account.
create or replace function public.file_under_pack_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and new.owner_id = auth.uid() then
    new.owner_id := public.pack_owner();
  end if;
  return new;
end $$;
revoke execute on function public.file_under_pack_owner() from public, anon, authenticated;
drop trigger if exists file_under_pack_owner on public.pack_types;
create trigger file_under_pack_owner before insert on public.pack_types
  for each row execute function public.file_under_pack_owner();
drop trigger if exists file_under_pack_owner on public.pack_cases;
create trigger file_under_pack_owner before insert on public.pack_cases
  for each row execute function public.file_under_pack_owner();

-- Packs: "yours" now includes the ones you can act for.
create or replace function public.owns_pack(pt uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pack_types where id = pt and public.acts_as(owner_id))
$$;

drop policy if exists "see your packs and your leagues' packs" on public.pack_types;
create policy "see your packs and your leagues' packs" on public.pack_types
  for select to authenticated using (public.acts_as(owner_id) or public.can_see_pack(id));
drop policy if exists "create your own packs" on public.pack_types;
create policy "create your own packs" on public.pack_types
  for insert to authenticated with check (public.acts_as(owner_id));
drop policy if exists "edit your own packs" on public.pack_types;
create policy "edit your own packs" on public.pack_types
  for update to authenticated using (public.acts_as(owner_id)) with check (public.acts_as(owner_id));
drop policy if exists "delete your own packs" on public.pack_types;
create policy "delete your own packs" on public.pack_types
  for delete to authenticated using (public.acts_as(owner_id));
-- (Cards: "edit cards of your own packs" already uses owns_pack.)

-- The default packs list leaves out the packs that are already yours.
create or replace function public.default_packs() returns setof public.pack_types
language sql stable security invoker set search_path = '' as $$
  select p.* from public.pack_types p
   where p.owner_id = public.default_packs_owner() and not public.acts_as(p.owner_id)
   order by p.position, p.created_at
$$;

-- Cases: the same for the default cases.
create or replace function public.owns_case(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pack_cases where id = c and public.acts_as(owner_id))
$$;
drop policy if exists "make your own cases" on public.pack_cases;
create policy "make your own cases" on public.pack_cases
  for insert to authenticated with check (public.acts_as(owner_id));
drop policy if exists "change your own cases" on public.pack_cases;
create policy "change your own cases" on public.pack_cases
  for update to authenticated using (public.acts_as(owner_id)) with check (public.acts_as(owner_id));
drop policy if exists "delete your own cases" on public.pack_cases;
create policy "delete your own cases" on public.pack_cases
  for delete to authenticated using (public.acts_as(owner_id));

-- The guard (0021): editors may change default packs too; nobody else.
create or replace function public.guard_default_packs() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  owner_of uuid;
  def uuid := (select default_packs_owner from public.site_config);
begin
  if def is null or auth.uid() is null or public.is_default_editor(auth.uid()) then
    return coalesce(new, old);
  end if;
  if tg_table_name = 'pack_types' then
    if (tg_op <> 'INSERT' and old.owner_id = def) or (tg_op <> 'DELETE' and new.owner_id = def) then
      raise exception 'Default packs can only be changed by their owner.';
    end if;
  else
    select owner_id into owner_of from public.pack_types
     where id = case when tg_op = 'DELETE' then old.pack_type_id else new.pack_type_id end;
    if owner_of = def or (tg_op = 'UPDATE'
        and (select owner_id from public.pack_types where id = old.pack_type_id) = def) then
      raise exception 'Default packs can only be changed by their owner.';
    end if;
  end if;
  return coalesce(new, old);
end $$;
revoke execute on function public.guard_default_packs() from public, anon, authenticated;

-- Saving a pack (0030): editors can save the default packs.
create or replace function public.save_pack_type(p_id uuid, p_pack jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pid uuid := p_id;
  -- Only W, U, B, R, G, each once, always in that order.
  cols text := (select string_agg(c, '' order by strpos('WUBRG', c))
                  from unnest(array['W', 'U', 'B', 'R', 'G']) c
                 where strpos(upper(coalesce(p_pack ->> 'colors', '')), c) > 0);
begin
  cols := coalesce(cols, '');
  if pid is null then
    insert into public.pack_types (name, size, odds, cover_art, cover_artist, colors, position)
    values (p_pack ->> 'name', (p_pack ->> 'size')::int, p_pack -> 'odds',
            p_pack -> 'cover' ->> 'art', p_pack -> 'cover' ->> 'artist', cols,
            coalesce((select max(position) + 1 from public.pack_types where owner_id = public.pack_owner()), 0))
    returning id into pid;
  else
    update public.pack_types
       set name = p_pack ->> 'name', size = (p_pack ->> 'size')::int, odds = p_pack -> 'odds',
           cover_art = p_pack -> 'cover' ->> 'art', cover_artist = p_pack -> 'cover' ->> 'artist',
           colors = cols
     where id = pid and public.acts_as(owner_id);
    if not found then raise exception 'You can''t edit this pack.'; end if;
  end if;

  insert into public.cards (name, img)
  select distinct on (c.name) c.name, c.img
  from jsonb_to_recordset(coalesce(p_pack -> 'cards', '[]')) as c(name text, img text)
  on conflict do nothing;

  delete from public.pack_type_cards where pack_type_id = pid;
  insert into public.pack_type_cards (pack_type_id, card_name, rarity, position)
  select distinct on (c.name) pid, c.name, c.rarity, c.n
  from rows from (jsonb_to_recordset(coalesce(p_pack -> 'cards', '[]')) as (name text, rarity text))
       with ordinality as c(name, rarity, n)
  order by c.name, c.n;
  return pid;
end $$;

-- Who can edit the default packs now (check tremblayk19 is listed).
select p.display_name as default_pack_editor,
       case when p.id = (select default_packs_owner from public.site_config) then 'owner' else 'editor' end as role
  from public.profiles p
 where p.id = (select default_packs_owner from public.site_config)
    or p.id in (select user_id from public.default_pack_editors);

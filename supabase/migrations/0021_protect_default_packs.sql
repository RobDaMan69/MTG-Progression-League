-- Default packs can only be changed by their owner (site_config.default_packs_owner).
-- Row-level security already limits edits to a pack's owner; this adds:
--   1. sync_master_pack only rebuilds the caller's own Master Pack.
--   2. A guard trigger on both pack tables: any change to a default pack from
--      another account is rejected, even from inside a security-definer
--      function, so a future policy or function mistake can't open a hole.
--      (The SQL Editor, which has no signed-in user, is still allowed.)
--   3. Nobody but the SQL Editor can read or change site_config.

-- 1.
create or replace function public.sync_master_pack(p_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  mid uuid;
begin
  if auth.uid() is not null and p_owner is distinct from auth.uid() then
    raise exception 'You can only update your own Master Pack.';
  end if;
  select id into mid from public.pack_types where owner_id = p_owner and is_master;
  if mid is null then return; end if;
  delete from public.pack_type_cards where pack_type_id = mid;
  insert into public.pack_type_cards (pack_type_id, card_name, rarity, position)
  select mid, card_name, rarity, row_number() over (order by pos_pack, pos_card, card_name)
    from (select distinct on (c.card_name) c.card_name, c.rarity, pt.position pos_pack, c.position pos_card
            from public.pack_type_cards c join public.pack_types pt on pt.id = c.pack_type_id
           where pt.owner_id = p_owner and not pt.is_master
           order by c.card_name, pt.position, pt.created_at, c.position) x;
end $$;

-- 2.
create function public.guard_default_packs() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  owner_of uuid;
  def uuid := (select default_packs_owner from public.site_config);
begin
  if def is null or auth.uid() is null or auth.uid() = def then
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

create trigger guard_default_packs before insert or update or delete on public.pack_types
  for each row execute function public.guard_default_packs();
create trigger guard_default_pack_cards before insert or update or delete on public.pack_type_cards
  for each row execute function public.guard_default_packs();

revoke execute on function public.guard_default_packs() from public, anon, authenticated;

-- 3.
revoke all on public.site_config from anon, authenticated;

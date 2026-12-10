-- Newer Supabase projects don't give the app's roles access to new tables
-- automatically. Grant exactly what the policies in 0001 expect; row-level
-- security still decides which rows each person can touch.

grant usage on schema public to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

grant select, insert, update, delete on public.leagues to authenticated;
grant select, delete on public.league_players to authenticated;

grant select on public.cards to anon, authenticated;
grant insert, update on public.cards to authenticated;

grant select, insert, update, delete on public.pack_types to authenticated;
grant select, insert, update, delete on public.pack_type_cards to authenticated;

-- Functions used by policies, defaults and checks run as the signed-in user.
grant execute on function
  public.is_league_member(uuid),
  public.is_league_creator(uuid),
  public.league_in_setup(uuid),
  public.pack_type_league(uuid),
  public.valid_odds(jsonb),
  public.new_invite_code(),
  public.save_pack_type(uuid, uuid, jsonb),
  public.join_league(text),
  public.league_preview(text)
to authenticated;

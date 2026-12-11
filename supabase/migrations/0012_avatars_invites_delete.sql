-- Profile pictures, direct invites, and deleting a league at any time.

-- ------------------------------------------------------------ profile art
-- Every player picks Magic card art (Scryfall art_crop) as their picture.
alter table public.profiles
  add column avatar_art text check (avatar_art like 'https://cards.scryfall.io/%'),
  add column avatar_artist text,
  add column avatar_card text;
grant update (avatar_art, avatar_artist, avatar_card) on public.profiles to authenticated;

-- ---------------------------------------------------------------- invites
-- The creator invites registered players by name; they accept or decline on
-- the home page. Invite links and codes still work as before.
create table public.league_invites (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  invited_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create index on public.league_invites (user_id);

alter table public.league_invites enable row level security;
-- You see invites to you, and the league's members see who's been invited.
create policy "see your invites and your league's" on public.league_invites
  for select to authenticated using (user_id = auth.uid() or public.is_league_member(league_id));
grant select on public.league_invites to authenticated;

-- Your pending invites, with the league's name and who sent them. (You can't
-- read a league you haven't joined, so this fills in the details.)
create function public.my_invites()
returns table (league_id uuid, league_name text, invited_by_name text, invited_by_art text, players bigint, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.league_id, l.name, p.display_name, p.avatar_art,
         (select count(*) from public.league_players lp where lp.league_id = l.id), i.created_at
    from public.league_invites i
    join public.leagues l on l.id = i.league_id and l.status = 'setup'
    join public.profiles p on p.id = i.invited_by
   where i.user_id = auth.uid()
   order by i.created_at desc
$$;

-- Find registered players by name, to invite them. Names and pictures only.
create function public.search_players(p_league uuid, p_query text)
returns table (id uuid, display_name text, avatar_art text, invited boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.avatar_art,
         exists (select 1 from public.league_invites i where i.league_id = p_league and i.user_id = p.id)
    from public.profiles p
   where public.is_league_creator(p_league)
     and char_length(trim(p_query)) >= 2
     and p.display_name ilike '%' || replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
     and not exists (select 1 from public.league_players lp where lp.league_id = p_league and lp.user_id = p.id)
   order by p.display_name
   limit 10
$$;

create function public.invite_player(p_league uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
begin
  select * into l from public.leagues where id = p_league;
  if not found or l.creator_id is distinct from auth.uid() then
    raise exception 'Only the league creator can invite players.';
  end if;
  if l.status <> 'setup' then raise exception 'This league has already started.'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'That player doesn’t exist.'; end if;
  if exists (select 1 from public.league_players where league_id = p_league and user_id = p_user) then
    raise exception 'They’re already in the league.';
  end if;
  insert into public.league_invites (league_id, user_id, invited_by) values (p_league, p_user, auth.uid())
  on conflict do nothing;
end $$;

-- The creator takes an invite back.
create function public.cancel_invite(p_league uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_league_creator(p_league) then raise exception 'Only the league creator can cancel invites.'; end if;
  delete from public.league_invites where league_id = p_league and user_id = p_user;
end $$;

-- Accept (join) or decline an invite to you.
create function public.answer_invite(p_league uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leagues;
  n int;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.league_invites where league_id = p_league and user_id = auth.uid()) then
    raise exception 'That invite isn’t there any more.';
  end if;
  if p_accept then
    select * into l from public.leagues where id = p_league for update;
    if l.status <> 'setup' then raise exception 'This league has already started.'; end if;
    select count(*) into n from public.league_players where league_id = p_league;
    if n >= coalesce(nullif(l.settings ->> 'maxPlayers', '')::int, 1000) then raise exception 'This league is full.'; end if;
    insert into public.league_players (league_id, user_id) values (p_league, auth.uid()) on conflict do nothing;
  end if;
  delete from public.league_invites where league_id = p_league and user_id = auth.uid();
end $$;

-- Joining by link or code clears any invite too.
create function public.clear_invite_on_join() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.league_invites where league_id = new.league_id and user_id = new.user_id;
  return null;
end $$;
create trigger clear_invite_on_join after insert on public.league_players
  for each row execute function public.clear_invite_on_join();

-- ------------------------------------------------------------ deleting
-- The creator can delete a league at any point. Everything in it (players,
-- rounds, pulls, decks, matches, invites) goes with it, for everyone.
create function public.delete_league(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_league_creator(p_league) then raise exception 'Only the league creator can delete the league.'; end if;
  delete from public.leagues where id = p_league;
end $$;

revoke execute on function
  public.my_invites(), public.search_players(uuid, text), public.invite_player(uuid, uuid),
  public.cancel_invite(uuid, uuid), public.answer_invite(uuid, boolean), public.delete_league(uuid),
  public.clear_invite_on_join()
from public, anon;
grant execute on function
  public.my_invites(), public.search_players(uuid, text), public.invite_player(uuid, uuid),
  public.cancel_invite(uuid, uuid), public.answer_invite(uuid, boolean), public.delete_league(uuid)
to authenticated;

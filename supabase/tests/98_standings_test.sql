-- 0028: a player with no confirmed matches has no byes.
reset role;
create temp table st_l (id uuid);
with x as (insert into leagues (name, creator_id, status, current_round)
           values ('Standings test', '00000000-0000-0000-0000-00000000000a', 'active', 1) returning id)
insert into st_l select id from x;
select test.ok((select byes from league_standings((select id from st_l)) where user_id = '00000000-0000-0000-0000-00000000000a') = 0,
               'no matches: no phantom bye');
insert into rounds (league_id, number, state) select id, 1, 'playing' from st_l;
insert into matches (league_id, round, player_a, player_b, confirmed)
  select id, 1, '00000000-0000-0000-0000-00000000000a', null, true from st_l;
select test.ok((select byes from league_standings((select id from st_l)) where user_id = '00000000-0000-0000-0000-00000000000a') = 1,
               'a real bye still counts');
delete from leagues where id = (select id from st_l);

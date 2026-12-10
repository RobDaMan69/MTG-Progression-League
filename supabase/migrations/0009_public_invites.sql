-- Step 6: invite links work for people who haven't signed in yet. They see
-- the league's name, who invited them and how many have joined, then sign in
-- and join. Only someone holding the code can see this, and joining itself
-- still needs a signed-in account (join_league).
grant execute on function public.league_preview(text) to anon;

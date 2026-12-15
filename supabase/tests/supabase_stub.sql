-- Minimal stand-in for what Supabase provides, for local tests only.
-- Deliberately strict, like newer Supabase projects: the app's roles get no
-- access to new tables or functions unless a migration grants it.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', aud text, role text, created_at timestamptz, updated_at timestamptz);
create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users (id) on delete cascade, provider text, provider_id text, identity_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public revoke execute on functions from public;
revoke create on schema public from public;

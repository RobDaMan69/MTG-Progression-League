import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { SUPABASE_KEY, SUPABASE_URL } from './config';

/** Supabase client acting as the signed-in visitor (or signed out). */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies are read-only. proxy.ts refreshes them.
        }
      },
    },
  });
}

/** The signed-in user's id, name and profile picture, or null. */
export async function currentUser() {
  const db = await supabaseServer();
  const { data } = await db.auth.getUser();
  if (!data.user) return null;
  // '*' so this still works before the profile picture migration (0012) has run.
  const { data: profile } = await db.from('profiles').select('*').eq('id', data.user.id).maybeSingle();
  return {
    id: data.user.id,
    name: (profile?.display_name as string) ?? 'Player',
    email: data.user.email ?? null,
    avatar: (profile?.avatar_art as string | null | undefined) ?? null,
    avatarArtist: (profile?.avatar_artist as string | null | undefined) ?? null,
    avatarCard: (profile?.avatar_card as string | null | undefined) ?? null,
    /** Customize choices (migration 0016); checked by lib/prefs.ts before use. */
    prefs: (profile?.prefs as unknown) ?? {},
    /** False once the profile picture column exists and this player hasn't picked one yet. */
    hasProfile: !profile || !('avatar_art' in profile) || !!profile.avatar_art,
  };
}

import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { cache } from 'react';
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

/**
 * The signed-in user's id, or null. The session token is checked on this
 * server with the project's public signing key (no trip to Supabase's auth
 * server), once per request.
 */
export const myId = cache(async (): Promise<string | null> => {
  const db = await supabaseServer();
  const { data } = await db.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
});

/** The signed-in user's id, name and profile picture, or null. Once per request. */
export const currentUser = cache(async () => {
  const db = await supabaseServer();
  const { data } = await db.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  // '*' so this still works before the profile picture migration (0012) has run.
  const { data: profile } = await db.from('profiles').select('*').eq('id', claims.sub).maybeSingle();
  return {
    id: claims.sub as string,
    name: (profile?.display_name as string) ?? 'Player',
    email: (claims.email as string | undefined) ?? null,
    avatar: (profile?.avatar_art as string | null | undefined) ?? null,
    avatarArtist: (profile?.avatar_artist as string | null | undefined) ?? null,
    avatarCard: (profile?.avatar_card as string | null | undefined) ?? null,
    /** Customize choices (migration 0016); checked by lib/prefs.ts before use. */
    prefs: (profile?.prefs as unknown) ?? {},
    /** False once the profile picture column exists and this player hasn't picked one yet. */
    hasProfile: !profile || !('avatar_art' in profile) || !!profile.avatar_art,
  };
});

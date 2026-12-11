import 'server-only';
import { redirect } from 'next/navigation';
import { currentUser } from './supabase/server';

/**
 * Signed-in players must pick a name and a profile picture before anything
 * else. Sends them to /welcome (and back to `here` afterwards) if they haven't.
 */
export async function requireProfile(here: string) {
  const user = await currentUser();
  if (user && !user.hasProfile) redirect(`/welcome?next=${encodeURIComponent(here)}`);
  return user;
}

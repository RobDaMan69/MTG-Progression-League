'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { supabaseServer } from '@/lib/supabase/server';
import { DEFAULT_SETTINGS, normalizeSettings, settingsProblems } from '@/lib/settings';
import { parsePack } from '@/lib/backup';

type Result<T = {}> = ({ ok: true } & T) | { ok: false; error: string };

/** Turn database errors into something a person can act on. */
const friendly = (e: { message?: string } | null | undefined) => {
  const m = e?.message ?? 'Something went wrong.';
  if (/permission denied for (table|function)/i.test(m)) return `The database isn’t fully set up (${m}).`;
  if (/row-level security|permission denied/i.test(m))
    return 'You don’t have permission to do that, or the league has already started.';
  if (/does not exist/i.test(m)) return `The database isn’t set up yet (${m}).`;
  if (/check constraint|violates/i.test(m)) return 'Some of that information isn’t valid.';
  return m;
};
const denied = { message: 'permission denied' };
const uuid = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x);

export async function createLeague(name: string): Promise<Result> {
  const clean = String(name).trim().slice(0, 80) || 'My league';
  const s = await supabaseServer();
  const { data, error } = await s.from('leagues').insert({ name: clean, settings: DEFAULT_SETTINGS }).select('id').single();
  if (error) return { ok: false, error: 'Could not create the league: ' + friendly(error) };
  redirect(`/leagues/${data.id}/settings`);
}

export async function joinLeague(code: string): Promise<Result<{ id: string }>> {
  const s = await supabaseServer();
  const { data, error } = await s.rpc('join_league', { code: String(code).trim() });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath('/');
  return { ok: true, id: data as string };
}

export async function saveSettings(leagueId: string, name: string, raw: unknown): Promise<Result> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const s = await supabaseServer();
  const settings = normalizeSettings(raw);
  const { count } = await s
    .from('league_players')
    .select('*', { count: 'exact', head: true })
    .eq('league_id', leagueId);
  const problems = settingsProblems(settings, count ?? 0);
  if (problems.length) return { ok: false, error: problems.join(' ') };
  const clean = String(name).trim().slice(0, 80);
  if (!clean) return { ok: false, error: 'The league needs a name.' };
  const { data, error } = await s.from('leagues').update({ name: clean, settings }).eq('id', leagueId).select('id');
  if (error) return { ok: false, error: friendly(error) };
  if (!data?.length)
    return { ok: false, error: 'Only the league creator can change settings, and only before the league starts.' };
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return { ok: true };
}

export async function newInviteCode(leagueId: string): Promise<Result> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const s = await supabaseServer();
  const code = Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
  const { data, error } = await s.from('leagues').update({ invite_code: code }).eq('id', leagueId).select('id');
  if (error || !data?.length) return { ok: false, error: friendly(error ?? denied) };
  revalidatePath(`/leagues/${leagueId}`);
  return { ok: true };
}

export async function deleteLeague(leagueId: string): Promise<Result> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const s = await supabaseServer();
  const { data, error } = await s.from('leagues').delete().eq('id', leagueId).select('id');
  if (error || !data?.length) return { ok: false, error: friendly(error ?? denied) };
  revalidatePath('/');
  redirect('/');
}

/** The creator removes a player, or a player removes themselves (leaves). */
export async function removePlayer(leagueId: string, userId: string): Promise<Result> {
  if (!uuid(leagueId) || !uuid(userId)) return { ok: false, error: 'Unknown player.' };
  const s = await supabaseServer();
  const { data: me } = await s.auth.getUser();
  const { data, error } = await s
    .from('league_players')
    .delete()
    .eq('league_id', leagueId)
    .eq('user_id', userId)
    .select('user_id');
  if (error || !data?.length) return { ok: false, error: friendly(error ?? denied) };
  if (userId === me.user?.id) {
    revalidatePath('/');
    redirect('/');
  }
  revalidatePath(`/leagues/${leagueId}`);
  return { ok: true };
}

export async function savePackType(leagueId: string, id: string | null, pack: unknown): Promise<Result<{ id: string }>> {
  if (!uuid(leagueId) || (id !== null && !uuid(id))) return { ok: false, error: 'Unknown pack.' };
  let clean;
  try {
    clean = parsePack(pack);
  } catch (e: any) {
    return { ok: false, error: e.message };
  }
  clean.name = clean.name.trim().slice(0, 60) || 'Untitled pack';
  const s = await supabaseServer();
  const { data, error } = await s.rpc('save_pack_type', { p_league: leagueId, p_id: id, p_pack: clean });
  if (error) return { ok: false, error: friendly(error) };
  return { ok: true, id: data as string };
}

export async function deletePackType(leagueId: string, id: string): Promise<Result> {
  if (!uuid(leagueId) || !uuid(id)) return { ok: false, error: 'Unknown pack.' };
  const s = await supabaseServer();
  const { data, error } = await s.from('pack_types').delete().eq('id', id).eq('league_id', leagueId).select('id');
  if (error || !data?.length) return { ok: false, error: friendly(error ?? denied) };
  return { ok: true };
}

export async function renameMe(name: string): Promise<Result> {
  const clean = String(name).trim().slice(0, 40);
  if (!clean) return { ok: false, error: 'Your name can’t be empty.' };
  const s = await supabaseServer();
  const { data: me } = await s.auth.getUser();
  if (!me.user) return { ok: false, error: 'Sign in first.' };
  const { error } = await s.from('profiles').update({ display_name: clean }).eq('id', me.user.id);
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath('/', 'layout');
  return { ok: true };
}

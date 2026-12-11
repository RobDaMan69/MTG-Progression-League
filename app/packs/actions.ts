'use server';
import { revalidatePath } from 'next/cache';
import { supabaseServer } from '@/lib/supabase/server';
import { parsePack } from '@/lib/backup';
import { friendly, type Result } from '@/lib/errors';
import { fillCardArt, fillCardDetails } from '@/lib/cardCache';
import { after } from 'next/server';

const uuid = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x);

/** Create (id null) or replace one of your packs. */
export async function savePackType(id: string | null, pack: unknown): Promise<Result<{ id: string }>> {
  if (id !== null && !uuid(id)) return { ok: false, error: 'Unknown pack.' };
  let clean;
  try {
    clean = parsePack(pack);
  } catch (e: any) {
    return { ok: false, error: e.message };
  }
  clean.name = clean.name.trim().slice(0, 60) || 'Untitled pack';
  const s = await supabaseServer();
  const { data, error } = await s.rpc('save_pack_type', { p_id: id, p_pack: clean });
  if (error) return { ok: false, error: friendly(error) };
  const names = clean.cards.map((c) => c.name);
  await fillCardDetails(names);
  // Home screen art and credits: looked up after the save has answered.
  after(() => fillCardArt(names, s));
  revalidatePath('/packs');
  return { ok: true, id: data as string };
}

export async function deletePackType(id: string): Promise<Result> {
  if (!uuid(id)) return { ok: false, error: 'Unknown pack.' };
  const s = await supabaseServer();
  const { data, error } = await s.from('pack_types').delete().eq('id', id).select('id');
  if (error || !data?.length) return { ok: false, error: friendly(error ?? { message: 'permission denied' }) };
  revalidatePath('/packs');
  return { ok: true };
}

/** Make your Master Pack (every card from all your packs), or open the one you have. */
export async function createMasterPack(): Promise<Result<{ id: string }>> {
  const s = await supabaseServer();
  const { data, error } = await s.rpc('create_master_pack');
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath('/packs');
  return { ok: true, id: data as string };
}

'use server';
import { revalidatePath } from 'next/cache';
import { supabaseServer } from '@/lib/supabase/server';
import { parsePack } from '@/lib/backup';
import { friendly, type Result } from '@/lib/errors';
import { fillCardArt, fillCardDetails } from '@/lib/cardCache';
import { after } from 'next/server';
import { getMyPacksFull, getMyPacks, getRarityIndex } from '@/lib/leagueData';
import { RARITIES, type Rarity } from '@/lib/packs';
import type { Pack } from '@/lib/packs';
import type { RarityIndex } from '@/lib/rarityCheck';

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
  clean.name = clean.name.trim().slice(0, 60) || 'New pack';
  const s = await supabaseServer();
  const { data, error } = await s.rpc('save_pack_type', { p_id: id, p_pack: clean });
  if (error) return { ok: false, error: friendly(error) };
  const names = clean.cards.map((c) => c.name);
  // Card types (for sorting and filters) and the home screen's art and credits:
  // looked up after the save has answered, so saving never waits on Scryfall.
  after(async () => {
    await fillCardDetails(names, s);
    await fillCardArt(names, s);
  });
  revalidatePath('/packs');
  return { ok: true, id: data as string };
}

export async function deletePackType(id: string): Promise<Result> {
  if (!uuid(id)) return { ok: false, error: 'Unknown pack.' };
  const s = await supabaseServer();
  const { data, error } = await s.from('pack_types').delete().eq('id', id).select('id');
  if (error || !data?.length) return { ok: false, error: friendly(error ?? { message: 'permission denied' }) };
  // Its places in cases go with it (on delete cascade), so case pages refresh too.
  revalidatePath('/packs', 'layout');
  return { ok: true };
}

/** All your packs with their cards, for a backup file. */
export async function exportMyPacks(): Promise<Pack[]> {
  return getMyPacksFull();
}

const caseName = (name: unknown) => String(name ?? '').trim().slice(0, 40);

/** Make a case (a folder of packs). */
export async function createCase(name: string): Promise<Result<{ id: string }>> {
  const s = await supabaseServer();
  const { data, error } = await s
    .from('pack_cases')
    .insert({ name: caseName(name) || 'New case' })
    .select('id')
    .single();
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath('/packs', 'layout');
  return { ok: true, id: data.id as string };
}

export async function renameCase(id: string, name: string): Promise<Result> {
  const clean = caseName(name);
  if (!uuid(id)) return { ok: false, error: 'Unknown case.' };
  if (!clean) return { ok: false, error: 'A case needs a name.' };
  const s = await supabaseServer();
  const { data, error } = await s.from('pack_cases').update({ name: clean }).eq('id', id).select('id');
  if (error || !data?.length) return { ok: false, error: friendly(error ?? { message: 'permission denied' }) };
  revalidatePath('/packs', 'layout');
  return { ok: true };
}

/** Delete a case. Its packs stay. */
export async function deleteCase(id: string): Promise<Result> {
  if (!uuid(id)) return { ok: false, error: 'Unknown case.' };
  const s = await supabaseServer();
  const { data, error } = await s.from('pack_cases').delete().eq('id', id).select('id');
  if (error || !data?.length) return { ok: false, error: friendly(error ?? { message: 'permission denied' }) };
  revalidatePath('/packs', 'layout');
  return { ok: true };
}

/** Put packs in a case, or take them out. */
export async function setCasePacks(caseId: string, packIds: string[], on: boolean): Promise<Result> {
  const ids = [...new Set(packIds)].filter(uuid);
  if (!uuid(caseId)) return { ok: false, error: 'Unknown case.' };
  if (!ids.length) return { ok: true };
  const s = await supabaseServer();
  const { error } = on
    ? await s
        .from('pack_case_packs')
        .upsert(ids.map((pack_type_id) => ({ case_id: caseId, pack_type_id })), { ignoreDuplicates: true })
    : await s.from('pack_case_packs').delete().eq('case_id', caseId).in('pack_type_id', ids);
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath('/packs', 'layout');
  return { ok: true };
}

/** Every card's rarity in your packs and the default packs (the editor's rarity check). */
export async function rarityIndex(): Promise<RarityIndex> {
  return getRarityIndex();
}

/**
 * Give a card one rarity in every one of your packs (default packs you don't
 * own are left alone). `except` skips a pack, e.g. the one open in the editor,
 * which saves itself.
 */
export async function setRarityEverywhere(name: string, rarity: Rarity, except?: string): Promise<Result<{ changed: number }>> {
  if (typeof name !== 'string' || !name || !RARITIES.includes(rarity)) return { ok: false, error: 'Unknown card or rarity.' };
  const ids = (await getMyPacks()).map((p) => p.id!).filter((id) => id && id !== except);
  if (!ids.length) return { ok: true, changed: 0 };
  const s = await supabaseServer();
  const { data, error } = await s
    .from('pack_type_cards')
    .update({ rarity })
    .eq('card_name', name)
    .neq('rarity', rarity)
    .in('pack_type_id', ids)
    .select('pack_type_id');
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath('/packs', 'layout');
  return { ok: true, changed: data?.length ?? 0 };
}

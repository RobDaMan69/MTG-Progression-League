import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './supabase/config';
import { itemMessage, type BotItem, type Message } from './discordMessages';

/**
 * The Discord bot's side of the site. Needs, in Vercel's environment:
 *   DISCORD_BOT_TOKEN   the bot's token (Developer Portal, Bot, Reset Token)
 *   DISCORD_APP_ID      Application ID (General Information)
 *   DISCORD_PUBLIC_KEY  Public Key (General Information), to check button clicks
 *   BOT_SECRET          the same text as site_config.bot_secret in the database
 * Without them the bot quietly does nothing.
 */
const API = 'https://discord.com/api/v10';
const SETUP_VERSION = 1;

export const botReady = () => !!(process.env.DISCORD_BOT_TOKEN && process.env.BOT_SECRET);
export const botSecret = () => process.env.BOT_SECRET ?? '';

/** The database as nobody in particular: the bot_* functions check the secret themselves. */
export const botDb = () => createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

async function discord(path: string, init: { method: string; body?: unknown }): Promise<any> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(API + path, {
      method: init.method,
      headers: {
        Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`,
        'Content-Type': 'application/json',
        'User-Agent': 'DiscordBot (https://mtg-progression-league.vercel.app, 1.0)',
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    if (r.status === 429) {
      const wait = Number((await r.json().catch(() => ({})))?.retry_after ?? 1);
      await new Promise((res) => setTimeout(res, Math.min(wait, 5) * 1000));
      continue;
    }
    if (!r.ok) throw new Error(`Discord ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r.status === 204 ? null : r.json();
  }
  throw new Error('Discord is busy.');
}

/** A direct message. Discord only allows it when the bot shares a server with the player. */
async function dm(user: string, msg: Message) {
  const ch = await discord('/users/@me/channels', { method: 'POST', body: { recipient_id: user } });
  await discord(`/channels/${ch.id}/messages`, { method: 'POST', body: { ...msg, allowed_mentions: { parse: [] } } });
}

/** One-time setup: the /report command and the league's logo as the bot's picture. */
async function setup(site: string) {
  const app = process.env.DISCORD_APP_ID;
  if (app) {
    await discord(`/applications/${app}/commands`, {
      method: 'PUT',
      body: [
        {
          name: 'report',
          description: 'Report or confirm your league matches',
          type: 1,
          integration_types: [0, 1],
          contexts: [0, 1, 2],
        },
      ],
    });
  }
  const img = await fetch(`${site}/bot-avatar.png`);
  if (img.ok) {
    const b64 = Buffer.from(await img.arrayBuffer()).toString('base64');
    await discord('/users/@me', { method: 'PATCH', body: { avatar: `data:image/png;base64,${b64}` } });
  }
}

/** Sends every waiting message. Safe to call often: each message goes once. */
export async function deliver(): Promise<{ sent: number; failed: number; setup?: string }> {
  if (!botReady()) return { sent: 0, failed: 0 };
  const db = botDb();
  const { data, error } = await db.rpc('bot_take', { p_secret: botSecret() });
  if (error || !data) return { sent: 0, failed: 0 };
  const site: string = (data as any).site || 'https://mtg-progression-league.vercel.app';
  let setupNote: string | undefined;
  if (((data as any).setup ?? 0) < SETUP_VERSION) {
    try {
      await setup(site);
      await db.rpc('bot_set_setup', { p_secret: botSecret(), p_version: SETUP_VERSION });
      setupNote = 'done';
    } catch (e: any) {
      setupNote = e.message;
    }
  }
  let sent = 0;
  let failed = 0;
  for (const it of ((data as any).items ?? []) as BotItem[]) {
    const msg = itemMessage(it, site);
    if (!msg) continue;
    try {
      await dm(it.discord, msg);
      sent++;
    } catch {
      failed++; // Not in a server with the bot, or DMs closed: skip them.
    }
  }
  return { sent, failed, ...(setupNote ? { setup: setupNote } : {}) };
}

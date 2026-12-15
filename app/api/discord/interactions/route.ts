import { discordSigned } from '@/lib/discordVerify';
import { after } from 'next/server';
import { botDb, botSecret, deliver } from '@/lib/discord';
import { matchList, parseButton, type BotMatch } from '@/lib/discordMessages';

export const dynamic = 'force-dynamic';

const EPHEMERAL = 64;
const reply = (content: string, extra: object = {}) =>
  Response.json({ type: 4, data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] }, ...extra } });

/** /report and the report and confirm buttons, from a DM or a server. */
export async function POST(req: Request) {
  const body = await req.text();
  if (!discordSigned(process.env.DISCORD_PUBLIC_KEY, body, req.headers.get('x-signature-ed25519'), req.headers.get('x-signature-timestamp')))
    return new Response('Bad signature', { status: 401 });
  const i = JSON.parse(body);
  if (i.type === 1) return Response.json({ type: 1 }); // Discord's check that we're here.

  const who: string | undefined = i.user?.id ?? i.member?.user?.id;
  if (!who) return reply('Who are you?');
  const db = botDb();
  const site = 'https://mtg-progression-league.vercel.app';
  const show = (matches: BotMatch[], intro: string) =>
    matches.length ? matchList(matches, site, intro) : { content: `${intro}\nNo matches to report right now.`, components: [] };

  if (i.type === 2 && i.data?.name === 'report') {
    const { data, error } = await db.rpc('bot_matches', { p_secret: botSecret(), p_discord: who });
    if (error) return reply(error.message);
    return Response.json({ type: 4, data: { ...show((data as any).matches ?? [], '**Your matches this round:**'), flags: EPHEMERAL } });
  }

  if (i.type === 3) {
    const b = parseButton(String(i.data?.custom_id ?? ''));
    if (!b) return reply('That button is out of date.');
    const { data, error } =
      b.kind === 'confirm'
        ? await db.rpc('bot_confirm', { p_secret: botSecret(), p_discord: who, p_match: b.match })
        : await db.rpc('bot_report', {
            p_secret: botSecret(),
            p_discord: who,
            p_match: b.match,
            p_outcome: b.outcome,
            p_my_games: b.mine,
            p_their_games: b.theirs,
          });
    if (error) return reply(error.message);
    // Tell the opponent straight away.
    after(() => deliver().catch(() => {}));
    const done = b.kind === 'confirm' ? '✓ Confirmed.' : '✓ Reported. Your opponent is asked to confirm.';
    // Update the message the button was on, so its buttons match what's left.
    return Response.json({ type: 7, data: show((data as BotMatch[]) ?? [], done) });
  }
  return reply('Try /report.');
}

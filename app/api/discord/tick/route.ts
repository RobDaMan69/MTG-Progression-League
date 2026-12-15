import { timingSafeEqual } from 'node:crypto';
import { botSecret, deliver } from '@/lib/discord';

export const dynamic = 'force-dynamic';

const same = (a: string, b: string) => a.length === b.length && a.length >= 20 && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** The database calls this every 10 minutes (pg_cron) to send waiting Discord messages. */
async function handle(req: Request) {
  const given = req.headers.get('x-bot-secret') ?? '';
  if (!same(given, botSecret())) return new Response('Not allowed', { status: 401 });
  return Response.json(await deliver());
}

export const GET = handle;
export const POST = handle;

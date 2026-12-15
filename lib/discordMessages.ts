/**
 * What the Discord bot says. Pure functions: a queued item (from bot_take) or a
 * player's open matches in, a Discord message (text + buttons) out.
 */

export type BotMatch = {
  id: string;
  league: string;
  leagueId: string;
  round: number;
  bo3: boolean;
  opponent: string | null;
  reportedByMe: boolean;
  reportedByThem: boolean;
  confirmed: boolean;
  result: 'win' | 'loss' | 'draw' | null;
  mine: number | null;
  theirs: number | null;
};

export type BotItem = {
  id: number;
  kind: 'round_start' | 'pairings' | 'reminder' | 'confirm';
  discord: string;
  name: string;
  leagueId: string;
  league: string;
  round: number;
  packs: number;
  bonus: number;
  crafts: number;
  matches: BotMatch[] | null;
  matchId: string | null;
};

type Button =
  | { type: 2; style: 1 | 2 | 3 | 4; label: string; custom_id: string }
  | { type: 2; style: 5; label: string; url: string };
export type Message = { content: string; components: { type: 1; components: Button[] }[] };

const s = (n: number) => (n === 1 ? '' : 's');
const link = (label: string, url: string): Button => ({ type: 2, style: 5, label, url });
const said = (r: BotMatch['result']) => (r === 'win' ? 'won' : r === 'loss' ? 'lost' : 'drew');
const score = (m: BotMatch) => (m.bo3 && m.mine !== null && m.theirs !== null ? ` ${m.mine}-${m.theirs}` : '');

/** The buttons that report one match. Best of three asks for the game score too. */
export function reportButtons(m: BotMatch): Button[] {
  const b = (label: string, style: 1 | 2 | 3 | 4, outcome: string, mine?: number, theirs?: number): Button => ({
    type: 2,
    style,
    label,
    custom_id: ['r', m.id, outcome, mine ?? '', theirs ?? ''].join(':'),
  });
  return m.bo3
    ? [b('Won 2-0', 3, 'win', 2, 0), b('Won 2-1', 3, 'win', 2, 1), b('Lost 1-2', 4, 'loss', 1, 2), b('Lost 0-2', 4, 'loss', 0, 2), b('Draw 1-1', 2, 'draw', 1, 1)]
    : [b('Won', 3, 'win'), b('Lost', 4, 'loss'), b('Draw', 2, 'draw')];
}

/** One line per match, and buttons for those that still need something from you. */
export function matchList(matches: BotMatch[], site: string, intro: string): Message {
  const lines: string[] = [intro];
  const rows: Message['components'] = [];
  for (const m of matches) {
    const vs = `vs **${m.opponent ?? 'someone'}**`;
    if (m.confirmed) lines.push(`• ${vs}: ${said(m.result)}${score(m)} ✓`);
    else if (m.reportedByMe) lines.push(`• ${vs}: you said you ${said(m.result)}${score(m)}, waiting for them to confirm`);
    else if (m.reportedByThem) {
      lines.push(`• ${vs}: they say you ${said(m.result)}${score(m)}. Confirm it, or report your side`);
      if (rows.length < 4)
        rows.push({ type: 1, components: [{ type: 2, style: 3, label: `Confirm vs ${m.opponent ?? ''}`.slice(0, 80), custom_id: `c:${m.id}` }] });
    } else {
      lines.push(`• ${vs}`);
      if (rows.length < 4) rows.push({ type: 1, components: reportButtons(m).map((x) => ({ ...x, label: x.label })) });
    }
  }
  // Discord allows 5 rows: 4 matches here, the rest on the site.
  const open = matches.filter((m) => !m.confirmed && !m.reportedByMe).length;
  if (open > 4) lines.push(`Report the other ${open - 4} on the site.`);
  if (rows.length) lines.push('', 'Buttons go in the same order as the matches above.');
  const leagueId = matches[0]?.leagueId;
  rows.push({ type: 1, components: [link('Open matches', leagueId ? `${site}/leagues/${leagueId}/matches` : site)] });
  return { content: lines.join('\n').slice(0, 1990), components: rows };
}

/** The message for one queued item. */
export function itemMessage(it: BotItem, site: string): Message | null {
  const league = `${site}/leagues/${it.leagueId}`;
  const where = `**${it.league}**`;
  switch (it.kind) {
    case 'round_start': {
      const extras = [
        it.bonus > 0 ? `+${it.bonus} extra pack${s(it.bonus)}` : '',
        it.crafts > 0 ? `${it.crafts} craft${s(it.crafts)} to use` : '',
      ].filter(Boolean);
      return {
        content:
          `🔔 **Round ${it.round}** of ${where} has started.\n` +
          `You have **${it.packs} pack${s(it.packs)}** to open${extras.length ? ` (${extras.join(', ')})` : ''}. ` +
          `Then build and lock your deck.`,
        components: [{ type: 1, components: [link('Open packs', `${league}/open`)] }],
      };
    }
    case 'reminder':
      return {
        content: `⏰ Round ${it.round} of ${where} started a day ago and your deck isn't locked yet. Build and lock it so the matches can start.`,
        components: [{ type: 1, components: [link('Build deck', `${league}/deck`)] }],
      };
    case 'pairings': {
      const mine = it.matches ?? [];
      if (!mine.length) return null;
      return matchList(mine, site, `⚔️ **Round ${it.round} pairings** in ${where}${mine[0].bo3 ? ' (best of three)' : ''}:`);
    }
    case 'confirm': {
      const m = (it.matches ?? []).find((x) => x.id === it.matchId);
      if (!m || m.confirmed || !m.reportedByThem) return null;
      return {
        content: `📝 **${m.opponent}** reported your match in ${where}: you **${said(m.result)}**${score(m)}. Confirm it, or report your side on the site.`,
        components: [
          {
            type: 1,
            components: [
              { type: 2, style: 3, label: 'Confirm', custom_id: `c:${m.id}` },
              link('Open matches', `${league}/matches`),
            ],
          },
        ],
      };
    }
  }
  return null;
}

/** Reads a button's id: report ("r:match:outcome:mine:theirs") or confirm ("c:match"). */
export function parseButton(id: string):
  | { kind: 'report'; match: string; outcome: 'win' | 'loss' | 'draw'; mine: number | null; theirs: number | null }
  | { kind: 'confirm'; match: string }
  | null {
  const [k, match, outcome, mine, theirs] = id.split(':');
  if (!/^[0-9a-f-]{36}$/i.test(match ?? '')) return null;
  if (k === 'c') return { kind: 'confirm', match };
  if (k !== 'r' || !['win', 'loss', 'draw'].includes(outcome)) return null;
  const n = (x: string | undefined) => (x === undefined || x === '' ? null : Number(x));
  return { kind: 'report', match, outcome: outcome as 'win' | 'loss' | 'draw', mine: n(mine), theirs: n(theirs) };
}

import Link from 'next/link';
import { getBasics, getDeck, getLeague, getRoundProgress } from '@/lib/leagueData';
import { getCollection } from '@/lib/collection';
import { myId, supabaseServer } from '@/lib/supabase/server';
import { deckSize } from '@/lib/deck';
import DeckBuilder, { DeckListView } from '@/components/DeckBuilder';
import CopyDeck from '@/components/CopyDeck';
import PlayerSwitch from '@/components/PlayerSwitch';
import DeckVisual from '@/components/DeckVisual';
import RewardStrip from '@/components/RewardStrip';

export default async function DeckPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ player?: string }>;
}) {
  const { id } = await params;
  const { player } = await searchParams;
  // Everything at once, alongside the league. The latest deck is the current
  // round's or an earlier one (no deck is ever ahead of the league's round).
  // If `player` turns out not to be in the league, yours is asked for again.
  const wanted = (/^[0-9a-f-]{36}$/i.test(player ?? '') ? player : await myId()) ?? '';
  const LATEST = 1_000_000;
  const [league, guessCollection, guessDeck, basics, progressEvery] = await Promise.all([
    getLeague(id).then((l) => l!),
    getCollection(id, wanted),
    getDeck(id, wanted, LATEST),
    getBasics(),
    getRoundProgress(id),
  ]);
  if (league.inSetup || !league.round) return <section>Decks are built once the league has started.</section>;

  const viewing = league.players.find((p) => p.id === player) ?? league.players.find((p) => p.id === league.me)!;
  const isMe = viewing.id === league.me;
  const round = league.round.number;
  const building = league.round.state === 'opening' || league.round.state === 'building';
  const [{ cards }, deck] =
    viewing.id === wanted
      ? [guessCollection, guessDeck]
      : await Promise.all([getCollection(id, viewing.id), getDeck(id, viewing.id, round)]);
  const progressAll = building ? progressEvery : null;
  const info = Object.fromEntries([...basics, ...cards].map((c: any) => [c.name, c]));

  const switcher = <PlayerSwitch players={league.players} me={league.me} viewing={viewing.id} base={`/leagues/${id}/deck`} />;

  const waitingFor = league.players.filter((p) => !progressAll?.get(p.id)?.locked).map((p) => p.name);

  if (isMe && building && !(deck?.round === round && deck.locked)) {
    const progress = league.round.state === 'opening' ? progressAll?.get(league.me) : null;
    const unopened = progress ? progress.allowed - progress.opened : 0;
    const { data: craftRows } = await (await supabaseServer())
      .from('crafts')
      .select('card_name')
      .eq('league_id', id)
      .eq('user_id', league.me)
      .eq('round', round);
    const craftsLeft = ((craftRows ?? []) as { card_name: string | null }[]).filter((c) => !c.card_name).length;
    return (
      <>
        {switcher}
        {craftsLeft > 0 && (
          <RewardStrip
            kind="craft"
            title={`${craftsLeft} craft${craftsLeft === 1 ? '' : 's'} to use`}
            text={unopened > 0 ? 'Open your packs, then pick any rare from them. Use it before you lock your deck.' : 'Pick any rare from the packs you opened this round. Use it before you lock your deck.'}
            href={`/leagues/${id}/open#craft`}
            action={unopened > 0 ? 'Open packs' : 'Craft now'}
          />
        )}
        {unopened > 0 && (
          <div className="banner">
            {unopened} unopened pack{unopened === 1 ? '' : 's'} this round. <Link href={`/leagues/${id}/open`}>Open them</Link>
          </div>
        )}
        <DeckBuilder
          leagueId={id}
          round={round}
          collection={cards}
          basics={basics as any}
          initial={deck?.cards ?? {}}
          startedFrom={deck && deck.round !== round ? deck.round : null}
          submitted={!!deck && deck.round === round}
          rules={{ minDeckSize: league.settings.minDeckSize, freeBasics: league.settings.freeBasics }}
          unopened={unopened}
          craftsLeft={craftsLeft}
        />
      </>
    );
  }

  // Locked, or someone else's deck: the cards in the middle, the text list on the right.
  if (!deck)
    return (
      <>
        {switcher}
        <section>
          <p>
            {isMe
              ? 'You didn’t submit a deck this round.'
              : `${viewing.name}’s deck isn’t visible yet. Other players’ decks from a round show up once that round ends.`}
          </p>
        </section>
      </>
    );
  return (
    <>
      {switcher}
      {isMe && building && deck.locked && (
        <div className="banner">
          <span className="tagchip ok">Locked</span>
          {waitingFor.length ? `Waiting for ${waitingFor.join(', ')}.` : 'Everyone has locked. Matches are starting.'}
        </div>
      )}
      <div className="builder deckview">
        <section>
          <h2>
            {isMe ? 'Your deck' : `${viewing.name}’s deck`}
            <span className="side">
              Round {deck.round}
              {deck.locked ? ' · locked' : ''}
            </span>
          </h2>
          <DeckVisual deck={deck.cards} info={info} />
        </section>
        <aside>
          <section className="deckpanel">
            <div className="dcount">
              <b>{deckSize(deck.cards)}</b> cards
            </div>
            <div className="dactions">
              <CopyDeck deck={deck.cards} />
            </div>
            <DeckListView deck={deck.cards} info={info} />
          </section>
        </aside>
      </div>
    </>
  );
}

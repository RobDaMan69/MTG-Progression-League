import Link from 'next/link';
import { getBasics, getDeck, getLeague, getRoundProgress } from '@/lib/leagueData';
import { getCollection } from '@/lib/collection';
import { deckSize } from '@/lib/deck';
import DeckBuilder, { DeckListView } from '@/components/DeckBuilder';
import CopyDeck from '@/components/CopyDeck';
import DeckVisual from '@/components/DeckVisual';

export default async function DeckPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ player?: string }>;
}) {
  const { id } = await params;
  const { player } = await searchParams;
  const league = (await getLeague(id))!;
  if (league.inSetup || !league.round) return <section>Decks are built once the league has started.</section>;

  const viewing = league.players.find((p) => p.id === player) ?? league.players.find((p) => p.id === league.me)!;
  const isMe = viewing.id === league.me;
  const round = league.round.number;
  const [{ cards }, deck, basics] = await Promise.all([
    getCollection(id, viewing.id),
    getDeck(id, viewing.id, round),
    getBasics(),
  ]);
  const info = Object.fromEntries([...basics, ...cards].map((c: any) => [c.name, c]));

  const switcher = (
    <section>
      Viewing:{' '}
      {league.players.map((p, i) => (
        <span key={p.id}>
          {i ? ' · ' : ''}
          {p.id === viewing.id ? (
            <strong>{p.id === league.me ? 'Your deck' : p.name}</strong>
          ) : (
            <Link href={`/leagues/${id}/deck${p.id === league.me ? '' : `?player=${p.id}`}`}>
              {p.id === league.me ? 'Your deck' : p.name}
            </Link>
          )}
        </span>
      ))}
    </section>
  );

  const building = league.round.state === 'opening' || league.round.state === 'building';
  const progressAll = building ? await getRoundProgress(id) : null;
  const waitingFor = league.players.filter((p) => !progressAll?.get(p.id)?.locked).map((p) => p.name);

  if (isMe && building && !(deck?.round === round && deck.locked)) {
    const progress = league.round.state === 'opening' ? progressAll?.get(league.me) : null;
    const unopened = progress ? progress.allowed - progress.opened : 0;
    return (
      <>
        {switcher}
        {unopened > 0 && (
          <section>
            You still have {unopened} unopened pack{unopened === 1 ? '' : 's'} this round.{' '}
            <Link href={`/leagues/${id}/open`}>Open them</Link> to build with those cards too.
          </section>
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
        <section>
          {waitingFor.length
            ? `Waiting for ${waitingFor.join(', ')} to lock ${waitingFor.length === 1 ? 'their deck' : 'their decks'}. Matches start once everyone has.`
            : 'Everyone has locked. Matches are starting.'}
        </section>
      )}
      <div className="builder deckview">
        <section>
          <h2 style={{ marginTop: 0 }}>
            {isMe ? 'Your' : `${viewing.name}’s`} round {deck.round} deck
            {deck.locked ? <span className="muted"> · locked</span> : ''}
          </h2>
          <DeckVisual deck={deck.cards} info={info} />
        </section>
        <aside>
          <section>
            <h2 style={{ marginTop: 0 }}>{deckSize(deck.cards)} cards</h2>
            <p>
              <CopyDeck deck={deck.cards} />
            </p>
            <DeckListView deck={deck.cards} info={info} />
          </section>
        </aside>
      </div>
    </>
  );
}

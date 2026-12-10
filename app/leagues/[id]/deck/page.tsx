import Link from 'next/link';
import { getBasics, getDeck, getLeague, getRoundProgress } from '@/lib/leagueData';
import { getCollection } from '@/lib/collection';
import { deckSize } from '@/lib/deck';
import DeckBuilder, { DeckListView } from '@/components/DeckBuilder';
import CopyDeck from '@/components/CopyDeck';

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

  if (isMe && (league.round.state === 'opening' || league.round.state === 'building')) {
    const progress = league.round.state === 'opening' ? (await getRoundProgress(id)).get(league.me) : null;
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
        />
      </>
    );
  }

  // Locked, or someone else's deck.
  return (
    <>
      {switcher}
      <section>
        {!deck ? (
          <p>
            {isMe
              ? 'You didn’t submit a deck this round.'
              : `${viewing.name}’s deck isn’t visible yet. Decks show up according to the league’s privacy setting.`}
          </p>
        ) : (
          <>
            <h2 style={{ marginTop: 0 }}>
              {isMe ? 'Your' : `${viewing.name}’s`} round {deck.round} deck ({deckSize(deck.cards)} cards)
              {league.round.state !== 'building' && league.round.state !== 'opening' && deck.round === round ? ' · locked' : ''}
            </h2>
            <p>
              <CopyDeck deck={deck.cards} />
            </p>
            <DeckListView deck={deck.cards} info={info} />
            <div className="grid" style={{ marginTop: 12 }}>
              {Object.entries(deck.cards).flatMap(([n, q]) =>
                Array.from({ length: Math.min(q, 4) }, (_, i) => (
                  <img key={n + i} src={info[n]?.img} alt={n} loading="lazy" />
                )),
              )}
            </div>
          </>
        )}
      </section>
    </>
  );
}

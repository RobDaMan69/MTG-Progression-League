import { getLeague, getPackTypes } from '@/lib/leagueData';
import PackWorkshop from '@/components/PackWorkshop';
import PackWrapper from '@/components/PackWrapper';
import { RARITIES } from '@/lib/packs';

export default async function PacksPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = (await getLeague(id))!;
  const packs = await getPackTypes(id);

  if (league.isCreator && league.inSetup) return <PackWorkshop leagueId={id} initialPacks={packs} />;

  const off = new Set(league.settings.disabledPackTypes);
  return (
    <>
      {league.isCreator && <p className="muted">The league has started, so pack designs are locked.</p>}
      {packs.length === 0 && <section>The league creator hasn’t designed any packs yet.</section>}
      {packs.map((p) => (
        <section key={p.id}>
          <div className="grid">
            <PackWrapper pack={p} />
          </div>
          <p style={{ textAlign: 'center' }}>
            {p.size} cards per pack, drawn from {p.cards.length} cards
            {off.has(p.id!) && ' · not available in this league'}
          </p>
          <details>
            <summary>See the cards</summary>
            {RARITIES.map((r) => {
              const cards = p.cards.filter((c) => c.rarity === r);
              return cards.length ? (
                <div key={r}>
                  <h3 className={r}>
                    {r[0].toUpperCase() + r.slice(1)} ({cards.length})
                  </h3>
                  <div className="grid">
                    {cards.map((c) => (
                      <img key={c.name} src={c.img} alt={c.name} loading="lazy" />
                    ))}
                  </div>
                </div>
              ) : null;
            })}
          </details>
        </section>
      ))}
    </>
  );
}

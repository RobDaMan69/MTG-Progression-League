import { cookies } from 'next/headers';
import PackWorkshop from '@/components/PackWorkshop';
import { WORKSHOP_COUNT_COOKIE } from '@/lib/packs';
import ScreenHead from '@/components/ScreenHead';

export const metadata = { title: 'Pack workshop · Progression League' };

export default async function WorkshopPage() {
  const count = Number((await cookies()).get(WORKSHOP_COUNT_COOKIE)?.value) || 1;
  return (
    <>
      <ScreenHead kicker="Try it out" title="Pack workshop" />
      <p className="lede">
        A sandbox for trying out pack designs. Packs here stay in this browser only. To design packs for a league, open the
        league and choose <strong>Packs</strong>.
      </p>
      <PackWorkshop count={Math.min(count, 12)} />
    </>
  );
}

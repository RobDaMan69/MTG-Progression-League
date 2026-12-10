import PackWorkshop from '@/components/PackWorkshop';

export const metadata = { title: 'Pack workshop · Progression League' };

export default function WorkshopPage() {
  return (
    <>
      <h1>Pack workshop</h1>
      <p className="muted">
        A sandbox: packs here are saved only in this browser. To design packs for a league, open the league and choose “Packs”.
      </p>
      <PackWorkshop />
    </>
  );
}

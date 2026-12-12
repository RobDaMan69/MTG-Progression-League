import { SkPage, SkColl, SkSwitch } from '@/components/Skeleton';

/** Collection: whose cards, then the toolbar and the cards. */
export default function Loading() {
  return (
    <SkPage>
      <SkSwitch />
      <SkColl n={12} />
    </SkPage>
  );
}

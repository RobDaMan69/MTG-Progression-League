import Skeleton from '@/components/Skeleton';

/** Switching league tabs: the title and tabs stay, the tab's content shows this until it's ready. */
export default function Loading() {
  return <Skeleton title={false} />;
}

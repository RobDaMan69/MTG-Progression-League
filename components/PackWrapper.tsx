import type { Ref } from 'react';
import type { Pack } from '@/lib/packs';

/** The glossy booster wrapper, in two halves so the top can rip off. */
export default function PackWrapper({
  pack,
  topRef,
  bottomRef,
  boxRef,
}: {
  pack: Pick<Pack, 'name' | 'cover'>;
  topRef?: Ref<HTMLDivElement>;
  bottomRef?: Ref<HTMLDivElement>;
  boxRef?: Ref<HTMLDivElement>;
}) {
  const half = (side: 'top' | 'bottom', ref?: Ref<HTMLDivElement>) => (
    <div
      ref={ref}
      className={'half ' + side}
      style={pack.cover ? { backgroundImage: `url("${pack.cover.art}")` } : undefined}
    >
      <span>
        {pack.name}
        {pack.cover && <small>Art by {pack.cover.artist}, © Wizards of the Coast</small>}
      </span>
    </div>
  );
  return (
    <div className="booster" ref={boxRef}>
      {half('bottom', bottomRef)}
      {half('top', topRef)}
    </div>
  );
}

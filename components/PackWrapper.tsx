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
    >
      {/* An <img>, not a CSS background, so off-screen packs (the Packs page has dozens) load only when scrolled to. */}
      {pack.cover && <img className="half-art" src={pack.cover.art} alt="" loading="lazy" decoding="async" draggable={false} />}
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

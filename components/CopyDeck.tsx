'use client';
import { useState } from 'react';
import { deckText, type DeckList } from '@/lib/deck';

export default function CopyDeck({ deck }: { deck: DeckList }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={async () => {
        await navigator.clipboard.writeText(deckText(deck));
        setDone(true);
      }}
    >
      {done ? 'Copied' : 'Copy deck list'}
    </button>
  );
}

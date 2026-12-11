'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveProfile } from '@/app/leagues/actions';
import CardSearch from './CardSearch';
import Avatar from './Avatar';

type Art = { art: string; artist: string; card: string };

/** Pick your name and a profile picture: any Magic card's art, found by search. */
export default function ProfileForm({
  name: initialName,
  art: initialArt,
  next,
  first,
}: {
  name: string;
  art: Art | null;
  next: string;
  /** First time: the picture is required. */
  first: boolean;
}) {
  const [name, setName] = useState(initialName);
  const [art, setArt] = useState<Art | null>(initialArt);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  useEffect(() => router.prefetch(next), [router, next]);

  return (
    <>
      <section>
        <div className="avatarpick">
          <Avatar art={art?.art} name={name || '?'} size={96} />
          <div>
            <p style={{ margin: 0 }}>
              <label>
                Your name, as other players see it{' '}
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
              </label>
            </p>
            {art ? (
              <p className="muted" style={{ margin: '6px 0 0' }}>
                {art.card}, art by {art.artist}
              </p>
            ) : (
              <p className="muted" style={{ margin: '6px 0 0' }}>
                Search for a card below and choose its art as your picture.
              </p>
            )}
          </div>
        </div>
        <button
          disabled={busy || !art || !name.trim()}
          onClick={async () => {
            if (!art) return;
            setBusy(true);
            const r = await saveProfile(name, art);
            if (r.ok) {
              router.push(next);
              router.refresh();
            } else {
              setMsg(r.error);
              setBusy(false);
            }
          }}
        >
          {first ? 'Continue' : 'Save'}
        </button>{' '}
        <span className="error" role="status">
          {msg}
        </span>
      </section>
      <section>
        <CardSearch
          label="Profile picture: search a card"
          small
          onCover={(c) => setArt({ art: c.art, artist: c.artist, card: c.name })}
        />
      </section>
    </>
  );
}

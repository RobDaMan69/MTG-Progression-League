'use client';
import Link from 'next/link';

/** Shown when a page fails to load, instead of the browser's blank error. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section>
      <h1>Something went wrong</h1>
      <p>This page couldn’t load. It may be a hiccup with the connection or the database.</p>
      <p>
        <button onClick={reset}>Try again</button> or <Link href="/">go home</Link>.
      </p>
      {error.digest && <p className="muted">Error code: {error.digest}</p>}
    </section>
  );
}

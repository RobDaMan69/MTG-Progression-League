import Link from 'next/link';

export default function NotFound() {
  return (
    <section>
      <h1>Not found</h1>
      <p>
        That page doesn’t exist, or it’s a league you’re not in. If a friend invited you, open their invite link first.{' '}
        <Link href="/">Go home</Link>.
      </p>
    </section>
  );
}

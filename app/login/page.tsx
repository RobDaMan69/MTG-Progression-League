import LoginForm from '@/components/LoginForm';
import { safeNext } from '@/lib/safeNext';

export const metadata = { title: 'Sign in · Progression League' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  return (
    <>
      <h1>{next.startsWith('/join/') ? 'Sign in to join the league' : 'Sign in'}</h1>
      <section>
        <LoginForm next={next} error={sp.error} />
        <p className="muted">New here? Signing in for the first time makes your account.</p>
      </section>
    </>
  );
}

import LoginForm from '@/components/LoginForm';
import { safeNext } from '@/lib/safeNext';

export const metadata = { title: 'Sign up · Progression League' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  return (
    <div className="authpage">
      <h1>{next.startsWith('/join/') ? 'Sign up to join the league' : 'Sign up'}</h1>
      <p className="authsub">New or returning, it&rsquo;s the same: signing in the first time makes your account.</p>
      <section>
        <LoginForm next={next} error={sp.error} />
      </section>
    </div>
  );
}

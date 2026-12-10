import LoginForm from '@/components/LoginForm';
import { safeNext } from '@/lib/safeNext';

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <>
      <h1>Sign in</h1>
      <section>
        <LoginForm next={safeNext(sp.next)} error={sp.error} />
      </section>
    </>
  );
}

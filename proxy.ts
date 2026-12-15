import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/supabase/config';

/** Keeps the login session fresh, and sends signed-out visitors to /login (invite links show a preview first). */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const db = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  const { data } = await db.auth.getClaims();
  const path = request.nextUrl.pathname;
  if (!data?.claims && (path.startsWith('/leagues') || path.startsWith('/packs'))) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '?next=' + encodeURIComponent(path + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // Everything except static files, images and the card search API.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/scryfall|api/discord|.*\\.(?:png|jpg|svg|ico)$).*)'],
};

import { createServerClient } from "@supabase/ssr";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "@/lib/supabase/env";
import { NextResponse, type NextRequest } from "next/server";
import { REMEMBER_COOKIE, sessionCookieOptions } from "@/lib/supabase/cookies";

// Site privé : sans connexion, on ne voit que la page de connexion et ce qui sert à se connecter.
const PUBLIC = ["/", "/connexion", "/activation", "/mot-de-passe-oublie", "/auth", "/manifest.webmanifest", "/sw.js"];

// Rafraîchit la session Supabase à chaque requête et renvoie vers la connexion si besoin.
// La vérification des droits se fait ensuite dans chaque page ET dans la base (RLS).
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const remember = request.cookies.get(REMEMBER_COOKIE)?.value !== "0";
  const supabase = createServerClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, sessionCookieOptions(options, remember)),
          );
        },
      },
    },
  );
  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC.some((p) => path === p || (p !== "/" && path.startsWith(p + "/")));
  if (!data?.claims && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|logo.svg|icon.svg|.*\\.(?:png|jpg|svg|webp)$).*)",
    "/site/:path*", // captures d'écran du produit : réservées aux personnes connectées
  ],
};

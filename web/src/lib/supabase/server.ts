import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createSbClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { REMEMBER_COOKIE, sessionCookieOptions } from "./cookies";

/** Client lié à l'utilisateur connecté : toutes les requêtes passent par les règles RLS. */
export async function createClient() {
  const store = await cookies();
  const remember = store.get(REMEMBER_COOKIE)?.value !== "0";
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) =>
              store.set(name, value, sessionCookieOptions(options, remember)),
            );
          } catch {
            // Appelé depuis un composant serveur : le proxy rafraîchit la session.
          }
        },
      },
    },
  );
}

/**
 * Client « service » : contourne RLS. À n'utiliser que côté serveur, APRÈS avoir
 * vérifié les droits de l'appelant (création de comptes, recherche d'identifiant).
 */
export function createServiceClient() {
  return createSbClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

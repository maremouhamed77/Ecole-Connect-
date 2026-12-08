import type { CookieOptions } from "@supabase/ssr";

// « Rester connecté » décoché : les cookies de session expirent à la fermeture du navigateur.
export function sessionCookieOptions(options: CookieOptions, remember: boolean): CookieOptions {
  if (remember) return options;
  const { maxAge: _m, expires: _e, ...rest } = options;
  void _m; void _e;
  return rest;
}
export const REMEMBER_COOKIE = "ec_remember";
export const CONTEXT_COOKIE = "ec_ctx";

// Valeurs publiques du projet Supabase de production (visibles dans le navigateur, pas des secrets).
// Les variables d'environnement restent prioritaires (local, démo, autre projet).
export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://wilmqxfljnapifkexcgh.supabase.co";
export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_CPz165mrsWnePXY4JBIE4A_xuNl6oSu";

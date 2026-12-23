// Une seule page de connexion pour tous.
export const espace = () => "/";
const API = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, seen = {};
// Identifiant réel (ELV-…, PAR-…, PROF-…, ADM-…, PLT-…) d'un compte de démonstration, lu dans la base.
// Un identifiant déjà complet, ou l'adresse d'un compte d'essai, est rendu tel quel.
export const ident = async (id) => {
  if (/^(elv|etu|par|prof|adm|plt)[- ]\S*\d/i.test(id) || /@(?!demo)/.test(id)) return id;
  const name = id.replace(/@.*/, "").replace(/^awa\.diop$/, "eleve.awa");
  return (seen[name] ??= (async () => {
    const post = (path, body, token = KEY) => fetch(API + path, { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
    const s = await post("/auth/v1/token?grant_type=password", { email: name + "@demo.ecoleconnect.test", password: "Demo2026!" });
    const ids = await post("/rest/v1/rpc/my_login_ids", {}, s.access_token);
    if (!ids[0]) throw new Error("Aucun identifiant pour " + name + " (lancer avec --env-file=web/.env.local)");
    return ids[0].login_no;
  })());
};

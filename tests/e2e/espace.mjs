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
// Le menu de l'administration arrive réduit : ouvre toutes ses sections (réessaie tant que la page n'est pas prête).
export const unfoldMenu = async (p, box = "aside") => {
  const all = p.locator(box).getByRole("button", { name: "Tout dérouler" });
  for (let n = 0; n < 40 && await all.count(); n++) { await all.click(); await p.waitForTimeout(150); }
};
// Bouton de profil en haut à droite, puis « Se déconnecter » (réessaie tant que la page n'est pas prête).
export const profileButton = (p) => p.getByRole("button", { name: /^Mon profil : / }).filter({ visible: true });
export const logout = async (p) => {
  const out = p.getByRole("button", { name: "Se déconnecter" }).filter({ visible: true });
  for (let n = 0; n < 40 && !(await out.count()); n++) { await profileButton(p).click(); await p.waitForTimeout(150); }
  await out.click();
};

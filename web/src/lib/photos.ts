// Photos libres de droits (licence Unsplash : usage commercial gratuit, sans autorisation).
// Ce sont des photos d'illustration : aucune ne montre un établissement client.
const U = (id: string, w = 900) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;
export const PHOTOS = {
  classe: U("photo-1632215861513-130b66fe97f4", 1200),
  lecture: U("photo-1666281134747-caa676fc2201"),
  eleves: U("photo-1632215863479-201029d93143"),
  ecole: U("photo-1622884004005-772c7dcf0742"),
  distance: U("photo-1594077810908-9ffd89d704ac"),
  etudiant: U("photo-1694175271713-a6e2cc378980", 1400) + "&crop=faces",
  etudiante: U("photo-1765650114706-6f71e3cc904a") + "&crop=faces&h=1100",
};

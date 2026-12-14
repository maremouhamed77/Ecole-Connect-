import { redirect } from "next/navigation";

// Anciennes pages « bientôt » : on renvoie vers l'accueil de l'espace.
export default function Soon() {
  redirect("/enseignant");
}

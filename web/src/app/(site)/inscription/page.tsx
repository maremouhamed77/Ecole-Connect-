import { redirect } from "next/navigation";

// L'ancienne page « Créer un compte » est remplacée par le choix des trois espaces.
export default function Inscription() {
  redirect("/espaces");
}

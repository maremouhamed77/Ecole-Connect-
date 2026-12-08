import { redirect } from "next/navigation";
import { homeFor } from "@/lib/auth";

// Redirection automatique vers l'espace correspondant au profil
export default async function Espace() {
  redirect(await homeFor());
}

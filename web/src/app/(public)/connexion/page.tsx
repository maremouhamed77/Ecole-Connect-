import { LoginForm, type LoginParams } from "@/components/login-form";

export const metadata = { title: "Connexion" };

export default function Page({ searchParams }: { searchParams: LoginParams }) {
  return <LoginForm searchParams={searchParams} />;
}

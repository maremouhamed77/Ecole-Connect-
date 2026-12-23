import { LifeHub } from "@/components/vie-ecole";

export const metadata = { title: "Vie de l'école" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LifeHub role="student" searchParams={searchParams} />;
}

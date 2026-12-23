import { FamilyBulletins } from "@/components/family-bulletins";

export const metadata = { title: "Bulletins" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <FamilyBulletins role="student" searchParams={searchParams} />;
}

import { FamilyNotes } from "@/components/family-pages";

export const metadata = { title: "Notes" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <FamilyNotes role="parent" searchParams={searchParams} />;
}

import { FamilyDocuments } from "@/components/family-documents";

export const metadata = { title: "Documents à fournir" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <FamilyDocuments role="student" searchParams={searchParams} />;
}

import { NewConversation } from "@/components/messaging";

export const metadata = { title: "Nouveau message" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <NewConversation space="enseignant" searchParams={searchParams} />;
}

import { ConversationView } from "@/components/messaging";

export const metadata = { title: "Conversation" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ConversationView space="enseignant" params={params} />;
}

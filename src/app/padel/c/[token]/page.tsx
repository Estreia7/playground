import type { Metadata } from "next";
import { InviteView } from "../InviteView";

export const metadata: Metadata = {
  title: "Convite",
  // Each link is one player's: never something to find by searching.
  robots: { index: false, follow: false },
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InviteView token={token} />;
}

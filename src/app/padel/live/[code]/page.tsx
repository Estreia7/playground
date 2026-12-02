import type { Metadata } from "next";
import { LiveBoard } from "../LiveBoard";

export const metadata: Metadata = {
  title: "Ao vivo",
  // A screen for whoever holds the link, not something to find by searching.
  robots: { index: false, follow: false },
};

export default async function LivePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <LiveBoard code={code.toUpperCase()} />;
}

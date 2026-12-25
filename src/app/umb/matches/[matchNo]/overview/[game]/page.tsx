import { notFound } from "next/navigation";
import Page, { generateMetadata as pageMetadata } from "../../page";

// Cached copy of `/umb/matches/:matchNo?game=`, reached through next.config.ts.
export const revalidate = 60;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ matchNo: string; game: string }> };

export function generateMetadata({ params }: Props) {
  return pageMetadata({ params, searchParams: Promise.resolve({}) });
}

export default async function OverviewWithGame({ params }: Props) {
  const { game } = await params;
  // Only what the rewrite can produce; anything else was typed in and gets the not-found page.
  if (!/^\d{1,6}$/.test(game)) notFound();
  return <Page params={params} searchParams={Promise.resolve({ game })} />;
}

import { notFound } from "next/navigation";
import Page, { generateMetadata as pageMetadata } from "../../../../page";

// Cached copy of `/matches/:pstCode?tour=&round=&seq=`, reached through next.config.ts.
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ pstCode: string; tour: string; round: string; seq?: string[] }> };

async function pageProps(params: Props["params"]) {
  const { pstCode, tour, round, seq = [] } = await params;
  // Only what the rewrite can produce; anything else was typed in and gets the not-found page.
  if (!/^\d{1,6}$/.test(tour) || !/^[A-Za-z0-9_-]{1,24}$/.test(round) ||
      seq.length > 1 || (seq[0] !== undefined && !/^[A-Za-z0-9_-]{1,32}$/.test(seq[0]))) notFound();
  return {
    params: Promise.resolve({ pstCode }),
    searchParams: Promise.resolve({ tour, round, seq: seq[0] }),
  };
}

export async function generateMetadata({ params }: Props) {
  return pageMetadata(await pageProps(params));
}

export default async function OverviewWithContext({ params }: Props) {
  return <Page {...await pageProps(params)} />;
}

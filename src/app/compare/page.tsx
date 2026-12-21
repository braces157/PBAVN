import { readQuery, type SearchParams } from "@/app/_lib/query";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/primitives";
import { type CompareKey, loadComparison } from "./compare-loader";
import { compareModel } from "./compare-model";
import { CompareHeader } from "./compare-header";
import { CompareEmpty } from "./compare-empty";
import { CompareCard } from "./compare-cards";
import { CompareMeetings } from "./compare-meetings";
import { CompareStats } from "./compare-stats";

export const revalidate = 900;

export const metadata: Metadata = {
  title: "Head-to-head",
  description:
    "Compare any two PBA or LPBA 3-cushion professionals — career profile, season averages and direct head-to-head record.",
  alternates: { canonical: "/compare" },
  openGraph: {
    title: "Head-to-head — PBA Hub",
    description:
      "Compare any two PBA or LPBA 3-cushion professionals — career profile, season averages and direct head-to-head record.",
    url: "/compare",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Head-to-head — PBA Hub",
    description:
      "Compare any two PBA or LPBA 3-cushion professionals — career profile, season averages and direct head-to-head record.",
  },
};

interface PageProps {
  searchParams: SearchParams<CompareKey>;
}

export default async function ComparePage({ searchParams }: PageProps) {
  const params = await readQuery(searchParams);
  const model = compareModel(await loadComparison(params));
  const { playerA, playerB, isSamePlayer, codeA, codeB, q1, q2 } = model;

  return (
    <>
      <CompareHeader model={model} />
      <div className="wrap py-6">
        {!playerA && !playerB ? (
          <CompareEmpty model={model} />
        ) : isSamePlayer && playerA ? (
          <>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <CompareCard player={playerA} code={codeA} query={q1} label="Player one" tone="carom" />
              <CompareCard player={null} code={null} label="Player two" tone="gold" />
            </div>

            <EmptyState
              className="mt-8"
              title="Select two different players"
              description={`You selected ${playerA.name} for both sides. Pick a different second player above to compare head-to-head.`}
            />
          </>
        ) : (
          <>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <CompareCard player={playerA} code={codeA} query={q1} label="Player one" tone="carom" />
              <CompareCard player={playerB} code={codeB} query={q2} label="Player two" tone="gold" />
            </div>

            <CompareMeetings model={model} />
            <CompareStats model={model} />
          </>
        )}
      </div>
    </>
  );
}

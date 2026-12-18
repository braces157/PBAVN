import PlayersPage, { metadata } from "../../page";

export { metadata };
export const revalidate = 300;
export const dynamicParams = false;

export function generateStaticParams() {
  return [{ league: "PBA1" }, { league: "LPBA1" }, { league: "PBA2" }];
}

export default function CircuitOverview({ params }: { params: Promise<{ league: string }> }) {
  return <PlayersPage searchParams={params} />;
}

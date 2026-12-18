import RankingsPage, { metadata } from "../../page";

export { metadata };
export const revalidate = 300;
export const dynamicParams = false;

export function generateStaticParams() {
  return ["PBA1", "LPBA1", "PBA2"].flatMap(league => [{ league }, { league: `${league}-point` }]);
}

export default async function CircuitOverview({ params }: { params: Promise<{ league: string }> }) {
  const [league, metric] = (await params).league.split("-");
  return <RankingsPage searchParams={Promise.resolve({ league, metric })} />;
}

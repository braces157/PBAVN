import RankingsPage, { metadata } from "../page";

export { metadata };
export const revalidate = 300;

export default function Overview() {
  return <RankingsPage searchParams={Promise.resolve({})} />;
}

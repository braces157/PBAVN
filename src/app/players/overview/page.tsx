import PlayersPage, { metadata } from "../page";

export { metadata };
export const revalidate = 300;

export default function Overview() {
  return <PlayersPage searchParams={Promise.resolve({})} />;
}

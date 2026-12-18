import SchedulePage, { metadata } from "../page";

export { metadata };
export const revalidate = 60;

export default function Overview() {
  return <SchedulePage searchParams={Promise.resolve({})} />;
}

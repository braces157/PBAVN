import Page, { metadata } from "../page";

export { metadata };
export const revalidate = 300;

export default function Overview() {
  return <Page searchParams={Promise.resolve({})} />;
}

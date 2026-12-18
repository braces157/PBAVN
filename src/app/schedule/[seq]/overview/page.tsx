import Page, { generateMetadata as pageMetadata } from "../page";

export const revalidate = 30;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ seq: string }> };

export function generateMetadata({ params }: Props) {
  return pageMetadata({ params, searchParams: Promise.resolve({}) });
}

export default function Overview({ params }: Props) {
  return <Page params={params} searchParams={Promise.resolve({})} />;
}

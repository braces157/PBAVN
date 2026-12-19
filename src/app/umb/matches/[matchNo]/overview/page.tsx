import Page, { generateMetadata as pageMetadata } from "../page";

export const revalidate = 60;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ matchNo: string }> };

export function generateMetadata({ params }: Props) {
  return pageMetadata({ params, searchParams: Promise.resolve({}) });
}

export default function Overview({ params }: Props) {
  return <Page params={params} searchParams={Promise.resolve({})} />;
}

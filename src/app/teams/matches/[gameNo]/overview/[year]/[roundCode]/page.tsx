import Page, { generateMetadata as pageMetadata } from "../../../page";

export const revalidate = 60;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ gameNo: string; year: string; roundCode: string }> };

function fixture({ params }: Props) {
  return {
    params,
    searchParams: params.then(({ year, roundCode }) => ({ season: year, round: roundCode })),
  };
}

export function generateMetadata(props: Props) {
  return pageMetadata(fixture(props));
}

export default function Overview(props: Props) {
  return <Page {...fixture(props)} />;
}

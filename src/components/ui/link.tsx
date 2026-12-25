import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * `next/link` without viewport prefetch. Next fetches every link on screen, which on a
 * list page is dozens of routes nobody opens. <IntentPrefetch> fetches a route once the
 * pointer, focus or a finger actually heads there.
 */
export default function Link({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}

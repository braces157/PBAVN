import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page not found",
  description: "The requested PBA Hub page could not be found.",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[65vh] max-w-[640px] flex-col items-center justify-center px-4 text-center">
      <span className="inline-grid size-11 place-items-center rounded-xl border border-border bg-card text-muted-foreground">
        <Compass className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-4 font-mono text-xs font-medium uppercase tracking-wider text-muted-foreground">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        Page not found
      </h1>
      <p className="mt-2.5 max-w-md text-sm leading-relaxed text-muted-foreground">
        The requested route does not exist or the match record has not been published.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        <Button asChild className="min-h-10 hover:no-underline sm:min-h-9">
          <Link href="/">Matches home</Link>
        </Button>
        <Button variant="outline" asChild className="min-h-10 hover:no-underline sm:min-h-9">
          <Link href="/players">Players</Link>
        </Button>
        <Button variant="outline" asChild className="min-h-10 hover:no-underline sm:min-h-9">
          <Link href="/schedule">Schedule</Link>
        </Button>
      </div>
    </div>
  );
}

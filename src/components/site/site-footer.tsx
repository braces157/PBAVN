import Link from "@/components/ui/link";
import { ExternalLink } from "lucide-react";
import { Wordmark } from "./wordmark";

export function SiteFooter() {
  return (
    <footer className="mt-10 border-t border-border bg-card">
      <div className="wrap grid grid-cols-1 gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.2fr]">
        <div>
          <div className="mb-2.5">
            <Wordmark compact />
          </div>
          <p className="max-w-[300px] text-xs leading-relaxed text-muted-foreground">
            Independent 3-cushion billiards stats reader for the Korean Professional Billiards
            Association. Match times shown in local time (KST toggleable), source data from
            pbatour.org.
          </p>
        </div>

        <div>
          <p className="mb-3 text-xs font-semibold text-foreground">Circuits</p>
          <ul className="space-y-2 text-xs text-muted-foreground">
            <li>
              <Link prefetch={false} href="/rankings?league=PBA1" className="hover:text-foreground">
                PBA Men&apos;s Tour
              </Link>
            </li>
            <li>
              <Link prefetch={false} href="/rankings?league=LPBA1" className="hover:text-foreground">
                LPBA Women&apos;s Tour
              </Link>
            </li>
            <li>
              <Link prefetch={false} href="/teams" className="hover:text-foreground">
                PBA Team League
              </Link>
            </li>
            <li>
              <Link prefetch={false} href="/records" className="hover:text-foreground">
                Season Stat Leaders
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="mb-3 text-xs font-semibold text-foreground">Match Day</p>
          <ul className="space-y-2 text-xs text-muted-foreground">
            <li>
              <Link prefetch={false} href="/live" className="hover:text-foreground">
                Live Arena Tables
              </Link>
            </li>
            <li>
              <Link prefetch={false} href="/tournaments" className="hover:text-foreground">
                Tournaments &amp; Draws
              </Link>
            </li>
            <li>
              <Link prefetch={false} href="/schedule" className="hover:text-foreground">
                Daily Schedule
              </Link>
            </li>
            <li>
              <Link prefetch={false} href="/players" className="hover:text-foreground">
                Player Directory
              </Link>
            </li>
            <li>
              <Link prefetch={false} href="/compare" className="hover:text-foreground">
                Head-to-Head Compare
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="mb-3 text-xs font-semibold text-foreground">Broadcast &amp; Source</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            SBS Sports · MBC Sports+ · Billiards TV · PBA&amp;GOLF · IB Sports ·{" "}
            <a
              href="https://www.youtube.com/@pbatv"
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-0.5 font-medium text-foreground underline-offset-2 hover:underline"
            >
              YouTube (@pbatv)
              <ExternalLink className="size-3" aria-hidden="true" />
              <span className="sr-only"> (opens in new tab)</span>
            </a>
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium text-muted-foreground">
            <Link prefetch={false} href="/news" className="hover:text-foreground">
              Newsroom
            </Link>
            <Link prefetch={false} href="/about#rules" className="hover:text-foreground">
              Fan Guide &amp; Rules
            </Link>
            <Link prefetch={false} href="/about" className="hover:text-foreground">
              About
            </Link>
            <a
              href="https://www.pbatour.org/en/index"
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              pbatour.org <ExternalLink className="size-3" aria-hidden="true" />
              <span className="sr-only"> (opens in new tab)</span>
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-border">
        <div className="wrap flex flex-wrap items-center justify-between gap-3 py-4 text-xs text-muted-foreground">
          <span>PBA Hub · Independent 3-Cushion Reader · Match times shown in local time (KST toggleable)</span>
          <span>Live scoring synced with pbatour.org</span>
        </div>
      </div>
    </footer>
  );
}

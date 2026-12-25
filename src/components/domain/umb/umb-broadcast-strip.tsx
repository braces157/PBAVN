import Link from "@/components/ui/link";
import { ArrowRight, ExternalLink, Eye, Tv } from "lucide-react";
import type { UmbLiveStream, UmbLiveTable } from "@/lib/umb/types";
import { grouped } from "@/lib/format";
import { cn } from "@/components/ui/primitives";
import { soopStreamUrl } from "./umb-format";

export function BroadcastStrip({ table, stream, fallbackLiveId, fallbackBroadNo }: {
  table: UmbLiveTable | null;
  stream: UmbLiveStream | null;
  fallbackLiveId: string;
  fallbackBroadNo: number;
}) {
  const effectiveLiveId = stream?.liveId || table?.liveId || fallbackLiveId;
  const effectiveBroadNo = stream?.broadNo || table?.broadNo || fallbackBroadNo;
  const watchHref = soopStreamUrl(effectiveLiveId, effectiveBroadNo);
  const isLiveBroadcast = Boolean(effectiveLiveId && effectiveBroadNo > 0);
  const viewers = stream?.viewers ?? table?.viewers ?? 0;
  const streamTitle = stream?.title || table?.streamTitle || "";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-900/75 px-4 py-3 sm:px-6">
      <div className="min-w-0 flex-1">
        {watchHref ? (
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-300">
            <Tv className="size-3.5 shrink-0 text-red-400" aria-hidden="true" />
            <span className="truncate font-medium text-white">
              {streamTitle ||
                (isLiveBroadcast
                  ? `Official SOOP Live (${effectiveLiveId})`
                  : `SOOP Channel · ${effectiveLiveId}`)}
            </span>
            {viewers > 0 && (
              <span className="inline-flex items-center gap-1 font-mono text-[12px] tabular-nums text-zinc-400">
                <Eye className="size-3" aria-hidden="true" />
                {grouped(viewers)}
              </span>
            )}
          </div>
        ) : (
          <span className="text-xs text-zinc-400">
            Official SOOP live stream links appear automatically when broadcast starts.
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {watchHref && (
          <a
            href={watchHref}
            target="_blank"
            rel="noreferrer noopener"
            className={cn(
              "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors hover:no-underline",
              isLiveBroadcast
                ? "bg-red-600 text-white hover:bg-red-700 hover:text-white"
                : "border border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700 hover:text-white",
            )}
          >
            <Tv className="size-3.5" aria-hidden="true" />
            <span>{isLiveBroadcast ? "Watch Live on SOOP" : "Open SOOP Channel"}</span>
            <ExternalLink className="size-3 opacity-80" aria-hidden="true" />
          </a>
        )}
        <Link
          href="/umb/live"
          prefetch={false}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white hover:no-underline"
        >
          <span>Live Arena</span>
          <ArrowRight className="size-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

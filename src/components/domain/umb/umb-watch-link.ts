import { findMatchStream } from "./umb-match-identity";
import type { UmbLiveStream } from "@/lib/umb/types";
import { soopStreamUrl } from "./umb-format";

interface ResolvedWatchLink {
  href: string;
  isLiveBroadcast: boolean;
  viewers: number;
  label: string;
}

export function resolveWatchLink(params: {
  liveId?: string;
  broadNo?: number;
  matchNo?: number | null;
  tableNo?: number;
  viewers?: number;
  streams: UmbLiveStream[];
  isLive: boolean;
}): ResolvedWatchLink | null {
  const { liveId = "", broadNo = 0, matchNo, tableNo = 0, viewers = 0, streams, isLive } = params;

  if (liveId && broadNo > 0) {
    const href = soopStreamUrl(liveId, broadNo);
    if (href) {
      const matched = findMatchStream(streams, matchNo ?? 0, tableNo, liveId, broadNo);
      return {
        href,
        isLiveBroadcast: true,
        viewers: matched?.viewers ?? viewers,
        label: "Watch live",
      };
    }
  }

  if (isLive && streams.length > 0) {
    const matched = findMatchStream(streams, matchNo ?? 0, tableNo, liveId, broadNo);
    if (matched) {
      const href = soopStreamUrl(matched.liveId, matched.broadNo);
      if (href) {
        return {
          href,
          isLiveBroadcast: true,
          viewers: matched.viewers,
          label: "Watch live",
        };
      }
    }
  }

  if (liveId) {
    const href = soopStreamUrl(liveId, 0);
    if (href) {
      return {
        href,
        isLiveBroadcast: false,
        viewers: 0,
        label: isLive ? "SOOP channel" : `SOOP · ${liveId}`,
      };
    }
  }

  return null;
}

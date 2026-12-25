import { packUmbPhotoUrl } from "@/components/domain/umb/umb-format";
import type { UmbPlayerDirectoryTuple } from "@/components/domain/umb/umb-directory-model";
import type { getUmbPlayers } from "@/lib/umb/service";

/** The directory's wire format, shared by the page and `/api/umb/players`. */
export function compactPlayers(players: Awaited<ReturnType<typeof getUmbPlayers>>["players"]): UmbPlayerDirectoryTuple[] {
  return players.map((p) => [
    p.playerNo,
    p.nameEn || p.nick || "",
    p.nameKo,
    p.nationality,
    packUmbPhotoUrl(p.photoUrl),
    p.matches,
    p.wins,
    p.losses,
    p.draws,
    p.average,
    p.bestHighRun,
    p.eventsCount,
    p.worldRank,
    p.worldPoints,
    p.pbaMemCode,
  ]);
}

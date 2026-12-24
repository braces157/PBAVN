import { cleanPlayerName } from "../format";
import { normalizeNationCode } from "../flag";
import { photoUrl } from "../photo";
import { initialsAliasOf, playerNameKey, playerRankScore } from "./player-identity";
import type { LiveMatch } from "./live";

interface LivePlayerMeta {
  memCode: string;
  nation: string | null;
  photo: string | null;
  leagueCode: string;
  rankScore: number;
}

export interface LivePlayerDirectory {
  byCode: Map<string, LivePlayerMeta>;
  byName: Map<string, LivePlayerMeta[]>;
  byInitials: Map<string, LivePlayerMeta[]>;
}

let cachedPlayerDir: { dir: LivePlayerDirectory; expires: number } | null = null;
let playerDirFlight: Promise<LivePlayerDirectory | null> | null = null;
const cachedPlayerProfile = new Map<
  string,
  { meta: { photo: string | null; nation: string | null }; expires: number }
>();

async function getLivePlayerProfileMeta(
  memCode: string,
): Promise<{ photo: string | null; nation: string | null } | null> {
  const now = Date.now();
  const hit = cachedPlayerProfile.get(memCode);
  if (hit && hit.expires > now) return hit.meta;
  try {
    const api = await import("./api");
    const row = await api.getPlayer(memCode);
    if (!row) return null;
    const meta = {
      photo: photoUrl(row.ImgURLBig, 160) ?? photoUrl(row.ImgURL, 160),
      nation: normalizeNationCode(row.NationCode),
    };
    cachedPlayerProfile.set(memCode, { meta, expires: now + 30 * 60 * 1000 });
    return meta;
  } catch {
    return null;
  }
}

export function normLookupKey(value: string | null | undefined): string {
  return playerNameKey(cleanPlayerName(value ?? ""));
}

async function getLivePlayerDirectory(): Promise<LivePlayerDirectory | null> {
  const now = Date.now();
  if (cachedPlayerDir && cachedPlayerDir.expires > now) {
    return cachedPlayerDir.dir;
  }
  if (!playerDirFlight) {
    playerDirFlight = import("./api")
      .then((api) => api.getPlayerDirectory())
      .then((list) => {
        const byCode = new Map<string, LivePlayerMeta>();
        const byName = new Map<string, LivePlayerMeta[]>();
        const byInitials = new Map<string, LivePlayerMeta[]>();
        const push = (map: Map<string, LivePlayerMeta[]>, key: string, meta: LivePlayerMeta) => {
          if (!key) return;
          const bucket = map.get(key);
          if (bucket) {
            if (!bucket.some((entry) => entry.memCode === meta.memCode)) bucket.push(meta);
          } else {
            map.set(key, [meta]);
          }
        };

        for (const row of list) {
          const code = (row.MemCode ?? "").trim();
          if (!code) continue;
          const meta: LivePlayerMeta = {
            memCode: code,
            nation: normalizeNationCode(row.NationCode),
            photo: photoUrl(row.ImgURLBig, 160) ?? photoUrl(row.ImgURL, 160),
            leagueCode: row.LeagueCode || "",
            rankScore: playerRankScore(row),
          };
          byCode.set(code, meta);
          const en = normLookupKey(row.PlayerNameEN);
          const enShort = normLookupKey(row.PlayerNameENShort);
          const ko = normLookupKey(row.PlayerNameKO);
          push(byName, en, meta);
          push(byName, enShort, meta);
          push(byName, ko, meta);
          const alias = initialsAliasOf(en);
          if (alias) push(byInitials, alias, meta);
        }

        const dir: LivePlayerDirectory = { byCode, byName, byInitials };
        if (byCode.size > 0) {
          cachedPlayerDir = { dir, expires: Date.now() + 30 * 60 * 1000 };
        }
        return dir;
      })
      .catch(() => null)
      .finally(() => {
        playerDirFlight = null;
      });
  }
  return playerDirFlight;
}

export function pickLivePlayerMeta(
  dir: LivePlayerDirectory | null,
  memCode: string | null,
  displayName: string,
  rawName: string,
  circuit?: "PBA1" | "LPBA1" | "TLG",
): LivePlayerMeta | null {
  if (!dir) return null;
  if (memCode) {
    const direct = dir.byCode.get(memCode);
    if (direct) return direct;
  }

  const pickBest = (candidates: LivePlayerMeta[] | undefined): LivePlayerMeta | null => {
    if (!candidates || candidates.length === 0) return null;
    const scoped =
      circuit && circuit !== "TLG"
        ? candidates.filter((c) => c.leagueCode === circuit)
        : candidates;
    const pool = scoped.length > 0 ? scoped : candidates;
    let best = pool[0];
    for (let i = 1; i < pool.length; i++) {
      if (pool[i].rankScore > best.rankScore) best = pool[i];
    }
    return best;
  };

  for (const name of [displayName, rawName]) {
    const key = normLookupKey(name);
    if (!key) continue;
    const byExact = pickBest(dir.byName.get(key));
    if (byExact) return byExact;
    const byInit = pickBest(dir.byInitials.get(key));
    if (byInit) return byInit;
  }
  return null;
}

// Keep a cold player directory or profile read from blocking a live poll.
// The underlying reads can finish warming their caches after the budget expires.
export async function withBudget<T>(task: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 1_500); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function liveDirectory() {
  return withBudget(getLivePlayerDirectory());
}

export async function fillMissingProfiles(matches: LiveMatch[]): Promise<void> {
  const missing = new Set<string>();
  for (const match of matches) {
    for (const side of match.sides) {
      if (side.memCode && !side.photo) missing.add(side.memCode);
    }
  }
  if (!missing.size) return;

  const profiles = new Map<string, { photo: string | null; nation: string | null }>();
  await withBudget(Promise.all([...missing].map(async code => {
    const meta = await getLivePlayerProfileMeta(code);
    if (meta) profiles.set(code, meta);
  })));
  for (const match of matches) {
    for (const side of match.sides) {
      const meta = side.memCode && profiles.get(side.memCode);
      if (!meta) continue;
      if (!side.photo && meta.photo) side.photo = meta.photo;
      if (meta.nation) side.nation = meta.nation;
    }
  }
}

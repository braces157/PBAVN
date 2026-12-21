import type { UmbLiveTable } from "./types";
import { toInt } from "./json-parse.ts";
import { decodeHtml, stripTags } from "./html-parse.ts";

export interface CuescoTableRef {
  tableNo: number;
  gameId: string;
  type: string;
  keyName: string;
}

/**
 * Extracts active table scoreboard iframe references from Cuesco `liveScore?idx={cscNo}` HTML.
 */
export function parseCuescoLiveScoreIframes(html: string): CuescoTableRef[] {
  if (!html) return [];
  const byTable = new Map<number, CuescoTableRef>();
  const re = /scoreBoard\?([^"'\s<>]+)/gi;
  let match: RegExpExecArray | null;

  while ((match = re.exec(html)) !== null) {
    const query = match[1].replace(/&amp;/gi, "&");
    const params = new URLSearchParams(query);
    const loginId = params.get("loginid") ?? "";
    const gameId = (params.get("id") ?? "").trim();
    const rawType = (params.get("type") ?? "TOURNAMENT").trim().toUpperCase();

    const tableMatch = loginId.match(/(\d+)$/);
    if (!tableMatch || !/^\d+$/.test(gameId) || !/^[A-Z0-9_]+$/.test(rawType)) continue;

    const tableNo = Number.parseInt(tableMatch[1], 10);
    if (!Number.isFinite(tableNo) || tableNo <= 0) continue;
    if (byTable.has(tableNo)) continue;

    byTable.set(tableNo, {
      tableNo,
      gameId,
      type: rawType,
      keyName: `${rawType}-${gameId}`,
    });
  }

  return [...byTable.values()].sort((a, b) => a.tableNo - b.tableNo);
}

interface ParsedWebtableSide {
  id: string | null;
  name: string;
  photoUrl: string | null;
  average: number | null;
  highRun: number;
}

function normalizeCuescoPhotoUrl(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;

  let candidate = s;
  if (/^http:\/\/eukzintl\.cuesco\.net\/players\//i.test(candidate)) {
    candidate = candidate.replace(
      /^http:\/\/eukzintl\.cuesco\.net/i,
      "https://d10vbuomtgnp40.cloudfront.net",
    );
  } else if (/^http:\/\/live\.kozoom\.com\//i.test(candidate)) {
    candidate = candidate.replace(/^http:\/\//i, "https://");
  }

  if (!/^https:\/\//i.test(candidate)) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" || !parsed.hostname) return null;
    if (/\/fs\.png$/i.test(parsed.pathname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function parseWebtablePlayerBox(boxHtml: string, innings: number, score: number): ParsedWebtableSide {
  const imgMatch = boxHtml.match(/<img\b[^>]*src=["']([^"']+)["']/i);
  const rawImg = imgMatch ? decodeHtml(imgMatch[1]) : "";
  const idMatch = rawImg.match(/\/players\/(\d+)\//i) ?? boxHtml.match(/\/players\/(\d+)\//i);
  const id = idMatch ? idMatch[1] : null;
  const photoUrl = normalizeCuescoPhotoUrl(rawImg);

  const nameMatch = boxHtml.match(/<div[^>]*class=["'][^"']*\bname\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const name = nameMatch ? stripTags(nameMatch[1]) : "";

  const avgBlockMatch = boxHtml.match(/<div[^>]*class=["'][^"']*\bavg\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const avgText = avgBlockMatch ? stripTags(avgBlockMatch[1]) : "";

  const avgNumMatch = avgText.match(/Avg\.?\s*([0-9]+(?:\.[0-9]+)?)/i);
  const parsedAvg = avgNumMatch ? Number.parseFloat(avgNumMatch[1]) : null;
  const average =
    parsedAvg !== null && Number.isFinite(parsedAvg) && (innings > 0 || score > 0 || parsedAvg > 0)
      ? parsedAvg
      : null;

  const hrMatch = avgText.match(/HR\.?\s*(\d+)/i);
  const highRun = hrMatch ? toInt(hrMatch[1]) : 0;

  return { id, name, photoUrl, average, highRun };
}

/**
 * Parses Cuesco `http://umbeu.cueuny.com/tournament/live/webtables/{cscNo}` HTML
 * into normalized live table cards. Never exposes `http://` player thumbnail URLs.
 */
export function parseCuescoWebtables(html: string): UmbLiveTable[] {
  if (!html) return [];

  const blocks = html.split(/<div\b[^>]*class=["'][^"']*\bpanel_box\b[^"']*["'][^>]*>/i).slice(1);
  const tables: UmbLiveTable[] = [];

  for (const block of blocks) {
    const titMatch = block.match(/<div[^>]*class=["'][^"']*\bscore_tit\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    if (!titMatch) continue;
    const titHtml = titMatch[1];

    const spans = [...titHtml.matchAll(/<span[^>]*class=["'][^"']*\btb_tit\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi)].map(
      (m) => stripTags(m[1]),
    );
    const tableLabel = spans[0] ?? stripTags(titHtml);
    const tableNoMatch = tableLabel.match(/Table\s*(\d+)/i);
    if (!tableNoMatch) continue;
    const tableNo = toInt(tableNoMatch[1]);
    if (tableNo <= 0) continue;

    const roundLabel = spans[1] ?? "";
    const rightMatch = titHtml.match(/<p[^>]*class=["'][^"']*\bright\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    const kickoff = rightMatch ? stripTags(rightMatch[1]) : "";

    const vsMatch = block.match(
      /<div[^>]*class=["'][^"']*\bvs_box\b[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*(?=<div[^>]*class=["'][^"']*\btable_box\b)/i,
    );
    const vsHtml = vsMatch ? vsMatch[1] : block;
    const scoreMatch = vsHtml.match(/<div[^>]*class=["'][^"']*\bcount\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const scoreNums = scoreMatch ? stripTags(scoreMatch[1]).match(/(\d+)\s*:\s*(\d+)/) : null;
    const leftScore = scoreNums ? toInt(scoreNums[1]) : 0;
    const rightScore = scoreNums ? toInt(scoreNums[2]) : 0;

    const innMatch = vsHtml.match(/INN\s*(\d+)/i);
    const innings = innMatch ? toInt(innMatch[1]) : 0;

    const boxParts = block.split(/<div\b[^>]*class=["'][^"']*\btable_box\b(?![_-])/i).slice(1);
    if (boxParts.length < 2) continue;

    const leftBox = boxParts[0].split(/<div\b[^>]*class=["'][^"']*\bvs_box\b/i)[0] ?? boxParts[0];
    const rightBox = boxParts[1].split(/<div\b[^>]*class=["'][^"']*\bscore_btn\b/i)[0] ?? boxParts[1];

    const left = parseWebtablePlayerBox(leftBox, innings, leftScore);
    const right = parseWebtablePlayerBox(rightBox, innings, rightScore);
    if (!left.name && !right.name) continue;

    // Pre-loaded unstarted tables often display `0 : 0` + `INN 1`; wait for actual
    // scoring/innings (or verified live Redis/SOOP reconciliation) before declaring `playing`.
    const status: UmbLiveTable["status"] =
      leftScore > 0 || rightScore > 0 || innings >= 2 ? "playing" : "unknown";

    tables.push({
      tableNo,
      roundLabel,
      kickoff,
      kickoffIso: null,
      innings,
      status,
      currentPlayerId: null,
      lastEventAtMs: null,
      matchNo: null,
      players: [
        {
          id: left.id,
          playerNo: null,
          name: left.name,
          photoUrl: left.photoUrl,
          score: leftScore,
          currentRun: 0,
          average: left.average,
          highRun: left.highRun,
          timeoutsUsed: 0,
          isCurrent: false,
        },
        {
          id: right.id,
          playerNo: null,
          name: right.name,
          photoUrl: right.photoUrl,
          score: rightScore,
          currentRun: 0,
          average: right.average,
          highRun: right.highRun,
          timeoutsUsed: 0,
          isCurrent: false,
        },
      ],
    });
  }

  return tables.sort((a, b) => a.tableNo - b.tableNo);
}

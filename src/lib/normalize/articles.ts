import { asset, isRealAsset } from "../pba/http.ts";
import { eventArtUrl } from "../event-art.ts";
import { int, stripTags, toDate } from "../format.ts";
import type { RawPress } from "../pba/types.ts";

/** Press titles and bodies are CMS HTML; titles must be flattened before display. */
export interface Article {
  seq: string;
  title: string;
  body: string;
  image: string | null;
  views: number;
  featured: boolean;
  date: Date | null;
}

export function normalizeArticle(raw: RawPress): Article {
  const rawImg = isRealAsset(raw.THUMBNAIL_FILE_PATH) ? asset(raw.THUMBNAIL_FILE_PATH) : null;
  return {
    seq: raw.SEQ,
    title: stripTags(raw.TITLE) || "Untitled release",
    body: raw.CONTENT ?? "",
    image: rawImg ? (eventArtUrl(rawImg, 1200) ?? rawImg) : null,
    views: int(raw.VIEW_CNT),
    featured: raw.TOP_YN === 1,
    date: toDate(raw.VIEW_DATE ?? raw.UPDATE_DATE),
  };
}

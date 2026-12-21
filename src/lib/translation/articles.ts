import { excerpt, stripTags } from "../format.ts";
import { normalizeNewsPlayerNames } from "../news.ts";
import type { Article } from "../normalize.ts";
import { decodeHtmlEntities } from "./html.ts";

export function extractArticleLead(html: string | null | undefined, title: string, max = 180): string {
  if (!html) return "";
  const bareTitle = stripTags(title).replace(/^\[[^\]]+\]\s*/, "").replace(/\s+/g, " ").trim();
  const paragraphs = html
    .split(/<\/p>|<br\s*\/?>/gi)
    .map((p) => stripTags(decodeHtmlEntities(p)).replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 0 && p !== bareTitle && !bareTitle.includes(p));

  const prose =
    paragraphs.find((p) => p.length >= 45 && /[다.?!]$/.test(p)) ??
    paragraphs.find((p) => p.length >= 45) ??
    paragraphs[0];

  if (!prose) return excerpt(html, max);
  return prose.length <= max ? prose : `${prose.slice(0, max - 1).trimEnd()}…`;
}

export function createArticleTranslators(
  translateKoToEn: (text: string) => Promise<string>,
  translateHtmlKoToEn: (html: string) => Promise<string>,
  translateManyKoToEn: (texts: string[]) => Promise<string[]>,
) {
  async function translateArticleSummaries(
    articles: Article[],
    excerptChars = 160,
  ): Promise<(Article & { summary: string })[]> {
    const titles = articles.map((a) => a.title);
    const leads = articles.map((a) => extractArticleLead(a.body, a.title, excerptChars));
    const combined = await translateManyKoToEn([...titles, ...leads]);
    return articles.map((article, i) => ({
      ...article,
      title: normalizeNewsPlayerNames(combined[i]),
      summary: normalizeNewsPlayerNames(combined[articles.length + i]),
    }));
  }

  async function translateArticleFull(
    article: Article,
    sanitizedBody: string,
  ): Promise<{
    article: Article;
    body: string;
  }> {
    const [title, body] = await Promise.all([
      translateKoToEn(article.title),
      translateHtmlKoToEn(sanitizedBody),
    ]);
    return {
      article: { ...article, title: normalizeNewsPlayerNames(title) },
      body: normalizeNewsPlayerNames(body),
    };
  }

  async function translatePlainTitles(titles: string[]): Promise<string[]> {
    const translated = await translateManyKoToEn(titles.map((title) => stripTags(title)));
    return translated.map(normalizeNewsPlayerNames);
  }

  return { translateArticleFull, translateArticleSummaries, translatePlainTitles };
}

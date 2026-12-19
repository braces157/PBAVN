import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { revalidatePath } from "next/cache";
import { defer } from "@/lib/background";
import { getPressDetail, getPressList, trackFailures } from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import { normalizeArticle } from "@/lib/normalize";
import { excerpt, fmtDate, grouped, hasHangul, stripTags } from "@/lib/format";
import { dedupeLeadingBodyImage, htmlTextLength, sanitizeCmsHtml } from "@/lib/sanitize";
import { translateArticleFull, translateKoToEn, translatePlainTitles } from "@/lib/translate";
import { ArrowLeft, ArrowRight, ExternalLink, Languages } from "lucide-react";
import { SafeImage } from "@/components/ui/safe-image";
import { ShareButton } from "@/components/ui/share-button";
import { DataStatus } from "@/components/site/data-status";
import {
  dedupeLeadingBodyHeadline,
  detectNewsCategory,
  harmonizeBodyNamesWithHeadline,
  splitNewsHeadline,
} from "@/lib/news";
import { circuitTone } from "@/lib/circuit-tone";
import { isValidSeqId } from "@/lib/security";
import { EmptyState, TextLink, cn } from "@/components/ui/primitives";

export const revalidate = 900;

export async function generateStaticParams() {
  const { list } = await getPressList(1, 12);
  return list.slice(0, 3).filter(item => isValidSeqId(item.SEQ)).map(item => ({ seq: item.SEQ }));
}

interface PageProps {
  params: Promise<{ seq: string }>;
}

async function withinBudget<T>(task: Promise<T>, fallback: T, seq: string) {
  if (process.env.NEXT_PHASE === "phase-production-build") return task;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      task,
      new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), 400); }),
    ]);
    if (result !== undefined) return result;
    defer(async () => {
      const completed = await task;
      if (JSON.stringify(completed) !== JSON.stringify(fallback)) {
        revalidatePath(`/news/${seq}`);
      }
    });
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

const loadArticle = cache(async (seq: string) => {
  const raw = await getPressDetail(seq);
  if (!raw) return null;
  const normalized = normalizeArticle(raw);
  const preSanitized = sanitizeCmsHtml(normalized.body);
  const { article, body } = await withinBudget(
    translateArticleFull(normalized, preSanitized),
    { article: normalized, body: preSanitized },
    seq,
  );
  // Sanitize again after translation so translated HTML can never introduce unsafe markup.
  const safeBody = sanitizeCmsHtml(body);
  return { raw, article, body: safeBody };
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { seq } = await params;
  if (!isValidSeqId(seq)) return { title: "Article not found" };
  const loaded = await loadArticle(seq);
  if (!loaded) return { title: "Article not found" };

  const fallbackTitle = stripTags(loaded.raw.TITLE) || "PBA News";
  const title = loaded.article.title.trim() || fallbackTitle;
  const rawExcerpt = excerpt(loaded.body || loaded.raw.CONTENT, 180);
  const description = (await withinBudget(translateKoToEn(rawExcerpt), rawExcerpt, seq)).trim() || rawExcerpt || title;

  return {
    title,
    description,
    alternates: { canonical: `/news/${encodeURIComponent(seq)}` },
    openGraph: {
      title,
      description,
      type: "article",
      ...(loaded.article.date ? { publishedTime: loaded.article.date.toISOString() } : {}),
      ...(loaded.article.image ? { images: [{ url: loaded.article.image, alt: title }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

function displayKicker(kicker: string | null, tagLabel: string): string | null {
  if (!kicker) return null;
  const k = kicker.trim().toLowerCase();
  const t = tagLabel.trim().toLowerCase();
  if (!k || k === t) return null;
  if (t === "team league" && /^(?:pba\s*)?team\s*league$/.test(k)) return null;
  if (t === "dream tour" && /^(?:pba\s*)?dream(?:\s*tour)?$/.test(k)) return null;
  return kicker.trim();
}

export default async function ArticlePage({ params }: PageProps) {
  const { seq } = await params;
  if (!isValidSeqId(seq)) notFound();
  const { loaded, recent, failures } = await trackFailures(async () => {
    const [loaded, recent] = await Promise.all([loadArticle(seq), getPressList(1, 24)]);
    return { loaded, recent, failures: getRequestFailures() };
  });
  if (!loaded) notFound();

  const { raw, article, body: rawBody } = loaded;
  const dedupedImageBody = dedupeLeadingBodyImage(rawBody, article.image);
  const categoryContext = `${stripTags(raw.TITLE)} ${stripTags(raw.CONTENT).slice(0, 1000)} ${stripTags(dedupedImageBody).slice(0, 1000)}`;
  const { tag, kicker, headline } = splitNewsHeadline(article.title, categoryContext);
  const harmonizedBody = harmonizeBodyNamesWithHeadline(headline, dedupedImageBody);
  const body = dedupeLeadingBodyHeadline(harmonizedBody, headline);
  const visibleKicker = displayKicker(kicker, tag.label);

  const currentIdx = recent.list.findIndex((item) => item.SEQ === article.seq);
  const newerItem = currentIdx > 0 ? recent.list[currentIdx - 1] : null;
  const olderItem =
    currentIdx >= 0 && currentIdx < recent.list.length - 1 ? recent.list[currentIdx + 1] : null;

  const otherItems = recent.list.filter((item) => item.SEQ !== article.seq);
  const sameCategory = otherItems.filter(
    (item) => detectNewsCategory(stripTags(item.TITLE), stripTags(item.CONTENT).slice(0, 600)).label === tag.label,
  );
  const fallbackOthers = otherItems.filter(
    (item) => detectNewsCategory(stripTags(item.TITLE), stripTags(item.CONTENT).slice(0, 600)).label !== tag.label,
  );
  const related = [...sameCategory, ...fallbackOthers].slice(0, 3);
  const sameCategoryRelated = sameCategory.length > 0;

  const titlesToTranslate = [
    ...(newerItem ? [newerItem.TITLE] : []),
    ...(olderItem ? [olderItem.TITLE] : []),
    ...related.map((item) => item.TITLE),
  ];
  const translatedBatch =
    titlesToTranslate.length > 0
      ? await withinBudget(translatePlainTitles(titlesToTranslate), titlesToTranslate.map(title => stripTags(title)), seq)
      : [];
  let cursor = 0;
  const newerTitle = newerItem ? translatedBatch[cursor++] || stripTags(newerItem.TITLE) : null;
  const olderTitle = olderItem ? translatedBatch[cursor++] || stripTags(olderItem.TITLE) : null;
  const relatedTitles = related.map((item) => translatedBatch[cursor++] || stripTags(item.TITLE));

  const bodyTextLen = htmlTextLength(body);
  const hasBody = bodyTextLen > 0;
  const readMinutes = hasBody ? Math.max(1, Math.round(bodyTextLen / 900)) : 0;

  const plainBody = body.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const hangulCount = (plainBody.match(/[\uAC00-\uD7A3]/g) ?? []).length;
  const bodyRemainsKorean =
    hasBody &&
    hasHangul(plainBody) &&
    (hangulCount >= 20 || (plainBody.length > 0 && hangulCount / plainBody.length > 0.15));

  return (
    <>
      <div className="border-b border-border bg-card">
        <div className="mx-auto max-w-[900px] px-4 pb-6 pt-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <nav className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground" aria-label="Breadcrumb">
              <Link href="/news" className="inline-flex min-h-[38px] items-center transition-colors hover:text-foreground sm:min-h-0">
                Newsroom
              </Link>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden="true" className="text-border">/</span>
                <span className="text-foreground">Press release</span>
              </span>
            </nav>
            <ShareButton
              title={`${headline} — PBA Hub`}
              text={`${headline} (${fmtDate(article.date)})`}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider",
                circuitTone(tag.label).badge,
              )}
            >
              {tag.label}
            </span>
            {visibleKicker && (
              <span className="rounded-md border border-border bg-secondary px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                {visibleKicker}
              </span>
            )}
            <span className="rounded-md border border-border bg-secondary px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
              {fmtDate(article.date)}
            </span>
            {hasBody && (
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {readMinutes} min read
              </span>
            )}
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {hasBody ? "· " : ""}
              {grouped(article.views)} views
            </span>
            {article.featured && (
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--pba)]">
                Featured
              </span>
            )}
          </div>

          <h1 className="mt-3 max-w-[46ch] text-balance text-2xl font-semibold leading-tight tracking-tight text-foreground sm:text-3xl">
            {headline}
          </h1>
        </div>
      </div>

      <article className="mx-auto max-w-[900px] px-4 py-8 sm:px-6">
        <DataStatus failures={failures} className="mb-6 mt-0" />

        {article.image && (
          <div className="mb-7 overflow-hidden rounded-xl border border-border bg-secondary">
            <SafeImage
              src={article.image}
              alt={headline}
              loading="eager"
              className="mx-auto max-h-[520px] w-full object-contain"
              fallback={<span />}
            />
          </div>
        )}

        {bodyRemainsKorean && (
          <div
            role="note"
            className="mb-6 flex max-w-[68ch] items-start gap-2.5 rounded-lg border border-border bg-secondary/60 px-3.5 py-2.5 text-xs text-muted-foreground"
          >
            <Languages className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/70" aria-hidden="true" />
            <span>
              English translation is temporarily unavailable for this release — displaying the original Korean press text.
            </span>
          </div>
        )}

        {hasBody ? (
          <div
            lang={bodyRemainsKorean ? "ko" : undefined}
            className="cms-body max-w-[68ch] text-[16px] leading-[1.75]"
            dangerouslySetInnerHTML={{ __html: body }}
          />
        ) : (
          <EmptyState
            title="No body text"
            description="This release was published without an article body. Open it on pbatour.org for the original."
          />
        )}

        {(newerItem || olderItem) && (
          <nav
            aria-label="Adjacent press releases"
            className="mt-10 grid gap-3 border-t border-border pt-6 sm:grid-cols-2"
          >
            {newerItem && newerTitle ? (
              <Link
                href={`/news/${newerItem.SEQ}`}
                className="group flex flex-col justify-between gap-1 rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/25 hover:no-underline"
              >
                <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <ArrowLeft className="h-3 w-3 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
                  Newer release
                </span>
                <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:underline">
                  {splitNewsHeadline(newerTitle).headline}
                </span>
              </Link>
            ) : (
              <div className="hidden sm:block" />
            )}
            {olderItem && olderTitle ? (
              <Link
                href={`/news/${olderItem.SEQ}`}
                className="group flex flex-col justify-between gap-1 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-foreground/25 hover:no-underline sm:text-right"
              >
                <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground sm:justify-end">
                  Older release
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
                <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:underline">
                  {splitNewsHeadline(olderTitle).headline}
                </span>
              </Link>
            ) : null}
          </nav>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <TextLink href="/news">Back to newsroom</TextLink>
          <a
            href="https://www.pbatour.org/en/media/press/index"
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:min-h-0"
          >
            Press archive on pbatour.org
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only"> (opens in new tab)</span>
          </a>
        </div>

        {related.length > 0 && (
          <section className="mt-10">
            <h2 className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {sameCategoryRelated ? `More ${tag.label} coverage` : "More from the association"}
            </h2>
            <div className="mt-3 divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-card">
              {related.map((item, index) => {
                const relSplit = splitNewsHeadline(
                  relatedTitles[index] || stripTags(item.TITLE),
                  stripTags(item.CONTENT).slice(0, 600),
                );
                return (
                  <Link
                    key={item.SEQ}
                    href={`/news/${item.SEQ}`}
                    className="group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-accent/50 hover:no-underline"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground group-hover:underline">
                        {relSplit.headline}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider",
                            circuitTone(relSplit.tag.label).badge,
                          )}
                        >
                          {relSplit.tag.label}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {fmtDate(item.VIEW_DATE)}
                        </span>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </article>
    </>
  );
}

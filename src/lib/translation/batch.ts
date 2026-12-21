import { cacheKey, readMemory, sharedTranslation, writeMemory } from "./cache.ts";
import { hasKorean, validEnglish } from "./html.ts";
import type { createProviders } from "./providers.ts";

const DEFAULT_BATCH_BUDGET_MS = 20_000;

async function mapConcurrent<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function runner() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => runner()));
  return results;
}

async function sharedBatch(provider: string, texts: string[], translate: () => Promise<string[] | null>) {
  try {
    return await sharedTranslation(cacheKey(provider, JSON.stringify(texts)), async () => {
      const batch = await translate();
      if (!batch || batch.length !== texts.length || batch.some(line => !validEnglish(line))) {
        throw new Error("TRANSLATE_INCOMPLETE");
      }
      return batch;
    });
  } catch {
    return null;
  }
}

/**
 * Translate a list of strings using provider-enforced 1:1 per-item mappings
 * (Google v2 / DeepL batch arrays, or per-item calls for single-string
 * providers) with a render budget so callers like the home page never
 * block on slow external translation.
 */
export async function translateManyKoToEn(
  providers: ReturnType<typeof createProviders>,
  translateKoToEn: (text: string) => Promise<string>,
  texts: string[],
): Promise<string[]> {
  if (texts.length === 0) return [];
  if (process.env.PBA_OFFLINE === "1") return texts;

  const results = [...texts];
  const uniqueMissing: string[] = [];
  const positionsByText = new Map<string, number[]>();

  for (let i = 0; i < texts.length; i += 1) {
    const t = texts[i];
    if (!t || !hasKorean(t)) continue;
    const hot = readMemory(cacheKey("txt", t));
    if (hot !== undefined) {
      results[i] = hot;
      continue;
    }
    const list = positionsByText.get(t);
    if (list) {
      list.push(i);
    } else {
      positionsByText.set(t, [i]);
      uniqueMissing.push(t);
    }
  }

  if (uniqueMissing.length === 0) return results;

  const assign = (source: string, translated: string) => {
    const positions = positionsByText.get(source);
    if (!positions) return;
    for (const pos of positions) results[pos] = translated;
  };

  const deadline = Date.now() + DEFAULT_BATCH_BUDGET_MS;

  const work = (async () => {
    const batches = [
      ["google-v1", process.env.GOOGLE_TRANSLATE_API_KEY, providers.translateViaGoogleApiBatch],
      ["deepl-v1", process.env.DEEPL_API_KEY, providers.translateViaDeepLBatch],
    ] as const;
    for (const [provider, rawKey, translate] of batches) {
      const apiKey = rawKey?.trim();
      if (!apiKey || Date.now() >= deadline) continue;
      const batch = await sharedBatch(provider, uniqueMissing, () => translate(uniqueMissing, apiKey, deadline));
      if (!batch) continue;

      uniqueMissing.forEach((text, i) => {
        writeMemory(cacheKey("txt", text), batch[i]);
        assign(text, batch[i]);
      });
      return;
    }

    if (Date.now() >= deadline) return;
    await mapConcurrent(uniqueMissing, 2, async (item) => {
      if (Date.now() >= deadline) return;
      const translated = await translateKoToEn(item);
      assign(item, translated);
    });
  })().catch(() => undefined);

  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    work,
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, DEFAULT_BATCH_BUDGET_MS);
    }),
  ]);
  if (timer) clearTimeout(timer);
  return [...results];
}

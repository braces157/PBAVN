import { Agent as HttpsAgent, request as httpsRequest } from "node:https";
import { createArticleTranslators } from "./translation/articles.ts";
import { translateManyKoToEn } from "./translation/batch.ts";
import { cachedTranslator } from "./translation/cache.ts";
import { REQUEST_TIMEOUT_MS } from "./translation/health.ts";
import { translateHtmlNodes } from "./translation/html.ts";
import { createProviders, type TranslationRequest } from "./translation/providers.ts";

export { extractArticleLead } from "./translation/articles.ts";
export { hasKorean } from "./translation/html.ts";

const ALLOWED_TRANSLATE_HOSTS = new Set([
  "translate.googleapis.com",
  "simplytranslate.org",
  "api.mymemory.translated.net",
  "translation.googleapis.com",
  "api-free.deepl.com",
  "api.deepl.com",
  "generativelanguage.googleapis.com",
]);

function assertAllowedTranslateUrl(url: string): URL {
  const parsed = new URL(url);
  if (parsed.username || parsed.password) {
    throw new Error("TRANSLATE_CREDENTIALS_DISALLOWED");
  }
  if (parsed.protocol !== "https:") {
    throw new Error(`TRANSLATE_DISALLOWED_PROTOCOL_${parsed.protocol}`);
  }
  if (parsed.port && parsed.port !== "443") {
    throw new Error(`TRANSLATE_DISALLOWED_PORT_${parsed.port}`);
  }
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_TRANSLATE_HOSTS.has(host)) {
    throw new Error(`TRANSLATE_DISALLOWED_HOST_${host}`);
  }
  return parsed;
}

const translateAgent = new HttpsAgent({
  keepAlive: true,
  maxSockets: 4,
  rejectUnauthorized: true,
});

const httpsJsonRequest: TranslationRequest = (url, options) => {
  return new Promise((resolve, reject) => {
    let target: URL;
    try {
      target = assertAllowedTranslateUrl(url);
    } catch (err) {
      reject(err);
      return;
    }
    let settled = false;
    let timer: NodeJS.Timeout | undefined;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      fn();
    };

    const req = httpsRequest(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || 443,
        path: `${target.pathname}${target.search}`,
        method: options.method ?? "GET",
        agent: translateAgent,
        headers: {
          "User-Agent": "Mozilla/5.0",
          ...(options.body
            ? {
                "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                "Content-Length": Buffer.byteLength(options.body),
              }
            : {}),
          ...options.headers,
        },
      },
      (res) => {
        const MAX_TRANSLATE_BYTES = 2 * 1024 * 1024;
        const chunks: Buffer[] = [];
        let received = 0;
        res.on("data", (chunk: Buffer) => {
          received += chunk.length;
          if (received > MAX_TRANSLATE_BYTES) {
            const err = new Error("TRANSLATE_TOO_LARGE");
            res.destroy(err);
            finish(() => reject(err));
            return;
          }
          chunks.push(chunk);
        });
        res.on("error", (err) => finish(() => reject(err)));
        res.on("close", () => {
          if (!res.complete) {
            finish(() => reject(new Error("TRANSLATE_INCOMPLETE")));
          }
        });
        res.on("end", () => {
          if (!res.complete) {
            finish(() => reject(new Error("TRANSLATE_INCOMPLETE")));
            return;
          }
          finish(() =>
            resolve({
              status: res.statusCode ?? 0,
              body: Buffer.concat(chunks).toString("utf8"),
            }),
          );
        });
      },
    );

    // Start the deadline before the agent assigns a socket so queued calls time out on budget.
    const timeoutMs =
      options.timeoutMs !== undefined
        ? Math.max(1, Math.min(REQUEST_TIMEOUT_MS, options.timeoutMs))
        : REQUEST_TIMEOUT_MS;
    timer = setTimeout(() => {
      const err = new Error("TRANSLATE_TIMEOUT");
      req.destroy(err);
      finish(() => reject(err));
    }, timeoutMs);

    req.on("error", (err) => finish(() => reject(err)));
    if (options.body) req.write(options.body);
    req.end();
  });
};

const providers = createProviders(httpsJsonRequest);
export const translateKoToEn = cachedTranslator("txt", providers.translateSingleRaw);
const translateMany = (texts: string[]) => translateManyKoToEn(providers, translateKoToEn, texts);
export const translateHtmlKoToEn = cachedTranslator("html", html => translateHtmlNodes(html, translateMany));

export const { translateArticleFull, translateArticleSummaries, translatePlainTitles } =
  createArticleTranslators(translateKoToEn, translateHtmlKoToEn, translateMany);

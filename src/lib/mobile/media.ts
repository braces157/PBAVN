import { getGalleries, getPressDetail, getPressList, getVideos } from "@/lib/pba/api";
import { asset, isRealAsset } from "@/lib/pba/http";
import { eventArtUrl } from "@/lib/event-art";
import { normalizeArticle } from "@/lib/normalize";
import { translateArticleFull, translateArticleSummaries, translatePlainTitles } from "@/lib/translate";
import { dedupeLeadingBodyImage, sanitizeCmsHtml } from "@/lib/sanitize";
import { dedupeLeadingBodyHeadline, detectNewsCategory, harmonizeBodyNamesWithHeadline } from "@/lib/news";
import { fmtDate, safeHttpUrl, stripTags, youtubeId } from "@/lib/format";
import { CIRCUITS, ENDPOINTS, UMB_ENDPOINTS, UMB_VS_PBA_RULES } from "@/lib/reference";
import { filter, join, link, metric, opt, pageNo, pick, type Page, type Params, type Row } from "./presentation";

export async function news(q: Params): Promise<Page> {
  const views = [opt("news","News"), opt("videos","Videos"), opt("gallery","Gallery")];
  const { value: view, label } = pick(views,q.view);
  const page = pageNo(q);
  const size = 12;
  const rows: Row[] = [];
  let more = false;
  if (view === "news") {
    const press = await getPressList(page,size);
    const items = await translateArticleSummaries(press.list.map(normalizeArticle),160);
    for (const article of items) rows.push({
      title: article.title, subtitle: join(fmtDate(article.date),detectNewsCategory(article.title).label),
      image: article.image, note:article.summary, to:link("article",{ id:article.seq }),
    });
    more = press.total > size * page;
  } else if (view === "videos") {
    const videos = await getVideos(page,size);
    const titles = await translatePlainTitles(videos.map(v => v.TITLE || v.VIDEO_NAME_EN || v.VIDEO_NAME || ""));
    videos.forEach((v,i) => {
      const yt = youtubeId(v.VIDEO_URL);
      rows.push({ title:stripTags(titles[i] || v.TITLE),subtitle:"PBA TV",
        image:yt ? "https://i.ytimg.com/vi/" + yt + "/hqdefault.jpg" : eventArtUrl(asset(v.IMAGE_FILE_PATH),768),
        to:yt ? "https://www.youtube.com/watch?v=" + yt : safeHttpUrl(v.VIDEO_URL) ?? undefined });
    });
  } else {
    const photos = await getGalleries(page,size);
    const titles = await translatePlainTitles(photos.map(v => v.TITLE || ""));
    photos.forEach((v,i) => {
      const raw = isRealAsset(v.IMAGE_FULL_PATH) ? asset(v.IMAGE_FULL_PATH) : null;
      rows.push({ title:stripTags(titles[i] || v.TITLE), subtitle:fmtDate(v.VIEW_DATE),
        image:eventArtUrl(raw,1200) ?? raw, to:raw ?? undefined });
    });
  }
  const actions = [];
  if (page > 1) actions.push({ title:"Newer",to:link("news",{view,page:page-1}) });
  if (page < 250 && (more || rows.length === size)) actions.push({ title:"Older",to:link("news",{view,page:page+1}) });
  return { title:"Newsroom",subtitle:"Page " + page, filters:[filter("view","Media",view,views,["page"])],
    actions,sections:[{ title:label,kind:"story",rows }] };
}

export async function article(q: Params): Promise<Page> {
  const raw = await getPressDetail(q.id!);
  if (!raw) return { title:"Article",sections:[],empty:"This release is unavailable." };
  const normalized = normalizeArticle(raw);
  const sanitized = sanitizeCmsHtml(normalized.body);
  const translated = q.view === "original" ? { article:normalized,body:sanitized } : await translateArticleFull(normalized,sanitized);
  const { title, image, views, date } = translated.article;
  const body = dedupeLeadingBodyHeadline(harmonizeBodyNamesWithHeadline(title,
    dedupeLeadingBodyImage(sanitizeCmsHtml(translated.body),image)), title);
  const rows: Row[] = [];
  for (const part of body.split(/(<img\s[^>]*>)|<br\s*\/?>|<\/(?:p|div|h[1-6]|blockquote|li)>/gi)) {
    if (!part) continue;
    const img = part.match(/^<img\s[^>]*?src="([^"]+)"/i)?.[1];
    if (img) {
      // Sanitized CMS images may already point at the website's resized photo route.
      const src = img.replace(/&amp;/g,"&");
      if (src.startsWith("/api/photo?")) rows.push({ title:"",image:src });
      else {
        const url = safeHttpUrl(src);
        if (url?.startsWith("https://")) rows.push({ title:"", image:eventArtUrl(url,1200) });
      }
    } else {
      const text = stripTags(part);
      if (text) rows.push({ title:text });
    }
  }
  const lead = rows.findIndex(row => row.image);
  const cover = image || (lead >= 0 ? rows.splice(lead,1)[0].image : null);
  return { title, image:cover, subtitle:join(fmtDate(date),metric(views) + " views"),
    filters:[filter("view","Language",q.view === "original" ? "original" : "en",[opt("en","English"),opt("original","Original")])],
    sections:[{ title:detectNewsCategory(title).label,kind:"story", rows }] };
}

export async function about(q: Params): Promise<Page> {
  const views = [opt("rules","Rules"),opt("glossary","Glossary"),opt("sources","Sources")];
  const view = pick(views,q.view).value;
  const page: Page = { title:"About PBA Hub", subtitle:"Independent coverage of professional three-cushion billiards.",
    filters:[filter("view","Reference",view,views)],sections:[] };
  if (view === "sources") {
    page.actions = [{ title:"PBA Tour",to:"https://www.pbatour.org/en/index" },{ title:"UMB",to:"https://www.umb-carom.org/" }];
    page.sections = [
      { title:"Circuits",rows:CIRCUITS.map(c=>({title:c.name,subtitle:c.blurb,to:link("calendar",{league:c.code})})) },
      { title:"How the data reaches you",kind:"story",rows:[
        { title:"PBA Hub reads public schedules, official score terminals and UMB records on the server. Results are normalized, translated where available and cached by data type. Scoring delays and corrections are possible." },
        { title:"Live results refresh more often than historical records. An outage may leave a previous score visible until the source returns." },
      ] },
      ...[ENDPOINTS, UMB_ENDPOINTS].map((items,i)=>({ title:i ? "UMB, SOOP and Cuesco" : "PBA data",
        rows:items.map(e=>({title:e.what,subtitle:e.path})) })),
    ];
  } else if (view === "glossary") {
    page.sections = [{ title:"Reading a match",rows:[
      {title:"AVG · Average",subtitle:"Points scored divided by innings played."},
      {title:"HR · High run",subtitle:"Most points scored in a single visit."},
      {title:"INN · Innings",subtitle:"The player’s visits to the table."},
      {title:"SO · Shootout",subtitle:"The tiebreak after a tied match. It can decide the winner without changing the set score."},
      {title:"Perfect Q",subtitle:"A set cleared in one visit, typically 15 points in PBA or 11 in LPBA."},
      {title:"Welcome Top Ranking",subtitle:"The highest single-match average in a tournament (₩4 million)."},
      {title:"World Championship",subtitle:"The top 32 by season prize money advance to eight groups of four, then a round of 16."},
      {title:"Promotion and retention",subtitle:"The top 20 on the Dream Tour earn promotion. Around 60 PBA players keep their cards by ranking points. Other players enter Q-School."},
    ] }];
  } else {
    page.sections = [
      { title:"PBA and UMB",rows:UMB_VS_PBA_RULES.map(r=>({title:r.rule,subtitle:"PBA · " + r.pba,note:"UMB · " + r.umb})) },
      { title:"Round formats",rows:[
        {title:"PBA",subtitle:"Rounds of 128 and 64 use four sets to 15. A 2–2 tie goes to a shootout. From the round of 32 through the quarter-finals the format is best of five, then best of seven."},
        {title:"LPBA",subtitle:"Early rounds use 25 points or 50 minutes, with high runs and then lag deciding ties. From the round of 32, sets go to 11 with a deciding set to 9. The final is best of seven."},
        {title:"Team League",subtitle:"First to four games. A 4–0, 4–1 or 4–2 win earns three points. At 4–3, the winner receives two and the loser one. Round winners qualify for the playoffs, with wild cards decided by overall standings."},
        {title:"Team order",subtitle:"Men’s doubles to 11, women’s doubles to 9, men’s singles to 15, mixed doubles to 9, men’s singles to 11, women’s singles to 9 and men’s singles to 11."},
      ] },
    ];
  }
  return page;
}

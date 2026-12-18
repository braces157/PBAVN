import { parseSets, parseSetInnings } from "../../src/lib/pba/scoreboard-parse.ts";
import { writeFile, rename } from "node:fs/promises";

const base = "https://app.pbatour.org/mob/contest_new/";
async function html(path) {
  const res = await fetch(base + path, {
    headers: { Referer: base + "admin_en/live_info.asp", "X-Requested-With": "XMLHttpRequest" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error('PBA returned ' + res.status);
  return res.text();
}
for (const code of process.argv.slice(2)) {
  if (!/^\d+$/.test(code)) throw new Error("Expected a numeric PSTCode");
  const sets = parseSets(await html("admin_en/live_info_setview.asp?PSTCode=" + code + "&LangCode=en"));
  if (!sets.length) throw new Error("No sets found for " + code);
  for (const set of sets) {
    if (!set.pcgmCode) throw new Error("Missing set identifier");
    const record = await html("code_behind/contest_result_set_record.asp?PCGMCode=" + set.pcgmCode + "&LangCode=en");
    set.turns = parseSetInnings(record);
    if (!set.turns.rows.length) throw new Error("Missing innings for " + code);
  }
  const name = code + ".json";
  await writeFile(name + ".tmp", JSON.stringify({ code, sets }, null, 2));
  await rename(name + ".tmp", name);
}

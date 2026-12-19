import { after } from "next/server";

export function defer(work: () => Promise<void>) {
  const run = async () => {
    try { await work(); } catch { console.warn("Background cache task failed"); }
  };
  try {
    after(run);
  } catch {
    // CLI tools and isolated tests have no Next.js request context.
    void run();
  }
}

// Attach a rejection handler immediately, even if after() runs much later.
export function keepAlive(task: Promise<unknown>) {
  const settled = task.catch(() => undefined);
  defer(async () => { await settled; });
}

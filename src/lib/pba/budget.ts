// Keep a cold player directory or profile read from blocking a page or a live poll.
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

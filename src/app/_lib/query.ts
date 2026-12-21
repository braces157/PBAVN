type QueryValue = string | string[] | undefined;
export type SearchParams<Key extends string> = Promise<Partial<Record<Key, QueryValue>>>;

// Match URLSearchParams.get when a key occurs more than once.
export function scalar(value: QueryValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function readQuery<Key extends string>(searchParams: SearchParams<Key>) {
  const params = await searchParams;
  const result: Partial<Record<Key, string>> = Object.create(null);
  for (const key in params) {
    if (Object.hasOwn(params, key)) result[key] = scalar(params[key]);
  }
  return result;
}

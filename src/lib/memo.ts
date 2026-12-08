// Public library reads (published styles, packs, files, effects, tutorials) are the same for every visitor,
// so each server function keeps them for 60 s instead of asking the database on every page view.
// Admin changes show up within a minute, the same rule as publishedItems() in access.ts.
const store = ((globalThis as { __memo?: Map<string, { at: number; value: Promise<unknown> }> }).__memo ??= new Map());

export function memo<T>(key: string, load: () => Promise<T>, ttl = 60_000): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as Promise<T>;
  // Promise.resolve runs a lazy query builder once now; caching the builder itself re-ran it later on a closed connection.
  const value = Promise.resolve(load());
  store.set(key, { at: Date.now(), value });
  value.catch(() => store.delete(key)); // never keep a failure
  return value;
}

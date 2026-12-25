import { revalidateTag, updateTag } from "next/cache";

/**
 * Clears what is kept under a cache tag, from wherever a change runs: in a server action (the account site's own
 * screens) with `updateTag`, so whoever made the change sees it at once; in a route handler (the session routes the
 * company's other sites call), where Next.js refuses `updateTag`, by expiring it at once with `revalidateTag`.
 *
 * @example
 * expireTag(accountTag(accountId));
 */
export function expireTag(tag: string): void {
  try {
    updateTag(tag);
  } catch {
    revalidateTag(tag, { expire: 0 });
  }
}

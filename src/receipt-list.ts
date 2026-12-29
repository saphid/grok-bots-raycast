import type { Receipt } from "./sender";

// Keep memoized receipt rows when a refresh returns fresh copies of the same journal.
export function reuseUnchangedHistory(current: Receipt[], next: Receipt[]) {
  if (current.length !== next.length) return next;
  for (let i = 0; i < current.length; i++) {
    const a = current[i];
    const b = next[i];
    if (
      a.requestId !== b.requestId ||
      a.bot !== b.bot ||
      a.createdAt !== b.createdAt ||
      a.status !== b.status ||
      a.httpStatus !== b.httpStatus
    )
      return next;
  }
  return current;
}

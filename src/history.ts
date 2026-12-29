import { readReceipt, Receipt } from "./sender";

export interface Storage {
  getItem(key: string): Promise<string | undefined>;
  setItem(key: string, value: string): Promise<void>;
}
const key = "delivery-receipts-v1";
let writes: Promise<void> = Promise.resolve();

export async function loadHistory(storage: Storage): Promise<Receipt[]> {
  return parseHistory(await storage.getItem(key)).sort(newestFirst);
}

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

function newestFirst(a: Receipt, b: Receipt) {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

function parseHistory(raw: string | undefined): Receipt[] {
  if (raw === undefined) return [];
  // A corrupt journal must not silently become empty and lose uncertain IDs.
  const rows: unknown = JSON.parse(raw);
  if (!Array.isArray(rows)) throw new Error("Cannot read delivery history.");
  const receipts = rows.map((row) => readReceipt(row));
  if (receipts.some((row) => !row))
    throw new Error("Cannot read delivery history.");
  return receipts as Receipt[];
}

export function saveReceipt(
  storage: Storage,
  receipt: Receipt,
  mode: "update" | "before-send" = "update",
): Promise<Receipt[]> {
  // A delayed refresh must not overwrite a newer pending ID.
  const write = writes.then(async () => {
    const raw = await storage.getItem(key);
    const updated = readReceipt(receipt);
    if (!updated) throw new Error("Cannot save delivery receipt.");
    const rows = parseHistory(raw);
    const others = rows.filter((row) => row.requestId !== updated.requestId);
    const history = [updated, ...others].sort(newestFirst);
    // Earlier versions stored the last checked receipt first regardless of date.
    if (
      mode === "update" &&
      history[0] !== updated &&
      rows[0]?.requestId === updated.requestId &&
      raw === JSON.stringify([updated, ...others])
    )
      return history;
    const next = JSON.stringify(history);
    if (mode === "before-send" || next !== raw)
      await storage.setItem(key, next);
    return history;
  });
  writes = write.then(
    () => {},
    () => {},
  );
  return write;
}

// Journal first. Failure here must prevent transmission entirely.
export async function deliver(
  storage: Storage,
  pending: Receipt,
  message: string,
  send: (pending: Receipt, message: string) => Promise<Receipt>,
): Promise<{ receipt: Receipt; history?: Receipt[] }> {
  await saveReceipt(storage, pending, "before-send");
  const receipt = await send(pending, message);
  try {
    const history = await saveReceipt(storage, receipt);
    return { receipt, history };
  } catch {
    /* Original unknown ID remains available for inspection. */
    return { receipt };
  }
}

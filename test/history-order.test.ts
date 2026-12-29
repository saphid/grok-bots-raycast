import assert from "node:assert/strict";
import { test } from "node:test";
import { loadHistory, saveReceipt, Storage } from "../src/history";
import { Receipt } from "../src/sender";
import { reuseUnchangedHistory } from "../src/receipt-list";

test("checking an older delivery does not displace a newer one in recent history", async () => {
  const data = new Map<string, string>();
  const storage: Storage = {
    getItem: async (key) => data.get(key),
    setItem: async (key, value) => {
      data.set(key, value);
    },
  };
  const older: Receipt = {
    requestId: "older-delivery",
    bot: "fleet",
    createdAt: "2026-11-08T00:00:00.000Z",
    status: "unknown",
  };
  const newer: Receipt = {
    ...older,
    requestId: "newer-delivery",
    status: "accepted",
    createdAt: "2026-11-08T01:00:00.000Z",
  };
  await saveReceipt(storage, older);
  await saveReceipt(storage, newer);
  const updated = { ...older, status: "accepted" } as const;
  const current = await saveReceipt(storage, updated);
  assert.deepEqual(current, [newer, updated]);
  assert.deepEqual(await loadHistory(storage), [newer, updated]);

  storage.setItem = async () => {
    assert.fail("Checking an unchanged receipt should not rewrite history");
  };
  assert.deepEqual(await saveReceipt(storage, newer), [newer, updated]);
  const refreshed = await saveReceipt(storage, updated);
  assert.deepEqual(refreshed, [newer, updated]);
  assert.equal(reuseUnchangedHistory(current, refreshed), current);

  data.set("delivery-receipts-v1", JSON.stringify([updated, newer]));
  assert.deepEqual(await saveReceipt(storage, updated), [newer, updated]);
});

test("only identical ordered receipt snapshots reuse the current list", () => {
  const first: Receipt = {
    requestId: "first",
    bot: "fleet",
    createdAt: "2026-11-08T00:00:00.000Z",
    status: "accepted",
    httpStatus: 200,
  };
  const second = { ...first, requestId: "second" };
  const current = [first, second];
  assert.equal(
    reuseUnchangedHistory(current, [{ ...first }, { ...second }]),
    current,
  );

  const changes: Partial<Receipt>[] = [
    { requestId: "third" },
    { bot: "other" },
    { createdAt: "2026-11-07T00:00:00.000Z" },
    { status: "unknown" },
    { httpStatus: 202 },
    { httpStatus: undefined },
  ];
  for (const next of [
    [second, first],
    [first],
    ...changes.map((change) => [{ ...first }, { ...second, ...change }]),
  ]) {
    assert.equal(reuseUnchangedHistory(current, next), next);
    assert.equal(reuseUnchangedHistory(next, current), current);
  }
});

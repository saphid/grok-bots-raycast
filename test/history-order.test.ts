import assert from "node:assert/strict";
import { test } from "node:test";
import { loadHistory, saveReceipt, Storage } from "../src/history";
import { Receipt } from "../src/sender";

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
  assert.deepEqual(await saveReceipt(storage, updated), [newer, updated]);
  assert.deepEqual(await loadHistory(storage), [newer, updated]);

  storage.setItem = async () => {
    assert.fail("Checking an unchanged receipt should not rewrite history");
  };
  assert.deepEqual(await saveReceipt(storage, newer), [newer, updated]);
  assert.deepEqual(await saveReceipt(storage, updated), [newer, updated]);

  data.set("delivery-receipts-v1", JSON.stringify([updated, newer]));
  assert.deepEqual(await saveReceipt(storage, updated), [newer, updated]);
});

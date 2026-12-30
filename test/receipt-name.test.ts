import assert from "node:assert/strict";
import { test } from "node:test";
import { receiptNameLookup } from "../src/receipt-name";

test("receipt titles keep the first matching name or the original alias", () => {
  const bots = [
    { alias: "fleet", name: "First" },
    { alias: "fleet", name: "Second" },
    { alias: "constructor", name: "Builder" },
  ];
  for (const indexed of [false, true]) {
    const lookup = receiptNameLookup(bots, indexed);
    assert.equal(lookup("fleet"), "First");
    assert.equal(lookup("constructor"), "Builder");
    assert.equal(lookup("removed"), "removed");
    assert.equal(receiptNameLookup([], indexed)("fleet"), "fleet");
  }
});

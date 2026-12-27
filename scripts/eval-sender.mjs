import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { run } from "node:test";

const list = /^list allowlists /;
const validation = /^validation prevents /;
const recovery = /^failed, truncated,/;
const status = /^unreadable status /;
const identity = "parse(result.stdout), pending.requestId, pending.bot";
const guards = [
  [
    list,
    "trust a valid Bot list after command failure",
    "result.code !== 0 || !Array.isArray(value)",
    "!Array.isArray(value)",
  ],
  [
    list,
    "treat malformed list output as an empty list",
    "const value = parse(result.stdout);",
    "const value = parse(result.stdout) ?? [];",
  ],
  [
    validation,
    "run before rejecting a blank message",
    "if (error) throw new Error(error);",
    'if (error) { await this.run(["send", pending.bot, "--id", pending.requestId], message); throw new Error(error); }',
  ],
  [
    recovery,
    "trust stdout on duplicate refusal",
    "[0, 2].includes",
    "[0, 1, 2].includes",
  ],
  [
    recovery,
    "accept another Bot's send receipt",
    identity,
    "parse(result.stdout), pending.requestId",
  ],
  [status, "trust stdout on failed status", "result.code === 0", "true"],
  [
    status,
    "accept another Bot's status",
    identity,
    "parse(result.stdout), pending.requestId",
  ],
  [
    recovery,
    "accept another request's send receipt",
    identity,
    "parse(result.stdout), undefined, pending.bot",
  ],
];

async function runBatches(cases, evaluate) {
  const size = Math.min(4, availableParallelism());
  const results = [];
  for (let i = 0; i < cases.length; i += size) {
    const batch = await Promise.allSettled(
      cases.slice(i, i + size).map(evaluate),
    );
    for (const result of batch) {
      if (result.status === "rejected") throw result.reason;
      results.push(result.value);
    }
  }
  return results;
}

const source = readFileSync("src/sender.ts", "utf8");
const history = readFileSync("src/history.ts");
const tests = readFileSync("test/sender.test.ts");
const boundary = "  async send(";
const parts = source.split(boundary);
assert.equal(parts.length, 2, "Expected one Sender.send method");
const checkout = process.cwd();
const root = mkdtempSync(resolve(tmpdir(), "grok-sender-"));
try {
  copyFileSync("tsconfig.json", join(root, "tsconfig.json"));
  process.env = { HOME: root, TMPDIR: root, PATH: process.env.PATH };
  process.chdir(root);

  async function detects(code, pattern) {
    const dir = mkdtempSync(join(root, "case-"));
    mkdirSync(join(dir, "src"));
    mkdirSync(join(dir, "test"));
    writeFileSync(join(dir, "src/history.ts"), history);
    writeFileSync(join(dir, "src/sender.ts"), code);
    const file = join(dir, "test/sender.test.ts");
    writeFileSync(file, tests);
    const events = run({
      files: [file],
      execArgv: ["--import", import.meta.resolve("tsx")],
      testNamePatterns: [pattern],
      timeout: 10000,
    });
    const results = [];
    for await (const { type, data } of events) {
      if (type === "test:stderr") process.stderr.write(data.message);
      if (type === "test:pass" || type === "test:fail") results.push(data);
    }
    assert.equal(results.length, 1, String(pattern));
    const [result] = results;
    assert.match(result.name, pattern);
    assert.ok(!result.skip && !result.todo, "Skipped: " + result.name);
    const error = result.details.error;
    if (!error) return false;
    if (error.cause?.code !== "ERR_ASSERTION") throw error;
    return true;
  }

  const controls = [...new Set(guards.map(([pattern]) => pattern))];
  await runBatches(controls, async (pattern) => {
    assert.equal(await detects(source, pattern), false, String(pattern));
  });

  console.log(controls.length, "clean controls passed");
  const results = await runBatches(
    guards,
    async ([pattern, name, before, after]) => {
      const variant = [...parts];
      const index = pattern === list || pattern === status ? 0 : 1;
      assert.equal(
        variant[index].split(before).length,
        2,
        "Stale fixture: " + name,
      );
      variant[index] = variant[index].replace(before, after);
      return { name, detected: await detects(variant.join(boundary), pattern) };
    },
  );
  let caught = 0;
  for (const { name, detected } of results) {
    if (detected) caught++;
    console.log(detected ? "caught" : "missed", name);
  }
  console.log(`${caught}/${guards.length} caught`);
  if (caught !== guards.length) process.exitCode = 1;
} finally {
  process.chdir(checkout);
  rmSync(root, { recursive: true, force: true });
}

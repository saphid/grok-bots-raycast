import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

const source = readFileSync("src/sender.ts", "utf8");
const boundary = "  async send(";
const parts = source.split(boundary);
assert.equal(parts.length, 2, "Expected one Sender.send method");
const checkout = process.cwd();
const root = mkdtempSync(join(tmpdir(), "grok-sender-"));
try {
  mkdirSync(join(root, "src"));
  mkdirSync(join(root, "test"));
  for (const file of ["tsconfig.json", "src/history.ts", "test/sender.test.ts"])
    copyFileSync(file, join(root, file));
  process.env = { HOME: root, TMPDIR: root, PATH: process.env.PATH };
  process.chdir(root);

  async function detects(code, pattern) {
    writeFileSync("src/sender.ts", code);
    const events = run({
      files: ["test/sender.test.ts"],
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

  const controls = new Set(guards.map(([pattern]) => pattern));
  for (const pattern of controls)
    assert.equal(await detects(source, pattern), false, String(pattern));

  console.log(controls.size, "clean controls passed");
  let caught = 0;
  for (const [pattern, name, before, after] of guards) {
    const variant = [...parts];
    const index = pattern === list || pattern === status ? 0 : 1;
    assert.equal(
      variant[index].split(before).length,
      2,
      "Stale fixture: " + name,
    );
    variant[index] = variant[index].replace(before, after);
    const detected = await detects(variant.join(boundary), pattern);
    if (detected) caught++;
    console.log(detected ? "caught" : "missed", name);
  }
  console.log(`${caught}/${guards.length} caught`);
  if (caught !== guards.length) process.exitCode = 1;
} finally {
  process.chdir(checkout);
  rmSync(root, { recursive: true, force: true });
}

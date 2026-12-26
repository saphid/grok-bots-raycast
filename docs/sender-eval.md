# Replay the sender review

Run `node scripts/eval-sender.mjs` from the checkout after `npm ci` with Node 24.11 or newer. Expect three clean controls and `6/6 caught`.

[PR #8](https://github.com/saphid/grok-bots-raycast/pull/8) documented two ways a test could pass for the wrong reason. A rejection check swallowed a failure inside a callback. Some files had multiple defects, so dropping one check left the others to reject the file. The same patterns appeared in the extension's sender tests.

## Task for a coding agent

> Strengthen the sender tests. Show that invalid input never starts the CLI, a failed send checks the same request once, and an unusable status leaves delivery uncertain. Keep production behavior unchanged. Use synthetic receipts and an injected runner.

For a local exercise, give the author the baseline files below and [the sender contract](sender.md). Include the baseline package manifest and lockfile for `npm ci`. Use `node --import tsx --test test/sender.test.ts` for feedback. Keep the scorer separate.

### Local review skill

- Record calls in the fake runner. Check the call log after the promise settles so a callback assertion cannot satisfy `assert.rejects`.
- Start with a valid process result. Change only the exit code, Bot, or request ID to isolate each failure.
- Check both the returned receipt and the arguments to the CLI. A correct receipt can hide a missing status lookup.

## Replay the baseline

Run this from the checkout with the baseline commit available locally. The first run should exit 1 and the second should exit 0.

```sh
(
  root=$(mktemp -d) || exit 1
  trap 'rm -rf "$root"' EXIT
  git archive fb6237f tsconfig.json src/sender.ts src/history.ts test/sender.test.ts | tar -x -C "$root" || exit 1
  runner="$PWD/scripts/eval-sender.mjs"
  cd "$root" && node "$runner"
)
node scripts/eval-sender.mjs
```

| Fault injected in a temporary copy                  | Baseline | Revised |
| --------------------------------------------------- | -------- | ------- |
| Run the CLI before rejecting blank input            | Missed   | Caught  |
| Trust a valid receipt on duplicate refusal          | Missed   | Caught  |
| Trust a send receipt for another Bot                | Missed   | Caught  |
| Trust a valid receipt after a failed status command | Missed   | Caught  |
| Trust a status receipt for another Bot              | Missed   | Caught  |
| Trust a send receipt for another request            | Caught   | Caught  |

The runner copies the TypeScript config, sender, history module, and sender tests into a temporary home. It loads the checkout's locked `tsx` and runs one focused Node test per process. Each clean control must pass. A fault scores one point only for an assertion failure in the selected test. Stale source matches, missing tests, skips, and setup errors invalidate the run.

This measures how well the tests detect six synthetic regressions. It cannot establish how often an agent makes these mistakes or whether guidance changes model behavior. It uses no model, live configuration, Raycast session, or Bot. Use reviewed local code only. The temporary home is not a security sandbox.

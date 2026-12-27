# Replay the sender review

Run `node scripts/eval-sender.mjs` from the checkout after `npm ci` with Node 24.11 or newer. Expect four clean controls and `8/8 caught`.

[PR #8](https://github.com/saphid/grok-bots-raycast/pull/8) documented two ways a test could pass for the wrong reason. A rejection check swallowed a failure inside a callback. Some files had multiple defects, so dropping one check left the others to reject the file. The same patterns appeared in the extension's sender tests.

## Task for a coding agent

> Strengthen the sender tests. Distinguish a valid empty Bot list from a failed command or malformed output. Show that invalid input never starts the CLI, a failed send checks the same request once, and an unusable status leaves delivery uncertain. Keep production behavior unchanged. Use synthetic data and an injected runner.

For a local exercise, give the author the baseline files below and [the sender contract](sender.md). Include the baseline package manifest and lockfile for `npm ci`. Use `node --import tsx --test test/sender.test.ts` for feedback. Keep the scorer separate.

### Local review skill

- Record calls in the fake runner. Check the call log after the promise settles so a callback assertion cannot satisfy `assert.rejects`.
- Start with a valid process result. Change only the exit code, Bot, or request ID to isolate each failure.
- For `list`, pair a failed exit with a valid array. Pair malformed output with exit 0. Combining both defects lets either check hide the loss of the other.
- Check both the returned receipt and the arguments to the CLI. A correct receipt can hide a missing status lookup.

## Replay the baseline

Run this from the checkout with the baseline commit available locally. The baseline should print `1/8 caught` and exit 1. The revised tests should print `8/8 caught` and exit 0.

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
| Trust a valid Bot list after command failure        | Missed   | Caught  |
| Treat malformed list output as an empty list        | Missed   | Caught  |
| Run the CLI before rejecting blank input            | Missed   | Caught  |
| Trust a valid receipt on duplicate refusal          | Missed   | Caught  |
| Trust a send receipt for another Bot                | Missed   | Caught  |
| Trust a valid receipt after a failed status command | Missed   | Caught  |
| Trust a status receipt for another Bot              | Missed   | Caught  |
| Trust a send receipt for another request            | Caught   | Caught  |

The runner copies the TypeScript config into a temporary home and uses the checkout's locked `tsx`. Each case gets its own copy of the sender, history module, and tests. The runner starts up to four cases at a time, one focused Node test per process. All clean controls must pass before the fault cases start.

Results appear in table order. A fault scores one point only for an assertion failure in the selected test. Stale source matches, missing tests, skips, and setup errors invalidate the run.

This measures how well the tests detect eight synthetic regressions. It cannot establish how often an agent makes these mistakes or whether guidance changes model behavior. It uses no model, live configuration, Raycast session, or Bot. Use reviewed local code only. The temporary home is not a security sandbox.

# Architecture

Kukátko is one static HTML file, `public/index.html`. There is no build step, no framework and no network access. The file has four parts:

1. Styles.
2. `<script id="fzstd">`: the vendored [fzstd](https://github.com/101arrowz/fzstd) library that decompresses `.jsonl.zst` files. Do not edit it.
3. `<script id="parser">`: pure functions without DOM access. They are exported through `module.exports` so that the tests can run them in Node.
4. `<script id="ui">`: the interface, one IIFE.

## From file to session

```
file ──► detectFormat(text) ──► parseRollout (Codex) ─┐
                             └► parseClaude (Claude) ─┴► session object S ──► UI tabs
```

- `detectFormat(text)` looks at the first records. Codex records have `type` plus `payload`; Claude Code records carry `sessionId` or `uuid` on every line.
- `parseSession(text, fileName)` picks the parser.
- `parseHead(text)` reads only the beginning of a file for the session list (title, model, folder, parent session). It also returns `format`, and files that match neither format are hidden from the list.

## The session object

Both parsers return the same shape. The UI never reads raw records, so a new agent only needs a new parser plus a few labels.

| Field | Meaning |
|---|---|
| `agent` | `'codex'` or `'claude'`. The UI uses it for wording, pricing source and agent specific panels. |
| `meta` | Normalised session metadata: `id`, `cwd`, `cli_version`, `originator`, `timestamp`, `parent_thread_id` (subagents), `subKind`. |
| `turns` | One entry per user prompt (or other trigger) with model, effort, duration and abort state. |
| `calls` | One entry per model call: `ts`, `ms`, `turn`, `model`, `effort` and usage `u`. |
| `items` | Story entries in order: `turn`, `user`, `assistant`, `reasoning`, `cmd`, `mcp`, `file`, `call`, `compaction`, `aborted`, `inject`, `apierror` and more. |
| `context` | The parts the model received before its first call (system prompt, tools, instructions, skills catalog, first prompt), with text and estimated tokens. |
| `laterInjects` | Context parts the harness added later in the session. |
| `hist` | The context history used for the replay (see below). |
| `compactions`, `subagents`, `spawns`, `errors` | Derived lists for the story, rail and KPIs. |
| `skillCatalog`, `deferredTools`, `tools` | Parsed catalog of skills, deferred tool names and full tool definitions. |
| `windowSize`, `compactAt` | Context window in tokens and the fraction where the agent compacts automatically (`null` when unknown). |
| `stats` | Counters: commands, failures, MCP calls, skills used, reasoning blocks and so on. |
| `unknown`, `recordErrors`, `errorTypes` | Record types the parser does not know and records it had to skip. |

### Usage `u`

Every call has the same usage fields regardless of the agent:

| Field | Codex | Claude Code |
|---|---|---|
| `input` | `input_tokens` | `input_tokens + cache_creation_input_tokens + cache_read_input_tokens` |
| `cached` | `cached_input_tokens` | `cache_read_input_tokens` |
| `cacheWrite` | `cache_write_input_tokens` | `cache_creation_input_tokens` |
| `cacheWrite1h` | (none) | `cache_creation.ephemeral_1h_input_tokens` |
| `output` | `output_tokens` (includes reasoning) | `output_tokens` (includes thinking) |
| `reasoning` | `reasoning_output_tokens` | `output_tokens_details.thinking_tokens` |
| `webSearch`, `fast`, `geoUS` | (none) | server web searches, fast mode, US inference geography |

`callCost(u, model, opts)` prices one call with the `PRICING` table: fresh input, cache reads, cache writes (5 minute and 1 hour rates), output, optional long context rates (`longFrom`, default `LONG_CONTEXT_FROM`) and fees for server web search. `opts.table` lets the UI price with an edited copy of the table.

## Reconstructing the context window

The logs record how many input tokens each call had, but not which part of the prompt they came from. Kukátko rebuilds that from the order of records.

Each `hist` entry is one piece of the prompt (a message, a tool result, the tool definitions, a reasoning block) with:

- `cat`: the category used for colours (`sys`, `tools`, `skills`, `agents`, `mem`, `user`, `assistant`, `reasoning`, `work`, `subagent`, `compaction`, `inherited`, `other`).
- `w`: a weight, normally the number of characters.
- `out`: whether the model produced it. Output of call `k` enters the context at call `k + 1`.
- `inFrom` / `removedAt`: the first call that sees it and the first call that no longer does (compaction, model switch).

`sizeHistory(S)` then assigns tokens:

1. Outputs of call `k` share exactly its `output_tokens`; reasoning entries get the reasoning tokens.
2. New inputs before call `k` share whatever is left of `input_tokens(k)` after subtracting everything already alive, proportionally to their weights.
3. If the alive entries already exceed the input (the agent removed something the log does not show), the new entries keep a character based estimate and the call gets a negative `residual`. The replay normalises each frame to the real input, so the breakdown stays approximate but the totals are exact.

`contextAt(S, k)` returns the entries alive at call `k` in request order. `tests/test_parser.js` checks that their sum matches the logged input of every call.

Compaction removes every alive entry except those marked `keep` (Claude Code system prompt and tools) and messages the agent explicitly preserved, then adds the summary. In Claude Code a model switch also removes earlier reasoning blocks, because the API drops thinking blocks written by another model.

### Context per turn in the story

Each turn in the story has a collapsed "Kontext" row under its heading (`turnCtxRow`, `turnCtxBody`). Collapsed, it shows how full the window was at the first and the last call of the turn and how much the context grew since the last call of the previous turn. Expanded, it shows the breakdown by category at the last call of the turn (`compAt(S, k)`, a sum over `contextAt`) with the change per category, and the `hist` entries the turn added: inputs with `inFrom` between the first and the last call of the turn, outputs whose `callOut` falls in that range. Loaded pieces (prompts, harness reminders, CLAUDE.md, skill bodies) can be expanded to their text or jump to the step; work is summed up with the largest tool outputs listed. The turn with call 0 lists the initial context (`S.context`) instead of its raw entries. The body is rendered on first open and the open state survives filtering.

Entries that carry text without a story item (Claude Code reminders inside tool results, interruption notices, command output) keep it in `e.text`.

## Subagents

Subagents live in separate files. In the list view, `relink()` connects them through `meta.parent_thread_id`. When a session opens, `loadChildren()` reads the matching files, parses them with the same parser and attaches them as `S.children`. The replay merges child calls into the timeline by timestamp, the cost tab adds their cost, and the story shows a card under the turn that spawned them.

Children are numbered by start time (`kidNo`, shown as `#1`, `#2`, ...) because Claude Code subagents of the same type share a name. The last opened main session is kept in `state.family` together with its parsed children, so the agent bar under the title switches between the main agent and its subagents without parsing again. A subagent's back link leads to its main agent, not to the list. In the list, subagent rows are grouped under their main session when they are shown.

## Browser history

The start page, the list and each opened session are browser history entries (`navPush`, `popstate`), so the browser's back and forward buttons, mouse buttons and keyboard shortcuts work. Entries hold only a view and a session id; the files stay in the page's memory, so going back does not read anything again. The list entry remembers its page and scroll position. Kukátko's own back links (to the list, to the main agent) step back in history when they lead to the previous entry, so moving around does not pile up entries. After a reload the loaded files are gone and history falls back to the start page.

## Full screen replay

`rpFs()` toggles `state.rpFs`, requests browser full screen and adds the `fs` class to the replay wrapper. The same elements are reused: `display: contents` on the player and the stage lets one CSS grid place the controls on top, the context and the side panels in the middle and the timeline at the bottom. The story panel (`renderFeed`, `updFeed`) lists the main items of the session. An item belongs to the call that produced it (model output) or to the call that received it (prompts and other input), so the panel highlights what the model did in the current step and, more faintly, what arrived as its input.

## Adding another agent

1. Write `parseX(text, fileName)` in the parser script that returns the session object described above. Reuse `sizeHistory`, `contextAt`, `toolNames`, `skillsIn` and `textOf`.
2. Extend `detectFormat`, `parseSession` and `parseHead`, and teach `idFromName` the file naming.
3. Add the models to `PRICING` with a dated source comment, and a context window table or function.
4. Add context part kinds to `KINDS` (label and category).
5. In the UI, extend `agentName`, `priceSrc`, `isClaude` style checks and the paths card on the start page.
6. Add a synthetic fixture to `tests/fixtures/`, checks to `tests/smoke.js` and an independent counter to `tests/test_parser.js`.
7. Document the format in `docs/<agent>.md`.

## Browser storage

The page stores only small preferences in `localStorage`, never session content: `cv-theme` (light or dark, written only after the user switches; until then the page follows the system setting), `cv-mode` (simple or detailed view) and `cv-pins` (pinned sessions as `{ sessionId: pinnedAtMs }`). Pinned sessions are listed first, most recently pinned on top.

## Robustness rules

- An unknown record type is skipped and counted in `S.unknown`.
- A record in an unexpected shape is skipped and counted in `S.recordErrors`; the rest of the session still loads.
- Formatted context views fall back to the raw text when the structure does not match.
- A tab that throws shows an error card; the other tabs keep working.

## Tests

- `node tests/smoke.js`: syntax of all scripts, no long dashes, CSP, and both parsers on the synthetic fixtures. Runs in CI.
- `node tests/test_parser.js`: the latest 40 Codex sessions in `~/.codex/sessions` against an independent count. `ZST=1 N=2000` includes compressed files.
- `CLAUDE=1 node tests/test_parser.js`: the latest 40 Claude Code sessions in `~/.claude/projects` (`N=` for more).

The local tests read real sessions and never send anything anywhere. They only run on a developer machine.

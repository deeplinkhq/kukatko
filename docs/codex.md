# OpenAI Codex

Kukátko reads the session logs ("rollouts") of OpenAI Codex, both the desktop app and the terminal CLI. This page describes what was verified on Codex CLI versions up to 0.171 (December 2026). The format is not officially documented and changes between versions; the parser skips what it does not know.

## Where sessions are stored

| | Path |
|---|---|
| macOS, Linux | `~/.codex/sessions` |
| Windows | `%USERPROFILE%\.codex\sessions` |
| Custom home | `$CODEX_HOME/sessions` |

Files are grouped by day:

```
~/.codex/sessions/2026/12/06/rollout-2026-12-06T10-15-00-<uuid>.jsonl
```

- The start time and the session id are part of the file name (`idFromName`, `dateFromName`).
- Sessions older than about a week are compressed to `.jsonl.zst`. Kukátko decompresses them in the browser (native `DecompressionStream('zstd')` where available, otherwise the bundled fzstd). When both `.jsonl` and `.jsonl.zst` exist, the uncompressed one wins.
- Subagents and automatic action reviews ("guardian", `codex-auto-review`) are separate rollout files in the same folders, so loading the whole `sessions` folder links them to their parent.

## Record format

Each line is `{ "timestamp", "type", "payload" }`.

| `type` | What it contains |
|---|---|
| `session_meta` | Session id, cwd, `originator` (desktop app, TUI, exec, IDE), `cli_version`, `base_instructions` (the system prompt), and for subagents `source.subagent` with the parent thread and `subagent_history_start_ordinal`. |
| `turn_context` | Model, reasoning effort, approval policy, cwd and collaboration mode for a turn. |
| `response_item` | What goes into the model request: `message` (developer, user, assistant), `additional_tools` (tool definitions), `reasoning` (encrypted, optional summary), `function_call` / `custom_tool_call` / `local_shell_call` / `web_search_call` / `tool_search_call` and their outputs, `agent_message` (messages between agents), `compaction`, `ghost_snapshot`. |
| `event_msg` | What happened: `task_started` (with `model_context_window`), `task_complete`, `turn_aborted`, `token_count`, `item_completed` (commands with exit codes, MCP calls, file changes, image views, web search, subagent activity), `thread_settings_applied`, `thread_name_updated`, `patch_apply_end` and more. |
| `token_usage_record` | Exact usage of one model call (since CLI 0.153.4). |
| `world_state` | Codex's own bookkeeping of what it injected: skill fingerprints, tool namespaces, size of the skills catalog. |
| `compacted` | A compaction with the replacement history. |
| `inter_agent_communication_metadata`, `realtime_item` | Multi agent metadata, voice mode. |

Developer messages carry `internal_chat_message_metadata_passthrough.content_item_kinds`, for example `permissions.instructions`, `host_skills.instructions`, `agents_md.instructions` or `user.text`. Kukátko maps these to the parts of the Context tab (`KINDS`). When the kind is missing it guesses from the text prefix (`PREFIXES`).

## How Kukátko reads it

- **Model calls**: one per `token_usage_record`. Older logs only have cumulative `token_count` events; Kukátko deduplicates them and marks the replay as approximate.
- **Turns**: `task_started` to `task_complete` or `turn_aborted`.
- **Context**: everything before the first user message is the initial context. Later developer messages appear under "Added during the conversation".
- **Skills**: the catalog comes from `<skills_instructions>` (lines `- name: description (file: rN/.../SKILL.md)` plus root aliases). A skill counts as used when a command or tool input reads its `SKILL.md`.
- **Subagents**: lines before `subagent_history_start_ordinal` are the parent's inherited history. They count towards the context but not towards the story or the cost.
- **Errors**: commands with a non zero exit code, failed MCP calls, failed scripts, failed patches and aborted turns.

## Context window

The log contains `model_context_window`. It is 95 % of the default window Codex configures for the model (`effective_context_window_percent`). `CODEX_WINDOWS` lists, per model, the default window in Codex, the maximum you can set with `model_context_window` in `config.toml`, and the window of the model in the API. The source is Codex's model catalog `~/.codex/models_cache.json`. Codex compacts automatically at roughly 85 to 93 % of the window, so Kukátko draws the compaction band at 90 % (`compactAt = 0.9`).

## Pricing

`PRICING` holds OpenAI API Standard tier prices in USD per million tokens with the date in `PRICING_DATE` and the source in the comment above the table (developers.openai.com/api/docs/pricing). Some models have higher rates for requests above 272,000 input tokens (`long`). `codex-auto-review` is not on the price list; OpenAI states it runs on GPT-5.4 at low reasoning effort, and on ChatGPT plans reviews are free, so the UI can count them as free.

On a ChatGPT plan you do not pay per token, you use plan limits, so the amounts are an API equivalent. The last `rate_limits` snapshot from `token_count` is shown in the Cost tab.

## What is not in the log

- The compaction summary, full reasoning and subagent prompts are encrypted.
- Retries and connection errors are only in `~/.codex/logs_2.sqlite`.
- Approvals and hook output are not written.
- The literal request is not stored; `codex debug prompt-input` prints its beginning.

## Codex settings that affect the logs

| Setting | Effect |
|---|---|
| `CODEX_HOME` | Moves `~/.codex`, including `sessions`. |
| `model_context_window` in `config.toml` | Larger window, visible as `model_context_window` in the log. |
| Reasoning summaries | When enabled, `reasoning` items carry a readable summary. |

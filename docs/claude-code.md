# Claude Code

Kukátko reads the session transcripts of Claude Code: the terminal CLI, the Code feature of the Claude desktop app, IDE extensions and SDK runs. This page describes what was verified on Claude Code 2.1.209 to 2.1.337 (December 2026). The transcript format is not officially documented and changes between versions; the parser skips what it does not know and the tests compare it against an independent count.

## Where sessions are stored

| | Path |
|---|---|
| macOS, Linux | `~/.claude/projects` |
| Windows | `%USERPROFILE%\.claude\projects` |
| Custom home | `$CLAUDE_CONFIG_DIR/projects` |

```
~/.claude/projects/
  -Users-alex-shop/                       one folder per working directory, "/" replaced by "-"
    0b7c...e9.jsonl                       one session (file name = session id)
    0b7c...e9/
      subagents/
        agent-a963a73d20d8d83bd.jsonl     transcript of one subagent
        agent-a963a73d20d8d83bd.meta.json agent type, description, model, spawning tool call
      tool-results/                       large tool outputs stored outside the transcript
    memory/                               auto memory (MEMORY.md and notes), not a transcript
```

- **The desktop app writes to the same folder.** Its own session list in `~/Library/Application Support/Claude/claude-code-sessions/` (macOS) only holds metadata such as titles and points to the transcript through `cliSessionId`. Kukátko therefore needs only `~/.claude/projects`.
- The `entrypoint` field on every record tells where the session ran: `cli`, `claude-desktop`, `claude-desktop-3p`, `sdk-cli`, or the name of an embedding tool.
- Claude Code deletes old transcripts after `cleanupPeriodDays` (and `desktopSessionCleanupPeriodDays` for the desktop app). Check your settings if older sessions are missing.
- `CLAUDE_CONFIG_DIR` moves the whole home folder, including session history.
- `~/.claude/history.jsonl` is the prompt history of the input box, not a transcript. Kukátko hides files that are neither Codex nor Claude Code sessions.

## Record format

Each line is a JSON object with a `type`. Conversation records (`user`, `assistant`, `attachment`, `system`) share these fields:

| Field | Meaning |
|---|---|
| `uuid`, `parentUuid` | Record id and the previous record. |
| `sessionId` | Session id. In subagent files it is the parent session. |
| `agentId`, `isSidechain` | Set in subagent files. Older versions stored subagent records in the main file with `isSidechain: true`. |
| `timestamp`, `cwd`, `version`, `gitBranch`, `entrypoint` | Context of the record. |
| `promptId` | Groups the records of one prompt. |
| `forkedFrom` | The record was copied from another session (`/branch`, resume as a fork). |

### Conversation records

| `type` | What it contains |
|---|---|
| `user` | A prompt (`message.content` string or text blocks), tool results (`tool_result` blocks plus `toolUseResult` with structured data such as `stdout`, `structuredPatch` or the subagent's `agentId`), harness messages (`isMeta: true`, for example the body of a skill started with `/skill`), the compaction summary (`isCompactSummary: true`) or the interrupt marker `[Request interrupted by user]`. `origin.kind` / `turnOrigin` say what triggered a turn: `human`, `task-notification`, `peer` (a subagent handing back its report), `scheduled`, `sdk`. |
| `assistant` | One content block of a model response (`thinking`, `text`, `tool_use`, server tool blocks). A response with several blocks is written as several records with the same `message.id` and `requestId`, each repeating the full `usage`. Also `model`, `stop_reason`, `effort`, `promptCacheRequested` (`5m` or `1h`), `requestRef` (the `api-request` id). `model: "<synthetic>"` marks an error message that the harness generated. |
| `attachment` | Something the harness adds to the context. `attachment.type` says what, `rendered[].content` is the exact text the model sees and `renderedRole` says whether it goes into the user message or into a system message. Versions up to about 2.1.260 do not write `rendered`; Kukátko then rebuilds the text from the attachment data. |
| `system` | `compact_boundary` (with `compactMetadata`: `trigger`, `preTokens`, `postTokens`, `durationMs`, preserved message ids), `turn_duration`, `api_error` (with `retryAttempt`, `maxRetries`), `local_command` (output of `/model`, `/clear` and similar), `stop_hook_summary`, `informational`, `away_summary`. |

Important attachment types:

| `attachment.type` | Context part in Kukátko |
|---|---|
| `instructions` | `CLAUDE.md` files with path and type (`User`, `Project`, `Local`, ...) and the auto memory index `MEMORY.md` (`AutoMem`). Each file becomes its own part. |
| `nested_memory` | A `CLAUDE.md` from a subfolder, loaded when the agent works there. |
| `skill_listing` | The skills catalog: lines `- name: description`, plugin skills as `plugin:name`. Paths to `SKILL.md` are not included. |
| `deferred_tools_delta` | Names of tools the model knows only by name (MCP servers and other deferred tools); their definitions load through `ToolSearch`. |
| `mcp_instructions_delta` | Instructions sent by MCP servers. |
| `agent_listing_delta` | Available subagent types. |
| `environment`, `model`, `date`, `session_context`, `remote_session_change`, `auto_mode`, `plan_mode` | Working directory and OS, model identity, date, git status and e-mail, commit attribution, permission mode reminders. |
| `queued_command` | A message you typed while the agent was working (or a subagent report delivered the same way). |
| `edited_text_file`, `silent_turn_reminder`, `total_tokens_reminder`, `hook_additional_context`, `invoked_skills`, `compact_file_reference` | Reminders added later in the session. |
| `hook_success`, `deferred_tools_record`, `credential_org`, `command_permissions`, `prompt_snapshot` | Bookkeeping that does not enter the context (`prompt_snapshot` holds the system prompt in versions without `api-request-shape`). |

### Request records

Newer versions (from about 2.1.30x) also log the actual API requests:

| `type` | What it contains |
|---|---|
| `api-request-shape` | `shape.system` (system prompt blocks) and `shape.tools` (full tool definitions) identified by `shapeHash`. |
| `api-request` | One request: `id`, `querySource` (`repl_main_thread`, `agent:builtin:<type>`, `agent:custom:<type>`, `sdk`), `shapeHash`, `params` (model, betas, thinking, effort), `keep` and `tail` (which messages from the previous request are kept and which blobs are appended), `cacheControl`. |
| `api-request-blob` | A message of the request by content hash. |

Kukátko uses the first main request's shape for the exact system prompt and tool definitions in the Context tab. The first two system blocks are the static prompt that is cached across sessions; the rest is session specific.

### Session records

| `type` | Meaning |
|---|---|
| `ai-title`, `custom-title`, `summary` | Generated title, title set by you, title in old versions. Kukátko prefers your title, then the generated one, then the first prompt. |
| `agent-name` | Name of the session in multi agent views. |
| `permission-mode`, `mode` | Permission mode (`default`, `acceptEdits`, `auto`, `plan`, ...). |
| `cost-state` | Claude Code's own cost calculation, written when a run ends: `totalCostUSD`, durations, lines changed and `modelUsage` per model. A resumed session starts a new run with a new `startTime`. |
| `pr-link` | Pull request opened from the session. |
| `file-history-snapshot`, `file-history-delta` | Backups for undo. |
| `last-prompt`, `tools-used`, `queue-operation`, `data-flow-records`, `session-owner`, `bridge-session`, `frame-link`, ... | Client bookkeeping, ignored. |

## How Kukátko reads it

- **Model calls**: one per distinct `message.id` of `assistant` records (falling back to `requestId`). The usage is taken once, from the record with the largest output. Input tokens are `input_tokens + cache_creation_input_tokens + cache_read_input_tokens`; `cache_creation.ephemeral_1h_input_tokens` separates one hour cache writes from five minute ones.
- **Turns**: every non meta user prompt starts a turn, including background task notifications and subagent hand backs (labelled by their trigger). `system/turn_duration` closes it. Slash commands appear as `/name args` with their output.
- **Final answer**: text blocks of a response that ended with `end_turn`; other text blocks are progress messages.
- **Reasoning**: `thinking` blocks. The full reasoning is never stored; an empty `thinking` with a `signature` counts as hidden reasoning, a non empty one (thinking display "updates") as a short progress note.
- **Tools**: `Bash` becomes a command with its exit code parsed from `Exit code N`; `mcp__<server>__<tool>` an MCP call; `Edit`, `Write`, `MultiEdit`, `NotebookEdit` a file change with a diff built from `structuredPatch`; `Agent` / `Task` a subagent spawn; `WebSearch` / `WebFetch` a web step; everything else a generic tool call.
- **Errors**: `is_error` tool results. Results that start with `User rejected`, `Permission ... denied` or `PreToolUse` count as denied, not failed. `[Request interrupted by user]` is an aborted turn, not a tool error. `system/api_error` and `<synthetic>` messages are API errors.
- **Skills**: the catalog comes from `skill_listing`. A skill counts as used when the model calls the `Skill` tool, when you start it with `/name`, or when a tool input reads its `SKILL.md`.
- **Compaction**: `compact_boundary` removes the history from the replay except the system prompt, tools and messages listed in `preservedMessages`. The summary from the following `isCompactSummary` message is shown in the story.
- **Model switch**: thinking blocks are bound to the model that wrote them and the API drops them for another model, so Kukátko removes earlier reasoning from the context at a switch.
- **Forks**: records with `forkedFrom` are inherited history. They count towards the context, not towards the story or the cost.

### Subagents

- The parent's `Agent` tool call has `description`, `subagent_type`, `prompt` and optionally `model` and `run_in_background`. The prompt is readable.
- The tool result's `toolUseResult.agentId` links the call to `subagents/agent-<agentId>.jsonl`. A synchronous subagent returns its report in the tool result; a background one reports later through a `peer` message, a `queued_command` with `<agent-message from="...">` or a `<task-notification>`.
- In the subagent file every record has `isSidechain: true`, `agentId` and the parent's `sessionId`. The first user record is the task from the parent. `api-request.querySource` names the agent type.
- `agent-<id>.meta.json` next to it holds the agent type, description, model and the spawning tool call id. Kukátko does not need it because the same data is in the transcripts.

## Context window

Claude Code does not log the window size or the auto compaction threshold. Kukátko derives the window from the model (`claudeWindow`): Claude 4.6 and later models, Haiku 5.5, Fable and Mythos have 1,000,000 tokens, older models 200,000. Since the threshold is unknown, the replay draws no compaction line (`compactAt = null`).

## Pricing

`PRICING` holds Anthropic API prices in USD per million tokens with the date in `CLAUDE_PRICING_DATE` and the source in the comment above the Claude entries (platform.claude.com/docs/en/about-claude/pricing). Per model:

- `input`, `output`: base rates.
- `cacheWrite`: five minute cache writes (1.25x input), `cacheWrite1h`: one hour cache writes (2x input). Claude Code usually requests the one hour cache.
- `cached`: cache reads (0.1x input on most models, 0.05x on Opus 5.5 and Sonnet 5.5, 0.025x on Fable 5.1 and 5.2).
- `longFrom` and `long`: only Haiku 5.5 has higher rates for prompts above 100,000 tokens. Claude 4.6 and later models have no long context premium in the 1M window.
- `fastMult`: multiplier for fast mode (`usage.speed = "fast"`).
- Server web search adds 10 USD per 1,000 searches (`usage.server_tool_use.web_search_requests`). US inference geography (`inference_geo = "us"`) adds 10 %.

The calculation matches `cost-state` to the cent when a run used only the main model. `cost-state` is usually a little higher because it also includes helper calls (for example Haiku generating the title). The Cost tab shows it as a cross check, summed over runs.

On a Claude subscription (Pro, Max, Team) you do not pay per token, you use plan limits; with an API key the estimate is what you pay.

## What is and is not in the log

- The system prompt and tool definitions are in `api-request-shape` (newer versions). Older versions have at most `prompt_snapshot`, without tools; Kukátko then marks the missing parts as estimates.
- Full reasoning is not stored.
- Compaction summaries and subagent prompts are readable.
- API errors and retries are logged.
- Hooks appear as summaries; their output enters the context only when a hook returns additional context.
- Removal of old tool results (context editing) and truncation by local models are not visible, so in a few sessions the replay breakdown is approximate (the totals stay exact).

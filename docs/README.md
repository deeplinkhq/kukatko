# Kukátko documentation

Kukátko reads the session logs that AI coding agents write to disk and turns them into a story, a context breakdown, a replay of the context window and a cost estimate. Everything runs in the browser from a single file, `public/index.html`.

These documents describe the log formats Kukátko understands, where each agent stores its sessions, which agent settings change what ends up in the logs, and how Kukátko maps every format onto one internal session model. Keep them up to date whenever the parser changes: the formats are not officially documented and they change between agent versions.

| Document | What it covers |
|---|---|
| [architecture.md](architecture.md) | The common session model, how context sizes are reconstructed from token counts, how to add another agent |
| [codex.md](codex.md) | OpenAI Codex (desktop app and CLI): storage, record types, subagents, context window, pricing |
| [claude-code.md](claude-code.md) | Claude Code (CLI and the Claude desktop app): storage, record types, subagents, context window, pricing |

## Quick reference

| | Codex | Claude Code |
|---|---|---|
| Sessions folder (macOS, Linux) | `~/.codex/sessions` | `~/.claude/projects` |
| Sessions folder (Windows) | `%USERPROFILE%\.codex\sessions` | `%USERPROFILE%\.claude\projects` |
| Relocated by | `CODEX_HOME` | `CLAUDE_CONFIG_DIR` |
| File layout | `YYYY/MM/DD/rollout-<timestamp>-<uuid>.jsonl`, older files `.jsonl.zst` | `<project-slug>/<session-uuid>.jsonl`, subagents in `<session-uuid>/subagents/agent-<id>.jsonl` |
| Desktop app vs. terminal | `session_meta.originator` | `entrypoint` on every record (`cli`, `claude-desktop`, `sdk-cli`, ...) |
| One model call | `token_usage_record` (older: `token_count` events) | one `assistant` message id, split over several records |
| System prompt in the log | `session_meta.base_instructions` and developer messages | `api-request-shape` (newer versions), `prompt_snapshot` (older) |
| Context window | `model_context_window` in the log | not logged, derived from the model |
| Reasoning | encrypted | hidden (signature only), optional short progress notes |
| Compaction summary | encrypted | readable |
| Subagent prompt | encrypted | readable |
| Pricing source | OpenAI API, Standard tier | Anthropic API |

## Privacy

Session logs contain everything the agent saw, including file contents, environment details and sometimes e-mail addresses or tokens. Kukátko never uploads them: the page's Content Security Policy blocks all network access. Never commit real sessions to this repository. The only fixtures allowed are the synthetic `tests/fixtures/mini.jsonl` (Codex) and `tests/fixtures/mini-claude.jsonl` (Claude Code).

# Kukátko

**Koukněte agentovi do hlavy.** Kukátko je prohlížeč konverzací AI agentů pro programování. Ukáže, z čeho se skládal kontext, jak se okno kontextu plnilo krok po kroku, kolik to stálo a kde se agent zasekl.

Běží na **https://kukatko.deeplinkhq.com**. Je to jeden HTML soubor, který běží jen ve vašem prohlížeči: konverzace nikam neodesílá ani neukládá, jen je čte z disku. Funguje i offline, stačí stáhnout `public/index.html` a otevřít ho.

Umí **OpenAI Codex** a **Claude Code** (u obou appka i terminál). OpenCode a další přibudou.

[English below](#english)

## Co v něm uvidíte

- **Příběh:** zadání, práce agenta krok po kroku (příkazy jako kód a pod nimi výstup), odpovědi, subagenti, chyby a přerušení. Filtry a hledání se zvýrazněním a našeptáváním skillů, nástrojů, příkazů a souborů.
- **Kontext:** co model dostal, než začal: systémový prompt, nástroje, katalog skillů (odkud který skill je a co z něj model vidí), AGENTS.md nebo CLAUDE.md, paměť, MCP servery. U každé části čitelná podoba i přesný text.
- **Přehrávání:** jak se okno kontextu plní volání po volání, kolik která vrstva zabírá, kdy přijde kompakce a co dělají subagenti. Časová osa s tahy, chybami, skilly a výpadky cache, kterou si můžete přiblížit (Ctrl + kolečko, gesto na touchpadu, klávesy + a -), ve 2D i jako 3D věž. Subagenti, kteří zrovna běží, jsou vedle hlavního agenta v posuvném pásu. Tlačítkem Celá obrazovka (klávesa F) se přehrávání otevře bez navigace: nahoře kontext, co se stalo v kroku a příběh, který jede s přehráváním, dole časová osa.
- **Cena:** odhad podle ceníku OpenAI API (Codex) nebo Anthropic API (Claude Code) včetně cache, kam šly peníze a proč je první krok drahý.
- **Detailní pohled:** časová osa příkazů a všech volání modelu, surová data.
- **Hlavní agent a subagenti:** lišta pod názvem konverzace přepíná mezi hlavním agentem a jeho subagenty, ze subagenta se vrátíte zpět na hlavního agenta. Ve výpisu konverzací jsou subagenti pod svou hlavní konverzací.
- **Připnuté konverzace:** hvězdičkou ve výpisu (nebo odkazem Připnout pod názvem konverzace) si důležité konverzace připnete nahoru v seznamu. Pamatuje si je jen tento prohlížeč (localStorage, podle ID konverzace).

## Jak ho použít

1. Otevřete https://kukatko.deeplinkhq.com (nebo stažený `index.html`).
2. Vyberte složku s konverzacemi. Celá složka propojí i subagenty.

   | | Codex | Claude Code |
   |---|---|---|
   | Mac a Linux | `~/.codex/sessions` | `~/.claude/projects` |
   | Windows | `%USERPROFILE%\.codex\sessions` | `%USERPROFILE%\.claude\projects` |

3. Prohlížeč se může zeptat, jestli soubory „nahrát“. Jen se přečtou na stránce, nikam se neodesílají.

Starší konverzace Codex komprimuje (`.jsonl.zst`), Kukátko je rozbalí samo. Claude Code ukládá konverzace z terminálu i z appky Claude do stejné složky, subagenty do podsložky `subagents` u každé konverzace.

**Pozor:** konverzace obsahují všechno, co agent viděl, včetně obsahu souborů. Nesdílejte je bez rozmyslu.

## Ceny

Částky jsou orientační ekvivalent ceníku API spočítaný z tokenů v logu, se stavem ceníku uvedeným v aplikaci: OpenAI API (Standard tier) pro Codex, Anthropic API pro Claude Code (včetně zápisu do cache na 5 minut a na hodinu). Při přihlášení přes ChatGPT plán nebo předplatné Claude se za tokeny neplatí, čerpají se limity plánu. Ceník jde v aplikaci upravit.

## Vývoj

- Všechno je v `public/index.html`: styly, parser (`<script id="parser">`, čisté funkce bez DOM) a rozhraní (`<script id="ui">`). Žádný build ani závislosti.
- Rozbalování `.zst` obstarává vložená knihovna [fzstd](https://github.com/101arrowz/fzstd) (MIT).
- `node tests/smoke.js` ověří skripty a oba parsery na syntetických konverzacích, běží i v CI.
- `node tests/test_parser.js` projde vaše konverzace v `~/.codex/sessions` a porovná parser s nezávislým počítáním (`ZST=1 N=2000` i pro komprimované), `CLAUDE=1 node tests/test_parser.js` totéž pro `~/.claude/projects`. Běží jen lokálně.
- Popis formátů logů a toho, jak je Kukátko čte, je anglicky ve složce [`docs/`](docs/README.md).
- Push do `main` postaví image a nasadí ho (Coolify, Deeplink HQ).

Pravidla pro agenty jsou v `AGENTS.md`. Licence MIT.

---

## English

**Kukátko** (Czech for *peephole*, say "KOO-kaht-ko") is a viewer for AI coding agent sessions. It shows what your agent saw: how its context was assembled, how the context window filled up step by step, what it cost and where it got stuck.

It runs at **https://kukatko.deeplinkhq.com**. It is a single HTML file that runs entirely in your browser: it never uploads or stores your sessions, it only reads them from disk. Works offline too, just download `public/index.html` and open it.

Supports **OpenAI Codex** and **Claude Code** (desktop apps and CLIs). OpenCode and others are planned. The interface is in Czech for now, English is on the way.

- **Story:** prompts, every agent step (commands as code with their output), answers, subagents, errors. Filters and search with suggestions.
- **Context:** the system prompt, tools, skills catalog (where each skill comes from and what the model sees), AGENTS.md or CLAUDE.md, memory and MCP servers, formatted or raw.
- **Replay:** the context window filling call by call, what each layer takes, compactions, subagents, cache misses, in 2D or as a 3D tower. The timeline zooms (Ctrl + wheel, trackpad pinch, + and - keys). Full screen mode (F) shows the context, the current step and a story that follows the playhead above the timeline.
- **Main agent and subagents:** a bar under the session title switches between the main agent and its subagents; the list shows subagents under their main session.
- **Cost:** an estimate based on OpenAI API pricing (Codex) or Anthropic API pricing (Claude Code), including caching.
- **Pinned sessions:** star a session in the list (or use Pin under the session title) to keep it at the top of the list. Pins are stored only in your browser (localStorage, by session id).

Open the app, pick your sessions folder and explore: `~/.codex/sessions` for Codex, `~/.claude/projects` for Claude Code (on Windows under `%USERPROFILE%`). Session logs contain everything the agent saw, so be careful when sharing them.

Development: everything lives in `public/index.html`, no build step and no dependencies. Run `node tests/smoke.js`. The log formats and how Kukátko reads them are documented in [`docs/`](docs/README.md). MIT licensed. Made by [Deeplink HQ](https://deeplinkhq.com).

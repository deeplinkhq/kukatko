# Kukátko

**Koukněte agentovi do hlavy.** Kukátko je prohlížeč konverzací AI agentů pro programování. Ukáže, z čeho se skládal kontext, jak se okno kontextu plnilo krok po kroku, kolik to stálo a kde se agent zasekl.

Běží na **https://kukatko.deeplinkhq.com**. Je to jeden HTML soubor, který běží jen ve vašem prohlížeči: konverzace nikam neodesílá ani neukládá, jen je čte z disku. Funguje i offline, stačí stáhnout `public/index.html` a otevřít ho.

Teď umí **OpenAI Codex** (appka i terminál). Claude Code, OpenCode a další přibudou.

[English below](#english)

## Co v něm uvidíte

- **Příběh:** zadání, práce agenta krok po kroku (příkazy jako kód a pod nimi výstup), odpovědi, subagenti, chyby a přerušení. Filtry a hledání se zvýrazněním a našeptáváním skillů, nástrojů, příkazů a souborů.
- **Kontext:** co model dostal, než začal: systémový prompt, nástroje, katalog skillů (odkud který skill je a co z něj model vidí), AGENTS.md, paměť. U každé části čitelná podoba i přesný text.
- **Přehrávání:** jak se okno kontextu plní volání po volání, kolik která vrstva zabírá, kdy přijde kompakce a co dělají subagenti. Časová osa s tahy, chybami, skilly a výpadky cache, ve 2D i jako 3D věž.
- **Cena:** odhad podle ceníku OpenAI API včetně cache, kam šly peníze a proč je první krok drahý.
- **Detailní pohled:** časová osa příkazů a všech volání modelu, surová data.

## Jak ho použít

1. Otevřete https://kukatko.deeplinkhq.com (nebo stažený `index.html`).
2. Vyberte složku s konverzacemi Codexu. Celá složka propojí i subagenty.
   - Mac a Linux: `~/.codex/sessions`
   - Windows: `%USERPROFILE%\.codex\sessions`
3. Prohlížeč se může zeptat, jestli soubory „nahrát“. Jen se přečtou na stránce, nikam se neodesílají.

Starší konverzace Codex komprimuje (`.jsonl.zst`), Kukátko je rozbalí samo.

**Pozor:** konverzace obsahují všechno, co agent viděl, včetně obsahu souborů. Nesdílejte je bez rozmyslu.

## Ceny

Částky jsou orientační ekvivalent ceníku OpenAI API (Standard tier) spočítaný z tokenů v logu, se stavem ceníku uvedeným v aplikaci. Při přihlášení přes ChatGPT plán se za tokeny neplatí, čerpají se limity plánu. Ceník jde v aplikaci upravit.

## Vývoj

- Všechno je v `public/index.html`: styly, parser (`<script id="parser">`, čisté funkce bez DOM) a rozhraní (`<script id="ui">`). Žádný build ani závislosti.
- Rozbalování `.zst` obstarává vložená knihovna [fzstd](https://github.com/101arrowz/fzstd) (MIT).
- `node tests/smoke.js` ověří skripty a parser na syntetické konverzaci, běží i v CI.
- `node tests/test_parser.js` projde vaše konverzace v `~/.codex/sessions` a porovná parser s nezávislým počítáním (`ZST=1 N=2000` i pro komprimované). Běží jen lokálně.
- Push do `main` postaví image a nasadí ho (Coolify, Deeplink HQ).

Pravidla pro agenty jsou v `AGENTS.md`. Licence MIT.

---

## English

**Kukátko** (Czech for *peephole*, say "KOO-kaht-ko") is a viewer for AI coding agent sessions. It shows what your agent saw: how its context was assembled, how the context window filled up step by step, what it cost and where it got stuck.

It runs at **https://kukatko.deeplinkhq.com**. It is a single HTML file that runs entirely in your browser: it never uploads or stores your sessions, it only reads them from disk. Works offline too, just download `public/index.html` and open it.

Currently supports **OpenAI Codex** (desktop app and CLI). Claude Code, OpenCode and others are planned. The interface is in Czech for now, English is on the way.

- **Story:** prompts, every agent step (commands as code with their output), answers, subagents, errors. Filters and search with suggestions.
- **Context:** the system prompt, tools, skills catalog (where each skill comes from and what the model sees), AGENTS.md and memory, formatted or raw.
- **Replay:** the context window filling call by call, what each layer takes, compactions, subagents, cache misses, in 2D or as a 3D tower.
- **Cost:** an estimate based on OpenAI API pricing including caching.

Open the app, pick your Codex sessions folder (`~/.codex/sessions` or `%USERPROFILE%\.codex\sessions`) and explore. Session logs contain everything the agent saw, so be careful when sharing them.

Development: everything lives in `public/index.html`, no build step and no dependencies. Run `node tests/smoke.js`. MIT licensed. Made by [Deeplink HQ](https://deeplinkhq.com).

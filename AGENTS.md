# Kukátko

Popis a použití jsou v `README.md`. Repo je veřejné, nepiš sem přístupy, interní adresy ani čísla.

- Aplikace je jeden statický soubor `public/index.html`. Nepřidávej build, framework, závislosti ani načítání čehokoli ze sítě. CSP v meta tagu a v `nginx.conf` síť zakazuje a musí to tak zůstat: konverzace nesmí opustit prohlížeč.
- Struktura souboru: styly, `<script id="fzstd">` (vložená knihovna, neupravovat), `<script id="parser">` (čisté funkce bez DOM, exportované přes `module.exports`, testují se v Node) a `<script id="ui">` (rozhraní, jedna IIFE).
- Odolnost na změny formátu logů je povinná: neznámý záznam se přeskočí a započítá, formátovaný pohled se při nesedící struktuře přepne na surový text, chyba jedné záložky nesmí shodit ostatní.
- Texty jsou česky (vykání v rozhraní). Nikdy nepoužívej dlouhou ani střední pomlčku, jen krátkou `-`.
- Ceník v `PRICING` má datum ve `PRICING_DATE` a zdroj v komentáři. Při změně cen aktualizuj obojí. Okna modelů v `CODEX_WINDOWS` pocházejí z katalogu modelů Codexu.
- Před commitem spusť `node tests/smoke.js`. Po změně parseru i `node tests/test_parser.js` a `ZST=1 N=2000 node tests/test_parser.js` nad lokálními konverzacemi.
- Konverzace (`*.jsonl`, `*.jsonl.zst`) do repa nikdy nepatří, výjimkou je syntetická `tests/fixtures/mini.jsonl`.
- Nasazení: push do `main` spustí `.github/workflows/deploy.yml`. Image jde do GHCR a Coolify (tým Deeplink, projekt Deeplink HQ, server `deeplink-small-buddy`) ho nasadí. UUID aplikace a adresa Coolify jsou v proměnných repa, token jen pro nasazení v tajemství `COOLIFY_DEPLOY_TOKEN`. DNS záznam `kukatko` je v Cloudflaru (zóna deeplinkhq.com).

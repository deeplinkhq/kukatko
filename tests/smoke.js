#!/usr/bin/env node
/*
 Rychlý test bez skutečných konverzací (běží i v CI): syntaxe skriptů a parser nad syntetickou konverzací.
   node tests/smoke.js
*/
const fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
let ok = true;
function check(name, cond, detail) { console.log((cond ? 'ok   ' : 'FAIL ') + name + (detail ? ' (' + detail + ')' : '')); if (!cond) ok = false; }

for (const id of ['fzstd', 'parser', 'ui']) {
  const m = html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>'));
  check('skript ' + id + ' existuje', !!m);
  if (m) { try { new vm.Script(m[1]); check('skript ' + id + ' jde přeložit', true); } catch (e) { check('skript ' + id + ' jde přeložit', false, e.message); } }
}
check('bez dlouhých a středních pomlček', !/[\u2013\u2014]/.test(html));
const docs = ['README.md', 'AGENTS.md'].concat(fs.readdirSync(path.join(__dirname, '../docs')).map(f => 'docs/' + f)).filter(f => /\.md$/.test(f));
check('dokumentace bez dlouhých a středních pomlček', docs.every(f => !/[\u2013\u2014]/.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'))), docs.length + ' souborů');
check('CSP zakazuje síť', /default-src 'none'/.test(html));

const ctx = { module: { exports: {} } }; vm.createContext(ctx);
vm.runInContext(html.match(/<script id="parser">([\s\S]*?)<\/script>/)[1], ctx);
const P = ctx.module.exports;
const text = fs.readFileSync(path.join(__dirname, 'fixtures/mini.jsonl'), 'utf8');
const S = P.parseRollout(text, 'mini.jsonl');
check('2 volání modelu', S.calls.length === 2, S.calls.length);
check('model z turn_context', S.calls[0].model === 'gpt-5.6-terra', S.calls[0].model);
check('1 příkaz bez chyby', S.stats.cmds === 1 && S.stats.cmdFail === 0);
check('katalog skillů má 1 skill', S.skillCatalog && S.skillCatalog.skills.length === 1);
check('skill je použitý', S.skillCatalog && S.skillCatalog.skills[0].used === true);
check('okno kontextu z logu', S.windowSize === 258400, S.windowSize);
S.calls.forEach((c, k) => {
  const sum = P.contextAt(S, k).reduce((a, e) => a + e.tok, 0);
  check('složení kontextu sedí na vstup volání ' + (k + 1), Math.abs(sum - c.u.input) / c.u.input < 0.01, Math.round(sum) + ' / ' + c.u.input);
});
const cost = P.callCost(S.calls[0].u, S.calls[0].model, {});
check('cena prvního volání', cost && cost.total > 0, cost && cost.total.toFixed(5));
check('název z první zprávy', P.parseHead(text).title === 'Ahoj, kolik je ve složce souborů?');
const broken = P.parseRollout(text.split('\n').map((l, i) => i % 3 === 1 ? l.replace('"payload":{', '"payload":[1,{') + '' : l).join('\n') + '\n{nesmysl', 'broken.jsonl');
check('poškozená data parser neshodí', !!broken && Array.isArray(broken.calls));

// Claude Code (syntetická konverzace)
const ctext = fs.readFileSync(path.join(__dirname, 'fixtures/mini-claude.jsonl'), 'utf8');
check('Claude Code: rozpoznaný formát', P.detectFormat(ctext) === 'claude' && P.detectFormat(text) === 'codex');
const C = P.parseSession(ctext, 'mini-claude.jsonl');
check('Claude Code: 5 volání modelu (bloky se stejným message.id jsou jedno volání)', C.calls.length === 5, C.calls.length);
check('Claude Code: 2 tahy', C.turns.length === 2, C.turns.length);
check('Claude Code: vstup = input + cache_creation + cache_read', C.calls[0].u.input === 5003 && C.calls[0].u.cached === 1000 && C.calls[0].u.cacheWrite1h === 4000);
check('Claude Code: 2 příkazy, 1 selhal s kódem 1', C.stats.cmds === 2 && C.stats.cmdFail === 1 && C.errors.length === 1 && C.errors[0].exit === 1);
check('Claude Code: skill z katalogu je použitý', C.skillCatalog && C.skillCatalog.skills.length === 2 && C.skillCatalog.skills[0].used === true);
check('Claude Code: systémový prompt a nástroje z api-request-shape', C.context[0].kind === 'cc.system' && C.tools.length === 2);
check('Claude Code: CLAUDE.md v kontextu', C.context.some(c => c.kind === 'cc.claude_md'));
check('Claude Code: odložené nástroje podle serveru', C.deferredTools.length === 2 && C.deferredTools[1].name === 'poznamky');
check('Claude Code: okno 1M podle modelu', C.windowSize === 1000000, C.windowSize);
check('Claude Code: odpověď agenta na konci tahu', C.items.filter(it => it.type === 'assistant' && it.phase === 'final_answer').length === 2);
C.calls.forEach((c, k) => {
  const sum = P.contextAt(C, k).reduce((a, e) => a + e.tok, 0);
  check('Claude Code: složení kontextu sedí na vstup volání ' + (k + 1), Math.abs(sum - c.u.input) / c.u.input < 0.01, Math.round(sum) + ' / ' + c.u.input);
});
const ccost = C.calls.reduce((a, c) => a + P.callCost(c.u, c.model, {}).total, 0);
check('Claude Code: cena podle ceníku Anthropicu (zápis do cache na 1 h)', Math.abs(ccost - 0.044458) < 1e-9, ccost.toFixed(6));
check('Claude Code: cena sedí na cost-state', Math.abs(ccost - C.costRuns.total) < 1e-9);
check('Claude Code: název z ai-title', P.parseHead(ctext).title === 'Počet souborů ve složce');
check('Claude Code: ID z názvu souboru', P.idFromName('00000000-0000-4000-8000-0000000000c1.jsonl') === '00000000-0000-4000-8000-0000000000c1' && P.idFromName('agent-a1b2c3.jsonl') === 'a1b2c3');
const cbroken = P.parseSession(ctext.split('\n').map((l, i) => i % 4 === 2 ? l.replace('"message":{', '"message":[1,{') : l).join('\n') + '\n{nesmysl', 'broken-claude.jsonl');
check('Claude Code: poškozená data parser neshodí', !!cbroken && Array.isArray(cbroken.calls));
console.log(ok ? '\nVšechno v pořádku.' : '\nNěco selhalo.');
process.exit(ok ? 0 : 1);

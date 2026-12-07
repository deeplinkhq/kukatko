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
console.log(ok ? '\nVšechno v pořádku.' : '\nNěco selhalo.');
process.exit(ok ? 0 : 1);

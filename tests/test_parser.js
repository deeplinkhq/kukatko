#!/usr/bin/env node
/*
 Test parseru Kukátka proti nezávislému počítání nad vašimi konverzacemi v ~/.codex/sessions (jen lokálně, nic se neodesílá).
 Navíc ověří, že složení kontextu při každém volání dává součet input_tokens (přehrávání) a že všechny modely mají cenu.
   node tests/test_parser.js [soubor.jsonl ...]  bez argumentů: posledních 40 sessions z ~/.codex/sessions; ZST=1 N=2000 pro komprimované
 Pro každý soubor porovná počty (příkazy, chyby, MCP, volání modelu, kompakce, přerušení) s přímým průchodem JSONL
 a vypíše neznámé typy záznamů. Nic nikam neposílá.
*/
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
const src = html.match(/<script id="parser">([\s\S]*?)<\/script>/)[1];
const ctx = { module: { exports: {} } }; vm.createContext(ctx); vm.runInContext(src, ctx);
const { parseRollout, parseHead, contextAt, callCost } = ctx.module.exports;
// rozbalení .zst stejnou knihovnou, jaká je vložená v HTML
const fzSrc = html.match(/<script id="fzstd">([\s\S]*?)<\/script>/)[1];
const fzCtx = { module: { exports: {} }, exports: {} }; fzCtx.exports = fzCtx.module.exports; vm.createContext(fzCtx); vm.runInContext(fzSrc, fzCtx);
const fzstd = fzCtx.module.exports;
function readSession(f) {
  if (!f.endsWith('.zst')) return fs.readFileSync(f, 'utf8');
  return new TextDecoder().decode(fzstd.decompress(new Uint8Array(fs.readFileSync(f))));
}

function independent(text) {
  let own=null; const c = { cmds: 0, cmdFail: 0, mcp: 0, calls: 0, tc: 0, compactions: 0, aborted: 0, userText: 0 };
  for (const l of text.split('\n')) {
    if (!l.trim()) continue; let o; try { o = JSON.parse(l); } catch { continue; }
    const p = o.payload || {};
    if (o.type === 'session_meta' && own == null && p.subagent_history_start_ordinal != null) own = +p.subagent_history_start_ordinal;
    if (own != null && o.ordinal != null && o.ordinal < own) continue;
    if (o.type === 'token_usage_record') c.calls++;
    if (o.type === 'compacted') c.compactions++;
    if (o.type === 'event_msg' && p.type === 'turn_aborted') c.aborted++;
    if (o.type === 'event_msg' && p.type === 'token_count' && p.info && p.info.last_token_usage) c.tc++;
    if (o.type === 'event_msg' && p.type === 'item_completed') {
      const it = p.item || {};
      if (it.type === 'CommandExecution') { c.cmds++; if (it.exit_code != null && it.exit_code !== 0) c.cmdFail++; }
      if (it.type === 'McpToolCall') c.mcp++;
    }
  }
  return c;
}

let files = process.argv.slice(2);
if (!files.length) {
  const root = path.join(os.homedir(), '.codex/sessions'); const all = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if ((process.env.ZST ? /^rollout-.*\.jsonl\.zst$/ : /^rollout-.*\.jsonl$/).test(e.name)) all.push(p); } })(root);
  files = all.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs).slice(0, +(process.env.N || 40));
}
let fails = 0, approx = 0; const unknown = {}; const noPrice = {};
for (const f of files) {
  const text = readSession(f);
  const t0 = Date.now(); const S = parseRollout(text, path.basename(f)); const dt = Date.now() - t0;
  const I = independent(text); const st = S.stats;
  const expectCalls = I.calls || null;
  const checks = [
    ['cmds', st.cmds, I.cmds], ['cmdFail', st.cmdFail, I.cmdFail], ['mcp', st.mcp, I.mcp],
    ['compactions', st.compactions, I.compactions], ['aborted', st.aborted, I.aborted],
  ];
  if (expectCalls) checks.push(['calls', S.calls.length, expectCalls]);
  let maxErr = 0; S.calls.forEach((c, k) => { const sum = contextAt(S, k).reduce((a, e) => a + e.tok, 0); if (c.u.input > 2000) maxErr = Math.max(maxErr, Math.abs(sum - c.u.input) / c.u.input); });
  /* Přesné přehrávání jen u formátu s token_usage_record (od CLI 0.153.4). Starší logy mají jen token_count, tam je rozdělení přibližné. */
  if (S.callsFrom === 'token_usage_record' && maxErr > 0.15) checks.push(['replay', Math.round(maxErr * 100) + '%', '<15%']);
  if (S.callsFrom === 'token_count' && maxErr > 0.05) approx++;
  S.calls.forEach(c => { if (!callCost(c.u, c.model, {})) noPrice[c.model || '?'] = (noPrice[c.model || '?'] || 0) + 1; });
  const bad = checks.filter(c => c[1] !== c[2]);
  if (bad.length) fails++;
  Object.entries(S.unknown).forEach(([k, v]) => unknown[k] = (unknown[k] || 0) + v);
  const h = parseHead(text.slice(0, 1500000));
  const ctxKinds = S.context.map(c => c.kind).join(',');
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${(S.meta && S.meta.originator || '?').padEnd(13)} ${String(S.meta && S.meta.cli_version || '').padEnd(18)} turns ${String(S.turns.length).padStart(3)} calls ${String(S.calls.length).padStart(4)} cmds ${String(st.cmds).padStart(4)}/${st.cmdFail} mcp ${String(st.mcp).padStart(3)} skills [${st.skills.join(',')}] ctx ${S.context.length} parts ${dt}ms title=${h.title ? 'y' : 'n'} ${bad.map(b => b.join(':')).join(' ')}`);
  if (process.env.VERBOSE) console.log('     ctx:', ctxKinds);
}
console.log(`\n${files.length - fails}/${files.length} souborů sedí. Neznámé typy:`, unknown, 'Modely bez ceny:', noPrice, 'Přibližné přehrávání (starý formát):', approx);
process.exit(fails ? 1 : 0);

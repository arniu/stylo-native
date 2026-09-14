#!/usr/bin/env node
// 벤치 수집기. STYLO_BENCH 줄을 HTTP(serve) 또는 로그 파일/stdin(ingest)에서 모아 <dir>/<platform>-<deviceKind>-<regime>[-compiler-off][-<lib>]-<yyyymmdd>.json에 저장하고 <dir>/summary.md를 갱신한다.
// <dir>은 --dir(기본값: 현재 작업 디렉터리의 results/). --lib <tag>는 경쟁 라이브러리 앱의 결과 파일명 태그(기본 stylo는 태그 없음).
//   node collect.mjs serve  --platform ios --device-kind simulator --regime release [--compiler on|off] [--lib nativewind] [--dir results] [--port 8765] [--out file] [--exit-on-done]
//   node collect.mjs ingest --file metro.log --platform ios --device-kind simulator --regime dev [--lib nativewind] [--dir results]
//   node collect.mjs summary [--dir results]
//   node collect.mjs competitors --apps apps/benchmark,apps/bench-nativewind,apps/bench-unistyles [--out file]  (기본 out: 첫 앱의 results/competitors.md)
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function args() {
  const a = process.argv.slice(2);
  const cmd = a[0];
  const o = {};
  for (let i = 1; i < a.length; i++) {
    if (a[i].startsWith('--')) {
      const k = a[i].slice(2);
      const v = a[i + 1] !== undefined && !a[i + 1].startsWith('--') ? a[++i] : 'true';
      o[k] = v;
    }
  }
  return { cmd, o };
}
function ymd(d = new Date()) {
  // 로컬 날짜(측정한 날 기준; UTC로 하면 KST 자정 전 측정이 전날로 찍힘)
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}
function gitCommit() {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return null;
  }
}

// ---------- stats ----------
export function sorted(xs) {
  return [...xs].sort((a, b) => a - b);
}
export function median(xs) {
  const s = sorted(xs);
  if (s.length === 0) return NaN;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
/** 선형 보간 분위수(PERCENTILE.INC): pos = q·(n−1) */
export function quantile(xs, q) {
  const s = sorted(xs);
  if (s.length === 0) return NaN;
  const pos = q * (s.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}
export function summary(xs) {
  return { n: xs.length, median: median(xs), p95: quantile(xs, 0.95), min: Math.min(...xs), max: Math.max(...xs) };
}
/**
 * 노이즈 판정(표본 10·비정규 분포라 t-검정 대신 부호검정 + 폭 조건을 AND로 쓴다. 같은 regime·같은 기기끼리만 비교):
 *  Δ = median(target) − median(baseline). 라운드별 쌍 차이(target_i − baseline_i)의 부호가 Δ와 같은 라운드 수 = same.
 *  일관성 = same ≥ ceil(0.9·n)(n=10이면 9/10, 부호검정 양측 p≈0.021). 폭 = max(p95−median)(두 분포).
 *  "노이즈 밖" = 일관성 AND |Δ| > 폭. 그 외는 "노이즈 이내".
 */
export function compare(t, b) {
  const st = summary(t.map((s) => s.value));
  const sb = summary(b.map((s) => s.value));
  const delta = st.median - sb.median;
  const byRound = new Map(b.map((s) => [s.round, s.value]));
  let same = 0;
  let n = 0;
  for (const s of t) {
    const bv = byRound.get(s.round);
    if (bv === undefined) continue;
    n++;
    const d = s.value - bv;
    if (d === 0 ? delta === 0 : Math.sign(d) === Math.sign(delta)) same++;
  }
  const consistent = n > 0 && same >= Math.ceil(0.9 * n);
  const spread = Math.max(st.p95 - st.median, sb.p95 - sb.median);
  const outside = consistent && Math.abs(delta) > spread;
  const verdict = !outside ? 'within noise' : delta > 0 ? 'SLOWER (outside noise)' : 'faster (outside noise)';
  return { delta, pct: sb.median !== 0 ? (delta / sb.median) * 100 : NaN, same, n, consistent, spread, verdict, target: st, baseline: sb };
}

// ---------- document ----------
function resultsDir(o) {
  return resolve(o.dir ?? 'results');
}
function outFile(o) {
  if (o.out) return resolve(o.out);
  const comp = o.compiler === 'off' ? '-compiler-off' : '';
  const lib = o.lib ? `-${o.lib}` : '';
  return join(resultsDir(o), `${o.platform}-${o['device-kind']}-${o.regime}${comp}${lib}-${ymd()}.json`);
}
function loadDoc(file, o) {
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const doc = {
    schemaVersion: 1,
    platform: o.platform,
    deviceKind: o['device-kind'],
    regime: o.regime,
    compiler: o.compiler ?? 'on',
    date: ymd(),
    commit: gitCommit(),
    collectedAt: new Date().toISOString(),
    env: null,
    scenarios: {},
  };
  if (o.lib) doc.lib = o.lib;
  return doc;
}
function handleLine(doc, line) {
  if (line.startsWith('STYLO_BENCH_START ')) {
    const j = JSON.parse(line.slice('STYLO_BENCH_START '.length));
    doc.env = j.env;
    if (j.env && j.env.commit && doc.commit && j.env.commit !== doc.commit) console.warn(`[collect] commit mismatch: bundle ${j.env.commit} vs repo ${doc.commit}`);
    return 'start';
  }
  if (line.startsWith('STYLO_BENCH ')) {
    const j = JSON.parse(line.slice('STYLO_BENCH '.length));
    doc.env = doc.env ?? j.env;
    doc.scenarios[j.scenario] = { ...j, receivedAt: new Date().toISOString() };
    return j.scenario;
  }
  if (line.startsWith('STYLO_BENCH_DONE')) return 'done';
  return null;
}
function save(file, doc) {
  doc.collectedAt = new Date().toISOString();
  writeFileSync(file, JSON.stringify(doc, null, 1) + '\n');
}

// ---------- summary.md ----------
function fmt(x, unit) {
  if (!Number.isFinite(x)) return '—';
  if (unit === 'bytes') return (x / 1024).toFixed(0) + ' KiB';
  return x.toFixed(unit === 'ns' ? 1 : 2);
}
function docLabel(d) {
  return `${d.platform}-${d.deviceKind}-${d.regime}${d.compiler === 'off' ? '-compiler-off' : ''}${d.lib ? `-${d.lib}` : ''}-${d.date}`;
}
function envTable(d) {
  const e = d.env ?? {};
  const h = e.hermes ?? {};
  const rows = [
    ['platform / deviceKind / regime', `${d.platform} / ${d.deviceKind} / ${d.regime}`],
    ['device', `${e.deviceName ?? '?'} ${JSON.stringify(e.os ?? {})}`],
    ['RN / React / Expo', `${e.rn} / ${e.react} / ${e.expo}`],
    ['Hermes', `${h['OSS Release Version'] ?? '?'} build=${h['Build'] ?? '?'} bytecode=${h['Bytecode Version'] ?? '?'} staticHermes=${h['Static Hermes'] ?? '?'}`],
    ['new arch / __DEV__ / compiler', `${e.newArch} / ${e.dev} / ${e.compilerOn === null ? 'unknown' : e.compilerOn ? 'on' : 'off'}`],
    ['commit(bundle) / commit(repo)', `${e.commit ?? '?'} / ${d.commit ?? '?'}`],
    ['hermes stats keys', (e.statsKeys ?? []).join(', ') || 'none'],
    ['collected', d.collectedAt],
  ];
  return '| 항목 | 값 |\n|---|---|\n' + rows.map(([k, v]) => `| ${k} | ${v} |`).join('\n') + '\n';
}
function scenarioMd(sc) {
  let md = `### ${sc.title} (unit ${sc.unit}, primary \`${sc.primary}\`, warmup ${sc.config.warmup} + rounds ${sc.config.rounds}, ${(sc.durationMs / 1000).toFixed(0)}s)\n\n`;
  const metricNames = new Set();
  for (const im of Object.values(sc.impls)) for (const s of im.samples) for (const m of Object.keys(s.metrics)) metricNames.add(m);
  md += '| impl | label | metric | n | median | p95 | min | max | checks |\n|---|---|---|---|---|---|---|---|---|\n';
  for (const [k, im] of Object.entries(sc.impls)) {
    for (const m of metricNames) {
      const xs = im.samples.map((s) => s.metrics[m]).filter((x) => typeof x === 'number');
      if (xs.length === 0) continue;
      const st = summary(xs);
      const ok = im.samples.every((s) => s.check);
      md += `| ${k} | ${im.label} | ${m} | ${st.n} | ${fmt(st.median, sc.unit)} | ${fmt(st.p95, sc.unit)} | ${fmt(st.min, sc.unit)} | ${fmt(st.max, sc.unit)} | ${ok ? 'ok' : 'FAIL'} |\n`;
    }
  }
  const allocKeys = ['js_totalAllocatedBytes', 'js_numGCs', 'js_gcCPUTime', 'js_gcTime', 'js_numYGCollections'];
  const hasAlloc = Object.values(sc.impls).some((im) => im.samples.some((s) => s.alloc));
  if (hasAlloc) {
    md += '\nHermes 델타(run당 median): ' + '| impl | ' + allocKeys.join(' | ') + ' |\n|---|' + allocKeys.map(() => '---').join('|') + '|\n';
    for (const [k, im] of Object.entries(sc.impls)) {
      const cells = allocKeys.map((ak) => {
        const xs = im.samples.map((s) => (s.alloc ? s.alloc[ak] : undefined)).filter((x) => typeof x === 'number');
        if (xs.length === 0) return '—';
        const m = median(xs);
        return ak.endsWith('Bytes') ? (m / 1024).toFixed(0) + ' KiB' : m.toFixed(ak.includes('Time') ? 3 : 1);
      });
      md += `| ${k} | ${cells.join(' | ')} |\n`;
    }
  }
  if (sc.compare.length > 0) {
    md += '\n| 비교(tag) | target | baseline | metric | Δ median | Δ % | 같은 부호 | 폭(p95−med) | 판정 |\n|---|---|---|---|---|---|---|---|---|\n';
    for (const c of sc.compare) {
      const t = sc.impls[c.target];
      const b = sc.impls[c.baseline];
      if (!t || !b) continue;
      const tv = t.samples.map((s) => ({ round: s.round, value: s.metrics[c.metric] })).filter((s) => typeof s.value === 'number');
      const bv = b.samples.map((s) => ({ round: s.round, value: s.metrics[c.metric] })).filter((s) => typeof s.value === 'number');
      if (tv.length === 0 || bv.length === 0) continue;
      const r = compare(tv, bv);
      md += `| ${c.tag} | ${c.target} | ${c.baseline} | ${c.metric} | ${fmt(r.delta, sc.unit)} | ${Number.isFinite(r.pct) ? r.pct.toFixed(1) + '%' : '—'} | ${r.same}/${r.n} | ${fmt(r.spread, sc.unit)} | ${r.verdict} |\n`;
    }
  }
  return md + '\n';
}
export function writeSummary(dir) {
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  let md = '# stylo-native benchmark summary (generated by scripts/collect.mjs summary)\n\n';
  md += `생성: ${new Date().toISOString()}. 판정 규칙: Δ = median(target) − median(baseline); 라운드별 쌍 차이 부호가 Δ와 같은 라운드가 ≥ ceil(0.9·n)이고 |Δ| > max(p95−median)이면 "outside noise", 아니면 "within noise". 낮을수록 좋다.\n\n`;
  for (const f of files) {
    const d = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    if (!d.scenarios || typeof d.scenarios !== 'object') continue; // 벤치 스키마가 아닌 JSON(tsc 타입체크 측정 산출 등)은 집계하지 않는다
    md += `## ${docLabel(d)} (\`${f}\`)\n\n` + envTable(d) + '\n';
    for (const id of Object.keys(d.scenarios)) md += scenarioMd(d.scenarios[id]);
  }
  writeFileSync(join(dir, 'summary.md'), md);
  return files.length;
}

// ---------- competitors.md ----------
// 경쟁 벤치 요약: 앱마다 "그 앱의 라이브러리 impl vs 그 앱의 baseline a"(primary metric) 상대 판정만 싣는다(ADR-014).
// 앱마다 번들·Babel/Metro 변환이 달라 앱 간 절대값 비교는 무효이므로 표를 앱별로 분리하고 같은 행에 두 앱을 두지 않는다.
const COMPETITOR_REGIMES = ['ios-simulator-release', 'android-emulator-release']; // compiler on. dev·compiler-off 파일은 싣지 않는다.
const COMPETITOR_SCENARIOS = ['S2', 'S3', 'S4', 'S5'];
// 앱 디렉터리 basename → 라이브러리 impl id(우선)와 그 앱의 baseline a 설명. 목록에 없는 앱은 impls 키에서 a·b·c가 아닌 유일한 것을 고른다.
const COMPETITOR_APPS = {
  benchmark: { lib: 'd', baseline: 'a = plain StyleSheet, 앱 전역 변환 없음. S5는 a 없이 측정하므로(baseline b) missing.' },
  'bench-nativewind': { lib: 'nativewind', baseline: 'a = NativeWind jsx runtime의 interop 래퍼를 통과한 plain StyleSheet(className 유무와 무관하게 모든 View/Text가 감싸짐).' },
  'bench-unistyles': { lib: 'unistyles', baseline: 'a = Unistyles babel plugin root 밖(baseline/)의 plain StyleSheet + react-native View/Text(래퍼 없음).' },
};
function regimeKey(d) {
  return `${d.platform}-${d.deviceKind}-${d.regime}${d.compiler === 'off' ? '-compiler-off' : ''}`;
}
/** 앱 results/의 벤치 JSON을 regime별로 최신(collectedAt) 하나씩 고른다 */
function latestByRegime(dir) {
  const out = new Map();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const d = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    if (!d.scenarios || typeof d.scenarios !== 'object') continue;
    const k = regimeKey(d);
    const prev = out.get(k);
    if (!prev || (d.collectedAt ?? '') > (prev.doc.collectedAt ?? '')) out.set(k, { file: f, doc: d });
  }
  return out;
}
function libImplId(appDir, docs) {
  const known = COMPETITOR_APPS[basename(appDir)];
  if (known) return known.lib;
  const ids = new Set();
  for (const d of docs) for (const id of COMPETITOR_SCENARIOS) for (const k of Object.keys(d.scenarios[id]?.impls ?? {})) if (!['a', 'b', 'c'].includes(k)) ids.add(k);
  return ids.size === 1 ? [...ids][0] : null;
}
function metricSamples(im, metric) {
  return im.samples.map((s) => ({ round: s.round, value: s.metrics[metric] })).filter((s) => typeof s.value === 'number');
}
const COMPETITOR_HEAD = '| 시나리오 | metric | impl | impl median | impl p95 | a median | a p95 | Δ median | 같은 부호 | 폭(p95−med) | 판정 |\n|---|---|---|---|---|---|---|---|---|---|---|\n';
function missingRow(id, why) {
  return `| ${id} | — | — | — | — | — | — | — | — | — | missing (${why}) |\n`;
}
/** 한 앱·한 regime 표. lib가 null이면 impl id 미탐지. 반환: { md, missing } */
function competitorTable(entry, lib) {
  let md = COMPETITOR_HEAD;
  let missing = 0;
  for (const id of COMPETITOR_SCENARIOS) {
    const sc = entry?.doc.scenarios[id];
    let why = !entry ? '파일 없음' : lib === null ? 'lib impl id 미탐지' : !sc ? '시나리오 없음' : !sc.impls[lib] ? `impl ${lib} 없음` : !sc.impls.a ? 'impl a 없음' : null;
    const tv = why ? [] : metricSamples(sc.impls[lib], sc.primary);
    const bv = why ? [] : metricSamples(sc.impls.a, sc.primary);
    if (!why && (tv.length === 0 || bv.length === 0)) why = `metric ${sc.primary} 표본 없음`;
    if (why) {
      md += missingRow(id, why);
      missing++;
      continue;
    }
    const r = compare(tv, bv);
    const u = sc.unit;
    md += `| ${id} (${u}) | ${sc.primary} | ${lib} (${sc.impls[lib].label}) | ${fmt(r.target.median, u)} | ${fmt(r.target.p95, u)} | ${fmt(r.baseline.median, u)} | ${fmt(r.baseline.p95, u)} | ${fmt(r.delta, u)} | ${r.same}/${r.n} | ${fmt(r.spread, u)} | ${r.verdict} |\n`;
  }
  return { md, missing };
}
export function writeCompetitors(appDirs, out) {
  let md = '# 경쟁 벤치 요약 (generated by scripts/collect.mjs competitors)\n\n';
  md += `생성: ${new Date().toISOString()}. regime: ${COMPETITOR_REGIMES.map((r) => `\`${r}\``).join(', ')} (compiler on; dev·compiler-off 파일은 싣지 않는다). 시나리오 ${COMPETITOR_SCENARIOS.join('/')}의 primary metric만 판정하며, 같은 regime 파일이 여러 개면 최신(collectedAt) 하나만 쓰고 파일명·날짜·commit을 표 제목에 적는다.\n\n`;
  md += '각 행은 그 앱 안의 baseline a 대비 상대 판정이다. 앱마다 번들·Babel/Metro 변환이 다르므로 앱 간 절대값 비교는 무효이며 이 문서는 그런 비교를 싣지 않는다(ADR-014). 표는 앱별로 분리되어 있고 앱 간 순위·배수는 매기지 않는다.\n\n';
  md += 'noise rule(`compare`, ADR-013): Δ = median(impl) − median(a); 라운드별 쌍 차이 부호가 Δ와 같은 라운드 수(같은 부호) ≥ ceil(0.9·n)(n=10이면 9/10) AND |Δ| > max(p95−median)(두 분포)이면 outside noise(Δ > 0이면 `SLOWER (outside noise)`, Δ < 0이면 `faster (outside noise)`), 아니면 `within noise`. 낮을수록 좋다. `missing` = 그 regime 파일·시나리오·impl이 없어 판정 불가(괄호에 이유).\n\n';
  let missing = 0;
  for (const appDir of appDirs) {
    const byRegime = latestByRegime(join(appDir, 'results'));
    const lib = libImplId(appDir, [...byRegime.values()].map((e) => e.doc));
    const app = relative(process.cwd(), appDir) || '.';
    md += `## ${app} — ${lib === null ? 'lib impl id 미탐지' : `\`${lib}\` vs baseline \`a\``}\n\n`;
    const known = COMPETITOR_APPS[basename(appDir)];
    if (known) md += `baseline: ${known.baseline}\n\n`;
    for (const regime of COMPETITOR_REGIMES) {
      const entry = byRegime.get(regime);
      if (entry) {
        const d = entry.doc;
        const e = d.env ?? {};
        md += `### ${regime} — \`${entry.file}\` (date ${d.date}, commit bundle ${e.commit ?? '?'} / repo ${d.commit ?? '?'})\n\n`;
        md += `기기: ${e.deviceName ?? '?'} ${JSON.stringify(e.os ?? {})}. RN / React / Expo ${e.rn} / ${e.react} / ${e.expo}.\n\n`;
      } else {
        md += `### ${regime} — missing (파일 없음)\n\n`;
      }
      const t = competitorTable(entry, lib);
      md += t.md + '\n';
      missing += t.missing;
    }
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, md);
  return missing;
}

// ---------- commands ----------
// CLI 진입부는 이 파일이 main module일 때만 실행한다(다른 스크립트가 compare 등을 import할 때 argv를 해석하지 않도록).
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) main();
function main() {
  const { cmd, o } = args();
  if (cmd === 'summary') {
    console.log('summary: ' + writeSummary(resultsDir(o)) + ' files');
  } else if (cmd === 'competitors') {
    if (!o.apps || o.apps === 'true') throw new Error('--apps required');
    const apps = o.apps.split(',').map((a) => resolve(a));
    const out = o.out ? resolve(o.out) : join(apps[0], 'results', 'competitors.md');
    const missing = writeCompetitors(apps, out);
    console.log(`competitors: ${apps.length} apps, ${missing} missing rows → ${out}`);
  } else if (cmd === 'ingest') {
    for (const k of ['platform', 'device-kind', 'regime']) if (!o[k]) throw new Error('--' + k + ' required');
    const text = o.file ? readFileSync(o.file, 'utf8') : readFileSync(0, 'utf8');
    const file = outFile(o);
    mkdirSync(dirname(file), { recursive: true });
    const doc = loadDoc(file, o);
    let n = 0;
    for (const raw of text.split('\n')) {
      const idx = raw.indexOf('STYLO_BENCH');
      if (idx < 0) continue;
      const r = handleLine(doc, raw.slice(idx).trim());
      if (r) n++;
    }
    save(file, doc);
    writeSummary(resultsDir(o));
    console.log(`ingested ${n} lines → ${file}`);
  } else if (cmd === 'serve') {
    for (const k of ['platform', 'device-kind', 'regime']) if (!o[k]) throw new Error('--' + k + ' required');
    const file = outFile(o);
    mkdirSync(dirname(file), { recursive: true });
    const doc = loadDoc(file, o);
    const port = Number(o.port ?? 8765);
    const server = createServer((req, res) => {
      if (req.method !== 'POST') {
        res.writeHead(200).end('stylo bench collector\n');
        return;
      }
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const r = handleLine(doc, body.trim());
        if (r) {
          save(file, doc);
          console.log(`[collect] ${r} (${body.length} bytes) → ${file}`);
        }
        res.writeHead(200).end('ok');
        if (r === 'done') {
          writeSummary(resultsDir(o));
          console.log('[collect] DONE; summary.md updated');
          if (o['exit-on-done']) server.close(() => process.exit(0));
        }
      });
    });
    server.listen(port, '0.0.0.0', () => console.log(`[collect] listening on 0.0.0.0:${port} → ${file}`));
  } else {
    console.log('usage: collect.mjs serve|ingest|summary|competitors [--platform ios|android --device-kind simulator|emulator|device --regime release|dev --compiler on|off --lib tag --dir results --port 8765 --out file --file log --exit-on-done --apps dir1,dir2]');
    process.exit(1);
  }
}

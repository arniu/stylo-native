#!/usr/bin/env node
// 재검토 gate 3개를 결과 JSON 하나에서 판정한다(노이즈 규칙은 collect.mjs의 compare 하나만 쓴다).
//   node packages/bench-harness/scripts/check-gates.mjs <results.json>
// gate1 = S3 d vs b total, gate2 = S4 d vs a total, gate3 = S5 d vs b second.
// 게이트마다 `gateN <scenario> <target> vs <baseline> <metric>: <verdict>` 한 줄. 하나라도 SLOWER (outside noise)이거나
// 시나리오·impl·metric이 파일에 없으면(missing) exit 1 — 없는 게이트가 조용히 통과하지 않도록.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compare } from './collect.mjs';

const GATES = [
  { scenario: 'S3', target: 'd', baseline: 'b', metric: 'total' },
  { scenario: 'S4', target: 'd', baseline: 'a', metric: 'total' },
  { scenario: 'S5', target: 'd', baseline: 'b', metric: 'second' },
];

function samples(im, metric) {
  return im.samples.map((s) => ({ round: s.round, value: s.metrics[metric] })).filter((s) => typeof s.value === 'number');
}

const file = process.argv[2];
if (!file) {
  console.log('usage: check-gates.mjs <results.json>');
  process.exit(1);
}
const doc = JSON.parse(readFileSync(resolve(file), 'utf8'));
let failed = false;
GATES.forEach((g, i) => {
  const head = `gate${i + 1} ${g.scenario} ${g.target} vs ${g.baseline} ${g.metric}:`;
  const sc = doc.scenarios?.[g.scenario];
  const t = sc?.impls?.[g.target];
  const b = sc?.impls?.[g.baseline];
  const tv = t ? samples(t, g.metric) : [];
  const bv = b ? samples(b, g.metric) : [];
  if (tv.length === 0 || bv.length === 0) {
    console.log(`${head} missing`);
    failed = true;
    return;
  }
  const r = compare(tv, bv);
  console.log(`${head} ${r.verdict}`);
  if (r.verdict === 'SLOWER (outside noise)') failed = true;
});
process.exit(failed ? 1 : 0);

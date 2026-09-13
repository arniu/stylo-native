// S8 startup: 200 sheets 모듈 import(require) 시간. 모듈은 한 세션에서 한 번만 평가되므로 copy 3개 = 표본 3개(warmup 0, rounds 3), 라운드마다 순서 회전.
import type { BenchScenario, Impl } from '../../bench/harness';

type Mod = { sheets: readonly unknown[] };
const loaders: Record<string, Array<() => Mod>> = {
  a: [() => require('./gen/s8-a-0'), () => require('./gen/s8-a-1'), () => require('./gen/s8-a-2')],
  d: [() => require('./gen/s8-d-0'), () => require('./gen/s8-d-1'), () => require('./gen/s8-d-2')],
  dt: [() => require('./gen/s8-dt-0'), () => require('./gen/s8-dt-1'), () => require('./gen/s8-dt-2')],
};
function impl(key: string, label: string): Impl {
  return {
    key,
    label,
    run: async (ctx) => {
      const load = loaders[key][ctx.round];
      const t0 = performance.now();
      const m = load();
      const ms = performance.now() - t0;
      return { metrics: { ms }, check: m.sheets.length === 200 };
    },
  };
}
export const S8: BenchScenario = {
  id: 'S8',
  title: 'S8 startup (require module with 200 sheets)',
  unit: 'ms',
  primary: 'ms',
  warmup: 0,
  rounds: 3,
  compare: [
    { target: 'd', baseline: 'a', metric: 'ms', tag: 'startup static' },
    { target: 'dt', baseline: 'a', metric: 'ms', tag: 'startup themed def' },
  ],
  impls: [impl('a', 'StyleSheet.create ×200'), impl('d', 'createStyleSheet(obj) ×200'), impl('dt', 'createStyleSheet(factory) ×200')],
};

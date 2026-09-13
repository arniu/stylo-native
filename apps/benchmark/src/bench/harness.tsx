// Phase 6 하네스: BenchHost(React 트리에 시나리오 Root를 mount/step/unmount) + runScenario(interleave·회전·warm-up·측정).
// 시간: performance.now()로 setState 직전(t0) → 마지막 useLayoutEffect(commit, JS render + Fabric shadow tree commit + Yoga layout 포함)
//       → 마지막 onLayout(layout, 레이아웃 이벤트 전달까지). release는 ReactFabric-prod라 Profiler onRender가 없다(phase6-progress.md).
import { createElement, useCallback, useLayoutEffect, useState, type ComponentType } from 'react';
import { collectEnv, hermesStats, statsDelta } from './env';
import { sleep } from './stats';
import type { Compare, ImplOut, Sample, ScenarioLine } from './types';

export interface RootProps {
  step: number;
  onLayout: () => void;
}
export type BenchRoot = ComponentType<RootProps>;

type HostState = { Root: BenchRoot | null; step: number; runId: number };
let setHost: ((s: HostState) => void) | null = null;
let commitCb: ((t: number) => void) | null = null;
let layoutCb: ((t: number) => void) | null = null;

function CommitProbe({ step, runId }: { step: number; runId: number }) {
  useLayoutEffect(() => {
    if (commitCb !== null) commitCb(performance.now());
  }, [step, runId]);
  return null;
}

export function BenchHost() {
  const [st, setSt] = useState<HostState>({ Root: null, step: 0, runId: 0 });
  useLayoutEffect(() => {
    setHost = setSt;
    return () => {
      setHost = null;
    };
  }, []);
  const onLayout = useCallback(() => {
    if (layoutCb !== null) layoutCb(performance.now());
  }, []);
  const Root = st.Root;
  return (
    <>
      {Root !== null ? createElement(Root, { key: st.runId, step: st.step, onLayout }) : null}
      <CommitProbe step={st.step} runId={st.runId} />
    </>
  );
}

export interface Timing {
  t0: number;
  commit: number;
  layout: number;
  layouts: number;
}
let runSeq = 0;
function renderWait(Root: BenchRoot | null, step: number, runId: number, expectLayouts: number): Promise<Timing> {
  return new Promise((resolve, reject) => {
    if (setHost === null) {
      reject(new Error('BenchHost not mounted'));
      return;
    }
    let commit = 0;
    let layouts = 0;
    let last = 0;
    let done = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
      if (done) return;
      done = true;
      commitCb = null;
      layoutCb = null;
      if (timer !== null) clearTimeout(timer);
      resolve({ t0, commit, layout: last, layouts });
    };
    commitCb = (t) => {
      commit = t;
      if (layouts >= expectLayouts) finish();
      else timer = setTimeout(finish, 2000); // onLayout이 안 오면 2초 후 종료(layouts로 드러남)
    };
    layoutCb = (t) => {
      layouts++;
      last = t;
      if (commit !== 0 && layouts >= expectLayouts) finish();
    };
    const t0 = performance.now();
    setHost({ Root, step, runId });
  });
}

export interface RunCtx {
  round: number;
  mount(Root: BenchRoot, expectLayouts?: number): Promise<Timing>;
  step(step: number, expectLayouts?: number): Promise<Timing>;
}
export interface RunOut {
  metrics: Record<string, number>;
  steps?: number[];
  check: boolean;
  note?: string;
}
export interface Impl {
  key: string;
  label: string;
  run: (ctx: RunCtx) => Promise<RunOut>;
  /** unmount 뒤 정리(handle release 등) */
  after?: () => void;
}
export interface BenchScenario {
  id: string;
  title: string;
  unit: string;
  primary: string;
  impls: readonly Impl[];
  compare: readonly Compare[];
  warmup?: number;
  rounds?: number;
}

export interface Progress {
  scenario: string;
  round: number;
  totalRounds: number;
  impl: string;
}

export async function runScenario(
  sc: BenchScenario,
  compilerOn: boolean | null,
  onProgress: (p: Progress) => void,
): Promise<ScenarioLine> {
  const warmup = sc.warmup ?? 2;
  const rounds = sc.rounds ?? 10;
  const total = warmup + rounds;
  const impls: Record<string, ImplOut> = {};
  for (const im of sc.impls) impls[im.key] = { label: im.label, samples: [] };
  const started = performance.now();
  const startedAt = new Date().toISOString();
  for (let r = 0; r < total; r++) {
    const k = sc.impls.length;
    for (let j = 0; j < k; j++) {
      const im = sc.impls[(j + r) % k]; // 라운드마다 순서 회전(A/B/A/B interleave)
      onProgress({ scenario: sc.id, round: r, totalRounds: total, impl: im.key });
      let currentRoot: BenchRoot | null = null;
      const runId = ++runSeq;
      const ctx: RunCtx = {
        round: r,
        mount(Root, expectLayouts = 0) {
          currentRoot = Root;
          return renderWait(Root, 0, runId, expectLayouts);
        },
        step(step, expectLayouts = 0) {
          if (currentRoot === null) return Promise.reject(new Error('step before mount'));
          return renderWait(currentRoot, step, runId, expectLayouts);
        },
      };
      const s0 = hermesStats();
      const out = await im.run(ctx);
      const s1 = hermesStats();
      if (currentRoot !== null) await renderWait(null, 0, ++runSeq, 0); // unmount commit까지 대기
      if (im.after) im.after();
      await sleep(150); // GC 유도 대기(global.gc 없음)
      if (r >= warmup) {
        const sample: Sample = { round: r - warmup, metrics: out.metrics, alloc: statsDelta(s0, s1), check: out.check };
        if (out.steps) sample.steps = out.steps;
        if (out.note) sample.note = out.note;
        impls[im.key].samples.push(sample);
      }
    }
  }
  return {
    v: 1,
    scenario: sc.id,
    title: sc.title,
    unit: sc.unit,
    primary: sc.primary,
    lowerIsBetter: true,
    config: { warmup, rounds },
    compare: [...sc.compare],
    env: collectEnv(compilerOn),
    impls,
    startedAt,
    durationMs: performance.now() - started,
  };
}

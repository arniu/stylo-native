// Phase 6 벤치 결과 스키마(앱 → STYLO_BENCH 한 줄 → scripts/collect.mjs → results/*.json). 문서: results/README.md
export interface Sample {
  round: number;
  /** 시나리오별 metric 이름 → 값(ms | ns | bytes). primary가 비교 기준 */
  metrics: Record<string, number>;
  /** 단계형 시나리오(S3 tick·S4 flip·S5 switch)의 단계별 값 */
  steps?: number[];
  /** HermesInternal.getInstrumentedStats() 델타(run 전후). 없으면 null */
  alloc: Record<string, number> | null;
  /** 정확성 검사(compiler on/off 비교용) */
  check: boolean;
  note?: string;
}
export interface ImplOut {
  label: string;
  samples: Sample[];
}
export interface Compare {
  target: string;
  baseline: string;
  metric: string;
  /** 재검토 게이트 번호 또는 가설 번호 */
  tag: string;
}
export interface BenchEnv {
  platform: string;
  os: Record<string, unknown>;
  deviceName: string | null;
  executionEnvironment: string | null;
  rn: string;
  react: string;
  expo: string;
  hermes: Record<string, unknown> | null;
  newArch: boolean;
  dev: boolean;
  compilerOn: boolean | null;
  commit: string | null;
  statsKeys: string[] | null;
}
export interface ScenarioLine {
  v: 1;
  scenario: string;
  title: string;
  unit: string;
  primary: string;
  lowerIsBetter: true;
  config: { warmup: number; rounds: number };
  compare: Compare[];
  env: BenchEnv;
  impls: Record<string, ImplOut>;
  startedAt: string;
  durationMs: number;
}

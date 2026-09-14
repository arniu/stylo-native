# Step 0: s9-static90-scenario

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-009.md](/docs/adr/ADR-009.md)
- [docs/adr/ADR-013.md](/docs/adr/ADR-013.md)
- [docs/adr/ADR-007.md](/docs/adr/ADR-007.md)
- [apps/benchmark/results/README.md](/apps/benchmark/results/README.md)
- [apps/benchmark/src/bench/harness.tsx](/apps/benchmark/src/bench/harness.tsx)
- [apps/benchmark/src/bench/types.ts](/apps/benchmark/src/bench/types.ts)
- [apps/benchmark/src/scenarios/bench/s5-theme.tsx](/apps/benchmark/src/scenarios/bench/s5-theme.tsx)
- [apps/benchmark/src/scenarios/bench/index.ts](/apps/benchmark/src/scenarios/bench/index.ts)
- [docs/conventions/expo.md](/docs/conventions/expo.md)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: dedupe 실기기 재판정(ADR-009)에 쓸 벤치 시나리오 S9(static 키 90% sheet, dedupe on/off)를 `apps/benchmark`에 추가하고 iOS 시뮬레이터 release(compiler on)에서 1회 수집한다. 판정은 `collect.mjs`의 compare 규칙(noise rule)만 쓰고 수치 주장은 하지 않는다.

파일: `apps/benchmark/src/scenarios/bench/s9-dedupe90.tsx`(새로 작성), `apps/benchmark/src/scenarios/bench/index.ts`(등록). 기존 `s5-theme.tsx`(같은 first/second 측정 방식, `dn` impl의 `__setDedupe` 토글)와 `bench/harness.tsx`의 `BenchScenario`/`Impl` 인터페이스를 그대로 따른다.

시나리오 정의:
- `scenario: 'S9'`, `title: 'S9 dedupe static-90'`, `unit: 'ms'`, `primary: 'second'`, `lowerIsBetter: true`, config는 S5와 동일(warmup 2, rounds 10).
- sheet: S5와 같은 규모(N개 아이템, K개 distinct themed sheet)로 하되 각 sheet의 키 중 90%가 theme를 읽지 않는 static 값(중첩 객체 `shadowOffset: { width, height }`·배열 `transform: [{ translateX }]` 포함)이고 10%만 themed 값(`t.colors.*`)이다. 키 수는 sheet keys 정책값 64 미만.
- impl 2개: `d-on`(dedupe on, 기본) / `d-off`(dedupe off). 각 run 시작 시 `stylo-native/core`의 `__setDedupe(true|false)`를 build 전에 호출하고, `__resetForTests()` 후 run 전용 `defineThemes({ light, dark }, 'light')`와 새 themed sheet(def) K개를 만든다(캐시가 비어 있어야 dedupe가 build에 관여한다). run 안에서 자체 `<ThemeProvider store={runStore}>`로 렌더한다.
- 측정: S5와 같이 `first` = 1번째 전환(light→dark, cold slots), `second` = 3번째 전환(→dark, warm), `steps` 배열에 전환별 값, `alloc`은 run 전후 `HermesInternal.getInstrumentedStats()` 델타(없으면 null). `check`는 렌더된 배경색이 기대 theme 값과 일치하는지로 true/false.
- `compare`: `[{ target: 'd-on', baseline: 'd-off', metric: 'second', tag: 'H4/90' }, { target: 'd-on', baseline: 'd-off', metric: 'first', tag: 'H4/90 first' }]`.

수집 절차(iOS 시뮬레이터 release, compiler on = `app.json`의 `expo.experiments.reactCompiler: true` 확인):
```bash
corepack yarn workspace stylo-native build
cd apps/benchmark
node scripts/collect.mjs serve --platform ios --device-kind simulator --regime release --exit-on-done &
EXPO_PUBLIC_BENCH_AUTORUN=1 EXPO_PUBLIC_BENCH_ONLY=S9 EXPO_PUBLIC_BENCH_HOST=$(ipconfig getifaddr en0):8765 EXPO_PUBLIC_BENCH_COMMIT=$(git rev-parse --short HEAD) npx expo run:ios --configuration Release
```
결과는 같은 날짜의 `results/ios-simulator-release-<yyyymmdd>.json`에 시나리오 단위로 병합된다(같은 파일명이면 시나리오별 덮어쓰기). 수집 후 `node scripts/collect.mjs summary`로 `summary.md`를 갱신한다. `results/README.md`의 측정 정의에 S9 한 줄(무엇을 재는지)을 추가한다.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- `__resetForTests()`가 전역 슬롯(store·클래스 슬롯 포함)을 초기화하므로, S9 이후 같은 세션에서 실행되는 다른 시나리오(module-scope def·앱 전역 store를 쓰는 S5 등)가 깨지지 않게 S9를 자체 완결(자체 defineThemes·def·Provider)로 만들고, S9 다음에 S5를 돌려 `check`가 true인지 확인한다. 깨지면 S9를 시나리오 목록 맨 뒤에 두고 사유를 주석에 남긴다.
- static 값에 중첩 객체·배열이 포함되어야 dedupe의 깊이 ≤ 2 비교가 실제로 작동한다.
- `check`는 전환 후 실제 렌더된 색상으로 판정한다(dedupe on/off 양쪽 동일해야 함).
- run 사이 unmount 후 대기(기존 하네스 규칙)와 impl 순서 회전(A/B interleave)을 하네스가 하도록 기존 `BenchScenario` 계약을 따른다.

## Acceptance Criteria

```bash
corepack yarn workspace benchmark tsc --noEmit && node -e "const fs=require('fs');const d='apps/benchmark/results';const f=fs.readdirSync(d).filter(x=>/^ios-simulator-release-[0-9]{8}\.json$/.test(x)).sort().pop();if(!f){console.error('no ios-simulator-release file');process.exit(1)}const j=JSON.parse(fs.readFileSync(d+'/'+f,'utf8'));const s=j.scenarios&&j.scenarios.S9;if(!s||!s.impls||!s.impls['d-on']||!s.impls['d-off']){console.error('S9 with impls d-on/d-off missing in '+f);process.exit(1)}console.log('S9 ok: '+f)"
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 결과에 따라 `index.json`의 이 step status를 직접 갱신한다:
   - AC 통과 → `"status": "completed"`, `"summary"`에 다음 step이 이어받는 데 필요한 산출물 요약(생성·수정한 핵심 파일/모듈, 노출한 주요 인터페이스·시그니처, 다음 step이 따라야 할 설계 결정·제약). 과정 서술은 빼고 산출물 중심으로 간결하게
   - 3회 수정 시도 후에도 실패 → `"status": "error"`, `"error_message"`에 구체적 에러
   - 사용자 개입 필요 (API 키, 인증, 수동 설정 등) → `"status": "blocked"`, `"blocked_reason"` 기록 후 즉시 중단

주의: status/summary/error_message/blocked_reason은 작업 세션이 기록한다. 타임스탬프(started_at/completed_at/failed_at/blocked_at)는 runner가 기록하므로 직접 넣지 마라.

## 금지사항

- hot path(themed `useStyles` 진입·`resolveStyles`·variant 호출)에 연산·할당을 추가하지 마라. 이유: 우선순위 1 runtime perf·2 allocation과 ADR-007의 release hot path 연산 예산.
- 성능 수치(ms/ns/bytes/배수)를 문서·주석·README·커밋 메시지에 쓰지 마라. 이유: ADR-013의 수치 금지 규율. 수치는 regime 태그와 함께 `apps/benchmark/results/`의 JSON·summary.md에만 둔다.
- D1~D83·ADR-001~ADR-016의 결정을 재론하거나 바꾸지 마라. 이유: 변경 금지 결정. 새 결정이 필요하면 이 step의 status를 `blocked`로 두고 `blocked_reason`에 질문을 적어 사용자에게 넘긴다.
- 라이브러리(`packages/stylo-native/src`)를 바꾸지 마라. 이유: 이 phase는 측정만 하며, 라이브러리 변경은 기존 결과 파일의 baseline을 무효화한다.
- dev 빌드(Metro)에서 수집한 값을 release 파일에 넣지 마라. 이유: regime이 섞이면 판정이 무효(ADR-013).
- 기존 테스트를 깨뜨리지 마라

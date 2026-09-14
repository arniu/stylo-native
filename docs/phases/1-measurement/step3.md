# Step 3: h14-nav-stack

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-014.md](/docs/adr/ADR-014.md)
- [docs/adr/ADR-013.md](/docs/adr/ADR-013.md)
- [docs/adr/ADR-002.md](/docs/adr/ADR-002.md)
- [apps/benchmark/results/README.md](/apps/benchmark/results/README.md)
- [apps/benchmark/scripts/check-gates.mjs](/apps/benchmark/scripts/check-gates.mjs)
- [apps/benchmark/src/scenarios/bench/s10-reanimated.tsx](/apps/benchmark/src/scenarios/bench/s10-reanimated.tsx)
- [apps/benchmark/src/scenarios/bench/index.ts](/apps/benchmark/src/scenarios/bench/index.ts)
- [docs/conventions/expo.md](/docs/conventions/expo.md)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: 내비게이션 스택 시나리오 S11(가설 H14: 전환 비용은 mount된 non-frozen 화면의 소비자 수에 비례)을 추가·수집하고 게이트를 재확인한다.

1. 설치: `cd apps/benchmark && npx expo install @react-navigation/native @react-navigation/native-stack react-native-screens react-native-safe-area-context`. `npx expo-doctor` 통과.

2. S11 — `apps/benchmark/src/scenarios/bench/s11-nav-stack.tsx`: `scenario: 'S11'`, `title: 'S11 nav stack theme switch'`, `unit: 'ms'`, `primary: 'switch'`. run마다 새 `NavigationContainer` + native stack(`createNativeStackNavigator`)을 mount하고 프로그램적으로 5-deep으로 push한다(화면 Screen1→Screen5). 각 화면에는 themed 소비자 N개(`useStyles` + `View`, N은 200 내외)가 있고, 각 소비자는 `useLayoutEffect`에서 전역 카운터를 증가시킨다(재렌더된 소비자 수 계측). depth 5 도달 후 `store.set('dark')` → `switch` = t0 → 그 commit의 마지막 `useLayoutEffect`, `rerendered` = 전환으로 인해 layout effect가 실행된 소비자 수(전환 직전 카운터를 0으로). impl 2개: `freeze-off`(`enableFreeze(false)`) / `freeze-on`(`enableFreeze(true)`; react-native-screens의 `enableFreeze`는 run 시작 전, 컨테이너 mount 전에 호출). `check`는 depth 5 화면의 배경색이 dark theme 값과 일치하는지. `compare`: `[{ target: 'freeze-on', baseline: 'freeze-off', metric: 'switch', tag: 'H14 freeze' }, { target: 'freeze-on', baseline: 'freeze-off', metric: 'rerendered', tag: 'H14 rerendered consumers' }]`. `index.ts`에 등록.

3. 수집(iOS 시뮬레이터 release, compiler on): `EXPO_PUBLIC_BENCH_ONLY=S11,S3,S4,S5`로 S11과 게이트 시나리오를 재수집 → `node scripts/collect.mjs summary` → `node scripts/check-gates.mjs results/ios-simulator-release-<date>.json`.

4. `results/README.md` 측정 정의에 S11 한 줄(`switch`·`rerendered` 정의) 추가.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- `enableFreeze`는 전역 설정이므로 run 종료 후 원래 값으로 되돌리고, 다음 impl의 컨테이너 mount 전에 다시 설정한다.
- freeze-on에서 unfocused 화면의 소비자는 전환을 놓칠 수 있다 — `rerendered` 계측은 그 사실을 기록하는 지표이며, `check`는 포커스된 depth 5 화면만 판정한다.
- 프로그램적 push 5회가 모두 commit된 뒤(마지막 화면 onLayout) 전환을 시작한다.
- react-native-screens 설치로 다른 시나리오의 `check`·게이트가 바뀌지 않는지 재수집으로 확인한다.

## Acceptance Criteria

```bash
corepack yarn workspace benchmark tsc --noEmit && cd apps/benchmark && F=$(ls -t results/ios-simulator-release-[0-9]*.json | head -1) && node scripts/check-gates.mjs "$F" && node -e "const j=require(process.argv[1]);const s=j.scenarios&&j.scenarios.S11;if(!s||!s.impls||!s.impls['freeze-on']||!s.impls['freeze-off']){console.error('S11 impls missing');process.exit(1)}console.log('S11 ok')" "$PWD/$F"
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
- 라이브러리(`packages/stylo-native/src`)를 바꾸지 마라. 이유: 이 phase는 측정만 한다.
- 벤치 앱의 다른 시나리오를 NavigationContainer 안으로 옮기지 마라. 이유: 기존 결과 파일과의 비교 가능성 유지.
- 기존 테스트를 깨뜨리지 마라

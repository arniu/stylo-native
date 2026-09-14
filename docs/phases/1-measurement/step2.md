# Step 2: h9-reanimated

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-014.md](/docs/adr/ADR-014.md)
- [docs/adr/ADR-013.md](/docs/adr/ADR-013.md)
- [docs/adr/ADR-008.md](/docs/adr/ADR-008.md)
- [apps/benchmark/results/README.md](/apps/benchmark/results/README.md)
- [apps/benchmark/scripts/collect.mjs](/apps/benchmark/scripts/collect.mjs)
- [apps/benchmark/src/scenarios/bench/s5-theme.tsx](/apps/benchmark/src/scenarios/bench/s5-theme.tsx)
- [apps/benchmark/src/scenarios/bench/s9-dedupe90.tsx](/apps/benchmark/src/scenarios/bench/s9-dedupe90.tsx)
- [apps/benchmark/src/scenarios/bench/index.ts](/apps/benchmark/src/scenarios/bench/index.ts)
- [docs/conventions/expo.md](/docs/conventions/expo.md)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: `apps/benchmark`에 Reanimated를 설치하고 worklet 캡처 시나리오 S10을 추가·수집한 뒤, 같은 시뮬레이터에서 S3/S4/S5를 재수집해 Reanimated/worklets babel plugin이 baseline(a/b)과 stylo(d)의 게이트 판정을 오염시키지 않았음을 새 스크립트 `check-gates.mjs`로 확인한다(ADR-014).

1. 설치: `cd apps/benchmark && npx expo install react-native-reanimated react-native-worklets`(SDK 57 호환 버전을 expo가 고른다). `babel.config.js`의 plugins 마지막에 `'react-native-worklets/plugin'`을 추가한다(Reanimated 4 요구). `npx expo-doctor` 통과 확인. iOS는 `npx expo run:ios`가 pod를 다시 설치한다.

2. S10 — `apps/benchmark/src/scenarios/bench/s10-reanimated.tsx`: `scenario: 'S10'`, `title: 'S10 reanimated worklet capture'`, `unit: 'ms'`, `primary: 'switch'`. 100개 animated card(`Animated.View` + `useAnimatedStyle`; 카드마다 shared value 하나가 opacity/translate를 구동). impl 2개 × sheet 크기 2단계 = 4 impl: `whole-sheet-s`/`whole-sheet-l`(worklet이 `useStyles` 결과 `s` 전체를 캡처해 안에서 `s.card.backgroundColor` 등을 읽음) / `primitives-s`/`primitives-l`(렌더에서 `const bg = s.card.backgroundColor` 같은 primitive를 뽑아 worklet은 그 값만 캡처하고 `useAnimatedStyle`의 deps에 `[s]` 명시). sheet 크기: `s` = 작은 sheet(키 8개 내외), `l` = 큰 sheet(키 48개 내외, sheet keys 정책값 64 미만). 측정: `mount`(t0 → 마지막 onLayout)과 `switch`(`store.set` → 그 commit의 마지막 `useLayoutEffect`; S5와 같은 방식, 2번째 전환 값). `check`는 전환 후 카드 배경색이 기대 theme 값인지. `compare`: `[{ target: 'whole-sheet-s', baseline: 'primitives-s', metric: 'switch', tag: 'H9 small' }, { target: 'whole-sheet-l', baseline: 'primitives-l', metric: 'switch', tag: 'H9 large' }, { target: 'whole-sheet-l', baseline: 'whole-sheet-s', metric: 'switch', tag: 'H9 size scaling' }]`. `index.ts`에 등록.

3. `apps/benchmark/scripts/check-gates.mjs` 작성. 시그니처: `node scripts/check-gates.mjs <results.json>`. 동작: 파일을 읽어 세 게이트를 `collect.mjs`의 `compare`(export됨) 규칙으로 판정한다 — gate1 = S3 `d` vs `b` metric `total`, gate2 = S4 `d` vs `a` metric `total`, gate3 = S5 `d` vs `b` metric `second`. 게이트마다 `gateN <scenario> <target> vs <baseline> <metric>: <verdict>` 한 줄을 출력하고, 어느 하나라도 verdict가 `SLOWER (outside noise)`이면 exit 1, 시나리오·impl이 파일에 없으면 그 게이트를 `missing`으로 출력하고 exit 1. `collect.mjs`를 import할 때 CLI 분기가 실행되지 않도록 `collect.mjs`의 CLI 진입부를 main-module 가드(`import.meta.url === pathToFileURL(process.argv[1]).href`)로 감싼다(기존 CLI 동작은 그대로).

4. 수집(iOS 시뮬레이터 release, compiler on): S10 → 그 다음 S3,S4,S5 재수집(같은 날짜 파일에 병합). 명령은 이전 step과 같고 `EXPO_PUBLIC_BENCH_ONLY=S10,S3,S4,S5`. 수집 후 `node scripts/collect.mjs summary`와 `node scripts/check-gates.mjs results/ios-simulator-release-<date>.json` 실행.

5. `results/README.md` 측정 정의에 S10 한 줄과 check-gates 사용법 한 줄 추가. 게이트가 노이즈 밖으로 느려졌다면 plugin 오염 가능성이므로 status `blocked`(사유에 어느 게이트인지).

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- Reanimated의 dev freeze(`freezeObjectInDev`)와 라이브러리의 dev 컨테이너 freeze가 충돌해 경고가 나오면 그대로 기록한다(release 측정에는 영향 없음).
- worklet이 frozen sheet 컨테이너를 캡처할 때 직렬화 경고가 나오는지 확인하고 `check`로 정확성을 판정한다.
- babel plugin 추가 후 React Compiler(`expo.experiments.reactCompiler`)와의 순서 문제로 빌드가 실패하면 plugin 순서를 조정한다(worklets plugin은 마지막).
- `check-gates.mjs`는 시나리오나 impl이 없을 때 조용히 통과하지 않고 `missing`으로 exit 1 해야 한다.

## Acceptance Criteria

```bash
corepack yarn workspace benchmark tsc --noEmit && cd apps/benchmark && F=$(ls -t results/ios-simulator-release-[0-9]*.json | head -1) && node scripts/check-gates.mjs "$F" && node -e "const j=require(process.argv[1]);const s=j.scenarios&&j.scenarios.S10;if(!s||!s.impls||!s.impls['whole-sheet-s']||!s.impls['primitives-s']||!s.impls['whole-sheet-l']||!s.impls['primitives-l']){console.error('S10 impls missing');process.exit(1)}console.log('S10 ok')" "$PWD/$F"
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
- 게이트가 노이즈 밖으로 느려졌을 때 plugin을 빼고 재측정해 통과시키지 마라. 이유: 오염 자체가 발견 사항이며 사용자 결정 대상(blocked).
- 기존 테스트를 깨뜨리지 마라

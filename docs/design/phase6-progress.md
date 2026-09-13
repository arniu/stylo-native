# Phase 6 진행 상태 (2026-09-14)

입력: `docs/design/phase6-brief.md`. 다른 에이전트가 이어받을 때는 이 문서 → brief → `phase5-report.md` §7 순으로 읽는다. 수치 규율: 이 문서에 성능 수치는 없다(수치는 `apps/benchmark/results/*.json`과 `phase6-report.md`에만).

## 단계 체크리스트

- [x] **사전 작업 완료** — W25(`defineThemes` 전 themed `useStyles`/`resolveStyles` → dev throw; `src/core/dev.ts` `w25NoThemes`, 호출 지점 `useStyles.ts` no-Provider 분기·`sheet.ts` `buildSlot`) + Jest 1개(`dev-messages.test.tsx`, 64 tests 통과). `packages/stylo-native/README.md` 신규(`__DEV__` 정의 요구사항, 공개 phantom `__r` 확정·변경 없음). AGENTS.md에 dev 메시지 25개 표기. pack → `fixtures/jest-rn`(test + tsc 프로브)·`fixtures/jest-expo` 통과 → `expo export --platform ios --platform web --no-bytecode --source-maps`에서 `[stylo]` 0건·W1 문구 0건·소스맵에 `core/dev.js` 없음.
- [x] **시나리오 구현 완료** — 라이브러리: `__setDedupe`(core 내부 export, cold path 전용 H4 스위치) + Jest 1개(65 tests). 앱: `src/bench/{types,env,report,stats,harness}.ts(x)`(BenchHost·runScenario: warm-up 2 + 10 라운드, 라운드마다 impl 순서 회전, run 전후 Hermes stats 델타, unmount 후 150ms 대기), `src/scenarios/bench/{sheets,s1-creation,s2-mount,s3-rerender(S3/S3p/S3t),s4-variant,s5-theme,s7-retention,s8-startup,micro(H7/H10/H11/H12),BenchScreen}`, `scripts/gen-s8.mjs`(postinstall, `gen/`은 gitignore), `scripts/collect.mjs`(serve/ingest/summary), `scripts/h13-tsc.mjs`, `results/README.md`(스키마). `app.json`: ATS/LocalNetwork(iOS), `expo-build-properties`(Android cleartext). 실행: `EXPO_PUBLIC_BENCH_AUTORUN=1 [EXPO_PUBLIC_BENCH_ONLY=S4] [EXPO_PUBLIC_BENCH_HOST=ip:8765] EXPO_PUBLIC_BENCH_COMMIT=<hash>`. iOS 시뮬레이터 dev(Expo Go)에서 하네스 동작 확인(S1·S8·S2 표본·check 정상, 수치는 results/에만).
- [ ] 시뮬레이터(iOS release)·에뮬레이터(Android release) 측정 완료
- [ ] iPhone 실기기 release 측정 완료(연결 안 되면 "차단됨")
- [ ] 판정 + `phase6-report.md`

## 확인된 환경 사실(사전 작업 중)

- `xcrun xctrace list devices`: iPhone("하태경의 iPhone", iPhone 12 mini, iOS 26.2)은 **Offline**, `devicectl list devices`에서 `unavailable`. 실기기 단계는 연결되면 진행, 아니면 차단됨으로 기록.
- iOS 시뮬레이터 6대(iOS 26.5 등), AVD 2개(`Galaxy_S24_Ultra_API_35`, `Pixel7_API33_Dev`), 부팅된 것 없음. `adb devices` 비어 있음.
- RN 0.86.3 release는 `ReactFabric-prod`를 고른다(`Libraries/Renderer/shims/ReactFabric.js`, `__DEV__` 분기만) → release에서 `React.Profiler` `onRender`는 호출되지 않는다. JS 렌더 시간은 `performance.now()`(setState 직전 → 마지막 `useLayoutEffect`)로 측정하고, dev regime에서만 Profiler `actualDuration`을 병기한다.
- iOS `RCTLog.mm`: 임계값은 `RCTLogLevelInfo - 1`(release 동일), 기본 로그 함수는 `os_log`(subsystem `com.facebook.react.log`, category `javascript`, info 레벨) → 시뮬레이터 release에서 `console.log` 줄은 `xcrun simctl spawn booted log stream --level info --predicate 'subsystem == "com.facebook.react.log"'`로 수집 가능. 병행으로 HTTP POST 수집(`EXPO_PUBLIC_BENCH_HOST`)도 둔다.
- Hermes: iOS는 `RCT_HERMES_V1_ENABLED`가 "0"이 아니면 Hermes V1(`HERMES_V1_VERSION_NAME=250829098.0.17`), 아니면 0.17.0. 실제 엔진은 런타임 `HermesInternal.getRuntimeProperties()`로 기록.
- Expo metro-config 기본 `inlineRequires: false`, `experimentalImportSupport: true`.
- JDK 기본 18.0.2(다른 후보 11, 8). Android release 빌드 가능 여부는 빌드 단계에서 확인.

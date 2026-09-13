# Phase 6 진행 상태 (2026-09-14)

입력: `docs/design/phase6-brief.md`. 다른 에이전트가 이어받을 때는 이 문서 → brief → `phase5-report.md` §7 순으로 읽는다. 수치 규율: 이 문서에 성능 수치는 없다(수치는 `apps/benchmark/results/*.json`과 `phase6-report.md`에만).

## 단계 체크리스트

- [x] **사전 작업 완료** — W25(`defineThemes` 전 themed `useStyles`/`resolveStyles` → dev throw; `src/core/dev.ts` `w25NoThemes`, 호출 지점 `useStyles.ts` no-Provider 분기·`sheet.ts` `buildSlot`) + Jest 1개(`dev-messages.test.tsx`, 64 tests 통과). `packages/stylo-native/README.md` 신규(`__DEV__` 정의 요구사항, 공개 phantom `__r` 확정·변경 없음). AGENTS.md에 dev 메시지 25개 표기. pack → `fixtures/jest-rn`(test + tsc 프로브)·`fixtures/jest-expo` 통과 → `expo export --platform ios --platform web --no-bytecode --source-maps`에서 `[stylo]` 0건·W1 문구 0건·소스맵에 `core/dev.js` 없음.
- [x] **시나리오 구현 완료** — 라이브러리: `__setDedupe`(core 내부 export, cold path 전용 H4 스위치) + Jest 1개(65 tests). 앱: `src/bench/{types,env,report,stats,harness}.ts(x)`(BenchHost·runScenario: warm-up 2 + 10 라운드, 라운드마다 impl 순서 회전, run 전후 Hermes stats 델타, unmount 후 150ms 대기), `src/scenarios/bench/{sheets,s1-creation,s2-mount,s3-rerender(S3/S3p/S3t),s4-variant,s5-theme,s7-retention,s8-startup,micro(H7/H10/H11/H12),BenchScreen}`, `scripts/gen-s8.mjs`(postinstall, `gen/`은 gitignore), `scripts/collect.mjs`(serve/ingest/summary), `scripts/h13-tsc.mjs`, `results/README.md`(스키마). `app.json`: ATS/LocalNetwork(iOS), `expo-build-properties`(Android cleartext). 실행: `EXPO_PUBLIC_BENCH_AUTORUN=1 [EXPO_PUBLIC_BENCH_ONLY=S4] [EXPO_PUBLIC_BENCH_HOST=ip:8765] EXPO_PUBLIC_BENCH_COMMIT=<hash>`. iOS 시뮬레이터 dev(Expo Go)에서 하네스 동작 확인(S1·S8·S2 표본·check 정상, 수치는 results/에만).
- [x] **iOS 시뮬레이터 release 측정 완료** — iPhone 17 Pro 시뮬레이터(iOS 26.5), `npx expo run:ios --configuration Release`, compiler on 13개 시나리오 전부(`results/ios-simulator-release-20260914.json`) + compiler off S3·S4·S5·H10·H12(`results/ios-simulator-release-compiler-off-20260914.json`, app.json은 다시 on으로 복원). 모든 `check` ok(compiler on/off 정확성 게이트 통과). 수치는 results/와 report에만.
- [x] **Android 에뮬레이터 release 측정 완료** — AVD `Galaxy_S24_Ultra_API_35`(Android 15, arm64, google_apis), `expo run:android`는 메모리 부족으로 중단돼 `./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon`(JDK 18 x86_64, 12분)로 APK만 빌드 → 에뮬레이터 부팅 → `adb install` → `am start`. 13개 시나리오 전부(`results/android-emulator-release-20260914.json`), 모든 `check` ok. 수집 host는 `10.0.2.2:8765`. H13은 호스트에서 `node scripts/h13-tsc.mjs 5` → `results/h13-tsc-20260914.json`(TS 6.0 `baseUrl` deprecated 에러 → 스크립트에서 제거).
- [x] **iPhone 실기기 release 측정: 차단됨** — 측정 직전 재확인(`xcrun xctrace list devices` → Devices Offline, `devicectl list devices` → unavailable, USB 미인식). 실기기 수치 없음. 연결되면 `results/README.md`의 실행 절차대로 `--device` 빌드만 하면 된다.
- [x] **판정 + `phase6-report.md` 작성 완료** — 게이트 3개 미발동, H1·H2·H3·H8·H11 pass, H5 부분 pass, H4·H7·H10·H12·H13 fail(조치는 결정만 기록, 미구현), H6·H9·H14 미측정, 실기기 차단됨. 질문 4개는 report §10. Phase 6 종료(PHASE6_DONE).

## 확인된 환경 사실(사전 작업·측정 중)

- `xcrun xctrace list devices`: iPhone("하태경의 iPhone", iPhone 12 mini, iOS 26.2)은 **Offline**, `devicectl list devices`에서 `unavailable`. 실기기 단계는 연결되면 진행, 아니면 차단됨으로 기록.
- iOS 시뮬레이터 6대(iOS 26.5 등), AVD 2개(`Galaxy_S24_Ultra_API_35`, `Pixel7_API33_Dev`), 부팅된 것 없음. `adb devices` 비어 있음.
- RN 0.86.3 release는 `ReactFabric-prod`를 고른다(`Libraries/Renderer/shims/ReactFabric.js`, `__DEV__` 분기만) → release에서 `React.Profiler` `onRender`는 호출되지 않는다. JS 렌더 시간은 `performance.now()`(setState 직전 → 마지막 `useLayoutEffect`)로 측정하고, dev regime에서만 Profiler `actualDuration`을 병기한다.
- iOS `RCTLog.mm`: 임계값은 `RCTLogLevelInfo - 1`(release 동일), 기본 로그 함수는 `os_log`(subsystem `com.facebook.react.log`, category `javascript`, info 레벨) → 시뮬레이터 release에서 `console.log` 줄은 `xcrun simctl spawn booted log stream --level info --predicate 'subsystem == "com.facebook.react.log"'`로 수집 가능. 병행으로 HTTP POST 수집(`EXPO_PUBLIC_BENCH_HOST`)도 둔다.
- Hermes: iOS는 `RCT_HERMES_V1_ENABLED`가 "0"이 아니면 Hermes V1(`HERMES_V1_VERSION_NAME=250829098.0.17`), 아니면 0.17.0. 실제 엔진은 런타임 `HermesInternal.getRuntimeProperties()`로 기록.
- Expo metro-config 기본 `inlineRequires: false`, `experimentalImportSupport: true`.
- JDK 기본 18.0.2(다른 후보 11, 8). Android release 빌드 가능 여부는 빌드 단계에서 확인.
- (측정 중) 시뮬레이터에 이전 세션의 Expo Go(dev 번들, autorun)가 전면에 남아 있으면 `expo run:ios`가 여는 URL이 "Open in benchmark?" 프롬프트에 걸려 release 앱이 뜨지 않는다 → `simctl terminate host.exp.Exponent` 후 `simctl launch <udid> com.anonymous.benchmark`. `expo run:ios --configuration Release`는 종료 후에도 Metro(8081)를 남긴다(측정 전 kill).
- (측정 중) Hermes V1(250829098.0.17, Static Hermes, hades concurrent GC)에서 `HermesInternal.getInstrumentedStats()` 존재 확인(V5·H5 가용). 키: js_numGCs, js_gcCPUTime, js_gcTime, js_totalAllocatedBytes, js_allocatedBytes, js_heapSize, js_mallocSizeEstimate, js_vaSize, js_externalBytes, js_markStackOverflows. `js_numYGCollections`는 없다.
- (측정 중) compiler on/off 감지(`compilerOn`)는 두 번째 렌더 이후에만 확정되므로 첫 시나리오(S1 또는 부분 실행의 첫 항목) 줄은 `null`로 남는다. 파일 단위 판단은 두 번째 이후 시나리오 줄로.
- (측정 중) `collect.mjs` 파일명 날짜를 UTC → 로컬 날짜로 고쳤다(KST 자정 전 측정이 전날로 찍히던 문제).

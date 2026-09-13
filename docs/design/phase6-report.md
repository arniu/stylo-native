# Phase 6 보고서 — 벤치마크: prototype vs StyleSheet.create vs inline (2026-09-14)

입력: `docs/design/phase6-brief.md`, 인수인계서 `phase6-progress.md`(이력용). 이 문서의 수치는 전부 이 세션에서 실측한 값이며(`apps/benchmark/results/*.json`), 모든 수치에 regime을 붙인다. **본 측정 regime(iPhone 실기기 release)은 차단됨** — 실기기 수치는 없다. 아래 수치는 전부 참고 regime(iOS 시뮬레이터 release, Android 에뮬레이터 release)이다.

## 0. 요약

- **재검토 게이트 3개 모두 미발동.** S3(d vs b), S4(d vs a 손 배열), S5 두 번째 전환(d vs b)에서 d가 노이즈 밖으로 느린 regime이 없다(§6). 아키텍처 재검토 불필요.
- **hot path 파리티(H1·H2·H3·H8) pass**, S2 mount도 a/b/c/d 네 구현이 노이즈 이내. compiler on/off 정확성 게이트(`check`) 전부 통과.
- **fail 4개**: H4(dedupe 효과 측정 불가), H7·H10·H12(microbench에서 노이즈 밖, 단 시나리오 규모에서는 계산상 총량 ≤ 2 ms로 보이지 않음), H13(tsc check time 2.4×, instantiations 5.7×). 조치는 결정만 기록(§9), 구현하지 않았다.
- **미측정 3개**: H6(dev regime 미실행), H9(Reanimated 미설치), H14(5-deep 스택 시나리오 미구현).
- 창설 비용(S1·S8)은 가설 번호 없이 보고만: themed def는 `StyleSheet.create` 대비 500 sheet당 수 ms 단위로 크다(§4).

## 1. 환경표

| 항목 | iOS 시뮬레이터 release | Android 에뮬레이터 release | iPhone 실기기 release |
|---|---|---|---|
| 기기 | iPhone 17 Pro Simulator, iOS 26.5(`executionEnvironment: bare`) | AVD `Galaxy_S24_Ultra_API_35`(`sdk_gphone64_arm64`, Android 15/API 35, google_apis arm64-v8a, 4 vCPU, 1440×3120) | **차단됨** — "하태경의 iPhone"(iPhone 12 mini, iOS 26.2) `xctrace` Offline, `devicectl` unavailable, USB 미인식 |
| 호스트 | macOS(Darwin 25.6.0), Apple Silicon, 16 GB | 동일(JDK 18.0.2 x86_64로 Gradle 9.3.1 실행) | — |
| RN / React / Expo | 0.86.3 / 19.2.3 / 57.0.22 | 동일 | — |
| Hermes(`getRuntimeProperties`) | OSS Release Version 250829098.0.17(Hermes V1), Static Hermes true, GC hades(concurrent), Bytecode 98, Build Release | 동일 | — |
| New Architecture / `__DEV__` | true / false | true / false | — |
| React Compiler | on(전 시나리오) + off(S3·S4·S5·H10·H12) — 런타임 감지 `compilerOn` true/false로 확인 | on | — |
| 번들 commit(`EXPO_PUBLIC_BENCH_COMMIT`) | on: `b6ab18c`, off: `0198ebe` | `8795cdc` | — |
| 빌드 | `npx expo run:ios --configuration Release --device <udid>` | `./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon` → `adb install` → `am start`(`expo run:android`는 에뮬레이터+Gradle 동시 실행 시 메모리 부족으로 중단) | — |
| 수집 | HTTP POST → `scripts/collect.mjs serve`(host `192.168.219.102:8765`) | 동일(host `10.0.2.2:8765`) | — |
| 결과 파일 | `results/ios-simulator-release-20260914.json`, `results/ios-simulator-release-compiler-off-20260914.json` | `results/android-emulator-release-20260914.json` | 없음 |
| H13(호스트) | `node scripts/h13-tsc.mjs 5`, TypeScript 6.0.3 → `results/h13-tsc-20260914.json` | | |

`HermesInternal.getInstrumentedStats()`는 두 플랫폼 모두 존재(V5·H5 가용). 숫자 키: `js_numGCs, js_gcCPUTime, js_gcTime, js_totalAllocatedBytes, js_allocatedBytes, js_heapSize, js_mallocSizeEstimate, js_vaSize, js_externalBytes, js_markStackOverflows, js_VMExperiments`. release는 `ReactFabric-prod`라 `Profiler.onRender`가 없어 JS 렌더는 `performance.now()`(setState 직전 → 그 commit의 마지막 `useLayoutEffect`)로 측정했다(`results/README.md` 측정 정의).

## 2. 절차와 "노이즈 이내" 정의

- 시나리오마다 warm-up 2 + 측정 10 라운드(S8은 0+3, S7은 0+1). 라운드마다 impl 순서를 회전(A/B/A/B interleave). run 사이 unmount 후 150 ms 대기(`global.gc` 없음). 같은 세션에서 앱 재시작 없이 13개 시나리오를 순서대로 실행.
- **노이즈 정의(`scripts/collect.mjs compare`)**: Δ = median(target) − median(baseline). 라운드별 쌍 차이(target_i − baseline_i)의 부호가 Δ와 같은 라운드 수가 ≥ ceil(0.9·n)(n=10이면 9/10, 부호검정 양측 p≈0.021)이고 **동시에** |Δ| > max(p95 − median)(두 분포)이면 "노이즈 밖". 그 외는 "노이즈 이내". 통계 검정은 부호검정만 쓰고 t-검정은 쓰지 않았다(표본 10, 분포 비정규).
- 게이트는 brief대로 (1) S3 d vs b `total`, (2) S4 d vs a `total`, (3) S5 d vs b `second`로 판정. a(plain StyleSheet) 대비 delta는 보고만.

## 3. 시나리오별 결과표(primary metric median, 낮을수록 좋다)

전체 표(median/p95/min/max, Hermes 델타, 모든 비교 행)는 부록 A와 `results/summary.md`. 여기서는 primary median만.

### 3.1 렌더 시나리오(ms)

| 시나리오 · primary | regime | a `StyleSheet.create` | b `StyleSheet+useContext+useMemo` | c inline | d stylo | 기타 |
|---|---|---|---|---|---|---|
| S2 mount · `render`(2000 View+Text) | iOS sim release | 227.6 | 228.8 | 227.8 | 226.5 | mount(onLayout까지) a 1546.9 / b 1561.0 / c 1555.9 / d 1607.4 |
| | Android emu release | 304.4 | 312.6 | 313.8 | 316.3 | |
| S3 re-render · `total`(1000 items ×50 tick) | iOS sim release | 1497.0 | 1377.5 | — | 1515.5 | perTick a 25.2 / b 27.5 / d 29.5 |
| | iOS sim release compiler off | 1573.8 | 1373.7 | — | 1397.3 | |
| | Android emu release | 1053.1 | 1243.8 | — | 1215.2 | |
| S4 variant flip · `total`(1000 items ×20) | iOS sim release | 686.5 | — | 644.9 | 703.4 | ds(static variants) 639.8 |
| | iOS sim release compiler off | 855.9 | — | 810.6 | 945.9 | ds 832.3 |
| | Android emu release | 876.5 | — | 831.5 | 848.5 | ds 817.7 |
| S5 theme switch · `second`(1000 items, 50 defs) | iOS sim release | — | 63.4 | — | 61.1 | dp(prewarm) 62.8 · dn(dedupe off) 61.4 · first b 64.5 / d 63.1 |
| | iOS sim release compiler off | — | 65.8 | — | 61.2 | dp 61.3 · dn 61.0 · first b 64.0 / d 67.8 |
| | Android emu release | — | 84.5 | — | 85.1 | dp 86.2 · dn 87.0 · first b 78.7 / d 79.8 |

S3p(style 앞에 바뀌는 prop)·S3t(Text 배열 style)는 §5 H8과 부록 A.

### 3.2 창설·시작(ms, 보고만)

| 시나리오 | regime | a | d `createStyleSheet(obj)` | dt `createStyleSheet(factory)` | dtr = dt + 첫 resolve |
|---|---|---|---|---|---|
| S1 creation(500 sheets × 10 keys) | iOS sim release | 0.21 | 1.86 | 4.17 | 16.23 |
| | Android emu release | 0.15 | 1.19 | 7.32 | 13.34 |
| S8 startup(200 sheets 모듈 require, n=3) | iOS sim release | 0.27 | 1.28 | 3.23 | — |
| | Android emu release | 0.29 | 0.91 | 8.27 | — |

전부 a 대비 "노이즈 밖으로 느림"(S1 static d vs a는 Android에서만 노이즈 이내). 창설은 cold path라 게이트가 아니며, 500 sheet 규모에서 themed def + 첫 resolve가 두 regime 모두 20 ms 미만이다.

### 3.3 S6 할당·GC(run당 `js_totalAllocatedBytes` median, KiB; 괄호는 `js_numGCs` median)

| 시나리오 | regime | a | b | c | d | 기타 |
|---|---|---|---|---|---|---|
| S2 | iOS sim | 17,464 | 19,729 | 19,526 | 18,058 | |
| | Android emu | 10,226 | 11,368 | 11,258 | 10,522 | |
| S3 | iOS sim | 128,214 (41.5) | 164,973 (51) | — | 163,543 (52) | |
| | Android emu | 69,038 (22) | 88,397 (30) | — | 87,678 (30) | |
| S4 | iOS sim | 68,022 | — | 62,129 | 67,051 | ds 61,894 |
| | Android emu | 39,110 | — | 36,359 | 39,054 | ds 36,164 |
| S5 | iOS sim | — | 117,456 (35) | — | 104,888 (31.5) | dp 104,886 · dn 104,822 |
| | Android emu | — | 69,064 (24) | — | 62,621 (21) | dp 62,621 · dn 62,587 |

d의 할당은 b와 같은 수준(S3)이거나 적고(S5: b의 `useMemo` 재계산분), plain a보다는 S3에서 많다(themed 구현 공통: b도 같은 증가). S4 d ≈ a(손 배열).

### 3.4 S7 retention(100 defs × N themes prewarm, `js_totalAllocatedBytes` 델타)

| regime | N=4 | N=8 | N=16 | theme당 |
|---|---|---|---|---|
| iOS sim release | 1,066 KiB | 1,824 KiB | 3,645 KiB | 266 / 228 / 228 KiB |
| Android emu release | 544 KiB | 934 KiB | 1,867 KiB | 136 / 117 / 117 KiB |

N=8→16에서 정확히 2배(선형). 해제 후 live heap(`js_allocatedBytes` 델타)은 강제 GC가 없어 음수·불규칙(창 안에서 GC 7~18회) → 잔존(retention) 자체는 측정 불가, 할당 선형성만 확인.

### 3.5 microbench(ns/op, 1e6 반복)

| 가설 | regime | baseline | target | Δ | 판정 |
|---|---|---|---|---|---|
| H7 | iOS sim | same sheet 31.9 | light/dark 교대 58.2 (대조군 키 순서 다름 67.8) | +26.3 (+82%) 10/10 | 노이즈 밖 |
| | Android emu | 21.1 | 33.0 (대조군 49.0) | +11.8 (+56%) 10/10 | 노이즈 밖 |
| H10 | iOS sim (on / off) | nocmp 74.5 / 70.3 | `slot.handle === h` 83.7 / 83.5 | +9.2 / +13.2 | 노이즈 밖 |
| | Android emu | 44.6 | 46.9 | +2.4 (+5%) 10/10 | 노이즈 밖 |
| H11 | iOS sim | dense | holey | +4.5 (6/10) | 노이즈 이내 |
| | Android emu | dense | holey | 0.0 (4/10) | 노이즈 이내 |
| H12 | iOS sim (on / off) | tag 63.5 / 64.4 | `instanceof` 100.8 / 95.9 | +37.3 / +31.5 | 노이즈 밖 |
| | Android emu | 33.1 | 63.8 | +30.7 (+93%) 10/10 | 노이즈 밖 |

### 3.6 H13 tsc(호스트, sheet 500 × 10 keys × theme 3, TypeScript 6.0.3, 5회)

| 버전 | Check time median(각 회) | Instantiations | Types | Memory used median |
|---|---|---|---|---|
| a `StyleSheet.create` + View | 1.92 s (2.03 / 1.97 / 1.92 / 1.90 / 1.92) | 157,949 | 74,591 | 208,760 K |
| d `createStyleSheet(factory)` + `useStyles` + `defineThemes` | 4.57 s (4.57 / 4.52 / 4.58 / 4.46 / 4.74) | 897,659 | 88,913 | 247,204 K |

## 4. compiler on/off 정확성 게이트

iOS 시뮬레이터 release에서 compiler off로 S3·S4·S5·H10·H12를 재실행. 모든 impl의 `check`(S4/S5는 layout effect에서 기록한 렌더 값 검증) ok, 게이트 비교 판정도 on/off 동일(전부 노이즈 이내). 성능 매트릭스는 compiler on으로 고정(brief).

## 5. H1~H14 판정표

| # | 주장(요약) | 판정 | 근거(regime 표기) |
|---|---|---|---|
| H1 | themed 렌더당 비용 = `useContext+useMemo` 기준선 | **pass** | S3 d vs b `total`: iOS sim +10.0%(8/10, Δ 138 ms < 폭 753) · iOS sim off +1.7%(3/10) · Android emu −2.3%(7/10) — 3 regime 노이즈 이내. perTick도 동일. Reassure 대신 자체 하네스(release는 Profiler 불가). a 대비 delta(보고만): iOS +1.2%, Android +15.4%(7/10, 노이즈 이내) |
| H2 | 두 번째 전환 = 기준선; 첫 − 두 번째 < 1 프레임 | **pass** | S5 d `first − second`: iOS sim 63.1−61.1 = 2.0 ms · iOS sim off 67.8−61.2 = 6.6 ms · Android emu 79.8−85.1 = −5.3 ms(전부 < 16.7 ms). d vs b second: −3.6% / −6.9% / +0.7% 노이즈 이내. `prewarm`(dp vs d first)은 3 regime 모두 노이즈 이내 → 50 defs 규모에서 lazy build 비용이 노이즈 아래라 prewarm 효과가 보이지 않음 |
| H3 | 객체 인자 variant 호출 = 손 배열 | **pass(주의)** | S4 d vs a `total`: iOS sim +2.5%(6/10) · **iOS sim compiler off +10.5%(6/10, Δ 90 ms < 폭 273)** · Android emu −3.2%(7/10). 노이즈 이내이나 compiler off에서 median 차이 10%가 있어 실기기 재측정 항목. ds(static variants) vs a: −6.8% / −2.8% / −6.7% 노이즈 이내 |
| H4 | dedupe가 static 50% sheet의 전환 시간을 줄임 | **fail** | S5 sheet는 6키 중 3키 static(조건 충족). dn(dedupe off) vs d `perSwitch`: iOS sim +1.2%(6/10) · off +2.6%(4/10) · Android −2.2%(7/10); `first`도 노이즈 이내 → 측정 가능한 감소 없음 |
| H5 | live 메모리 = Σ 렌더된 def(선형) | **부분 pass** | 할당(`js_totalAllocatedBytes`)은 N=4/8/16에서 선형(§3.4). 해제 후 잔존 heap은 강제 GC 부재로 측정 불가(음수 델타). iOS/Android theme당 할당 비율 ≈ 2:1 |
| H6 | dev/release 차이는 Proxy 읽기 + freeze만 | **미측정** | 이 세션에 dev regime 측정 없음. 방법: `npx expo start` + Metro 로그 → `collect.mjs ingest --regime dev` |
| H7 | 한 factory의 sheet들은 hidden class 공유 | **fail(microbench)** | light/dark 교대 읽기가 단일 sheet 반복 대비 iOS sim +82%, Android emu +56%(10/10). 대조군(키 순서 다름)보다는 빠름(+112% / +132%). `hermesc` dump는 런타임 hidden class를 보여주지 못해 수행하지 않음. 원인 미확정(same 기준선이 단일 객체 반복이라 캐시 지역성 효과 포함 가능) |
| H8 | prop-before-style·Text 배열에서 라이브러리 고유 delta 없음 | **pass** | S3p d vs b `total`: iOS +0.6% · Android +3.3%(7/10); S3t: +3.5% · +2.2% — 노이즈 이내. Android에서 d vs a는 노이즈 밖(+10.2% / +15.1%, 10/10)이지만 **b vs a도 같은 크기로 노이즈 밖(+6.7% / +12.6%, 10/10)** → themed(context) 구현 공통 비용, 라이브러리 고유 아님 |
| H9 | worklet 캡처 비용 ∝ sheet 크기 | **미측정** | Reanimated 미설치 |
| H10 | `slot.handle === h` 비교 = 없을 때 | **fail(microbench)** | +9.2 ns/op(iOS sim, +12.4%) · +13.2(iOS off, +18.8%) · +2.4(Android emu, +5.3%), 전부 노이즈 밖. 시나리오 환산: S3 1회(useStyles 50,000회) ≈ 0.12~0.66 ms(total 1,000~1,500 ms의 0.05% 미만) → 시나리오 규모에서 비가시 |
| H11 | holey `slots`/`entries` 읽기 = dense | **pass** | iOS sim +4.5 ns(6/10) · Android 0.0 ns(4/10), 노이즈 이내 |
| H12 | `useStyles` 진입 `instanceof` = tag 비교 | **fail(microbench)** | +37.3 ns/op(iOS sim, +59%) · +31.5(iOS off) · +30.7(Android, +93%), 노이즈 밖. 시나리오 환산: S3 1회 ≈ 1.5~1.9 ms(0.1%대) → 비가시 |
| H13 | 매핑 타입이 tsc 시간을 노이즈 이내로 유지 | **fail** | check time 1.92 → 4.57 s(+138%, 5/5 일관, 폭 밖), instantiations 157,949 → 897,659(5.7×), types 74,591 → 88,913. d 프로젝트에는 `useStyles`/`defineThemes` 호출도 포함(합성 프로젝트 정의대로) |
| H14 | 전환 비용 ∝ mount된 non-frozen 화면 소비자 수 | **미측정** | 5-deep 스택 시나리오 미구현(내비게이션 라이브러리 없음) |

## 6. 재검토 게이트 판정

| 게이트 | 비교 | iOS sim release | iOS sim release compiler off | Android emu release | 판정 |
|---|---|---|---|---|---|
| (1) S3 | d vs b `total` | +10.0%, 8/10, Δ 138 < 폭 753 → 이내 | +1.7%, 3/10 → 이내 | −2.3%, 7/10 → 이내 | 미발동 |
| (2) S4 | d vs a `total` | +2.5%, 6/10 → 이내 | +10.5%, 6/10, Δ 90 < 폭 273 → 이내 | −3.2%, 7/10 → 이내 | 미발동 |
| (3) S5 | d vs b `second` | −3.6%, 7/10 → 이내 | −6.9%, 9/10, |Δ| 4.6 < 폭 11.5 → 이내 | +0.7%, 5/10 → 이내 | 미발동 |

**"아키텍처 재검토 필요" 아님.** 단서: (a) 실기기 미측정 — 시뮬레이터/에뮬레이터는 호스트 CPU에서 돌아 절대값은 실기기와 다르며 상대 비교만 유효하다고 본다. (b) S3 iOS sim(compiler on)은 8/10 라운드에서 d가 느렸고, S4 iOS sim compiler off는 median 10% 차이가 있다. 둘 다 규칙상 노이즈 이내지만 실기기에서 우선 재확인할 항목이다. (c) S3의 `total` 폭이 크다(GC 간섭: run당 41~52회) — 프로파일은 게이트 미발동이라 첨부하지 않았다.

## 7. 차단된 단계

- **iPhone 실기기 release 측정**: 측정 직전 재확인에서 "하태경의 iPhone"(iPhone 12 mini, iOS 26.2)이 `xcrun xctrace list devices` → Devices Offline, `xcrun devicectl list devices` → unavailable, USB 열거에 없음. 실기기 수치는 없고 이 보고서 어디에도 쓰지 않았다. 연결되면: `node scripts/collect.mjs serve --platform ios --device-kind device --regime release --exit-on-done` + `EXPO_PUBLIC_BENCH_AUTORUN=1 EXPO_PUBLIC_BENCH_HOST=<mac-ip>:8765 EXPO_PUBLIC_BENCH_COMMIT=$(git rev-parse --short HEAD) npx expo run:ios --device --configuration Release`(서명/신뢰 프롬프트는 기기에서 수락) → `results/ios-device-release-<date>.json`.
- 그 외 차단 없음. `expo run:android`는 메모리 부족으로 1회 중단됐고 Gradle 직접 빌드로 우회했다(§1).

## 8. 회귀 테스트로 쓰는 방법

1. baseline = `results/<platform>-<deviceKind>-<regime>[-compiler-off]-<yyyymmdd>.json`(스키마 `results/README.md`). 라이브러리 변경 후 같은 regime·같은 AVD/시뮬레이터로 재측정하면 새 날짜 파일이 생기고 `summary.md`가 파일별 섹션으로 재생성된다.
2. 비교 규칙은 `collect.mjs`의 `compare()` 하나만 쓴다(부호 일관성 ≥ 9/10 AND |Δ| > max(p95−median)). 판정 태그: `gate1/H1`, `gate2/H3`, `gate3/H2 second switch`가 "SLOWER (outside noise)"가 되면 회귀.
3. 부분 실행: `EXPO_PUBLIC_BENCH_ONLY=S3,S4,S5`(게이트만, iOS sim 약 4분 + 빌드). compiler off는 `app.json` `experiments.reactCompiler=false`로 빌드하고 `--compiler off`로 수집(끝나면 on으로 복원).
4. 절대값은 regime 간 비교하지 않는다(시뮬레이터/에뮬레이터는 호스트 부하에 민감 — 측정 중 다른 빌드·에뮬레이터를 동시에 돌리지 않는다). 파일 간 비교는 같은 regime·같은 기기끼리만.
5. H13은 `node scripts/h13-tsc.mjs 5 > results/h13-tsc-<date>.json`(호스트, 다른 부하 없이).
6. 세션 상의 함정: 시뮬레이터에 Expo Go(dev 번들)가 전면에 있으면 release 앱이 "Open in benchmark?" 프롬프트에 걸린다 → `simctl terminate host.exp.Exponent` 후 `simctl launch`. `expo run:ios`는 Metro(8081)를 남긴다. Android는 에뮬레이터를 끄고 APK를 먼저 빌드한다(16 GB 호스트).

## 9. 결정 기록(구현하지 않음, README §5 "실패 시 조치" 대응)

| 가설 | README 조치 | 이 보고서의 기록 |
|---|---|---|
| H2 pass | `prewarm` main export(D61) | 불필요. prewarm은 `stylo-native/core` 유지(README D82) |
| H3 pass | positional overload(D20 확장) | 불필요. 단 compiler off 실기기 재측정 후 재확인(README D82) |
| H4 fail | dedupe 제거(기본 off) | **결정됨(§10 결정 1 = README D78)**: 실기기 static 90% 재측정 후 판단, 그때까지 유지. 제거 시 `__setDedupe` 스위치와 canonical 비교 코드(`src/core/dedupe.ts`)가 대상 |
| H7 fail(micro) | 미기재 | 문서화만: "같은 factory의 theme별 sheet를 한 컴포넌트에서 교대로 읽는 패턴은 단일 sheet 반복보다 느릴 수 있다(원인 미확정)". 실제 `useStyles`는 렌더당 한 theme만 읽으므로 hot path 영향은 계산상 없음 |
| H10·H12 fail(micro) | H10: index 재사용(D41) 재검토 / H12: 미기재 | **결정됨(§10 결정 3 = README D80)**: 비가시로 문서화·종결, 비교 유지. 시나리오 규모 환산 비용은 S3 1회당 합계 ≤ 2.6 ms(0.2% 미만)로 게이트에 보이지 않음 |
| H13 fail | `ValidSheet`를 factory overload에만, `Resolve` 단순화 검토 | **결정됨(§10 결정 2 = README D79)**: 다음 executing step, 수용 기준 check time 1.5배 이내 |
| H6·H9·H14 미측정 | — | H6는 dev regime 1회 측정으로 닫을 수 있음(§5). H9는 Reanimated 설치가 전제. H14는 내비게이션 스택 시나리오 추가가 전제 |

## 10. 사용자 결정(확정)

2026-09-14 사용자 확정. README §2 D78~D81로 등재(변경 금지). 구현은 이 보고서에서 하지 않았다.

1. **H4(dedupe)**(D78): 지금 제거하지 않는다. iPhone 실기기 측정 시 static 키 90% sheet 시나리오로 dedupe on/off를 재측정하고, 그때도 효과가 없으면 제거한다(기본 off가 아니라 코드 삭제: `__setDedupe` 스위치와 `src/core/dedupe.ts`의 canonical 비교). 그때까지 현재 코드 유지.
2. **H13(tsc)**(D79): 다음 단계(executing step)에서 `ValidSheet`를 factory overload에만 적용하고 `Resolve`를 단순화한다. 수용 기준은 같은 `scripts/h13-tsc.mjs`로 `StyleSheet.create` 프로젝트 대비 check time 1.5배 이내.
3. **H10·H12(microbench fail)**(D80): "시나리오 규모에서 비가시(S3 1회당 합계 2.6 ms 미만)"로 문서화하고 종결. `instanceof` brand와 `slot.handle === h` 비교는 유지한다.
4. **실기기**(D81): 재검토 게이트 판정(3개 미발동)은 시뮬레이터/에뮬레이터 결과로 인정한다. iPhone 실기기 측정은 기기 연결 시 §7 절차로 별도 실행하며, S3 iOS compiler on과 S4 compiler off를 우선 재확인한다.

## 부록 A. 생성 표(`results/*.json` → primary median/p95 + 모든 비교 행)


#### ios-simulator-release

**S1 creation (500 sheets × 10 keys)** — primary `ms` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create | 0.21 | 0.28 | ok |
| d | createStyleSheet(obj) | 1.86 | 3.05 | ok |
| dt | createStyleSheet(factory) | 4.17 | 6.47 | ok |
| dtr | createStyleSheet(factory) + resolveStyles | 16.23 | 18.26 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| creation static | d→a | ms | 1.65 | +771.7% | 10/10 | 1.19 | SLOWER (outside noise) |
| creation themed def | dt→a | ms | 3.96 | +1851.2% | 10/10 | 2.30 | SLOWER (outside noise) |
| creation themed def + first resolve | dtr→a | ms | 16.02 | +7490.4% | 10/10 | 2.03 | SLOWER (outside noise) |

**S8 startup (require module with 200 sheets)** — primary `ms` (ms), n=3

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create ×200 | 0.27 | 0.47 | ok |
| d | createStyleSheet(obj) ×200 | 1.28 | 1.38 | ok |
| dt | createStyleSheet(factory) ×200 | 3.23 | 3.85 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| startup static | d→a | ms | 1.01 | +378.8% | 3/3 | 0.21 | SLOWER (outside noise) |
| startup themed def | dt→a | ms | 2.96 | +1109.7% | 3/3 | 0.62 | SLOWER (outside noise) |

**S2 mount (2000 View+Text, 3-element style arrays)** — primary `render` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create | 227.64 | 281.02 | ok |
| b | StyleSheet + useContext + useMemo | 228.84 | 249.19 | ok |
| c | inline objects | 227.81 | 231.32 | ok |
| d | stylo useStyles | 226.48 | 240.32 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| parity | d→b | render | -2.35 | -1.0% | 6/10 | 20.35 | within noise |
| delta(report only) | d→a | render | -1.16 | -0.5% | 7/10 | 53.38 | within noise |
| vs inline | d→c | render | -1.33 | -0.6% | 6/10 | 13.84 | within noise |
| parity(mount) | d→b | mount | 46.43 | +3.0% | 5/10 | 282.42 | within noise |
| delta(mount, report only) | d→a | mount | 60.50 | +3.9% | 5/10 | 394.54 | within noise |

**S3 re-render (1000 items, unrelated state ×50)** — primary `total` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create | 1496.97 | 2022.55 | ok |
| b | StyleSheet + useContext + useMemo | 1377.51 | 1721.13 | ok |
| d | stylo useStyles | 1515.50 | 2268.12 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| gate1/H1 | d→b | total | 137.99 | +10.0% | 8/10 | 752.61 | within noise |
| delta(report only) | d→a | total | 18.54 | +1.2% | 6/10 | 752.61 | within noise |
| gate1/H1 perTick | d→b | perTick | 1.99 | +7.2% | 8/10 | 13.43 | within noise |

**S3p re-render (changing prop before style)** — primary `total` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create | 1886.53 | 2633.56 | ok |
| b | StyleSheet + useContext + useMemo | 1933.58 | 2616.17 | ok |
| d | stylo useStyles | 1944.59 | 2501.40 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H8 prop-before-style | d→b | total | 11.01 | +0.6% | 5/10 | 682.59 | within noise |
| delta(report only) | d→a | total | 58.05 | +3.1% | 4/10 | 747.02 | within noise |
| H8 prop-before-style perTick | d→b | perTick | -0.12 | -0.3% | 5/10 | 11.49 | within noise |

**S3t re-render (Text array style)** — primary `total` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create | 1371.11 | 1684.60 | ok |
| b | StyleSheet + useContext + useMemo | 1509.05 | 2062.32 | ok |
| d | stylo useStyles | 1561.61 | 2203.96 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H8 Text array | d→b | total | 52.56 | +3.5% | 6/10 | 642.35 | within noise |
| delta(report only) | d→a | total | 190.50 | +13.9% | 6/10 | 642.35 | within noise |
| H8 Text array perTick | d→b | perTick | 0.36 | +1.3% | 6/10 | 15.34 | within noise |

**S4 variant flip (1000 items ×20)** — primary `total` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | hand array [base, on && on] | 686.53 | 779.88 | ok |
| c | inline object | 644.87 | 958.14 | ok |
| d | stylo themed s.button({on}) | 703.35 | 888.36 | ok |
| ds | stylo static variants | 639.81 | 759.34 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| gate2/H3 | d→a | total | 16.82 | +2.5% | 6/10 | 185.01 | within noise |
| H3 static variants | ds→a | total | -46.72 | -6.8% | 7/10 | 119.53 | within noise |
| vs inline | d→c | total | 58.48 | +9.1% | 7/10 | 313.26 | within noise |
| gate2/H3 perFlip | d→a | perFlip | 0.57 | +1.7% | 6/10 | 11.80 | within noise |

**S5 theme switch ×20 (1000 items, 50 defs)** — primary `second` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| b | StyleSheet + useContext + useMemo | 63.36 | 110.88 | ok |
| d | stylo | 61.07 | 71.70 | ok |
| dp | stylo + prewarm | 62.80 | 84.16 | ok |
| dn | stylo dedupe off | 61.42 | 66.04 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| gate3/H2 second switch | d→b | second | -2.29 | -3.6% | 7/10 | 47.52 | within noise |
| H2 first switch(cold) | d→b | first | -1.40 | -2.2% | 8/10 | 15.28 | within noise |
| parity steady | d→b | perSwitch | -4.16 | -6.3% | 8/10 | 16.10 | within noise |
| H2 prewarm | dp→d | first | 1.82 | +2.9% | 6/10 | 9.50 | within noise |
| H4 dedupe off vs on | dn→d | perSwitch | 0.73 | +1.2% | 6/10 | 7.84 | within noise |
| H4 dedupe off vs on(first) | dn→d | first | 1.29 | +2.0% | 6/10 | 11.08 | within noise |

**S7 retention (100 defs × N themes prewarm → release → churn)** — primary `live16` (bytes), n=1

| impl | label | median | p95 | check |
|---|---|---|---|---|
| d | stylo prewarm N themes | -5920 KiB | -5920 KiB | ok |

**H7 hidden class sharing (alternating reads, ns/op)** — primary `ns` (ns), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| same | same sheet | 31.9 | 46.2 | ok |
| alt | light/dark alternating | 58.2 | 64.0 | ok |
| diff | different key order (control) | 67.8 | 80.0 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H7 light/dark alternating vs same | alt→same | ns | 26.3 | +82.4% | 10/10 | 14.3 | SLOWER (outside noise) |
| H7 control: different key order | diff→same | ns | 35.9 | +112.5% | 10/10 | 14.3 | SLOWER (outside noise) |

**H10 selector with/without handle compare (ns/op)** — primary `ns` (ns), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| nocmp | no compare | 74.5 | 75.7 | ok |
| cmp | slot.handle === h | 83.7 | 84.8 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H10 | cmp→nocmp | ns | 9.2 | +12.4% | 10/10 | 1.2 | SLOWER (outside noise) |

**H11 holey vs dense array read (ns/op)** — primary `ns` (ns), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| dense | dense | 62.2 | 68.0 | ok |
| holey | holey | 66.7 | 68.3 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H11 | holey→dense | ns | 4.5 | +7.2% | 6/10 | 5.8 | within noise |

**H12 instanceof vs tag compare (ns/op)** — primary `ns` (ns), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| tag | x.tag === 1 | 63.5 | 66.8 | ok |
| instanceof | x instanceof ThemedSheet | 100.8 | 103.6 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H12 | instanceof→tag | ns | 37.3 | +58.7% | 10/10 | 3.3 | SLOWER (outside noise) |


#### ios-simulator-release-compiler-off

**S3 re-render (1000 items, unrelated state ×50)** — primary `total` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create | 1573.77 | 2566.69 | ok |
| b | StyleSheet + useContext + useMemo | 1373.74 | 1804.60 | ok |
| d | stylo useStyles | 1397.26 | 2062.22 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| gate1/H1 | d→b | total | 23.52 | +1.7% | 3/10 | 664.95 | within noise |
| delta(report only) | d→a | total | -176.51 | -11.2% | 5/10 | 992.92 | within noise |
| gate1/H1 perTick | d→b | perTick | -0.97 | -3.6% | 7/10 | 15.39 | within noise |

**S4 variant flip (1000 items ×20)** — primary `total` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | hand array [base, on && on] | 855.87 | 964.80 | ok |
| c | inline object | 810.59 | 967.88 | ok |
| d | stylo themed s.button({on}) | 945.93 | 1218.59 | ok |
| ds | stylo static variants | 832.30 | 1049.13 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| gate2/H3 | d→a | total | 90.06 | +10.5% | 6/10 | 272.66 | within noise |
| H3 static variants | ds→a | total | -23.57 | -2.8% | 5/10 | 216.83 | within noise |
| vs inline | d→c | total | 135.34 | +16.7% | 7/10 | 272.66 | within noise |
| gate2/H3 perFlip | d→a | perFlip | 5.20 | +12.6% | 6/10 | 9.80 | within noise |

**S5 theme switch ×20 (1000 items, 50 defs)** — primary `second` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| b | StyleSheet + useContext + useMemo | 65.78 | 77.26 | ok |
| d | stylo | 61.22 | 69.64 | ok |
| dp | stylo + prewarm | 61.28 | 76.11 | ok |
| dn | stylo dedupe off | 61.04 | 78.78 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| gate3/H2 second switch | d→b | second | -4.56 | -6.9% | 9/10 | 11.48 | within noise |
| H2 first switch(cold) | d→b | first | 3.86 | +6.0% | 6/10 | 15.23 | within noise |
| parity steady | d→b | perSwitch | -4.14 | -6.2% | 7/10 | 8.10 | within noise |
| H2 prewarm | dp→d | first | -4.13 | -6.1% | 5/10 | 15.23 | within noise |
| H4 dedupe off vs on | dn→d | perSwitch | 1.64 | +2.6% | 4/10 | 8.10 | within noise |
| H4 dedupe off vs on(first) | dn→d | first | -1.90 | -2.8% | 7/10 | 15.23 | within noise |

**H10 selector with/without handle compare (ns/op)** — primary `ns` (ns), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| nocmp | no compare | 70.3 | 74.8 | ok |
| cmp | slot.handle === h | 83.5 | 85.1 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H10 | cmp→nocmp | ns | 13.2 | +18.8% | 9/10 | 4.5 | SLOWER (outside noise) |

**H12 instanceof vs tag compare (ns/op)** — primary `ns` (ns), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| tag | x.tag === 1 | 64.4 | 66.9 | ok |
| instanceof | x instanceof ThemedSheet | 95.9 | 103.5 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H12 | instanceof→tag | ns | 31.5 | +49.0% | 10/10 | 7.6 | SLOWER (outside noise) |


#### android-emulator-release

**S1 creation (500 sheets × 10 keys)** — primary `ms` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create | 0.15 | 0.30 | ok |
| d | createStyleSheet(obj) | 1.19 | 2.47 | ok |
| dt | createStyleSheet(factory) | 7.32 | 12.19 | ok |
| dtr | createStyleSheet(factory) + resolveStyles | 13.34 | 22.81 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| creation static | d→a | ms | 1.04 | +699.5% | 10/10 | 1.28 | within noise |
| creation themed def | dt→a | ms | 7.17 | +4810.1% | 10/10 | 4.86 | SLOWER (outside noise) |
| creation themed def + first resolve | dtr→a | ms | 13.19 | +8841.2% | 10/10 | 9.48 | SLOWER (outside noise) |

**S8 startup (require module with 200 sheets)** — primary `ms` (ms), n=3

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create ×200 | 0.29 | 0.37 | ok |
| d | createStyleSheet(obj) ×200 | 0.91 | 1.31 | ok |
| dt | createStyleSheet(factory) ×200 | 8.27 | 9.90 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| startup static | d→a | ms | 0.62 | +217.5% | 3/3 | 0.40 | SLOWER (outside noise) |
| startup themed def | dt→a | ms | 7.98 | +2789.3% | 3/3 | 1.63 | SLOWER (outside noise) |

**S2 mount (2000 View+Text, 3-element style arrays)** — primary `render` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create | 304.40 | 817.97 | ok |
| b | StyleSheet + useContext + useMemo | 312.57 | 568.37 | ok |
| c | inline objects | 313.84 | 342.41 | ok |
| d | stylo useStyles | 316.27 | 330.99 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| parity | d→b | render | 3.70 | +1.2% | 5/10 | 255.80 | within noise |
| delta(report only) | d→a | render | 11.87 | +3.9% | 6/10 | 513.57 | within noise |
| vs inline | d→c | render | 2.43 | +0.8% | 4/10 | 28.57 | within noise |
| parity(mount) | d→b | mount | 3.98 | +1.2% | 5/10 | 260.98 | within noise |
| delta(mount, report only) | d→a | mount | 12.41 | +4.0% | 5/10 | 514.23 | within noise |

**S3 re-render (1000 items, unrelated state ×50)** — primary `total` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create | 1053.09 | 1305.57 | ok |
| b | StyleSheet + useContext + useMemo | 1243.82 | 3960.95 | ok |
| d | stylo useStyles | 1215.23 | 1455.34 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| gate1/H1 | d→b | total | -28.59 | -2.3% | 7/10 | 2717.12 | within noise |
| delta(report only) | d→a | total | 162.14 | +15.4% | 7/10 | 252.48 | within noise |
| gate1/H1 perTick | d→b | perTick | -0.29 | -1.2% | 5/10 | 30.54 | within noise |

**S3p re-render (changing prop before style)** — primary `total` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create | 2018.03 | 2083.15 | ok |
| b | StyleSheet + useContext + useMemo | 2152.82 | 2285.71 | ok |
| d | stylo useStyles | 2223.18 | 2300.93 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H8 prop-before-style | d→b | total | 70.36 | +3.3% | 7/10 | 132.89 | within noise |
| delta(report only) | d→a | total | 205.15 | +10.2% | 10/10 | 77.75 | SLOWER (outside noise) |
| H8 prop-before-style perTick | d→b | perTick | 0.91 | +2.1% | 7/10 | 1.77 | within noise |

**S3t re-render (Text array style)** — primary `total` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | StyleSheet.create | 1045.69 | 1111.61 | ok |
| b | StyleSheet + useContext + useMemo | 1177.45 | 1232.19 | ok |
| d | stylo useStyles | 1203.54 | 1284.19 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H8 Text array | d→b | total | 26.09 | +2.2% | 8/10 | 80.65 | within noise |
| delta(report only) | d→a | total | 157.85 | +15.1% | 10/10 | 80.65 | SLOWER (outside noise) |
| H8 Text array perTick | d→b | perTick | 1.02 | +4.5% | 8/10 | 1.31 | within noise |

**S4 variant flip (1000 items ×20)** — primary `total` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| a | hand array [base, on && on] | 876.49 | 904.07 | ok |
| c | inline object | 831.52 | 849.87 | ok |
| d | stylo themed s.button({on}) | 848.46 | 884.32 | ok |
| ds | stylo static variants | 817.75 | 894.26 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| gate2/H3 | d→a | total | -28.03 | -3.2% | 7/10 | 35.85 | within noise |
| H3 static variants | ds→a | total | -58.75 | -6.7% | 9/10 | 76.51 | within noise |
| vs inline | d→c | total | 16.95 | +2.0% | 8/10 | 35.85 | within noise |
| gate2/H3 perFlip | d→a | perFlip | 0.99 | +2.5% | 8/10 | 2.85 | within noise |

**S5 theme switch ×20 (1000 items, 50 defs)** — primary `second` (ms), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| b | StyleSheet + useContext + useMemo | 84.50 | 90.82 | ok |
| d | stylo | 85.08 | 100.55 | ok |
| dp | stylo + prewarm | 86.19 | 94.85 | ok |
| dn | stylo dedupe off | 86.98 | 99.91 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| gate3/H2 second switch | d→b | second | 0.58 | +0.7% | 5/10 | 15.47 | within noise |
| H2 first switch(cold) | d→b | first | 1.11 | +1.4% | 7/10 | 9.76 | within noise |
| parity steady | d→b | perSwitch | 0.67 | +0.8% | 4/10 | 4.36 | within noise |
| H2 prewarm | dp→d | first | 1.41 | +1.8% | 5/10 | 9.76 | within noise |
| H4 dedupe off vs on | dn→d | perSwitch | -1.94 | -2.2% | 7/10 | 4.36 | within noise |
| H4 dedupe off vs on(first) | dn→d | first | 2.52 | +3.2% | 6/10 | 9.76 | within noise |

**S7 retention (100 defs × N themes prewarm → release → churn)** — primary `live16` (bytes), n=1

| impl | label | median | p95 | check |
|---|---|---|---|---|
| d | stylo prewarm N themes | 1867 KiB | 1867 KiB | ok |

**H7 hidden class sharing (alternating reads, ns/op)** — primary `ns` (ns), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| same | same sheet | 21.1 | 24.3 | ok |
| alt | light/dark alternating | 33.0 | 41.1 | ok |
| diff | different key order (control) | 49.0 | 59.5 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H7 light/dark alternating vs same | alt→same | ns | 11.8 | +56.0% | 10/10 | 8.1 | SLOWER (outside noise) |
| H7 control: different key order | diff→same | ns | 27.8 | +131.6% | 10/10 | 10.5 | SLOWER (outside noise) |

**H10 selector with/without handle compare (ns/op)** — primary `ns` (ns), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| nocmp | no compare | 44.6 | 45.9 | ok |
| cmp | slot.handle === h | 46.9 | 48.3 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H10 | cmp→nocmp | ns | 2.4 | +5.3% | 10/10 | 1.4 | SLOWER (outside noise) |

**H11 holey vs dense array read (ns/op)** — primary `ns` (ns), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| dense | dense | 31.3 | 39.5 | ok |
| holey | holey | 31.3 | 36.7 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H11 | holey→dense | ns | 0.0 | +0.1% | 4/10 | 8.2 | within noise |

**H12 instanceof vs tag compare (ns/op)** — primary `ns` (ns), n=10

| impl | label | median | p95 | check |
|---|---|---|---|---|
| tag | x.tag === 1 | 33.1 | 37.1 | ok |
| instanceof | x instanceof ThemedSheet | 63.8 | 73.3 | ok |

| tag | target→baseline | metric | Δ median | Δ% | 같은 부호 | 폭 | 판정 |
|---|---|---|---|---|---|---|---|
| H12 | instanceof→tag | ns | 30.7 | +92.5% | 10/10 | 9.5 | SLOWER (outside noise) |


PHASE6_DONE

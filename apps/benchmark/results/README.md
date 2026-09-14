# 벤치 결과 파일 스키마 (`apps/benchmark/results/*.json`)

이 JSON은 이후 회귀 테스트의 baseline이다. 수집: `packages/bench-harness/scripts/collect.mjs`(serve = HTTP POST 수신, ingest = 로그 파일에서 `STYLO_BENCH` 줄 추출; `--dir <results dir>` 기본값은 현재 작업 디렉터리의 `results/`). 요약: `node ../../packages/bench-harness/scripts/collect.mjs summary --dir results` → `summary.md`.

파일명: `<platform>-<deviceKind>-<regime>[-compiler-off][-<lib>]-<yyyymmdd>.json` (예: `ios-simulator-release-20260914.json`, `ios-device-release-20260914.json`, `android-emulator-release-20260914.json`, `ios-simulator-dev-20260914.json`). `<lib>`는 경쟁 라이브러리 앱이 `--lib <tag>`로 붙이는 태그이고 이 앱(stylo)은 태그 없음. 같은 이름이면 시나리오 단위로 덮어쓴다(`receivedAt`).

`h13-tsc-<yyyymmdd>.json`은 `scripts/h13-tsc.mjs`의 산출(tsc 타입체크 시간·instantiations 비교)로 아래와 다른 별도 스키마이며, `summary` 집계에서 제외된다.

```jsonc
{
  "schemaVersion": 1,
  "platform": "ios", "deviceKind": "simulator", "regime": "release", "compiler": "on", "date": "20260914",
  "commit": "<git short hash at collection>", "collectedAt": "ISO",
  "env": {                       // 앱이 런타임에 수집(STYLO_BENCH_START / 각 시나리오 줄)
    "platform": "ios", "os": { "systemName": "iOS", "osVersion": "26.5", "interfaceIdiom": "phone" }, // Android: Model, Brand, Release
    "deviceName": "…", "executionEnvironment": "bare|storeClient",
    "rn": "0.86.3", "react": "19.2.3", "expo": "57.0.22",
    "hermes": { "OSS Release Version": "…", "Build": "…", "Bytecode Version": 0, "Static Hermes": "…" }, // HermesInternal.getRuntimeProperties()
    "newArch": true, "dev": false, "compilerOn": true, "commit": "<EXPO_PUBLIC_BENCH_COMMIT at bundle time>",
    "statsKeys": ["js_totalAllocatedBytes", …]   // HermesInternal.getInstrumentedStats() 키(없으면 null)
  },
  "scenarios": {
    "S2": {
      "v": 1, "scenario": "S2", "title": "…", "unit": "ms|ns|bytes", "primary": "render", "lowerIsBetter": true,
      "config": { "warmup": 2, "rounds": 10 },
      "compare": [{ "target": "d", "baseline": "b", "metric": "render", "tag": "parity" }],
      "impls": {
        "a": { "label": "StyleSheet.create", "samples": [
          { "round": 0, "metrics": { "render": 12.3, "mount": 20.1 }, "steps": [/* 단계형만 */], "alloc": { "js_totalAllocatedBytes": 0, … } | null, "check": true, "note": "…" }
        ] }
      },
      "env": { … }, "startedAt": "ISO", "durationMs": 0, "receivedAt": "ISO"
    }
  }
}
```

## 측정 정의

- `render`(S2) / 단계 값(S3·S4·S5 `steps`): `performance.now()` setState 직전(t0) → 그 commit의 마지막 `useLayoutEffect`. JS 렌더 + Fabric shadow tree commit + Yoga layout 포함, native mount(main thread) 제외. release는 `ReactFabric-prod`라 `Profiler.onRender`가 없다.
- `mount`(S2): t0 → 마지막 `onLayout`(컨테이너 + 마지막 항목, 2건). layout 이벤트 전달까지.
- S3 `total` = 50 tick 합, `perTick` = 중앙값. S4 `total` = 20 flip 합. S5 `first` = 1번째 전환(light→dark, cold: run마다 `createTheme`로 새 handle), `second` = 3번째 전환(→dark, warm), `perSwitch` = 2~20번째 중앙값.
- S9 `first`/`second` = S5와 같은 전환 측정(1번째·3번째 →dark)이나 sheet 키의 90%가 theme를 읽지 않는 static 값(중첩 객체·배열 포함)이고, run마다 `__resetForTests()` 후 run 전용 `defineThemes`·def로 캐시가 빈 상태에서 시작한다(impl `d` 하나, compare 없음). H4 실기기 재판정 당시의 dedupe on(`d-on`) vs off(`d-off`) 비교 결과는 `ios-device-release-20260914.json`·`device-verdicts.md`에 남아 있고, 판정(효과 없음) 후 dedupe 코드와 `__setDedupe`는 삭제됐다.
- S10 `mount` = t0→마지막 `onLayout`(컨테이너 + 마지막 카드), 100 animated card(Reanimated `Animated.View` + `useAnimatedStyle`, 카드마다 shared value 1개) × def 50개, light↔dark 전환 ×4(run마다 `createTheme(dark)`). `first`/`switch` = 1번째(→dark cold)·2번째(→light warm) 전환의 t0→commit(S5 `steps`와 같은 창). `settleFirst`/`settle` = 같은 전환의 t0→passive effect 뒤 microtask(release에서 worklet 캡처 객체의 직렬화가 일어나는 microtask 다음이라 캡처 비용을 포함). impl: `whole-sheet-*` = worklet이 `useStyles` 결과 `s` 전체를 캡처, `primitives-*` = 렌더에서 뽑은 `s.card.backgroundColor` 문자열만 캡처(deps `[s]`); `-s` = 키 8개, `-l` = 키 48개(전부 theme color를 읽어 dedupe 공유 없음). `check` = 카드 0의 `useAnimatedReaction`이 UI 런타임에서 읽은 캡처 값이 기대 theme의 card 색과 같은지(H9). worklets의 serializable cache가 객체 identity 기준이라 stylo의 안정 identity 덕에 warm 전환은 cache hit이며 cold(`settleFirst`)만 sheet 크기를 탄다.
- S11 `switch` = 앱 root `ThemeProvider`의 `store.set('dark')`를 하네스 step과 같은 tick에 호출한 한 commit의 t0→마지막 `useLayoutEffect`(S5 `steps`와 같은 창), `rerendered` = 그 commit에서 layout effect가 실행된 themed 소비자(`useStyles` + `View`) 수(전환 직전 0으로 리셋). run마다 새 `NavigationContainer` + native stack(`@react-navigation/native-stack`, header 없음·animation none)을 mount해 Screen1(초기)→Screen5까지 push(각 push는 그 화면의 `onLayout` 뒤)한 5-deep, 화면당 소비자 200개. impl `freeze-off`/`freeze-on` = `react-native-screens` `enableFreeze(false|true)`를 컨테이너 mount 전에 설정하고 run 뒤 원래 값으로 복원. `check` = 포커스된 Screen5가 전환 commit에서 기록한 배경색이 dark theme의 `bg`와 같은지(unfocused 화면은 판정하지 않음). freeze-on에서 unfocused 화면 소비자는 react-freeze(Suspense)로 숨겨져 전환을 받지 않으며 `rerendered`가 그 사실을 기록한다 — Fabric에서 native-stack은 포커스 바로 아래 화면(Screen4)을 freeze하지 않으므로(소스 확인) freeze-on의 `rerendered`는 화면 2개분이다(H14).
- S1 `ms` = 500 sheets 생성. S8 `ms` = 200 sheets 모듈 `require`(copy 3개 = 표본 3개). S7 = Hermes stats 델타(bytes, 강제 GC 없음 → churn 후 근사). H7/H10/H11/H12 `ns` = ns/op(1e6 반복).
- `alloc`: run 전후 `HermesInternal.getInstrumentedStats()` 숫자 키 델타(S6).
- `check`: 정확성(S4/S5는 렌더된 값을 layout effect에서 기록해 검증, compiler on/off 비교용).

## 절차

warm-up 2 라운드 + 측정 10 라운드(S8은 0+3, S7은 0+1). 각 라운드에서 impl 순서를 회전(A/B/A/B interleave). run 사이 unmount 후 150ms 대기(강제 GC 불가). median·p95(선형 보간)·노이즈 판정은 `collect.mjs`가 계산(`summary.md` 상단에 규칙).

## dev regime (`ios-simulator-dev`)

- `ios-simulator-dev` = Metro dev 번들(`__DEV__` true), dev Proxy·sheet freeze·HMR stash·dev 검사 포함, Hermes 비최적화 바이트코드. release 파일(`ios-simulator-release-*`)과 수치 비교 금지. 용도는 "dev에서 벤치마크하지 말 것"의 근거와 dev/release 차이가 dev Proxy·freeze로 설명되는지 확인(H6)이며, 판정은 dev regime 안에서의 d vs b compare 결과만 기록한다(S2/S3/S4/S5, `expo run:ios` Debug 구성).
- `H6(ios-simulator-dev): S3 d vs b = within noise(노이즈 이내), S5 second d vs b = within noise(노이즈 이내)`.

## device regime (`ios-device-release`)

- `ios-device-release` = iPhone 실기기 release 빌드(`expo run:ios --device --configuration Release`, embedded bundle, `collect.mjs serve --device-kind device`)의 본 측정 regime. 실기기 이름·iOS 버전·Hermes 정보는 JSON `env`에 있다. 전체 시나리오는 compiler on 파일(`ios-device-release-<date>.json`)에, compiler off 재확인(`ios-device-release-compiler-off-<date>.json`, `EXPO_PUBLIC_BENCH_ONLY=S3,S4,S5,S9`)은 S3·S4·S5·S9만. `-post-dedupe` 접미 파일은 dedupe 코드 삭제 후 UC-10 5a 회귀 확인용 재측정(같은 기기·같은 regime, `--out`으로 이름 지정)이며 삭제 전 파일은 H4 판정 근거로 보존한다. 시뮬레이터·에뮬레이터 파일과 절대값 비교 금지(같은 regime·같은 기기끼리만).

## 실행

```
# 수집기(apps/benchmark에서 실행; 호스트 LAN IP 확인: ipconfig getifaddr en0)
node ../../packages/bench-harness/scripts/collect.mjs serve --platform ios --device-kind simulator --regime release --dir results --exit-on-done
# 앱(번들 시점 환경변수)
EXPO_PUBLIC_BENCH_AUTORUN=1 EXPO_PUBLIC_BENCH_HOST=<ip>:8765 EXPO_PUBLIC_BENCH_COMMIT=$(git rev-parse --short HEAD) npx expo run:ios --configuration Release
# 부분 실행(예: compiler off S4): EXPO_PUBLIC_BENCH_ONLY=S4
# dev regime(H6): serve --regime dev + EXPO_PUBLIC_BENCH_ONLY=S2,S3,S4,S5 npx expo run:ios (Debug 기본 구성 = Metro dev 번들)
# 로그에서 수집(dev/Metro, logcat, os_log): node ../../packages/bench-harness/scripts/collect.mjs ingest --file log.txt --platform … --device-kind … --regime … --dir results
# gate 3개 판정(S3 d vs b total, S4 d vs a total, S5 d vs b second; SLOWER (outside noise)이거나 시나리오·impl이 없으면(missing) exit 1): node ../../packages/bench-harness/scripts/check-gates.mjs results/<file>.json
```

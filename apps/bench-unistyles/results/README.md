# Unistyles 벤치 결과 (`apps/bench-unistyles/results/*.json`)

`apps/benchmark`와 같은 하네스(`packages/bench-harness`)로 S2/S3/S4/S5만 측정한다. 스키마·측정 정의·noise rule은 `apps/benchmark/results/README.md`와 동일하고, 이 파일은 이 앱의 차이만 적는다.

파일명: `<platform>-<deviceKind>-<regime>-unistyles-<yyyymmdd>.json` (예: `ios-simulator-release-unistyles-20260914.json`, `android-emulator-release-unistyles-20260914.json`). `--lib unistyles`가 붙인 태그이며 문서 최상위에 `lib: "unistyles"` 필드가 들어간다. regime 태그 없는 수치는 쓰지 않고 regime 간 절대값 비교는 하지 않는다.

## 비교 규칙: 이 앱의 baseline `a` 대비만

- impl은 두 개뿐이다. `a` = plain `StyleSheet.create`(`apps/benchmark`의 `a`를 그대로 옮김), `unistyles` = Unistyles 3 관용구(`StyleSheet.create((theme) => …)`, variants + `useVariants`, `UnistylesRuntime.setTheme`). stylo-native는 설치하지 않는다.
- `compare`는 전부 `unistyles` vs `a`(`tag: competitor…`)다. **다른 앱(`apps/benchmark`의 `a`/`b`/`d`, `apps/bench-nativewind`)과 절대값을 비교하지 않는다.**
- Unistyles babel plugin(`root: 'src'`)은 `src/` 아래 **모든** 파일의 `react-native` View/Text import를 Unistyles 래퍼(ref로 shadow node 등록)로 바꾼다(unistyles import 유무와 무관, 변환 결과로 확인). 그래서 `a`의 컴포넌트·sheet는 `baseline/`(plugin root 밖, unistyles import 없음)에 두어 plugin을 통과하지 않는 plain `StyleSheet` + `react-native` View/Text다. `unistyles` impl과 시나리오 정의는 `src/scenarios/`에 있다.
- 판정은 `summary.md`의 noise rule 결과(within noise / faster / SLOWER)로만 적고 수치·배수는 JSON·summary.md 밖으로 옮기지 않는다.

## 이 앱의 impl 정의

- 규모는 `apps/benchmark`와 같다: S2 N=2000, S3 N=1000 ×50 tick, S4 N=1000 ×20 flip, S5 N=1000 ×20 switch. warm-up 2 + 측정 10 라운드, 라운드마다 impl 순서 회전.
- `unistyles`의 sheet는 전부 themed(`StyleSheet.create((theme) => …)`, `src/scenarios/sheets.ts`)이며 키·값은 `a`의 `makeStyles`와 같다(theme 의존 키 card/text/title은 plugin이 dependency를 주입). theme은 `src/unistyles.ts`의 `StyleSheet.configure({ themes: { light, dark }, settings: { initialTheme: 'light' } })`로 `apps/benchmark`의 light/dark 값과 같게 등록한다.
- S4 `unistyles`: `button`에 `variants: { on: { true: { backgroundColor: accent } } }`를 선언하고 컴포넌트에서 `sv.useVariants({ on })`(plugin이 블록 스코프의 새 sheet로 변환). `check`는 item 0이 렌더한 `sv.button`의 `backgroundColor`(Unistyles가 processColor로 바꾼 숫자)를 기대 색과 비교한다. React Compiler on(Expo 기본)에서는 plugin이 `useVariants` 호출을 블록 안으로 옮기므로 컴파일러가 이 컴포넌트를 건너뛴다(변환 결과로 확인). `a`의 ItemA는 컴파일된다.
- S5 `a`: light/dark 두 `StyleSheet.create` sheet를 module scope에 만들고 Context 값으로 고른다(하네스 `step` commit, 동기). S5 `unistyles`: `UnistylesRuntime.setTheme('dark'|'light')` → C++ core가 JS 스레드 태스크로 의존 스타일을 재계산하고 JS 리스너에 알린 뒤 등록된 shadow node의 props를 직접 갱신한다(item 재렌더 없음). 하네스 `step` 밖에서 일어나므로 **창 = `setTheme` 호출(t0) → 테마가 바뀐 commit의 `SchemeProbe`(`useUnistyles` 구독, Root의 마지막 자식) layout effect**이며 shadow tree 갱신을 포함한다(sample `note`에 기록). `first`/`second`/`perSwitch` 인덱스는 `apps/benchmark` S5와 같다. `check` = item 0(`useUnistyles` 구독으로 테마 commit에 다시 렌더되는 유일한 item)이 그 layout effect에서 읽은 `su.card.backgroundColor`가 mount(light) 뒤 dark/light로 번갈아 바뀌었는지 + 모든 전환이 2초 안에 commit됐는지.
- `env.compilerOn`: 세션 첫 시나리오(S2)는 null(감지 전), 이후는 감지값.

## 실행 (`apps/bench-unistyles`에서)

Unistyles 3는 Nitro Modules + New Architecture 전용이라 Expo Go로 실행할 수 없다(`expo run:*`만).

```
node ../../packages/bench-harness/scripts/collect.mjs serve --platform ios --device-kind simulator --regime release --lib unistyles --dir results --exit-on-done
EXPO_PUBLIC_BENCH_AUTORUN=1 EXPO_PUBLIC_BENCH_HOST=$(ipconfig getifaddr en0):8765 EXPO_PUBLIC_BENCH_COMMIT=$(git rev-parse --short HEAD) npx expo run:ios --configuration Release
node ../../packages/bench-harness/scripts/collect.mjs serve --platform android --device-kind emulator --regime release --lib unistyles --dir results --exit-on-done
EXPO_PUBLIC_BENCH_AUTORUN=1 EXPO_PUBLIC_BENCH_HOST=10.0.2.2:8765 EXPO_PUBLIC_BENCH_COMMIT=$(git rev-parse --short HEAD) npx expo run:android --variant release
node ../../packages/bench-harness/scripts/collect.mjs summary --dir results
```

Android 에뮬레이터는 호스트를 `10.0.2.2`로 접근한다(대안: `adb reverse tcp:8765 tcp:8765` 뒤 `localhost:8765`). 부분 실행은 `EXPO_PUBLIC_BENCH_ONLY=S4,S5`. `expo run:ios`는 수집이 끝나도 로그 리스너로 남으므로 `pkill -f 'expo run:ios'`로 종료한다. pod 설치·Android 빌드가 실패하면 `npx expo prebuild --clean` 후 재시도한다.

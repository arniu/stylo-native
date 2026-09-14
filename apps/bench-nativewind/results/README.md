# NativeWind 벤치 결과 (`apps/bench-nativewind/results/*.json`)

`apps/benchmark`와 같은 하네스(`packages/bench-harness`)로 S2/S3/S4/S5만 측정한다. 스키마·측정 정의·noise rule은 `apps/benchmark/results/README.md`와 동일하고, 이 파일은 이 앱의 차이만 적는다.

파일명: `<platform>-<deviceKind>-<regime>-nativewind-<yyyymmdd>.json` (예: `ios-simulator-release-nativewind-20260914.json`, `android-emulator-release-nativewind-20260914.json`). `--lib nativewind`가 붙인 태그이며 문서 최상위에 `lib: "nativewind"` 필드가 들어간다. regime 태그 없는 수치는 쓰지 않고 regime 간 절대값 비교는 하지 않는다.

## 비교 규칙: 이 앱의 baseline `a` 대비만

- impl은 두 개뿐이다. `a` = plain `StyleSheet.create`(`apps/benchmark`의 `a`를 그대로 옮김), `nativewind` = NativeWind 관용구(`className`, `dark:` variant, 조건부 className 조합). stylo-native는 설치하지 않는다.
- `compare`는 전부 `nativewind` vs `a`(`tag: competitor…`)다. **다른 앱(`apps/benchmark`의 `a`/`b`/`d`, `apps/bench-unistyles`)과 절대값을 비교하지 않는다.** NativeWind의 JSX runtime은 className 유무와 무관하게 이 앱의 모든 `View`/`Text`를 interop 래퍼로 감싸므로, 이 앱의 `a`는 그 래퍼를 통과한 `StyleSheet`이고 `apps/benchmark`의 `a`와 다른 값이다.
- 판정은 `summary.md`의 noise rule 결과(within noise / faster / SLOWER)로만 적고 수치·배수는 JSON·summary.md 밖으로 옮기지 않는다.

## 이 앱의 impl 정의

- 규모는 `apps/benchmark`와 같다: S2 N=2000, S3 N=1000 ×50 tick, S4 N=1000 ×20 flip, S5 N=1000 ×20 switch. warm-up 2 + 측정 10 라운드, 라운드마다 impl 순서 회전.
- `nativewind`의 색 클래스는 모두 `dark:` variant를 포함한다(themed 사용을 가정). 토큰(`bg/fg/accent/card`, `spacing sm/md/lg`, `borderRadius sm/md`)은 `tailwind.config.js`에서 `apps/benchmark`의 light/dark 값과 같게 정의했고 `darkMode: 'class'`다(`useColorScheme().setColorScheme`가 `media`에서는 throw).
- S4 `nativewind`: 선언형 variants가 없으므로 `on ? 'bg-accent …' : 'bg-card …'` 조건부 className 조합. `check`는 item 0(`ProbeView` = `cssInterop`으로 등록한 View)이 받은 해석된 `style`의 `backgroundColor`를 `processColor`로 정규화해 기대 색과 비교한다.
- S5 `a`: light/dark 두 `StyleSheet.create` sheet를 module scope에 만들고 Context 값으로 고른다(하네스 `step` commit, 동기). S5 `nativewind`: `colorScheme.set('dark'|'light')`(`useColorScheme().setColorScheme`가 감싸는 API) → `Appearance.setColorScheme` → 네이티브 이벤트 → observable 갱신 → 구독 컴포넌트 re-render. 하네스 `step` 밖에서 commit되므로 **창 = `colorScheme.set` 호출(t0) → scheme이 바뀐 commit의 `SchemeProbe` layout effect**이며 Appearance 이벤트 왕복을 포함한다(sample `note`에 기록). `first`/`second`/`perSwitch` 인덱스는 `apps/benchmark` S5와 같다. `check` = item 0의 렌더된 `backgroundColor`가 mount(light) 뒤 dark/light로 번갈아 commit됐는지 + 모든 전환이 2초 안에 commit됐는지.
- `env.compilerOn`: 세션 첫 시나리오(S2)는 null(감지 전), 이후는 감지값.

## 실행 (`apps/bench-nativewind`에서)

```
node ../../packages/bench-harness/scripts/collect.mjs serve --platform ios --device-kind simulator --regime release --lib nativewind --dir results --exit-on-done
EXPO_PUBLIC_BENCH_AUTORUN=1 EXPO_PUBLIC_BENCH_HOST=$(ipconfig getifaddr en0):8765 EXPO_PUBLIC_BENCH_COMMIT=$(git rev-parse --short HEAD) npx expo run:ios --configuration Release
node ../../packages/bench-harness/scripts/collect.mjs serve --platform android --device-kind emulator --regime release --lib nativewind --dir results --exit-on-done
EXPO_PUBLIC_BENCH_AUTORUN=1 EXPO_PUBLIC_BENCH_HOST=10.0.2.2:8765 EXPO_PUBLIC_BENCH_COMMIT=$(git rev-parse --short HEAD) npx expo run:android --variant release
node ../../packages/bench-harness/scripts/collect.mjs summary --dir results
```

Android 에뮬레이터는 호스트를 `10.0.2.2`로 접근한다(대안: `adb reverse tcp:8765 tcp:8765` 뒤 `localhost:8765`). 부분 실행은 `EXPO_PUBLIC_BENCH_ONLY=S4,S5`. `expo run:ios`는 수집이 끝나도 로그 리스너로 남으므로 `pkill -f 'expo run:ios'`로 종료한다.

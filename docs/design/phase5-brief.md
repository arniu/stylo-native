# Phase 5 brief — 최소 prototype 구현

당신은 React Native / Expo / TypeScript / Hermes / Fabric / React Compiler에 깊은 경험이 있는 Principal Engineer다. 이 문서는 오케스트레이터가 넘기는 Phase 5 작업 지시서다. 목표는 **설계를 검증하기 위한 최소 prototype**이지 production 라이브러리가 아니다. 하지만 hot path는 설계 그대로여야 한다(지름길을 쓰면 Phase 6 벤치마크가 무의미해진다).

## 먼저 읽을 것 (순서대로)
1. `docs/design/README.md` — 전부. 결정 로그 D1~D73은 변경 금지. §9 모순 목록은 "최신 결정 우선".
2. `docs/design/phase3-data-structures.md` — 전부(§8 확정). Phase 4 §8의 type/dev-only 제안 13건은 채택한다.
3. `docs/design/phase4-public-api.md` — 전부(§9 확정). `.d.ts` 시그니처(§3.1)를 그대로 구현한다.
4. `docs/design/research/benchmark-methodology.md` — 패키징·모노레포·벤치 시나리오(Phase 6 준비용, 이번엔 구조만 맞춘다).
5. `docs/design/research/phase1-facts.md` — "Decisions", "Discipline", packaging 주제 summary, React Compiler 주제 summary.

## 범위 (이것만)
초기 프롬프트 원문: "처음부터 production library를 작성하지 않는다. 먼저 static style / theme style / dynamic style / cache 4가지만 구현한다."

1. **저장소·모노레포 골격**: `git init`(현재 git 아님). yarn 4 workspaces. `packages/stylo-native`(패키지명 `stylo-native`, core + react adapter, `stylo-native/core` subpath, react-native-builder-bob으로 CJS+ESM dual + `.d.ts`, `exports`는 types 우선·`./package.json` 포함, `sideEffects: false`, `peerDependencies: { react: '*', 'react-native': '>=0.82' }`, react-native deep import 금지). `apps/benchmark`(Expo SDK 57, Hermes, New Architecture, React Compiler는 app.json `experiments.reactCompiler`로 on/off 전환 가능하게). `apps/example`은 Phase 5에서 만들지 않는다(benchmark 앱의 smoke 화면으로 대체).
2. **static style**: `createStyleSheet(obj)`는 `StyleSheet.create` 결과 그대로(variants marker가 있으면 plain 키 부분집합만 `StyleSheet.create`에 넘김, Phase 4 §8 #10).
3. **theme style**: `defineThemes` → handles + store, `ThemeProvider`(`store` 명시 prop, `theme` handle prop, 판별 유니언), `useStyles(def)`(자유 함수, static 인자는 `useContext` 전 `instanceof` 분기), `useTheme`, `ThemeContext` export, `/core`의 `resolveStyles`. per-theme slot lazy build, 멱등, `slot.handle === h` 정합성 비교, `Symbol.for` 전역 슬롯(카운터·free list·definitions(WeakRef)·store·Context·클래스).
4. **dynamic style**: `variants({ base?, axes, defaults? })` → mixed-radix 정수 index, entry index별 lazy, boolean axis `false` 합성·기본 false, `StyleSheet.create`에는 plain 객체만. 자유 함수 값은 그대로 통과(uncached).
5. **cache**: slot/table 캐시, 구조적 dedupe 기본 on(canonical = initial theme, 깊이 ≤ 2, 함수 제외), theme 전환 시 immutable identity swap.
6. **dev 전용 Proxy**: `createStyleSheet(factory)` 반환값을 dev에서만 Proxy로 감싼다(Phase 3 §4.2, Phase 4 §7.5 문구). allowlist 밖 문자열 키 → `console.error` 1회 + `undefined`, symbol 키 통과, non-throwing, release 빌드에는 존재하지 않음(`__DEV__` 분기, 번들에서 dead code로 제거되는지 확인).
7. **dev 메시지 24개 전부**: Phase 4 §7.5의 문구·트리거·수준을 그대로 구현(경고는 전부 non-throwing 1회, throw는 build 시점 프로그래머 오류 6종만). 각 메시지에 Jest 테스트 1개 이상(트리거 조건과 1회성).
8. **동적 theme 전체**: `createTheme`/`releaseTheme` 완전 구현 — index LIFO 재사용, `definitions` WeakRef 원소 + sweep, 해제된 handle 렌더 시 detached build + dev error 1회, `releaseTheme(current|initial)`은 `false` 반환 + dev error, 관련 dev 메시지 포함.
9. **prewarm**: `prewarm(handle, defs)`를 완전 구현하고 테스트한다. main entry export는 확정 결정대로 H2 결과에 게이트하되, `stylo-native/core`에서는 export하여 Phase 6의 H2 측정(첫 전환 vs 두 번째 전환)에 사용한다.
10. **react-native-web 경로**: 모든 resolved sheet와 variant entry가 RNW의 `StyleSheet.create`를 거쳐 atomic CSS로 컴파일되도록 하고(identity 규율 유지, V1·V8·V12), Jest + react-native-web 테스트로 `getStyleElement()`에 themed/variant 클래스가 존재함을 확인한다. Expo web 시뮬레이션(브라우저)에서 smoke 화면 동작 확인. SSR은 `ThemeProvider theme={handle}`(request-scoped)만 지원하고 서버에서 `store.set`을 호출하지 않는다는 제약을 문서화한다.
11. **Phase 5 밖**: positional overload(H3 게이트), `apps/example`, compound variants, 런타임 차원(fontScale 등). 보고서에 "미구현(설계상 v1 제외 또는 게이트 대기)"으로 표시.

## 품질 게이트 (전부 통과해야 완료)
- `yarn tsc --noEmit` 통과(strict). 타입 테스트: `ThemedSheet` 키 직접 읽기 컴파일 에러, static 오타 검출(`S & SheetInput`), factory 오타 검출(`S & ValidSheet<S>`), variant 인자 추론(V9/V10/V13 확인).
- Jest(`@react-native/jest-preset`와 `jest-expo` 둘 다 packed tarball 기준으로 최소 1회): static identity == 입력 객체, themed lazy build 멱등(StrictMode 이중 호출), theme 전환 시 sheet identity swap과 static 키 dedupe 유지, variant index 정확성(boolean 합성 포함), createTheme/releaseTheme(index 재사용·detached build·current/initial 거부), prewarm, dev Proxy(경고 1회·release 부재), dev 메시지 24개 각각, react-native-web atomic CSS 등록, `__resetForTests`.
- React Compiler 컴파일 스냅샷(V7): `const s = useStyles(def)` 샘플이 `s.card`, `cond && s.row`, variant 호출을 deps로 갖는지 babel-plugin-react-compiler로 확인.
- `apps/benchmark`: `npx expo-doctor` 통과, iOS 시뮬레이터에서 부팅해 smoke 화면(static/themed/variants/theme toggle) 동작 확인. Android는 에뮬레이터가 있으면 확인, 없으면 생략하고 표시.
- 문서 규칙: 저장소 루트에 `AGENTS.md`(레이아웃, 명령, README §8 규율, "측정 안 된 수치 금지")를 만들고, `CLAUDE.md`는 `AGENTS.md`를 참조하는 **한 줄만** 둔다.

## 산출물
- 코드(위 범위) + `docs/design/phase5-report.md`: 구현 요약, 설계와 달라진 점과 이유(없어야 정상, 있으면 근거), 게이트 결과(명령과 출력 요약), 확인된 V 항목, dev 메시지 24개 구현 체크리스트, 미구현 목록, Phase 6 하네스가 필요로 하는 진입점(벤치 화면 등록 방식). 마지막 줄 `PHASE5_DONE`. 사용자에게 물을 질문 최대 4개.
- 수치 규율 유지: 이 단계에서 성능 수치를 주장하지 않는다.

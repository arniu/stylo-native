# Phase 5 보고서 — 최소 prototype 구현 (2026-09-14)

입력: `docs/design/phase5-brief.md`, 인수인계서 `phase5-progress.md`(이력용). 수치 규율(README §8 규율 2): 이 문서에 성능 수치는 없다. 아래 "확인"은 전부 이 세션에서 명령을 실행해 얻은 [fact]다.

## 1. 구현 요약

- **패키지 `packages/stylo-native`**(pure JS, bob: CJS + ESM + d.ts, `exports` `.`/`./core`). 소스 레이아웃은 `src/core/{env,version,types,internal,global,rn,dedupe,dev,variants,sheet,theme,index}.ts` + `src/react/{context,useStyles,useTheme,ThemeProvider}.ts` + `src/index.ts`. React import는 `src/react/*`에만, react-native import는 `src/core/rn.ts`(공개 `StyleSheet`만)에만 있다.
- **범위 2 static**: `createStyleSheet(obj)` = `StyleSheet.create(obj)`(같은 객체 반환). variants marker가 있으면 plain 키 부분집합만 create에 넘기고 marker 키를 closure로 in-place 교체.
- **범위 3 theme**: `defineThemes` → `{ handles, store }`, `ThemeProvider`(`store` 브리지 / `theme` handle 고정 / 중첩 상속 판별 유니언), `useStyles`(`instanceof` → `useContext` → slot 캐시), `useTheme`, `ThemeContext`, `resolveStyles`(core 전용). 레지스트리는 `Symbol.for('stylo-native/1')` 전역 슬롯.
- **범위 4 dynamic**: `variants({ base?, axes, defaults? })` → mixed-radix index, holey entry 배열 lazy fill, boolean 축 `false` 합성, entry는 `StyleSheet.create({e}).e`.
- **범위 5 cache**: per-theme slot, `shallowEq2` dedupe(canonical = initial slot), 전환 시 immutable identity swap(되돌리면 같은 객체).
- **범위 6 dev Proxy**: allowlist Proxy, `RAW` 심볼 unwrap, W1 1회. **release 번들에서 제거됨(§3 게이트 표의 DCE 항목).**
- **범위 7 dev 메시지 24개**: §5 체크리스트.
- **범위 8 동적 theme**: `createTheme`/`releaseTheme`(index LIFO 재사용, WeakRef definitions + sweep, detached build).
- **범위 9 prewarm**: `stylo-native/core`에서만 export.
- **범위 10 RNW**: Jest `web` 프로젝트(SSR) + Expo web export를 Chrome headless로 확인.
- **`apps/benchmark`**(Expo SDK 57, RN 0.86, React 19.2, Hermes, New Architecture, React Compiler on): `src/theme.ts`(augmentation + `defineThemes`), `src/scenarios/index.ts`(등록 배열), `src/scenarios/smoke/SmokeScreen.tsx`(자체 검증 13개), `App.tsx`(Provider + 시나리오 선택).
- **fixtures**: `fixtures/jest-rn`(RN 0.87.1 + `@react-native/jest-preset` + tsc 프로브), `fixtures/jest-expo`(jest-expo 57) — packed tarball 기준.

## 2. 설계와 달라진 점과 이유

전부 type-only 또는 빌드/dev 세부이며 hot path 연산(Phase 3 §3)은 바뀌지 않았다.

| # | 항목 | 설계 | 구현 | 근거 |
|---|---|---|---|---|
| 1 | factory overload 제약 | `S extends SheetInput` | `S extends FactorySheetInput`(= `Record<string, Style \| VariantDecl \| fn \| Record<string, unknown>>`) | V9 프로브: RN 0.86 실제 타입에서 오타 리터럴이 제약을 못 만족해 S가 제약 자체로 후퇴, 오타 미검출. 위 제약이 오타 검출·리터럴 유지·variants 추론을 동시에 만족 |
| 2 | brand 필드 | `private declare readonly __stylo: R` | `private readonly __stylo!: R` | bob babel preset의 flow-strip-types가 `declare` 필드를 거부. 초기화자 없는 필드는 Babel 7 TS 플러그인이 제거해 런타임 필드 없음(산출 JS 확인). Babel 8 이전 시 재확인 필요 |
| 3 | **V13(iii) 공개 phantom** | 문제 시 `readonly __r?: R` 병행(Phase 4 §8 #8) | **적용.** `ThemedSheet<R>`에 `readonly __r?: R` 추가 | 산출 d.ts에서 private 멤버 타입이 소거되어 `ThemedSheet<A> = b as ThemedSheet<B>`가 에러가 아니었다(tsc 프로브 통과로 확인). d.ts 패치 실험으로 phantom이 상호 할당만 막고(TS2322) 오타 검출·spread 강등(V13(ii))은 그대로임을 확인한 뒤 소스에 반영. 런타임 필드 없음(`lib/**/global.js`에 `__r` 없음), `prewarm`의 `ReadonlyArray<ThemedSheet<unknown>>` 공변 유지 |
| 4 | **dev/release 분기(DCE)** | `__DEV__` 분기(README 규율 8) | `env.ts`의 `DEV` 상수 → 각 모듈에서 `__DEV__` 직접 분기 + dev 모듈 지연 로드 `const dev: typeof import('./dev') = __DEV__ ? require('./dev') : (null as never)` | 첫 iOS release export에서 W1 문구와 `[stylo]` 문구가 번들에 남았다(cross-module 상수 `_env.DEV`는 Metro가 접지 못함). Metro는 `__DEV__`를 리터럴로 인라인하고 상수 접기로 `require` 호출을 지우므로 `dev.js`가 의존성 그래프에서 빠진다. 결과: iOS·web release 번들에서 `[stylo]` 0건, 소스맵에 `dev.js` 없음. 대가: `process.env.NODE_ENV` 폴백이 사라져 Metro 밖 번들러는 `__DEV__`를 정의해야 한다(§8 질문 1) |
| 5 | 런타임 클래스명 | `ThemedDef` | `ThemedSheet`(공개 d.ts와 동일), `G.ThemedDef` 슬롯 키는 유지, `G.ThemeHandle` 슬롯 추가(두 copy 간 W23 `instanceof`) | Phase 4 §8 #13 |
| 6 | dev 상태 저장 | — | `defIds`/`lastRaw`/`warnedObjects`(WeakMap), `createdHandles`(WeakSet), `staticSeq` | def/handle 객체에 dev 필드를 붙이지 않아 shape 불변 |
| 7 | Jest web 프로젝트 | jsdom | `testEnvironment: node`(SSR만) | React 19 서버 렌더가 jsdom에서 `MessageChannel` 미정의. V8 목적(SSR sheet 검사)에는 부합 |
| 8 | tsconfig | — | `noUnusedLocals: false`, `globals.d.ts`(`__DEV__: boolean`), `globals.build.d.ts`(`module`/`require` 최소 선언) | private brand TS6133 회피, 빌드에서 Node 타입 불필요 |
| 9 | Expo web 설정 | `output: static` | `output: single` | `static`은 expo-router를 요구해 export 실패(라우터 없는 앱) |

## 3. 게이트 결과(명령 + 출력 요약)

| 게이트 | 결과 | 명령 · 확인한 것 |
|---|---|---|
| `tsc --noEmit`(strict) + 타입 테스트 | 통과 | `packages/stylo-native`: `npx tsc --noEmit`, `npx tsc --noEmit -p tsconfig.build.json` 출력 없음. `src/__typetests__/api.test-d.tsx`의 `@ts-expect-error` 전부 유효 |
| Jest(소스, native + web) | 통과 | `corepack yarn workspace stylo-native test`(= `NODE_OPTIONS=--expose-gc jest`) → 12 suites / 63 tests / 스냅샷 1 통과 |
| Jest(tarball, `@react-native/jest-preset`) | 통과 | `fixtures/jest-rn`: `npm test` 1/1 통과, `npm run tsc` 출력 없음(V13/V15/V16 프로브, V13(iii)는 `@ts-expect-error`로 고정) |
| Jest(tarball, `jest-expo`) | 통과 | `fixtures/jest-expo`: `npm test` 1/1 통과 |
| React Compiler 스냅샷(V7) | 통과 | `compiler-snapshot.test.ts`: `s.card`, `cond && s.row`, `s.button({tone, disabled})`가 deps로 잡힘 |
| `expo-doctor` | 통과 | `apps/benchmark`: `npx expo-doctor` → 21/21 checks passed |
| 앱 tsc | 통과 | `apps/benchmark`: `npx tsc --noEmit` 출력 없음(TS 6.0.3, `expo/tsconfig.base`) |
| iOS 시뮬레이터 smoke(compiler on) | PASS | iPhone 17 Pro + Expo Go, `npx expo start --ios`. 로그 `STYLO_SMOKE {"pass":true,"failed":[],"compilerOn":true,"platform":"ios","dev":true,"hermes":true,"hasModuleHot":true}`. 화면 `STYLO_SMOKE: PASS (13/13)` 스크린샷 확인 |
| iOS smoke(compiler off) | PASS | `experiments.reactCompiler: false` + `expo start -c --ios`. `compilerOn:false`, 13/13 PASS(규율 7) |
| Web export + Chrome headless(compiler on / off) | PASS | `npx expo export --platform web` → 정적 서버 → Chrome `--headless=new --dump-dom`. DOM에 `STYLO_SMOKE: PASS (13/13)`, `__DEV__: false`, atomic class(`css-…`, `r-…`)로 렌더. compiler off export도 PASS(`compilerOn:false`) |
| **release DCE(범위 6)** | 통과 | iOS(`expo export --platform ios --no-bytecode --source-maps`)·web release 번들에서 `grep -c "was read on a themed definition"` = 0, `grep -c "\[stylo\]"` = 0. 소스맵 sources에 `lib/module/core/dev.js` 없음. (수정 전 첫 export는 각각 1·다수였다 → §2 #4) |
| Android 에뮬레이터 smoke | PASS | `Pixel7_API33_Dev`(API 33) + Expo Go, `npx expo start --android`. `STYLO_SMOKE {"pass":true,"compilerOn":false,"platform":"android","hermes":true,"hasModuleHot":true}`, 스크린샷 13/13 |
| 문서 규칙 | 통과 | 루트 `AGENTS.md`(레이아웃·명령·규율·수치 금지), `CLAUDE.md` 한 줄 |

smoke 화면 이력(정직한 기록): 첫 Android 실행은 `renders: 2`로 "toggle sequence" 1건 FAIL — 300/600ms 고정 타이머가 느린 에뮬레이터에서 한 틱에 몰려 dark 렌더가 배칭으로 사라진 것(라이브러리가 아니라 검증 화면의 타이밍 의존). 시퀀스를 렌더 관찰 기반(light 관찰 → `set('dark')` → dark 관찰 → `set('light')` → light 관찰 → 판정, 10초 폴백)으로 바꾼 뒤 Android PASS. 그 직후 넣었던 `eslint-disable-next-line react-hooks/exhaustive-deps` 주석 때문에 React Compiler가 컴포넌트를 건너뛰어 compiler on에서도 `compilerOn:false`가 나왔고, 주석 제거 후 iOS(compiler on)·web(compiler on) 재검증 PASS(`compilerOn:true`). 최종 코드로 재실행한 조합은 iOS on · web on · Android off이고, iOS off · web off는 고정 타이머 버전으로 PASS한 결과다(라이브러리 소스는 두 버전 사이에 변하지 않았다).

## 4. 확인된 V 항목

| V | 결과 | 어디서 |
|---|---|---|
| V1 | RNW에서 variant entry가 `StyleSheet.create({e})`로 등록되고 identity 유지 | `rnw.test.tsx` |
| V4 | `hasModuleHot`: Metro dev(iOS·Android)에서 true, Jest/Node/web release에서 false | smoke 로그 `hasModuleHot`, `__devInfo()` |
| V7 | 컴파일 출력에 `s.card`/`cond && s.row`/variant 호출이 deps | `compiler-snapshot.test.ts` |
| V8 | SSR `renderToString` + `getStyleElement()`에 themed/variant 클래스 | `rnw.test.tsx` |
| V9/V10 | variant 인자 추론(enum/boolean 축) | `api.test-d.tsx`, fixture 프로브 |
| V12 | frozen 컨테이너가 RNW create를 통과 | `rnw.test.tsx` |
| V13(i)(ii) | 산출 d.ts에서 `useStyles(def)` R 추론·`StylesOf`·spread 강등 유지 | `fixtures/jest-rn/typeprobes/probe.tsx` |
| V13(iii) | 소거 확인 → phantom으로 차단(§2 #3) | 같은 프로브 |
| V14 | Metro는 iOS·web 모두 `exports`의 `react-native` 조건 → `lib/module/*.js`(ESM)를 고른다 | export 소스맵 `sources` |
| V15 | augmentation이 `stylo-native/core` specifier에서도 보임 | 프로브 `viaCore` |
| V16 | Provider props 판별 유니언(store+theme 동시 지정 에러) | 프로브·타입 테스트 |
| V17 | `Pressable` style 함수 자리에 sheet 값 TS2322 | `api.test-d.tsx` |

RNW SSR 제약(테스트 헤더에서 옮김): 서버에서는 `<ThemeProvider theme={handle}>`(request-scoped)만 쓰고 `store.set`을 호출하지 않는다. RNW 0.21 `StyleSheet.create`는 객체 identity를 유지하고 컴파일 결과를 WeakMap에 둔다(소스 확인).

## 5. dev 메시지 24개 체크리스트

문구는 Phase 4 §7.5와 문자 단위 동일(`dev-messages.test.tsx`가 전체 문자열을 고정, 각 메시지 트리거 + 1회성 테스트). 수준: E = console.error 1회, T = throw(dev에서만; release는 검사 없음).

| # | 함수 | 수준 | # | 함수 | 수준 |
|---|---|---|---|---|---|
| W1 | `w1ThemedKeyRead`(Proxy) | E | W13 | `w13TooManyDefs`(정책값 500) | E |
| W2 | `w2SpreadDef` | E | W14 | `w14VariantTooLarge`(정책값 256) | E |
| W3 | `w3ReleasedSelected` | E | W15 | `w15UnknownValue` | E |
| W4 | `w4ReleaseInitial` | E | W16 | `w16PressedWithoutAxis` | E |
| W5 | `w5ReleaseCurrent` | E | W17 | `w17TooManyKeys`(정책값 64) | E |
| W6 | `w6SetReleased` | E | W18 | 두 copy 버전 불일치(`global.ts` 로드 시) | E |
| W7 | `w7UnknownName` | E | W19 | `w19NoSubscriber` | E |
| W8 | `w8DefineThemesAgain` | E | W20 | `w20TooManyLiveThemes`(정책값 64) | E |
| W9 | `w9KeySetParity` | E | W21 | `w21NoStore` | T |
| W10 | `w10FactoryThrew` | T | W22 | `w22ProviderWithoutSource` | E |
| W11 | `w11NonFresh` | T | W23 | `w23NotAHandle` | T |
| W12 | `w12ShapeMismatch` | T | W24 | `w24DuplicateName` | T |

추가(24개 밖, Phase 3 §4.3 HMR): `defineThemes` 재실행 시 옛 `_current` 이름이 새 집합에 없으면 `console.warn`. Phase 4 §8 #3의 "store+theme 동시 지정 경고"는 미구현(타입으로만 막고 JS는 theme 우선).

## 6. 미구현 목록(범위 11, Phase 5 밖)

- positional overload(`VariantFnOf` 확장 지점만 있음), compound variants, 런타임 차원(breakpoint 등), `apps/example`.
- `defineThemes` 없이 themed `useStyles` 호출 시 전용 메시지 없음(`G.store.initial`에서 TypeError) — §8 질문 2.
- `store+theme` 동시 지정 JS 경고(§5).
- Android 에뮬레이터는 compiler off 조합만 실행(compiler on은 iOS·web에서 확인).

## 7. Phase 6 하네스 진입점

- **시나리오 등록**: `apps/benchmark/src/scenarios/index.ts`의 `scenarios: readonly Scenario[]`(`{ id, title, Component }`)에 항목을 추가하면 `App.tsx` 상단 선택 줄에 나타나고 `<current.Component />`로 렌더된다. `ThemeProvider store={store}`는 `App.tsx`가 감싸므로 시나리오는 `useStyles`만 호출하면 된다.
- **theme**: `apps/benchmark/src/theme.ts`의 `light`/`dark`/`handles`/`store`. augmentation은 이 파일 1곳.
- **결과 노출 규약**: smoke는 `console.log('STYLO_SMOKE ' + JSON.stringify(info))`로 Metro 로그에, 화면에는 `STYLO_SMOKE: PASS|FAIL (n/n)` 텍스트로 노출한다. 벤치 시나리오도 같은 방식(`STYLO_BENCH …` 한 줄)으로 두면 시뮬레이터/에뮬레이터/Chrome headless(`--dump-dom`)에서 동일하게 수집된다.
- **환경 탐지 유틸**(SmokeScreen에 있음, 필요 시 분리): `HermesInternal` 유무, `__DEV__`, compiler on/off(렌더 간 `const obj = {}` identity), `__devInfo()`(`stylo-native/core`, d.ts에는 없으므로 cast로 접근).
- **regime 전환**: `app.json` → `expo.experiments.reactCompiler`, dev/release는 `expo export`(release) vs `expo start`(dev). release 실기기 측정은 Phase 6에서.
- **명령**(AGENTS.md): 라이브러리 변경 시 `pack` → `fixtures/*`에서 `npm uninstall stylo-native && npm install ../stylo-native.tgz && npm test`(같은 버전 tarball은 npm 캐시가 재사용하므로 uninstall 필요) → export 후 `[stylo]` grep 0건 확인.

## 8. 사용자에게 물을 질문(≤ 4)

1. **`__DEV__` 직접 분기의 대가.** `process.env.NODE_ENV` 폴백을 없앴으므로 Metro 밖(webpack/Next.js 등에서 RNW)에서는 `__DEV__`를 DefinePlugin으로 정의해야 한다(RN 생태계 관례). 이대로 두고 README에 요구사항으로 적을까, 아니면 각 모듈에 `typeof __DEV__ === 'boolean' ? __DEV__ : process.env.NODE_ENV !== 'production'` 폴백(Metro에서는 동일하게 접힘)을 넣을까? 권장: 전자.
2. **`defineThemes` 전 themed `useStyles`.** 현재 dev/release 모두 `TypeError`(메시지 없음). dev 전용 메시지(W25 후보, throw)를 추가할까? 24개 목록 변경이라 결정 필요. 권장: 추가.
3. **공개 phantom `readonly __r?: R`.** 자동완성에 `__r`이 보이는 대가로 `ThemedSheet<A>`↔`ThemedSheet<B>` 상호 할당을 막았다(Phase 4 §8 #8 대안 그대로). 확정할까, 아니면 소거를 감수하고 되돌릴까? 권장: 확정.
4. **Phase 6 regime 매트릭스.** 이번엔 iOS on/off · web on/off · Android off를 확인했다. Phase 6 벤치는 실기기 release만 요구하는데, Android compiler on까지 매 시나리오 4조합 × 3플랫폼을 돌릴지, iOS release 실기기 + Android release 실기기 두 조합으로 고정할지? 권장: 후자(compiler on/off는 정확성 게이트로만 iOS에서).

PHASE5_DONE

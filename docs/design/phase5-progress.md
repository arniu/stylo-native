# Phase 5 진행 상태 인수인계서 (2026-09-14, 일시 중단)

> 2026-09-14 후속 세션에서 §3 A~D를 완료했다. 최종 상태는 `phase5-report.md`를 본다. 이 문서는 이력용으로만 남긴다.

이전 에이전트가 `docs/design/phase5-brief.md`를 수행하다 컨텍스트 절약을 위해 중단했다. 새 에이전트는 이 문서 → `phase5-brief.md` → `docs/design/README.md` 순으로 읽고 이어간다. 커밋: `7a4a1d7 wip: phase 5 prototype (paused)`(main). 수치 규율: 이 문서에 성능 수치는 없다.

## 0. 환경·명령(확인된 것)

- Node 24.12, yarn 4.18.0(`.yarn/releases`, `.yarnrc.yml` nodeLinker=node-modules). 전역 `yarn`은 1.22이며 yarnPath에 위임하지 **않으므로** 모든 명령은 `corepack yarn …`으로 실행한다(AGENTS.md에 기록됨).
- Xcode 26.6, iOS 시뮬레이터(iPhone 17 Pro 등 6대, 모두 Shutdown), Android SDK + AVD 2개(`Galaxy_S24_Ultra_API_35`, `Pixel7_API33_Dev`), Google Chrome 설치됨(headless `--dump-dom`으로 web smoke 검증 가능). 네트워크 정상.
- 라이브러리 명령(`packages/stylo-native`): `npx tsc --noEmit` / `corepack yarn test`(= `node --expose-gc jest`, native+web 두 프로젝트) / `npx bob build` / `corepack yarn pack --out ../../fixtures/stylo-native.tgz`(prepack이 bob build 실행).

## 1. brief 항목별 체크리스트

### 범위 1. 저장소·모노레포 골격 — **완료(iOS/expo-doctor 검증 제외)**
- [x] `git init`, 루트 `package.json`(workspaces `packages/*`, `apps/*`, `packageManager: yarn@4.18.0`), `.yarnrc.yml`, `.yarnrc`, `.gitignore`(lib/, *.tgz, fixtures/*/node_modules, ios/, android/ 제외).
- [x] `packages/stylo-native/package.json`: 이름 `stylo-native` 0.1.0, bob 타겟 `commonjs{esm:true}` + `module{esm:true}` + `typescript{project: tsconfig.build.json}`, `exports`(`.`/`./core` 각각 `types → require → react-native → default`, `./package.json` 포함), `sideEffects:false`, `peerDependencies { react:'*', 'react-native':'>=0.82' }`, `files`에 테스트 제외. **주의:** bob 0.43의 d.ts 경로는 `lib/typescript/commonjs/index.d.ts`(`src/` 없음)이며 package.json은 이에 맞춰 수정 완료.
- [x] `apps/benchmark`: `create-expo-app blank-typescript@sdk-57`로 생성(expo ~57.0.22, RN 0.86.3, React 19.2.3, TS ~6.0.3). `app.json`에 `experiments.reactCompiler: true`, `web.bundler: metro, output: static` 추가. deps에 `stylo-native: workspace:*`, `react-dom`, `react-native-web`, `@expo/metro-runtime`, `expo-constants` 추가. **미완:** App.tsx는 아직 템플릿 그대로(smoke 화면 미작성, §범위 10·품질 게이트 참조).
- [x] `AGENTS.md`(루트, 레이아웃·명령·README §8 규율·수치 금지), `CLAUDE.md` 한 줄. 앱 안의 템플릿 `apps/benchmark/AGENTS.md`(Expo 제공)는 유지, `apps/benchmark/CLAUDE.md`는 루트 AGENTS.md 참조 한 줄로 교체.
- 소스 레이아웃: `src/core/{env,version,types,internal,global,rn,dedupe,dev,variants,sheet,theme,index}.ts`, `src/react/{context,useStyles,useTheme,ThemeProvider}.ts`, `src/index.ts`. React import는 `src/react/*`에만, `react-native` import는 `src/core/rn.ts`(StyleSheet만)에만 있다.

### 범위 2. static style — **완료·테스트 통과**
- `createStyleSheet(obj)` = `StyleSheet.create(obj)` 그대로. variants marker가 있으면 plain 키 부분집합만 create에 넘기고 marker 키를 closure로 교체(Phase 4 §8 #10). 테스트 `src/__tests__/static.test.ts`.

### 범위 3. theme style — **완료·테스트 통과**
- `defineThemes`/`ThemeProvider`(판별 유니언, `store` 명시 prop, `theme` handle prop, 중첩 상속)/`useStyles`(자유 함수, `instanceof`가 `useContext` 앞)/`useTheme`/`ThemeContext`/`resolveStyles`(core). per-theme slot lazy build, 멱등, `slot.handle === h` 비교, `Symbol.for('stylo-native/1')` 슬롯에 카운터·free list·definitions(WeakRef)·store·context·`ThemedDef`·`ThemeHandle` 클래스·version·dev.
- 테스트 `themed.test.tsx`, `provider.test.tsx`(구독 전 `store.set` 반영, no-Provider fallback = initial, scoped/중첩, class component + `ThemeContext`, unmount 구독 해제).

### 범위 4. dynamic style — **완료·테스트 통과**
- `variants({ base?, axes, defaults? })` → mixed-radix index, entry lazy(`new Array(size)` holey), boolean `false` 합성·기본 false, `StyleSheet.create({e}).e`만. 자유 함수 값은 그대로 통과(dev에서 결과 freeze wrapper). 테스트 `variants.test.ts`.

### 범위 5. cache — **완료·테스트 통과**
- slot/table 캐시, `shallowEq2`(깊이 ≤ 2, 함수 제외) dedupe 기본 on(canonical = initial slot, 없으면 먼저 build), 전환 시 immutable identity swap(되돌리면 같은 객체). `themed.test.tsx`, `variants.test.ts`("theme 간 entry dedupe").

### 범위 6. dev 전용 Proxy — **구현·Jest 통과, release 번들 DCE 확인 미완**
- `src/core/dev.ts` `wrapDevProxy`: allowlist(Phase 3 §4.2 목록 그대로 + `@@__IMMUTABLE_*` prefix), symbol 통과, `RAW` 심볼(`Symbol.for('stylo-native/raw')`)로 unwrap, non-throwing, W1 1회. 테스트 `dev-proxy.test.ts`(Jest pretty-format·`await`·JSON.stringify 프로브 포함), `release-path.test.ts`(`__DEV__=false`에서 `util.types.isProxy === false`, freeze 없음, 메시지 없음).
- dev/release 분기: `src/core/env.ts`의 `DEV = typeof __DEV__ === 'boolean' ? __DEV__ : process.env.NODE_ENV !== 'production'`. **미확인:** Metro release 번들에서 `if (DEV)` 블록이 dead code로 제거되는지(다음 단계 §3-B).

### 범위 7. dev 메시지 24개 — **완료·테스트 통과(25 tests)**
- `src/core/dev.ts` W1~W24 문구는 Phase 4 §7.5와 문자 단위 동일(테스트가 문자열 전체를 고정). throw는 W10/W11/W12/W21/W23/W24만. `src/__tests__/dev-messages.test.tsx`에 각 메시지 1개 이상(트리거 + 1회성). W18은 `global.ts` 로드 시점에서 발생.
- Phase 4 §8 제안 반영: #4 `liveCreated`(W20), #5 arming에 `themedRenderedOnce` 추가(W19), #6 W15 dev wrapper, #9 W8, #10 static 부분집합, #11 `@internal` + `stripInternal`, #13 공개 클래스명 `ThemedSheet`.
- 추가 메시지(24개 밖, Phase 3 §4.3 HMR 전용): `defineThemes` 재실행 시 옛 `_current` 이름이 새 집합에 없으면 `console.warn`(`theme.ts` `redefine`). §8 #3의 "store+theme 동시 지정 시 경고"는 미구현(theme 우선만).

### 범위 8. 동적 theme — **완료·테스트 통과**
- `createTheme`/`releaseTheme`(index LIFO 재사용, definitions WeakRef + sweep(release/prewarm/64번째 push), detached build + W3, `releaseTheme(current|initial)` → false + W4/W5). `lifecycle.test.tsx`(GC 실제 테스트는 `--expose-gc`로 실행, 통과).

### 범위 9. prewarm — **완료·테스트 통과**
- `prewarm(h, defs?)` 구현, `stylo-native/core`에서만 export(main entry 제외, H2 게이트). `prewarm.test.ts`.

### 범위 10. react-native-web 경로 — **Jest 통과, Expo web 시뮬레이션 미완**
- `src/__tests__/web/rnw.test.tsx`(jest 프로젝트 `web`, `testEnvironment: node`, `react-native → react-native-web` 매핑, `jest.web.setup.js`가 `__DEV__` 정의): `renderToString` SSR + `AppRegistry.getApplication().getStyleElement()`에 themed(양 theme 배경색)·variant(`border-top-left-radius`, `opacity`) 클래스 존재, inline style 아님, `StyleSheet.create`에 plain 객체만, V1(entry `{e}` 등록 + identity), V12(frozen 컨테이너 통과). RNW 0.21 `create`는 객체 identity를 유지하고 WeakMap에 컴파일 결과를 저장한다(소스 확인).
- **미완:** Expo web(브라우저) smoke 확인, SSR 제약 문서화(테스트 파일 헤더 주석에만 있음; 보고서/README 문서에 옮길 것).

### 범위 11. Phase 5 밖 — 보고서에 "미구현" 표기 예정(positional overload, apps/example, compound variants, 런타임 차원).

## 2. 품질 게이트 현황

| 게이트 | 상태 | 명령·결과 |
|---|---|---|
| `tsc --noEmit`(strict) + 타입 테스트 | **통과** | `packages/stylo-native`에서 `npx tsc --noEmit` 출력 없음. `src/__typetests__/api.test-d.tsx`: ThemedSheet 키 직접 읽기 에러, static 오타(`S & SheetInput`), factory 오타(`ValidSheet`), variant 인자 추론(V9/V10/V13 확인), Pressable TS2322(V17), spread 강등, `store.set('drak')` 에러, Provider 판별 유니언(V16) 전부 `@ts-expect-error`로 고정 |
| Jest(소스 기준, native + web) | **통과** | `node --expose-gc node_modules/.bin/jest` → 12 suites, 63 tests 통과(compiler 스냅샷 1개 `__snapshots__` 생성) |
| Jest(packed tarball, `@react-native/jest-preset`) | **설치 완료, 실행 전** | `fixtures/jest-rn`(RN 0.87.1, react 19.2.3) `npm install` 완료. 다음: `cd fixtures/jest-rn && npm test && npm run tsc` |
| Jest(packed tarball, `jest-expo`) | **설치 완료, 실행 전** | `fixtures/jest-expo`(expo 57, jest-expo ~57.0.5) `npm install` 완료(exit 0). 다음: `cd fixtures/jest-expo && npm test` |
| React Compiler 스냅샷(V7) | **통과** | `src/__tests__/compiler-snapshot.test.ts`: babel-plugin-react-compiler 1.0.0 출력에 `$[n] !== s.card`, `cond && s.row`, `s.button({tone, disabled})` + `disabled`/`tone` deps 확인. 대조군(module-scope `styles.card`)은 deps 없음 |
| `apps/benchmark` expo-doctor / iOS 시뮬레이터 smoke | **미착수** | 아래 §3-B |
| Android | **미착수**(에뮬레이터 있음) | 아래 §3-B |
| 문서 규칙(AGENTS.md / CLAUDE.md 한 줄) | **통과** | 루트에 존재 |
| `docs/design/phase5-report.md` | **미작성** | 아래 §3-D |

## 3. 진행 중이던 항목과 정확한 다음 단계

**A. tarball fixture 실행(범위 1·10, 게이트 "두 Jest preset")**
1. `cd fixtures/jest-rn && npm test` → 통과 확인. `npm run tsc` → `typeprobes/probe.tsx`의 결과 확인. 특히 **V13(iii)**: `const cross: ThemedSheet<A> = b as ThemedSheet<B>` 줄이 에러가 아니면(산출 d.ts에서 `private readonly __stylo;`로 R이 소거되어 상호 할당 가능) Phase 4 §8 #8 대안(공개 phantom `readonly __r?: R` 병행)을 적용할지 결정하고 보고서에 기록. 에러가 나면 `@ts-expect-error`를 붙여 고정.
2. `cd fixtures/jest-expo && npm test`(설치는 완료됨).
3. 라이브러리 소스를 바꾸면 반드시 `corepack yarn workspace stylo-native pack --out ../../fixtures/stylo-native.tgz` 후 각 fixture에서 `rm -rf node_modules/stylo-native && npm install`.

**B. `apps/benchmark`(범위 1·10, 게이트)**
1. 작성할 파일: `src/theme.ts`(AppTheme + `declare module 'stylo-native'` augmentation + `defineThemes({light,dark},'light')`), `src/scenarios/index.ts`(Phase 6 진입점: `{ id, title, Component }[]` 등록 배열), `src/scenarios/smoke/SmokeScreen.tsx`(static/themed/variants/theme toggle + 자체 검증 PASS/FAIL 목록: static identity, themed identity swap·dedupe, variant identity·boolean 합성, 자동 toggle 후 되돌리기 identity; `HermesInternal` 유무, `__DEV__`, compiler on/off 탐지(렌더 간 `const obj = {}` identity 유지 여부), `__devInfo()`의 `hasModuleHot`(V4)), `App.tsx`(`<ThemeProvider store={store}>` + 시나리오 선택).
2. `cd apps/benchmark && npx expo-doctor`(peer/버전 경고 처리) → `npx tsc --noEmit`.
3. iOS: `npx expo start --ios`(Expo Go 자동 설치; pure JS라 가능) 또는 `npx expo run:ios`. 자체 검증 결과를 `xcrun simctl io booted screenshot smoke.png`로 캡처해 확인.
4. Web: `npx expo export --platform web` → 정적 서버 → Chrome headless `--dump-dom`으로 PASS 텍스트와 atomic class 확인. **DCE 확인(범위 6):** export된 web/iOS release 번들에서 `was read on a themed definition`(W1 문구) grep → 없어야 함. 있으면 `env.ts`의 `DEV` 상수 대신 `__DEV__` 직접 분기로 전환.
5. compiler off(`experiments.reactCompiler: false`)로 한 번 더 부팅해 동일 동작 확인(규율 7). Android: `npx expo start --android`(AVD 부팅) 가능하면 확인, 아니면 보고서에 생략 표시.

**C. V14(Metro가 고르는 exports 파일)** — 번들 소스맵에서 `stylo-native`가 `lib/commonjs`인지 `lib/module`인지 확인해 보고서에 기록(순서는 바꾸지 않음).

**D. 보고서 `docs/design/phase5-report.md`** — brief "산출물" 절 구성: 구현 요약, 설계와 달라진 점(§4 참조), 게이트 결과(명령+출력 요약), 확인된 V 항목, dev 메시지 24개 체크리스트, 미구현 목록(범위 11), Phase 6 진입점(scenarios 등록 방식), 질문 ≤ 4개, 마지막 줄 `PHASE5_DONE`. 성능 수치 주장 금지.

## 4. 설계와 달라진 점(보고서에 옮길 것) — 전부 type-only/빌드 세부, hot path 불변

1. **factory overload 제약** `S extends SheetInput` → `S extends FactorySheetInput`(= `Record<string, Style | VariantDecl | fn | Record<string, unknown>>`, `src/core/types.ts`). 근거(V9 프로브): RN 0.86 실제 타입에서 오타 리터럴이 `SheetInput` 제약을 만족하지 못해 S가 제약 자체로 후퇴(`ThemedSheet<Resolve<SheetInput>>`)하고 오타가 검출되지 않았다. `object`만 두면 리터럴(`'row'`)이 widening된다. 위 제약이 오타 검출·리터럴 유지·variants 추론을 동시에 만족(프로브로 확인).
2. **brand 필드**: `private declare readonly __stylo: R` → `private readonly __stylo!: R`. bob 자체 babel preset의 flow-strip-types 플러그인이 `declare` 필드를 거부한다. 초기화자 없는 타입 전용 필드는 Babel 7 TS 플러그인(allowDeclareFields=false)이 제거하므로 런타임 필드 없음(4필드 shape, 산출 JS로 확인). Babel 8로 옮기면 필드가 남을 수 있음(주의).
3. **런타임 클래스명** `ThemedSheet`(공개 d.ts와 동일). `G.ThemedDef` 슬롯 키는 그대로. `G.ThemeHandle` 슬롯 추가(두 copy 간 W23 `instanceof` 성립용, `duplicate-copy.test.ts`).
4. dev 상태에 `defIds`(WeakMap)·`staticSeq`·`lastRaw`(WeakMap)·`createdHandles`(WeakSet)·`warnedObjects`(WeakMap) 사용 — def/handle 객체에 dev 필드를 붙이지 않기 위함(shape 불변).
5. `tsconfig.json` `noUnusedLocals: false`(private brand 필드 TS6133 회피). `globals.d.ts`(`__DEV__`) + `globals.build.d.ts`(`process`/`module` 최소 선언, 빌드 전용; 테스트 tsconfig는 `@types/node`).
6. Jest web 프로젝트는 jsdom이 아니라 `node` 환경(React 19 서버 렌더가 jsdom에서 `MessageChannel` 미정의). SSR 경로만 검증하므로 설계 목적(V8)에는 부합.

## 5. 알려진 문제·주의점

- `defineThemes` 없이 themed `useStyles`를 호출하면 `G.store.initial`에서 TypeError(설계에 해당 메시지 없음). 보고서 질문 후보.
- `store.set(name)`의 W7 이후 release 경로는 조용히 무시, W21/W23/W24는 dev에서만 throw(release는 검사 없음) — Phase 4 §7.5 "T = throw(dev)" 해석.
- RNTL 14는 `render`/`unmount`가 비동기 → 테스트는 `await render(...)`, `await act(async () => …)` 형태.
- `apps/benchmark`의 TS는 ~6.0.3(템플릿), 라이브러리는 ~5.9.3 — 워크스페이스에 두 버전 공존(문제 없음).
- `fixtures/*`는 워크스페이스가 아니라 npm 별도 설치(`file:../stylo-native.tgz`). `stylo-native.tgz`·node_modules·package-lock은 gitignore.
- yarn 4 설치 시 peer 경고(YN0086) 있음 — 미검토. `npx expo-doctor`가 `react-native-web`/`react-dom` 버전을 지적하면 `npx expo install react-native-web react-dom @expo/metro-runtime expo-constants`로 맞출 것.
- 메모리 파일(`~/.claude/projects/.../memory/`)은 이번 세션에서 갱신하지 않았다.

PHASE5_PAUSED

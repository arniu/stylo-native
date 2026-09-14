# stylo-native Project Structure

> 생성일: 2026-09-14 · 문서 버전: 0.1 · Generator: architecture-generator

## 개요 (Overview)

`stylo-native`는 yarn 4.18 workspaces(`packages/*`, `apps/*`) 모노레포다. 배포 단위는 `packages/stylo-native` 하나뿐이다 — native 코드 없는 pure JS 라이브러리로, react-native-builder-bob이 CJS와 ESM을 함께 산출하고(`lib/commonjs`·`lib/module`·`lib/typescript`) `exports`로 main과 `/core` 두 entry만 노출한다. main entry는 React 없는 core의 재export에 React adapter(`ThemeProvider`·`useStyles`·`useTheme`·`ThemeContext`)를 더한 것이고, `/core` entry는 React를 import하지 않는 부분집합에 `resolveStyles`·`prewarm`·`__resetForTests`·`__setDedupe`를 더한 것이다. react-native 접촉은 `src/core/rn.ts` 한 모듈의 공개 `StyleSheet`뿐이다.

`apps/benchmark`는 Expo SDK 57 앱(단일 루트 `App.tsx`, expo-router 없음)으로 `workspace:*`로 라이브러리의 `lib/`를 소비해 벤치 scenario(S1~S8·micro)를 실행한다. 앱은 결과를 `STYLO_BENCH` 한 줄 로그와 HTTP POST로 내보내고, 호스트의 `scripts/collect.mjs`가 이를 regime 태그가 붙은 `results/*.json`으로 저장하고 `summary.md`를 갱신한다. `fixtures/jest-rn`·`fixtures/jest-expo`는 워크스페이스 밖의 tarball 검증 프로젝트(npm 별도 설치)로, `yarn pack` 산출물을 두 Jest preset에서 설치해 검증한다. 예정 패키지 4개 — `packages/bench-harness`·`apps/bench-nativewind`·`apps/bench-unistyles`(phase 2), `apps/example`(phase 3) — 는 디스크에 없으므로 루트 트리에 `(planned, phase N)`으로만 표기하고 서브패키지 절은 두지 않는다.

**가정과 미결 (Assumptions / Open Questions)**

- 매핑 가정: 라이브러리 패키지는 렌더러의 프레임워크 enum에 없어 `expo`로 매핑하고 `framework_variant`에 실측 슬러그(`react-native library, builder-bob`)를 적었다 — 실제로는 Expo 앱이 아니라 react-native 라이브러리다.
- `packages/stylo-native`의 CA 레이어는 디렉터리가 아니라 `src/core/` 안의 파일 단위로 나뉜다(기존 레포 실측). 디렉터리로 재배치하지 않는다.
- `docs/phases/`·`docs/conventions/`는 scaffold_phase가 생성한 phase 원장·step 브리프·컨벤션 문서다. 이전 설계 문서 디렉터리는 삭제됐고 원문은 git 이력에 있다.
- `lib/`(라이브러리 빌드 산출), `fixtures/stylo-native.tgz`, `apps/benchmark/src/scenarios/bench/gen/`, `apps/benchmark/.h13/`는 생성물이며 gitignore 대상이다. 벤치 앱은 `lib/`를 읽으므로 라이브러리 소스를 바꾸면 먼저 빌드해야 한다.
- 라이브러리 `tsconfig.json`의 `paths`는 패키지 이름을 자기 소스로 되돌리는 두 항목뿐이다(테스트·타입 테스트가 공개 entry 이름으로 자기 소스를 가리키기 위한 것). `@` 접두 별칭은 없고, 런타임 해석은 Metro가 워크스페이스 링크와 `exports`로 한다.
- 예정 패키지의 내부 구조는 이 문서에 없다. phase 2·3에서 추가될 때 서브패키지 절을 늘린다.

## 저장소 구성 (Repository Layout)

- 형태: `monorepo`
- 모노레포 도구: `workspaces`
- 서브패키지 수: 2

## 서브패키지 (Sub-packages)

### packages/stylo-native — expo (react-native library, builder-bob)

#### Directory Tree

```tree
.                                              # 저장소 루트 — yarn 4.18 workspaces (packages/*, apps/*)
├── package.json                               # 루트 매니페스트 (private, workspaces, packageManager yarn@4.18.0)
├── yarn.lock
├── .yarnrc.yml · .yarnrc
├── .yarn/
│   └── releases/                              # yarn-4.18.0.cjs (corepack)
├── .gitignore
├── AGENTS.md                                  # 저장소 작업 규칙 본문
├── CLAUDE.md                                  # AGENTS.md를 가리키는 한 줄
├── packages/
│   ├── stylo-native/                          # 배포 단위 라이브러리 (아래 상세)
│   └── bench-harness/ (planned, phase 2)      # 공용 벤치 하네스, private 워크스페이스 (ADR-014)
├── apps/
│   ├── benchmark/                             # Expo SDK 57 벤치 앱 (별도 절)
│   ├── bench-nativewind/ (planned, phase 2)   # NativeWind 경쟁 벤치 앱 (ADR-014)
│   ├── bench-unistyles/ (planned, phase 2)    # Unistyles 3 경쟁 벤치 앱 (ADR-014)
│   └── example/ (planned, phase 3)            # 예제 앱
├── fixtures/                                  # 워크스페이스 밖 tarball 검증 프로젝트 (npm 별도 설치)
│   ├── .gitignore
│   ├── stylo-native.tgz                       # yarn pack 산출 (gitignore)
│   ├── jest-rn/                               # @react-native/jest-preset 검증
│   │   ├── __tests__/
│   │   ├── typeprobes/
│   │   ├── babel.config.js · jest.config.js · tsconfig.json
│   │   └── package.json
│   └── jest-expo/                             # jest-expo 검증
│       ├── __tests__/
│       ├── jest.config.js · tsconfig.json
│       └── package.json
└── docs/
    ├── PRD.md
    ├── ARCHITECTURE.md                        # 이 문서 (렌더러 산출)
    ├── adr/                                   # ADR-001 ~ ADR-016
    ├── phases/ (scaffold_phase 생성)
    ├── conventions/ (scaffold_phase 생성)
    └── .harness/                              # 렌더러 입력 JSON (prd-input.json만 커밋)

packages/stylo-native/
├── package.json                               # name stylo-native, exports "." + "./core", builder-bob 설정, peer react / react-native >=0.82
├── README.md
├── tsconfig.json                              # strict, noEmit, paths (stylo-native → src)
├── tsconfig.build.json                        # .d.ts 산출 — 테스트 디렉터리 제외
├── babel.config.js
├── jest.config.js                             # projects: native / web
├── jest.web.setup.js
├── globals.d.ts                               # __DEV__ 선언
├── globals.build.d.ts                         # module.hot · require 최소 선언 (빌드 전용)
├── lib/                                       # bob build 산출 (gitignore) — 벤치 앱이 읽는 곳
│   ├── commonjs/
│   ├── module/
│   └── typescript/
└── src/
    ├── index.ts                               # main entry — core 재export + adapter
    ├── core/
    │   ├── index.ts                           # /core entry — React 없음
    │   ├── global.ts                          # 전역 슬롯 G, ThemedSheet brand, ThemeHandle          [Domain]
    │   ├── internal.ts                        # 내부 자료구조 타입 (@internal)                      [Domain]
    │   ├── sheet.ts                           # createStyleSheet, buildSlot, resolveStyles           [Domain]
    │   ├── variants.ts                        # variants, mixed-radix 테이블, entry                  [Domain]
    │   ├── dedupe.ts                          # 구조적 dedupe, __setDedupe                           [Domain]
    │   ├── types.ts                           # 공개 타입                                            [Domain]
    │   ├── theme.ts                           # ThemeStore, createTheme / releaseTheme, prewarm, sweep, HMR  [Application]
    │   ├── dev.ts                             # dev 메시지 카탈로그 W1~W26, dev Proxy               [Application]
    │   ├── rn.ts                              # react-native 접촉점 — 공개 StyleSheet만              [Infrastructure]
    │   ├── env.ts                             # module.hot 감지                                      [Infrastructure]
    │   └── version.ts                         # VERSION 상수                                         [Infrastructure]
    ├── react/                                 # React adapter                                        [Presentation]
    │   ├── context.ts                         # ThemeContext
    │   ├── ThemeProvider.ts                   # root bridge
    │   ├── useStyles.ts                       # 선택기 hook (hot path)
    │   └── useTheme.ts
    ├── __tests__/                             # Jest native 프로젝트
    │   ├── __snapshots__/                     # compiler 스냅샷
    │   ├── web/                               # Jest web 프로젝트 (react-native-web SSR)
    │   └── *.test.ts(x)
    └── __typetests__/                         # tsc 전용 타입 테스트
        └── api.test-d.tsx
```

#### CA Layer 매핑 (Layer Map)

| Layer | 경로 | 역할 | 포함 항목 |
| --- | --- | --- | --- |
| Domain | `src/core/global.ts`, `src/core/internal.ts`, `src/core/sheet.ts`, `src/core/variants.ts`, `src/core/dedupe.ts`, `src/core/types.ts` | 레지스트리·themed sheet·variant 테이블·dedupe·타입 — hot path(`useStyles` 진입·variant 호출)와 cold path(build/fill/dedupe)가 사는 곳. React import 0, react-native는 `rn.ts`를 통해서만 접촉한다. | 전역 슬롯 G·`ThemedSheet` brand·`ThemeHandle`(global), slot·entry·variant table 등 내부 자료구조 타입(internal), `createStyleSheet`·buildSlot·`resolveStyles`(sheet), `variants`·mixed-radix index 테이블·entry lazy 채움(variants), 구조적 dedupe 스위치(dedupe), 공개 타입 `StyloTheme`·`Style`·`Args`·`ThemeStore` 등(types) |
| Application | `src/core/theme.ts`, `src/core/dev.ts` | ThemeStore와 ThemeHandle 수명(생성·해제·prewarm·sweep·HMR 재정의)의 조정, 그리고 dev 전용 진단. Domain을 호출하지만 React·react-native를 직접 알지 않는다. | `defineThemes`·`createTheme`·`releaseTheme`·`prewarm`·sweep·HMR 재정의(theme), dev 메시지 카탈로그 W1~W26·dev Proxy·1회 경고(dev — 각 모듈이 `__DEV__`에서만 지연 로드) |
| Infrastructure | `src/core/rn.ts`, `src/core/env.ts`, `src/core/version.ts`, `lib/` | 외부 접촉점 — react-native 공개 `StyleSheet`의 단일 진입(rn), Metro `module.hot` 감지(env), 버전 상수(version), builder-bob 산출물(lib). react-native deep import는 어디서도 하지 않는다. | createStyles 래퍼(rn), hasModuleHot(env), VERSION(version), `lib/commonjs`·`lib/module`·`lib/typescript`(빌드 산출, gitignore) |
| Presentation | `src/react/` | React adapter — Context·root bridge·hook. `react`를 import하는 유일한 층이며 main entry에서만 노출된다(`/core`에는 없다). | `ThemeContext`(context), `ThemeProvider` root bridge — store 구독과 Context 전달(ThemeProvider), `useStyles` 선택기 hook(useStyles), `useTheme`(useTheme) |

#### Path Aliases

| Alias | 해석 |
| --- | --- |
| `stylo-native` | `./src/index.ts` |
| `stylo-native/core` | `./src/core/index.ts` |

#### Framework Conventions

##### 빌드 산출과 exports 조건 (react-native-builder-bob)

`package.json`의 `react-native-builder-bob` 설정이 `src` → `lib`로 세 target을 산출한다. `__tests__`·`__typetests__`·`__fixtures__`·`__mocks__`·`__snapshots__`는 제외된다.

| target | 옵션 | 산출 위치 |
|---|---|---|
| commonjs | esm | `lib/commonjs/` |
| module | esm | `lib/module/` |
| typescript | project `tsconfig.build.json`, `stripInternal` | `lib/typescript/` (`@internal` 표기 선언은 공개 `.d.ts`에서 제거) |

`exports` 조건 순서는 `types` → `require` → `react-native` → `default`다. Metro는 `react-native` 조건으로 ESM(`lib/module`)을, Jest 두 preset은 `require`로 CJS(`lib/commonjs`)를 고른다. 노출 경로는 `.`, `./core`, `./package.json` 세 개뿐이며 `stylo-native/lib/...` 같은 deep import는 `exports`가 차단한다. `sideEffects: false`, `files`는 `src`·`lib`(테스트 디렉터리 제외), `prepack`이 `bob build`를 실행한다. `lib/`는 gitignore 대상이라 저장소에 없고, `apps/benchmark`가 이 `lib/`를 읽으므로 라이브러리 소스를 바꾸면 먼저 빌드한다.

##### `__DEV__` 직접 분기 규칙 (dev / release 분리)

- dev/release 분기는 각 모듈이 `__DEV__` 리터럴을 직접 읽는다. 별도 env 헬퍼로 감싸지 않는다(상수 접기를 위해).
- dev 전용 코드는 전부 `src/core/dev.ts`에 있고, 호출 모듈(`sheet.ts`·`variants.ts`·`theme.ts`·`react/ThemeProvider.ts`·`react/useStyles.ts`)은 `__DEV__`가 참일 때만 `require`로 지연 로드한다. Metro가 `__DEV__`를 리터럴로 인라인하면 상수 접기로 그 호출이 사라져 release 번들에서 `dev.ts`가 의존성에서 빠진다.
- dev Proxy·HMR stash·freeze는 release에 없으므로 두 경로를 따로 테스트한다 — `release-path.test.ts`(release), `dev-proxy.test.ts`·`dev-messages.test.tsx`(dev).
- `__DEV__`는 Metro(RN·Expo web)와 RN Jest preset이 정의한다. `globals.d.ts`가 타입만 선언한다. Metro 밖의 번들러(react-native-web을 webpack/vite로 묶는 경우)는 define 설정이 필요하다.
- `globals.build.d.ts`는 빌드 전용 최소 선언(`module.hot`·`require`)이며 테스트 tsconfig는 대신 `@types/node`를 쓴다.

##### 두 entry 표면 (main · /core)

| entry | 파일 | 내용 |
|---|---|---|
| `stylo-native` (main) | `src/index.ts` | core 재export(`resolveStyles`·`__resetForTests`·`prewarm` 제외) + adapter(`useStyles`·`useTheme`·`ThemeProvider`·`ThemeContext`) + 공개 타입 |
| `stylo-native/core` | `src/core/index.ts` | React import 없음. core 전부 + `resolveStyles`·`prewarm`·`__resetForTests`·`__setDedupe`·`__devInfo`(`@internal`) |

- 별도 `/react` entry는 없다. `/core`의 `__` 접두 함수는 테스트·벤치 전용이며 `@internal` 표기와 entry 분리로만 공개 표면과 구분된다.
- 공개 표면을 바꾸면 두 entry 파일과 `src/__typetests__/api.test-d.tsx`를 함께 고친다.
- react-native에서 가져오는 것은 `src/core/rn.ts`의 공개 `StyleSheet` 하나다. 다른 파일에서 react-native를 import하지 않는다(`types.ts`의 타입 전용 import 제외).

##### 테스트 매트릭스

| 종류 | 위치 | 실행 환경 |
|---|---|---|
| Jest native 프로젝트 | `src/__tests__/**` (`web/` 제외) | preset `react-native`(`@react-native/jest-preset`) |
| Jest web 프로젝트 | `src/__tests__/web/**` | node 환경, `react-native` → `react-native-web` 매핑, SSR renderToString 경로(DOM 없이 RNW 서버 sheet 검사) |
| 타입 테스트 | `src/__typetests__/api.test-d.tsx` | `tsc --noEmit`(`@ts-expect-error`) |
| React Compiler 스냅샷 | `src/__tests__/compiler-snapshot.test.ts` + `__snapshots__/` | native 프로젝트, `-t compiler` 로 선택 실행 |
| tarball 검증 | `fixtures/jest-rn/`·`fixtures/jest-expo/` (저장소 루트, 워크스페이스 밖) | `yarn pack` → `fixtures/stylo-native.tgz` → 각 fixture에서 npm으로 설치 후 테스트. 같은 버전 재설치는 npm 캐시 때문에 uninstall이 먼저 필요 |

`test` 스크립트는 `NODE_OPTIONS=--expose-gc`로 Jest를 띄운다(수명·retention 테스트용). `tsconfig.json`의 `paths`(`stylo-native`·`stylo-native/core` → `src`)는 이 테스트들이 공개 entry 이름으로 자기 소스를 가리키기 위한 것이며 빌드 산출에는 관여하지 않는다.

##### 레이어 경계 규칙 (파일 단위)

`src/core/`는 평면 디렉터리이므로 CA 레이어는 파일 단위 규약이다.

| 층 | 파일 | 허용 import | 금지 |
|---|---|---|---|
| Domain | `global`·`internal`·`sheet`·`variants`·`dedupe`·`types` | 같은 층 + `rn.ts` + `__DEV__` 아래 `dev.ts` 지연 로드 | `react`, `react-native` 직접(타입 전용 제외), `src/react/` |
| Application | `theme`·`dev` | Domain + `env.ts` | `react`, `react-native`, `src/react/` |
| Infrastructure | `rn`·`env`·`version` | `react-native` 공개 `StyleSheet`(rn만) | 다른 core 모듈 의존 없음 |
| Presentation | `src/react/*` | `react` + Domain(`global`·`sheet`) + `__DEV__` 아래 `dev.ts` | `react-native` 직접 |

- hot path는 `react/useStyles.ts`(선택)와 `core/sheet.ts`·`core/variants.ts`(빌드된 slot·entry 반환)에 걸쳐 있다. 새 연산을 넣을 때는 이 세 파일의 hot path 구간을 벗어난 cold path(`theme.ts`·build/fill)에 둔다.
- `internal.ts`의 타입은 전부 `@internal`이라 공개 `.d.ts`에 나타나지 않는다. 공개 타입은 `types.ts`에만 둔다.

#### File Location Summary

| 작업 | 위치 |
| --- | --- |
| main entry(공개 표면) 변경 | `src/index.ts` |
| `/core` entry(React 없는 표면) 변경 | `src/core/index.ts` |
| 새 core 자료구조 · build/fill · dedupe 로직 | `src/core/` |
| react-native 접촉(공개 `StyleSheet`만, 다른 파일에서 금지) | `src/core/rn.ts` |
| 공개 타입 시그니처 | `src/core/types.ts` |
| 내부 자료구조 타입(`@internal`) | `src/core/internal.ts` |
| ThemeStore · handle 수명 · prewarm · sweep · HMR 재정의 | `src/core/theme.ts` |
| dev 메시지(W 카탈로그) 추가 | `src/core/dev.ts + src/__tests__/dev-messages.test.tsx` |
| React adapter(Provider · hook · Context) | `src/react/` |
| 공개 export 추가·제거 | `src/index.ts · src/core/index.ts + src/__typetests__/api.test-d.tsx` |
| 버전 상수(`package.json` version과 동일) | `src/core/version.ts` |
| 단위 테스트 — native 프로젝트 | `src/__tests__/` |
| 단위 테스트 — web(RNW SSR) 프로젝트 | `src/__tests__/web/` |
| 타입 테스트 | `src/__typetests__/` |
| React Compiler 스냅샷 | `src/__tests__/compiler-snapshot.test.ts + src/__tests__/__snapshots__/` |
| 빌드 산출(커밋 안 함) | `lib/` |
| tarball 검증(두 Jest preset) | `fixtures/jest-rn/ · fixtures/jest-expo/ (저장소 루트)` |

### apps/benchmark — expo (sdk 57 app, single-root App.tsx, no expo-router)

#### Directory Tree

```tree
apps/benchmark/
├── package.json                               # name benchmark, main index.ts, stylo-native workspace:*, scripts start/ios/android/web/gen/bench:collect
├── app.json                                   # expo 설정 — experiments.reactCompiler 스위치, web.output single, 로컬 네트워크 허용
├── tsconfig.json                              # extends expo/tsconfig.base, strict (paths 없음)
├── index.ts                                   # registerRootComponent 진입
├── App.tsx                                    # 단일 루트 — ThemeProvider 결선 + 시나리오 화면 선택       [Presentation]
├── AGENTS.md · CLAUDE.md · LICENSE · .gitignore
├── assets/                                    # 아이콘 · 스플래시
├── src/
│   ├── theme.ts                               # 벤치 앱 theme 정의 (augmentation 1회)                  [Presentation]
│   ├── bench/                                 # 하네스                                                 [Application]
│   │   ├── harness.tsx                        # BenchHost · runScenario (interleave · warm-up · 측정)
│   │   ├── stats.ts                           # median · p95
│   │   ├── report.ts                          # STYLO_BENCH 한 줄 로그 · 화면 버퍼 · HTTP POST
│   │   ├── env.ts                             # 실행 환경 수집 (Hermes stats, 플랫폼 상수)
│   │   └── types.ts                           # 결과 스키마 타입
│   └── scenarios/
│       ├── index.ts                           # 화면 등록 배열 (smoke, bench)                          [Presentation]
│       ├── smoke/
│       │   └── SmokeScreen.tsx                #                                                       [Presentation]
│       └── bench/                             # 벤치 scenario 정의                                     [Domain]
│           ├── BenchScreen.tsx                # 벤치 실행 화면 (autorun · only 필터 · 결과 표시)         [Presentation]
│           ├── index.ts                       # scenario 등록 (S1~S8, micro)
│           ├── sheets.ts                      # scenario 공용 sheet
│           ├── micro.ts                       # H7 · H10 · H11 · H12
│           ├── s1-creation.ts
│           ├── s2-mount.tsx
│           ├── s3-rerender.tsx
│           ├── s4-variant.tsx
│           ├── s5-theme.tsx
│           ├── s7-retention.ts
│           └── s8-startup.ts                  # gen/ 생성 모듈 소비 (gen/은 postinstall 산출, gitignore)
├── scripts/                                   # 호스트 측 도구                                         [Infrastructure]
│   ├── collect.mjs                            # 수집기 serve / ingest / summary (noise rule 포함)
│   ├── gen-s8.mjs                             # S8 생성 모듈 (postinstall)
│   └── h13-tsc.mjs                            # H13 tsc 진단 (산출 .h13/, gitignore)
├── results/                                   # 결과 JSON (커밋) + 스키마 문서 + 요약                   [Infrastructure]
│   ├── README.md                              # 결과 파일 스키마 (schemaVersion 1) · 절차 · 실행법
│   ├── summary.md                             # collect.mjs summary 산출
│   └── <platform>-<deviceKind>-<regime>[-compiler-off]-<yyyymmdd>.json
└── .h13/                                      # h13-tsc.mjs 산출 (gitignore)
```

#### CA Layer 매핑 (Layer Map)

| Layer | 경로 | 역할 | 포함 항목 |
| --- | --- | --- | --- |
| Domain | `src/scenarios/bench/` | 측정 대상 정의 — 벤치 scenario S1~S8·micro와 scenario 공용 sheet. `BenchScreen.tsx`는 이 디렉터리에 있지만 화면이므로 Presentation이다. | s1-creation·s2-mount·s3-rerender·s4-variant·s5-theme·s7-retention·s8-startup, micro(H7·H10·H11·H12), `sheets.ts`(공용 sheet), `index.ts`(scenario 등록 배열) |
| Application | `src/bench/` | 하네스 — scenario를 React 트리에 mount/step/unmount하며 interleave·warm-up·측정 라운드를 돌리고 결과를 내보낸다. | `harness.tsx`(BenchHost·runScenario), `stats.ts`(median·p95), `report.ts`(`STYLO_BENCH` 한 줄 로그·화면 버퍼·HTTP POST), `env.ts`(실행 환경·Hermes stats·regime 재료), `types.ts`(결과 스키마 타입) |
| Infrastructure | `scripts/`, `results/` | 호스트 측 도구와 결과 저장 — 수집기·생성기·tsc 진단·결과 JSON. 앱 번들에 포함되지 않는다. | `collect.mjs`(serve/ingest/summary, noise rule compare), `gen-s8.mjs`(S8 생성 모듈), `h13-tsc.mjs`(H13 tsc 진단), `results/*.json`·`README.md`(스키마)·`summary.md` |
| Presentation | `App.tsx`, `src/scenarios/index.ts`, `src/scenarios/smoke/`, `src/scenarios/bench/BenchScreen.tsx`, `src/theme.ts` | 화면과 앱 루트 — `ThemeProvider` 결선, scenario 화면 선택, smoke·bench 화면, 앱 theme. | `App.tsx`(단일 루트, autorun이면 bench로 시작), `scenarios/index.ts`(화면 등록), `SmokeScreen`, `BenchScreen`(autorun·only 필터·결과 표시), `theme.ts`(`defineThemes`·augmentation) |

#### Path Aliases

_정의된 path alias 없음._

#### Framework Conventions

##### 결과 파일명 규칙과 regime 태그

- 파일명: `<platform>-<deviceKind>-<regime>[-compiler-off]-<yyyymmdd>.json` (예: `ios-simulator-release-20260914.json`, `android-emulator-release-20260914.json`, `ios-simulator-release-compiler-off-20260914.json`). 날짜는 측정한 날의 로컬 날짜다. 같은 이름이면 scenario 단위로 덮어쓴다.
- regime 태그: `ios-simulator-release`, `ios-simulator-release-compiler-off`, `android-emulator-release`, `ios-simulator-dev`, `ios-device-release`(실기기, 아직 파일 없음), `host`(tsc — `h13-tsc-<yyyymmdd>.json`). 수치는 regime 없이 쓰지 않는다.
- `results/README.md`가 결과 JSON 스키마(schemaVersion 1)·측정 정의·절차의 정본이다. 스키마를 바꾸면 `src/bench/types.ts`와 함께 고친다.
- `results/summary.md`는 `collect.mjs summary`가 다시 만든다. 결과 JSON과 summary는 커밋한다(이후 회귀의 baseline).

##### React Compiler on/off 스위치

- `app.json`의 `expo.experiments.reactCompiler`가 스위치다(현재 on). off로 바꾸면 결과 파일명에 `-compiler-off`가 붙는다(`collect.mjs serve --compiler off`).
- compiler off는 iOS 정확성 게이트(scenario의 `check` 동일)로만 확인하고, 성능 매트릭스는 on(Expo 기본)으로 고정한다.
- 앱 재빌드가 필요하다 — 번들 시점 설정이다.

##### 환경변수로 자동 실행 (EXPO_PUBLIC_BENCH_*)

전부 번들 시점에 인라인되는 `EXPO_PUBLIC_` 변수다.

| 변수 | 읽는 곳 | 효과 |
|---|---|---|
| `EXPO_PUBLIC_BENCH_AUTORUN=1` | `App.tsx`·`BenchScreen.tsx` | 앱이 bench 화면으로 시작해 자동 실행 |
| `EXPO_PUBLIC_BENCH_HOST=<ip>:<port>` | `src/bench/report.ts` | 결과를 `collect.mjs serve`로 HTTP POST |
| `EXPO_PUBLIC_BENCH_ONLY=<id>` | `BenchScreen.tsx` | 특정 scenario만 실행 |
| `EXPO_PUBLIC_BENCH_COMMIT=<sha>` | `src/bench/env.ts` | 결과 `env.commit` |

호스트가 없으면 `STYLO_BENCH` 한 줄 로그(Metro/logcat/os_log)만 남고, `collect.mjs ingest --file`로 로그에서 수집한다.

##### 생성물과 라이브러리 소비

- `scripts/gen-s8.mjs`가 postinstall과 `yarn gen`에서 `src/scenarios/bench/gen/`을 만든다(200 sheets × 3 copy, gitignore). `s8-startup.ts`가 이 모듈을 `require`로 읽는다.
- `scripts/h13-tsc.mjs`는 `.h13/`(gitignore)에 합성 프로젝트를 만들어 tsc 진단을 비교한다. 결과는 `results/h13-tsc-<yyyymmdd>.json`.
- 앱은 `stylo-native`를 `workspace:*`로 의존하고 Metro가 `exports`의 `react-native` 조건으로 `lib/module/`을 고른다 — 라이브러리 소스 변경 후 `build`를 먼저 돌린다.
- expo-router가 없다. `index.ts`가 `registerRootComponent`로 `App.tsx`를 올리고, 화면 전환은 `src/scenarios/index.ts` 배열에서 id로 고른다. 라우트 파일 규약·`src/app/`은 이 앱에 적용되지 않는다.
- 경로 별칭 없음(`tsconfig.json`은 `expo/tsconfig.base`만 확장). 상대경로만 쓴다.
- 경쟁 라이브러리(NativeWind·Unistyles)는 앱 전역 Babel/Metro 변환이 baseline을 오염하므로 이 앱에 넣지 않고 `apps/bench-nativewind`·`apps/bench-unistyles`(planned, phase 2)로 분리한다. 공용 하네스는 `packages/bench-harness`(planned, phase 2)로 옮길 예정이며 그때 `src/bench/`가 그 패키지를 소비한다.

#### File Location Summary

| 작업 | 위치 |
| --- | --- |
| 앱 루트 · scenario 화면 선택 | `App.tsx` |
| 화면 등록(smoke · bench 배열) | `src/scenarios/index.ts` |
| 새 벤치 scenario(S9 dedupe-90 · S10 reanimated · S11 nav-stack 등) | `src/scenarios/bench/` |
| 벤치 scenario 등록 | `src/scenarios/bench/index.ts` |
| scenario 공용 sheet | `src/scenarios/bench/sheets.ts` |
| smoke 화면 | `src/scenarios/smoke/` |
| 하네스 · 통계 · 리포트 · env 변경 | `src/bench/` |
| 결과 스키마 타입 | `src/bench/types.ts` |
| 수집기 변경(noise rule · summary 포함) | `scripts/collect.mjs` |
| S8 생성 모듈 규칙 | `scripts/gen-s8.mjs` |
| H13 tsc 진단 | `scripts/h13-tsc.mjs` |
| 결과 파일 스키마 문서 | `results/README.md` |
| 결과 JSON · 요약 | `results/` |
| 벤치 앱 theme 정의 | `src/theme.ts` |
| React Compiler on/off | `app.json` |

## 관계 흐름도 (Relationship Diagram)

```mermaid
graph TD
    apps_benchmark["apps/benchmark"]
    packages_stylo_native["packages/stylo-native"]
    src_index_ts["src/index.ts"]
    Presentation["Presentation"]
    Domain["Domain"]
    src_core_index_ts["src/core/index.ts"]
    Application["Application"]
    Infrastructure["Infrastructure"]
    App_tsx["App.tsx"]
    src_scenarios_index_ts["src/scenarios/index.ts"]
    src_scenarios_bench["src/scenarios/bench/"]
    src_bench["src/bench/"]
    scripts_collect_mjs["scripts/collect.mjs"]
    results["results/"]
    scripts_gen_s8_mjs["scripts/gen-s8.mjs"]
    apps_benchmark -->|lib/ 소비, exports react-native 조건| packages_stylo_native
    src_index_ts -->|main entry, adapter 포함| Presentation
    src_index_ts -->|main entry, core 재export| Domain
    src_core_index_ts -->|core entry, React 없음| Domain
    src_core_index_ts -->|prewarm 노출| Application
    Presentation -->|src/react → src/core| Domain
    Presentation -->|ThemeProvider가 ThemeStore 구독| Application
    Application -->|theme.ts·dev.ts가 global·sheet 사용| Domain
    Domain -->|StyleSheet는 src/core/rn.ts만| Infrastructure
    Application -->|env.ts로 module.hot 감지| Infrastructure
    App_tsx -->|id로 화면 선택| src_scenarios_index_ts
    src_scenarios_index_ts -->|BenchScreen 등록| src_scenarios_bench
    src_scenarios_bench -->|runScenario·BenchHost 사용| src_bench
    src_bench -->|STYLO_BENCH 한 줄 로그·HTTP POST| scripts_collect_mjs
    scripts_collect_mjs -->|STYLO_BENCH 수집| results
    scripts_gen_s8_mjs -->|S8 생성 모듈, postinstall| src_scenarios_bench
```

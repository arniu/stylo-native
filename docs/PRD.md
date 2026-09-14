# stylo-native PRD

> **생성일**: 2026-09-14 | **플랫폼**: Mobile | **문서 버전**: 0.1 | **작성자**: prd-generator

---

## 1. 프로젝트 개요 (Project Overview)

### 1.1 목적 (Purpose)
`StyleSheet.create`와 같은 mental model(module scope 선언, plain `View`/`Text`)로 theme + 선언형 variants + caching + TypeScript를 얹는 pure-JS React Native 스타일 라이브러리 `stylo-native`를, 검증된 prototype에서 공개 가능한 v1(0.1.0 → 실기기 판정 후 1.0.0)으로 정리·강화한다. Baseline은 `StyleSheet.create`이며, 우선순위는 변경 금지로 고정한다: 1 runtime perf, 2 allocation, 3 RN 호환, 4 예측 가능성, 5 타입, 6 DX, 7 기능 수. 측정되지 않은 수치는 가설(hypothesis)로만 다룬다.

### 1.2 배경 및 동기 (Background & Motivation)
Phase 1~6(설계 → prototype → benchmark)이 끝났다(git 커밋 18dc754의 `docs/design/`). Phase 1~4에서 아키텍처 family A(전역 style-ID registry 없음, definition이 identity이며 자기 캐시를 소유), public API, 내부 자료구조를 확정했고(decision D1~D73), Phase 5 prototype은 tsc strict·Jest(native+web)·packed tarball 두 Jest preset·React Compiler 스냅샷·expo-doctor·iOS/Android/web smoke·release DCE 게이트를 모두 통과했다(D74~D77). Phase 6 benchmark는 iOS 시뮬레이터 release(compiler on/off)와 Android 에뮬레이터 release에서 13개 scenario를 실측했고, 재검토 gate 3개(S3 d vs b `total`, S4 d vs a `total`, S5 d vs b `second`)가 모두 미발동이어서 아키텍처를 유지했다(D78~D83). hypothesis 판정은 H1·H2·H3·H8·H11 pass, H5 부분 pass, H4·H7·H10·H12·H13 fail(각각 D78·문서화·D80·D80·D79로 조치 확정), H6·H9·H14 미측정이다. 실기기(ios-device-release regime) 수치는 아직 없다(iPhone이 Offline). 이제 그 설계를 PRD → ADR → ARCHITECTURE → phases로 옮기고 v1 라이브러리로 정리·강화한다. 이 문서 생성 후 `docs/design`은 삭제되며(원문은 git 이력에 남음) 코드 주석의 문서 참조도 제거된다.

### 1.3 대상 사용자 (Target Users)
| 페르소나 | 설명 | 사용 맥락 |
| --- | --- | --- |
| app-developer | 라이브러리 사용자. Expo 또는 RN CLI 앱을 만드는 개발자로, `StyleSheet.create`에서 옮겨 오거나 theme·variants가 필요한 새 앱을 시작한다. | New Architecture 전용, RN ≥ 0.82, Hermes, React Compiler on(Expo 기본) 또는 off(RN CLI). `npx expo install stylo-native`로 설치하고 module scope에서 sheet를 선언하며, 컴포넌트에서는 `useStyles` 한 줄만 추가한다. |
| maintainer | 라이브러리와 벤치 하네스를 유지하는 사람. 측정·판정·배포를 책임지며 D1~D83을 변경하지 않는다. | yarn 4 workspaces 모노레포(`packages/stylo-native`, `apps/benchmark`, 신규 `apps/example`·경쟁 벤치 앱·`packages/bench-harness`). regime 표기와 noise rule로 회귀를 판정하고, npm publish와 1.0.0 승격은 수동으로 수행한다. |
| end-user | stylo-native를 쓴 앱의 최종 사용자. 라이브러리 API를 직접 만지지 않고 theme 전환과 사용자별 theme의 결과만 경험한다. | 라이트/다크 전환, 시스템 다크 모드 추종, 자신만의 accent theme 적용 시 화면이 일관되게 바뀌고 입력·내비게이션 상태가 유지되기를 기대한다. |

### 1.4 핵심 제약 (Key Constraints)
- 우선순위 7개 고정(변경 금지): 1 runtime perf, 2 allocation, 3 RN 호환, 4 예측 가능성, 5 타입, 6 DX, 7 기능 수. 충돌 시 앞 번호가 이긴다.
- pure JS: native 코드·Rust 없음. `react-native`에서는 공개 `StyleSheet`만 한 모듈(`src/core/rn.ts`)에서 import하며 deep import 금지.
- New Architecture 전용: `peerDependencies: { react: '*', 'react-native': '>=0.82' }`(D83: 0.82부터 legacy architecture 비활성 불가, WeakRef는 New Arch에서만 동작). 상한 없음.
- `npx expo install` 호환: dependencies 없음, postinstall 없음 → npm/yarn/bun/pnpm 모두 설치 가능해야 한다.
- React Compiler on/off 양쪽 정확성: Expo(compiler on)와 RN CLI(off, `inlineRequires`)에서 같은 동작.
- 측정 안 된 수치 금지: 실기기 release 측정 전에는 어떤 성능 수치도 사실로 쓰지 않는다. 문서·PR·코멘트·README 모두 해당. 판정은 regime 태그와 함께 pass/fail/부분/미측정으로만.
- dev/release 분기는 각 모듈의 `__DEV__` 직접 분기(`process.env.NODE_ENV` 폴백 없음, D74). Metro 밖 번들러는 `__DEV__`를 define해야 한다(패키지 README 요구사항).
- 정책값은 정책값으로 표기: sweep 64, defConstructions 500, variant size 256, sheet keys 64, live themes 64. tsc check time 예산은 `StyleSheet.create` 프로젝트 대비 1.5배(D79).
- decision D1~D83은 변경 금지. PRD는 결정을 기능·제약으로 옮길 뿐 재론하지 않는다. 새 결정이 필요하면 가정/미결로 기록한다.
- hot path에 지름길 금지: `useStyles`/`resolveStyles`/variant 호출은 확정된 연산 목록 그대로(Proxy·getter·Map·Symbol 키·computed string(variant 축 제외)·할당 없음).

### 1.5 작업 범위 외 (Out of Scope)
- native 코드·Rust·ShadowTree accelerator(별도 패키지 로드맵, D9·D34).
- Reassure 도입(release는 `ReactFabric-prod`라 `Profiler.onRender`가 없어 자체 하네스 사용, D77).
- dev 빌드 성능 주장(H6는 dev regime 1회 측정으로 '차이의 원인' 확인만).
- 4조합(compiler on/off × dev/release) × 3플랫폼 매트릭스(D77).
- 실기기 Android 측정(D77: Android는 에뮬레이터 참고 측정만).
- 자동 npm publish, 자동 1.0.0 bump(둘 다 사용자 수동).
- compound variants(D69), 런타임 차원(fontScale·breakpoint·insets, D5), `createStylo` factory(D62), ESLint 플러그인(D34), FinalizationRegistry(D40) — deferred_features 참조.

---

## 2. 사용자 역할 및 권한 (User Roles & Permissions)

### 2.1 역할 정의 (Role Definitions)
| 역할 | 설명 | 핵심 권한 |
| --- | --- | --- |
| app-developer | stylo-native를 설치해 앱에서 쓰는 개발자(Expo/RN CLI, New Architecture, RN ≥ 0.82). | static sheet·themed sheet 선언, `useStyles`로 선택, variants 호출, `defineThemes`/`store.set`으로 전역 theme 전환, `createTheme`/`releaseTheme`로 사용자별 theme 관리, dev message로 오용 진단, 패키지 README·예제 앱으로 관용구 학습 |
| maintainer | 라이브러리·벤치 하네스·경쟁 벤치·예제 앱을 유지하고 측정·판정·배포를 수행하는 사람. | 벤치 scenario 실행과 결과 JSON 수집, noise rule·gate로 회귀 판정, 실기기 측정과 dedupe/positional 판정, tarball·패키지 매니저 설치 검증, LICENSE·repository 필드·dry-run 준비, 수동 npm publish와 1.0.0 승격 |
| end-user | stylo-native를 쓴 앱의 최종 사용자. | theme 전환(수동·시스템 다크 모드 추종)과 사용자별 theme 적용 결과를 경험. 라이브러리 API 직접 사용 없음 |

### 2.2 권한 매트릭스 (Permission Matrix)
| 역할 | 라이브러리 API | 벤치 측정 | 배포 |
| --- | --- | --- | --- |
| app-developer | 공개 표면 전체 사용(`stylo-native`, `stylo-native/core`). `@internal` 필드·`__resetForTests`·`__setDedupe`는 테스트/내부 전용 | 결과 JSON·regime 판정 열람만 | 없음(npm에서 설치만) |
| maintainer | 소스 변경(D1~D83 범위 내), dev message 카탈로그 관리(W 번호 유지), 타입 단순화(H13) | scenario 추가·실행, regime별 결과 JSON 기록, noise rule·gate 판정, 실기기 측정, dedupe 삭제·positional 재확인 판정 기록 | LICENSE·repository 필드·dry-run·PM 설치 검증 준비. publish와 1.0.0 승격은 사용자 수동 실행(자동화 없음) |
| end-user | 없음(앱을 통해 간접 경험) | 없음 | 없음 |

---

## 3. 사용자 시나리오 (Use Cases)

### 3.1 유즈케이스 목록 (Use Case Inventory)
| ID | 유즈케이스(목표) | Primary Actor | Level | Format |
| --- | --- | --- | --- | --- |
| UC-1 | static sheet를 선언하고 `StyleSheet.create`와 똑같이 사용한다 | app-developer | user-goal | casual |
| UC-2 | themed sheet를 선언하고 `useStyles`로 현재 theme의 sheet를 선택한다 | app-developer | user-goal | fully-dressed |
| UC-3 | 선언형 variants를 호출해 캐시된 entry를 얻는다 | app-developer | user-goal | fully-dressed |
| UC-4 | 앱의 theme를 전역으로 전환한다(수동 전환과 시스템 다크 모드 추종) | end-user | user-goal | fully-dressed |
| UC-5 | 사용자별 동적 theme를 만들고, 적용하고, 해제한다 | app-developer | user-goal | fully-dressed |
| UC-6 | `StyleSheet.create` 코드베이스를 stylo-native로 마이그레이션한다 | app-developer | user-goal | casual |
| UC-7 | dev message로 라이브러리 오용을 진단한다 | app-developer | user-goal | casual |
| UC-8 | 벤치 scenario를 측정하고 regime·noise rule·gate로 회귀를 판정한다 | maintainer | user-goal | fully-dressed |
| UC-9 | 어떤 패키지 매니저로든 stylo-native를 설치한다 | app-developer | user-goal | casual |
| UC-10 | 실기기 release 측정으로 dedupe 삭제·positional overload·1.0.0 준비 상태를 판정한다 | maintainer | user-goal | fully-dressed |
| UC-11 | 예제 앱에서 화면당 관용구 하나씩을 보고 배운다 | app-developer | user-goal | casual |

### 3.2 유즈케이스 상세 (Use Case Details)

### UC-1: static sheet를 선언하고 `StyleSheet.create`와 똑같이 사용한다 (user-goal / app-developer)
개발자가 module scope에서 `createStyleSheet(obj)`를 호출해 static sheet를 얻는다. 반환값은 `StyleSheet.create`를 통과한 그 객체 자체(identity)이며 hook 없이 `styles.row`처럼 바로 읽는다. sheet 안에 `variants(...)` 키가 있으면 plain 키 부분집합만 `StyleSheet.create`에 넘기고 variants 키는 in-place로 closure로 교체된다. 오타 키는 `S & SheetInput` 제약으로 RN과 같은 수준의 컴파일 에러가 된다. 값이 함수인 키(escape hatch)는 그대로 통과하며 캐시 없이 매 렌더 실행된다.

_승격 트리거: static sheet가 theme·runtime 차원과 결합되거나 `StyleSheet.create` 외의 등록 경로가 생기면 fully-dressed_


### UC-2: themed sheet를 선언하고 `useStyles`로 현재 theme의 sheet를 선택한다 (user-goal / app-developer)
- **Scope**: stylo-native 라이브러리(core build/slot 캐시 + React adapter)
- **Level**: user-goal
- **Primary Actor**: app-developer
- **Stakeholders & Interests**:
| 이해관계자 | 관심사 |
| --- | --- |
| app-developer | 컴포넌트에 `const s = useStyles(styles)` 한 줄만 더해 theme별 sheet를 얻고, hot path 비용이 baseline b와 noise rule 이내이길 원한다 |
| end-user | theme가 바뀌면 화면이 일관되게 갱신되고 입력·내비게이션 상태가 유지된다 |
| maintainer | release hot path에 라이브러리 할당이 없고 Proxy·Map·Symbol 키·computed string(축 제외)이 없다는 불변식이 유지된다 |
- **Preconditions**:
  - `defineThemes(themes, initial)`가 앱에서 정확히 1회 module scope에서 실행됐다
  - `declare module 'stylo-native' { interface StyloTheme extends AppTheme {} }` augmentation이 선언돼 있다
  - 루트에 `<ThemeProvider store={store}>`가 있거나(bridge), 없으면 fallback으로 `store.initial`을 쓴다
- **Minimal Guarantee**: 선택에 실패해도 잘못된 theme의 sheet를 캐시에 기록하지 않는다(detached build). dev에서는 원인을 지목하는 dev message가 1회 나온다
- **Success Guarantee**: 호출자는 (themed sheet, ThemeHandle)당 identity가 고정된 sheet 객체를 받는다. 같은 렌더 패스의 두 번째 소비자는 slot hit이고, theme를 되돌리면 같은 객체가 돌아온다
- **Trigger**: 컴포넌트가 렌더 중 `useStyles(styles)`를 호출한다
- **Main Success Scenario**:
  1. 개발자가 module scope에서 `createStyleSheet((t) => ({ card: { backgroundColor: t.colors.bg }, ... }))`로 themed sheet를 선언한다(factory는 이 시점에 호출되지 않으므로 theme 모듈과의 import 순서는 무관)
  2. 컴포넌트 최상위에서 `const s = useStyles(styles)`를 호출한다
  3. 라이브러리는 `styles instanceof ThemedSheet`로 themed임을 확인한 뒤 `useContext(ThemeContext)`로 현재 ThemeHandle을 읽는다(Provider가 없으면 `store.initial`)
  4. `def.slots[h.i]`를 읽어 slot이 있고 `slot.handle === h`이면 `slot.sheet`를 반환한다(release hot path: 라이브러리 할당 0)
  5. slot이 없으면 cold path에서 `factory(h.theme)`를 1회 실행해 meta를 파생·검증하고 plain 키를 canonical과 dedupe한 뒤 `StyleSheet.create` 1회로 sheet를 조립해 slot에 동기 기록한다(initial theme면 canonical로 지정; canonical이 없으면 initial slot을 먼저 build)
  6. 컴포넌트는 `s.card`를 `style` prop에 넘긴다. Fabric은 identity 비교 1회로 bailout한다
- **Extensions**:
- **3a** — `defineThemes` 전에 themed sheet를 해석한다
  - dev에서는 W25로 throw한다
  - release에서는 검사하지 않는다(문서화된 프로그래머 오류)
- **3b** — Provider가 없다(Jest, Storybook, 루트 미설정)
  - fallback으로 `store.initial`을 쓴다(렌더 중 `store.get()`은 절대 읽지 않음)
  - 경고 없이 initial theme로 렌더한다
- **4a** — 선택된 handle이 이미 `releaseTheme`로 해제됐다(중첩 Provider의 stale handle, state에 남은 handle)
  - `slot.handle === h` 검사가 실패하고 `h.released`가 true이므로 detached build로 간다(캐시 미기록, 매 렌더 재빌드)
  - dev에서 W3를 1회 출력한다
- **5a** — factory가 예외를 던지거나(W10) 같은 객체를 두 번 반환하거나(W11) theme 간 key·kind·variant shape가 다르다(W12)
  - dev에서 해당 W 메시지로 throw해 첫 선택 렌더를 실패시킨다(조용히 잘못된 스타일을 그리지 않는다)
- **2a** — themed definition의 style 키를 `useStyles` 없이 직접 읽는다(`styles.card`)
  - 타입: `ThemedSheet<R>`에는 키가 없어 컴파일 에러
  - dev 런타임: dev Proxy가 W1을 1회 출력하고 `undefined`를 반환한다(throw 없음)
- **2b** — `{...styles}`처럼 spread된 definition을 넘긴다
  - brand가 사라져 static passthrough로 떨어지고 dev에서 W2를 1회 출력한다
- **Sub-variations**: class component는 `static contextType = ThemeContext` + `resolveStyles(styles, this.context ?? store.initial)`(`stylo-native/core`)로 같은 slot을 읽는다, 선택된 sheet를 prop으로 내려보내는 경로(`StylesOf<typeof styles>`)도 동등하게 유효하다, static sheet를 `useStyles`에 넘기면 `useContext` 앞에서 분기해 그대로 반환한다(Context 소비자가 되지 않음)


### UC-3: 선언형 variants를 호출해 캐시된 entry를 얻는다 (user-goal / app-developer)
- **Scope**: stylo-native 라이브러리(variants 선언 타입 + variant table + closure)
- **Level**: user-goal
- **Primary Actor**: app-developer
- **Stakeholders & Interests**:
| 이해관계자 | 관심사 |
| --- | --- |
| app-developer | 축 값이 컴파일 타임에 검증되고 호출 결과가 단일 캐시 객체라 `[s.base, cond && s.x]` 배열보다 예측 가능하길 원한다 |
| maintainer | variant 호출 비용이 손으로 쓴 배열(baseline a)과 noise rule 이내(gate S4)로 유지된다 |
- **Preconditions**:
  - sheet 키에 `variants({ base?, axes, defaults? })`가 선언돼 있다(static 또는 themed)
  - themed면 UC-2의 선택이 끝나 `s`를 갖고 있다
- **Minimal Guarantee**: 미선언 값이 와도 throw하지 않고 default ordinal의 entry를 반환한다
- **Success Guarantee**: (themed sheet, ThemeHandle, mixed-radix index)당 identity가 고정된 frozen(dev) entry를 반환한다. 렌더된 조합만 lazy 생성된다
- **Trigger**: 컴포넌트가 `s.button({ tone, disabled })` 또는 `s.button()`을 호출한다
- **Main Success Scenario**:
  1. 개발자가 `axes: { tone: { primary: {...}, ghost: {...} }, disabled: { true: {...} } }`처럼 축을 선언한다. 키 ⊆ {'true','false'}인 축은 boolean axis로 분류되고 `false` 브랜치는 `{}`로 합성되며 기본값 false다
  2. 타입 `Args<A>`가 축 이름과 값을 유니언으로 강제한다(모르는 키·값은 컴파일 에러)
  3. 호출 시 인자가 없으면 `entries[defaultIndex]`를 바로 반환한다
  4. 인자가 있으면 축 선언 순서대로 `args[axis]`를 읽어 ordinal을 구하고 `idx = Σ ordinal_j × stride_j`(mixed-radix index)를 계산한다
  5. `entries[idx]`가 있으면 반환하고, 없으면 base → 축 선언 순서(뒤가 덮음)로 합성한 뒤 canonical 같은 index와 `shallowEq2`로 공유 가능하면 공유하고 아니면 `StyleSheet.create({ e }).e`로 등록해 entry에 기록한다
- **Extensions**:
- **4a** — 선언되지 않은 축 값이 런타임에 들어온다(JS·untyped 데이터)
  - default ordinal을 사용한다
  - dev에서 W15를 (def, key, axis, value)당 1회 출력한다
- **4b** — `Pressable` style callback 자리에 `pressed` 축이 없는 variant를 넘긴다
  - 타입: `Args<A>`가 weak type이라 TS2322
  - JS: dev에서 W16을 1회 출력하고 pressed 상태는 무시된다
- **1a** — 축 조합 수(`size`)가 정책값 256을 넘는다
  - dev에서 W14를 1회 출력한다(축을 나누거나 escape hatch를 쓰라고 안내)
  - 동작은 계속된다
- **Sub-variations**: `defaults`로 enum 축 기본값을 바꿀 수 있다(생략 시 첫 선언값), `pressed` 축을 선언하면 `<Pressable style={s.press}>`가 `{pressed}`로 호출해 캐시된 entry를 받는다(opt-in), compound variants는 v1에 없다. 결합 축, 배열 `[s.button({tone}), disabled && s.x]`, escape hatch 중 하나로 대체한다


### UC-4: 앱의 theme를 전역으로 전환한다(수동 전환과 시스템 다크 모드 추종) (user-goal / end-user)
- **Scope**: 앱 + stylo-native(ThemeStore, root ThemeProvider bridge, Context)
- **Level**: user-goal
- **Primary Actor**: end-user
- **Stakeholders & Interests**:
| 이해관계자 | 관심사 |
| --- | --- |
| end-user | 전환 즉시 모든 themed 화면이 바뀌고 입력·내비게이션 상태가 유지된다 |
| app-developer | `store.set(nameOrHandle)` 한 줄로 전환하고 `Appearance` 리스너를 module scope에서 등록해도 안전하길 원한다 |
| maintainer | 두 번째 전환 비용이 baseline b와 noise rule 이내(gate S5 `second`)이고 첫 전환만 lazy build만큼 추가된다 |
- **Preconditions**:
  - `defineThemes({ light, dark }, 'light')`가 실행돼 `handles`와 `store`가 있다
  - 루트에 `<ThemeProvider store={store}>`가 정확히 1개 mount돼 있다(유일한 구독자)
- **Minimal Guarantee**: 잘못된 이름·해제된 handle로 전환을 요청하면 무시되고 현재 theme가 유지된다
- **Success Guarantee**: root Provider의 state(handle)가 교체돼 Context 소비자만 재렌더된다. 각 소비자는 새 handle의 slot(없으면 lazy build)을 받는다. 이전 slot은 살아 있어 되돌리면 같은 객체가 돌아온다
- **Trigger**: 사용자가 앱에서 theme 전환을 요청하거나 시스템 다크 모드 설정이 바뀐다
- **Main Success Scenario**:
  1. 앱 코드가 `store.set('dark')` 또는 `store.set(handle)`을 렌더 밖(handler·effect·module scope)에서 호출한다
  2. store가 이름을 handle로 해석하고 released 여부와 동일 handle 여부를 확인한 뒤 `_current`를 갱신하고 리스너에 handle을 전달한다
  3. root `ThemeProvider`(useState + useLayoutEffect 구독)가 `setState(handle)`로 Context 값을 교체한다
  4. `useStyles` 소비자만 재렌더돼 `slots[next.i]`를 읽는다(없으면 cold path build)
  5. 화면이 새 theme로 그려지고 React 상태는 유지된다
- **Extensions**:
- **1a** — `Appearance.addChangeListener`가 module scope에서 첫 Provider mount 전에 `store.set`을 호출한다
  - bridge가 `useState(store.get())`로 시작하고 구독 직후 재확인하므로 첫 프레임 flash 없이 현재 값이 반영된다
- **2a** — 존재하지 않는 이름을 넘긴다
  - 무시하고 dev에서 W7을 출력한다(알려진 이름 목록 포함)
- **2b** — 해제된 handle을 넘긴다
  - 무시하고 dev에서 W6을 출력한다
- **2c** — `ThemeHandle` 인스턴스가 아닌 plain theme 객체를 넘긴다(JS)
  - dev에서 W23으로 throw한다
- **3a** — 루트 Provider가 `store`를 받지 않아 구독자가 없다
  - dev에서(Provider mount 또는 themed 렌더 1회 이후) W19를 출력한다
  - 아무것도 재렌더되지 않는다
- **3b** — `<ThemeProvider store={store} theme={handle}>`처럼 둘 다 지정한다
  - 타입: 판별 유니언으로 컴파일 에러
  - JS: `theme`를 우선하고 dev에서 W26을 1회 출력한다(이번 v1 hardening에서 추가)
- **3c** — 루트 Provider에 `store`도 `theme`도 없고 상위 Provider도 없다
  - initial theme로 렌더하고 dev에서 W22를 출력한다
  - `store.set`을 따라가지 않는다
- **4a** — theme 모듈이 HMR로 재실행돼 `defineThemes`가 다시 호출된다(HMR 재정의)
  - 이름별 새 handle을 발급하고 같은 이름의 옛 handle을 release한다(rebind 없음)
  - `module.hot`이 있으면 `_current`를 이름으로 승계하고, 없으면(Jest) initial로 리셋한다(W8)
  - 리스너 통지로 Provider가 새 handle을 받아 소비자가 재빌드한다
- **Sub-variations**: 중첩 `<ThemeProvider theme={handles.dark}>`(scoped)는 구독 없이 handle을 고정하며 `store.set`의 영향을 받지 않는다, 중첩 no-prop Provider는 상위 handle을 상속한다(구독 없음), `startTransition` 안의 `store.set`은 transition lane을 유지한다(V18 미확인), Portal 안의 소비자는 scoped theme를 잃는다(문서화)


### UC-5: 사용자별 동적 theme를 만들고, 적용하고, 해제한다 (user-goal / app-developer)
- **Scope**: stylo-native(`createTheme`/`releaseTheme`, theme index free list, WeakRef definitions sweep)
- **Level**: user-goal
- **Primary Actor**: app-developer
- **Stakeholders & Interests**:
| 이해관계자 | 관심사 |
| --- | --- |
| end-user | 자기가 고른 accent가 즉시 전체 앱에 적용되고 앱이 느려지거나 메모리가 계속 늘지 않는다 |
| app-developer | handler에서 `createTheme` → `store.set` → 이전 handle `releaseTheme` 세 줄로 끝나고 실패 조건이 dev에서 즉시 드러난다 |
| maintainer | `slots.length`가 동시 live theme 최대값으로 유계이고 해제된 index가 안전하게 재사용된다(`slot.handle === h` 정합성) |
- **Preconditions**:
  - `defineThemes`가 실행돼 `G.store`가 있다
  - 새 theme 객체는 initial theme와 key-set이 같다(타입: augmented `StyloTheme` 전체, 런타임 dev: W9)
- **Minimal Guarantee**: initial 또는 current handle은 해제되지 않는다(`false` 반환 + dev message). 해제된 handle을 계속 선택해도 캐시가 오염되지 않는다
- **Success Guarantee**: 새 ThemeHandle이 발급돼 전환되고, 이전 동적 handle의 slot이 모든 live definition에서 비워지며 index가 LIFO free list로 반납된다
- **Trigger**: 사용자가 accent 등 theme 값을 확정한다(commit 시점; 조작 중 매 프레임 생성 아님)
- **Main Success Scenario**:
  1. handler에서 `const next = createTheme({ ...handles.light.theme, colors: { ...handles.light.theme.colors, accent } }, name?)`를 호출한다
  2. 라이브러리가 `allocIndex()`(free list pop 또는 단조 카운터)로 index를 배정하고 `{ i, name|null, theme, released:false }` handle을 만든다(theme 객체는 복사·freeze 없음)
  3. `store.set(next)`로 전환한다(UC-4)
  4. 이전 동적 handle이 있으면 current가 아니게 된 뒤 `releaseTheme(prev)`를 호출한다
  5. 라이브러리가 `G.definitions`(WeakRef)를 순회하며 dead ref를 sweep하고 live definition의 해당 slot을 비운 뒤 `released = true`, 이름 제거, index를 free list에 push하고 `true`를 반환한다
  6. handle을 React state에 보관한다
- **Extensions**:
- **1a** — `defineThemes` 전에 `createTheme`를 호출한다
  - dev에서 W21로 throw한다
- **1b** — 이미 있는 이름으로 `createTheme(obj, name)`을 호출한다
  - dev에서 W24로 throw한다
- **1c** — 동적 theme 객체가 initial과 key-set이 다르다
  - dev에서 W9를 출력한다(missing/extra 경로 포함). factory는 `undefined`를 읽게 된다
- **1d** — 미해제 동적 handle 수가 정책값 64를 넘는다
  - dev에서 W20을 1회 출력한다(렌더 중 생성 의심)
- **4a** — `releaseTheme(store.initial)` 또는 `releaseTheme(현재 handle)`을 호출한다
  - `false`를 반환하고 dev에서 W4 또는 W5를 출력한다
  - 자동 전환은 하지 않는다. 먼저 `store.set(other)` 후 해제한다
- **4b** — 해제된 handle이 아직 어딘가에서 선택된다
  - UC-2 4a(detached build + W3)
- **Sub-variations**: 같은 theme 객체로 `createTheme`를 두 번 부르면 handle 2개가 생긴다(캐시 키는 객체가 아니라 handle), StrictMode에서 `useMemo` 안 `createTheme`는 미렌더 handle 1개(index 1개)를 남긴다 — handler/effect에서 생성하도록 문서화, release는 즉시 회수가 아니라 '새 선택 차단 + 참조 절단'이다. sheet·closure는 소비자 재렌더 후 GC된다


### UC-6: `StyleSheet.create` 코드베이스를 stylo-native로 마이그레이션한다 (user-goal / app-developer)
1단계(static): `import { StyleSheet } from 'react-native'`의 `StyleSheet.create`를 `createStyleSheet`로 바꾼다. 컴포넌트 코드 변경이 없고 완전히 기계적이다(`flatten`·`hairlineWidth`·`absoluteFill`은 그대로 `react-native`에서 쓴다). 2단계(themed): theme 상수를 읽는 sheet를 `(t) => ({ ... })`로 감싸고 상수를 `t.…`로 바꾼 뒤, 그 sheet를 읽는 각 함수 컴포넌트 최상위에 `const s = useStyles(styles)`를 넣고 `styles.x`를 `s.x`로 바꾼다. 옮기지 않은 읽기는 `ThemedSheet`가 불투명 타입이라 전부 컴파일 에러로 드러나므로 컴파일러가 체크리스트다. class component는 `ThemeContext` + `resolveStyles`, `renderItem`·`screenOptions` 같은 비-컴포넌트 콜백은 컴포넌트로 추출하거나 부모가 `s`를 prop으로 전달한다(`StylesOf`).

_승격 트리거: codemod(1단계 기계적, 2단계 반자동)가 v1 산출물에 포함되면 fully-dressed_


### UC-7: dev message로 라이브러리 오용을 진단한다 (user-goal / app-developer)
개발자가 dev 빌드에서 라이브러리를 잘못 쓰면 `[stylo]` 접두의 dev message(W1~W26)가 "무엇이 일어났다 → 무엇을 하라" 두 문장으로 원인과 조치를 알려준다. 경고·에러는 (def, key) 등 키당 1회만 나오고 절대 throw하지 않으며, throw는 build/init 시점 프로그래머 오류 7종(W10·W11·W12·W21·W23·W24·W25)에만 쓴다. 이번 v1에서 W26(`ThemeProvider`에 `store`와 `theme` 동시 지정)이 추가되고 prototype 검증용 `__devInfo`는 공개 표면에서 제거된다. release 번들에는 dev 모듈 자체가 포함되지 않아(`__DEV__` 직접 분기 + 지연 `require`) `[stylo]` 문자열이 0건이다. W 번호는 코드 카탈로그이므로 코드에 남는다.

_승격 트리거: 메시지가 사용자 설정(억제·로그 라우팅)을 갖거나 release 진단 경로가 생기면 fully-dressed_


### UC-8: 벤치 scenario를 측정하고 regime·noise rule·gate로 회귀를 판정한다 (user-goal / maintainer)
- **Scope**: `apps/benchmark`(하네스·scenario·`collect.mjs`) + `apps/benchmark/results/`(baseline JSON)
- **Level**: user-goal
- **Primary Actor**: maintainer
- **Stakeholders & Interests**:
| 이해관계자 | 관심사 |
| --- | --- |
| maintainer | 라이브러리 변경 후 같은 regime·같은 기기로 재측정해 gate가 발동했는지 기계적으로 안다 |
| app-developer | 공개되는 판정이 regime 태그와 noise rule을 갖춘 것만이라 신뢰할 수 있다 |
- **Preconditions**:
  - release 빌드(`expo run:ios --configuration Release` 또는 Gradle `assembleRelease`)와 수집기(`collect.mjs serve`)가 준비돼 있다
  - baseline 결과 JSON이 `apps/benchmark/results/`에 regime 표기와 함께 있다
  - 측정 중 다른 빌드·에뮬레이터를 동시에 돌리지 않는다
- **Minimal Guarantee**: 측정이 중단돼도 기존 baseline JSON은 훼손되지 않는다(같은 파일명은 scenario 단위로만 덮어씀)
- **Success Guarantee**: 새 결과 JSON(`<platform>-<deviceKind>-<regime>[-compiler-off]-<yyyymmdd>.json`)과 갱신된 `summary.md`가 생기고, gate 3개(S3 d vs b `total`, S4 d vs a `total`, S5 d vs b `second`)와 H 태그별 '노이즈 이내/밖' 판정이 기록된다
- **Trigger**: 라이브러리 소스가 바뀌었거나 새 regime(dev, device)·새 scenario(S9/S10/S11)를 측정해야 한다
- **Main Success Scenario**:
  1. maintainer가 라이브러리를 build하고(앱은 `lib/`를 읽음) `app.json`의 `experiments.reactCompiler`로 compiler on/off를 정한다
  2. `collect.mjs serve --platform … --device-kind … --regime … [--compiler off]`를 띄우고 `EXPO_PUBLIC_BENCH_AUTORUN=1`·`EXPO_PUBLIC_BENCH_HOST`·`EXPO_PUBLIC_BENCH_COMMIT`으로 release 앱을 실행한다(부분 실행은 `EXPO_PUBLIC_BENCH_ONLY=S3,S4,S5`)
  3. 앱이 scenario마다 warm-up 2 + 측정 10 라운드(S8 0+3, S7 0+1)를 impl 순서 회전(A/B/A/B)으로 돌리고 `STYLO_BENCH` 한 줄로 결과를 POST한다(`check`로 compiler on/off 정확성 확인)
  4. 수집기가 결과 JSON(schemaVersion 1)에 기록하고 `compare()`로 Δ = median(target) − median(baseline), 부호 일관성, p95−median 폭을 계산한다
  5. noise rule(부호 일관성 ≥ 9/10 AND |Δ| > max(p95−median))을 만족할 때만 '노이즈 밖'으로 표기하고 gate 태그(`gate1/H1`, `gate2/H3`, `gate3/H2 second switch`)가 SLOWER(outside noise)면 회귀로 판정한다
  6. 판정을 regime 태그와 함께 기록한다. 수치는 결과 JSON·summary에만 두고 README·PR 본문에는 쓰지 않는다
- **Extensions**:
- **2a** — dev regime(H6)을 측정한다
  - `npx expo start`로 실행하고 Metro 로그를 `collect.mjs ingest --regime dev`로 수집한다
  - 판정은 'dev/release 차이가 dev Proxy 읽기와 freeze로 설명되는가'뿐이며 dev 성능 주장은 하지 않는다
- **3a** — S10(Reanimated, H9)을 측정한다
  - `apps/benchmark`에 `react-native-reanimated`·`react-native-worklets`를 설치하고 100 animated card + 전환 scenario를 추가한다
  - Babel plugin이 baseline a/b를 오염하지 않는지 gate 3개를 재측정해 확인한다(오염되면 별도 앱으로 분리)
- **3b** — S11(nav stack, H14)을 측정한다
  - `@react-navigation/native` + native-stack + `react-native-screens`로 5-deep 스택을 만들고 `enableFreeze(true)` 유무로 전환 비용을 비교한다
  - unfocused·unfrozen 화면 재렌더 여부를 판정에 기록한다(V21 포함)
- **5a** — gate가 발동한다(SLOWER outside noise)
  - 회귀로 기록하고 원인이 된 변경을 되돌리거나 hot path 불변식 위반을 찾는다
  - 아키텍처 재검토는 D81 규칙(3 gate 판정)으로만 판단한다
- **5b** — S3 `total` 폭이 커서(GC 간섭) 판정이 흔들린다
  - 같은 regime·같은 기기로 재실행하고 `perTick`도 함께 본다
  - regime 간 절대값 비교는 하지 않는다
- **Sub-variations**: H13은 호스트 regime: `node scripts/h13-tsc.mjs 5 > results/h13-tsc-<date>.json`(check time·instantiations, `StyleSheet.create` 프로젝트 대비 1.5배 예산), S9(dedupe-90)는 static 키 90% sheet로 dedupe on/off(`__setDedupe`)를 비교한다(실기기 우선), 경쟁 벤치(NativeWind/Unistyles)는 별도 앱에서 같은 하네스(`packages/bench-harness`)로 S2/S3/S4/S5만 돌리고 앱 내 baseline a 대비 상대 비교만 기록한다


### UC-9: 어떤 패키지 매니저로든 stylo-native를 설치한다 (user-goal / app-developer)
개발자가 `npx expo install stylo-native`(또는 `npm i`, `yarn add`, `bun add`, `pnpm add`)로 설치한다. 패키지는 pure JS이고 dependencies·postinstall이 없으며 peer는 `react: *`, `react-native: >=0.82`라 New Architecture 프로젝트면 추가 조치 없이 설치된다. tarball에는 `lib/**`, `src/**`, `package.json`, `README.md`, `LICENSE`만 들어가고 `exports`는 `types → require(CJS) → react-native(ESM) → default(ESM)` 순서라 Metro는 ESM을, Jest 두 preset은 CJS를 고른다. Metro 밖 번들러(webpack/Vite/Next.js)에서 react-native-web으로 쓸 때는 `__DEV__`를 define해야 한다. 같은 프로세스에 두 copy가 로드되면(pnpm 중복 설치, 모노레포 hoisting) 같은 전역 슬롯 `globalThis[Symbol.for('stylo-native/1')]`을 공유해 동작하고, 버전이 다르면 dev에서 W18을 1회 출력한다.

_승격 트리거: optional peer(react-native-web)·Expo Go 제약·major 2 슬롯 공존 규칙이 생기면 fully-dressed_


### UC-10: 실기기 release 측정으로 dedupe 삭제·positional overload·1.0.0 준비 상태를 판정한다 (user-goal / maintainer)
- **Scope**: `apps/benchmark` + iPhone 실기기(ios-device-release regime) + decision 기록
- **Level**: user-goal
- **Primary Actor**: maintainer
- **Stakeholders & Interests**:
| 이해관계자 | 관심사 |
| --- | --- |
| maintainer | D78(dedupe)·D82(positional)의 조건부 결정을 실기기 근거로 닫고 1.0.0 승격 여부를 기록한다 |
| app-developer | 1.0.0이 실기기 판정을 거친 뒤에만 나온다 |
- **Preconditions**:
  - iPhone이 USB로 연결·신뢰돼 `xcrun devicectl list devices`에 나타난다(현재 Offline — 차단 상태)
  - S9 static-90% dedupe scenario가 하네스에 등록돼 있다
  - `0-v1-hardening`~`3-example` phase가 끝났다(실기기는 맨 뒤)
- **Minimal Guarantee**: 기기가 연결되지 않으면 판정을 내리지 않고 '미측정, blocked'로 기록한다. 시뮬레이터 결과로 실기기 판정을 대체하지 않는다
- **Success Guarantee**: `results/ios-device-release-<date>.json`이 생기고 (1) S3 compiler on·S4 compiler off·S9 우선 재확인 결과, (2) dedupe 삭제 여부(효과 없으면 `__setDedupe`와 `src/core/dedupe.ts` canonical 비교 코드 삭제), (3) positional overload 필요 여부(불필요 유지 또는 `VariantFnOf` 확장 계획), (4) 1.0.0 준비 상태가 결정으로 기록된다
- **Trigger**: phase `4-device`가 시작되고 실기기가 연결된다
- **Main Success Scenario**:
  1. `collect.mjs serve --platform ios --device-kind device --regime release --exit-on-done`을 띄운다
  2. `EXPO_PUBLIC_BENCH_AUTORUN=1 … npx expo run:ios --device --configuration Release`로 앱을 실기기에 설치·실행한다(서명/신뢰 프롬프트는 기기에서 수락)
  3. S3(compiler on), S4(compiler off 빌드), S9(dedupe on/off), 나머지 scenario를 순서대로 측정한다
  4. noise rule로 gate 3개와 S9 dedupe on vs off를 판정한다
  5. S9에서 dedupe 효과가 노이즈 밖으로 확인되면 유지, 아니면 코드 삭제를 결정으로 기록한다(D78)
  6. S4 compiler off에서 d vs a가 노이즈 이내면 positional overload 불필요를 확정하고, 노이즈 밖이면 `VariantFnOf` 확장을 후속 minor로 기록한다(D82)
  7. 4-device 결과와 판정을 기록하고 1.0.0 승격 준비 상태를 사용자에게 보고한다(승격·publish는 사용자 수동)
- **Extensions**:
- **2a** — 기기가 여전히 Offline이거나 `devicectl`이 unavailable이다
  - phase를 blocked로 두고 0.1.0을 유지한다
  - 1.0.0 승격은 하지 않는다
- **4a** — 실기기에서 gate가 발동한다
  - 시뮬레이터 결과(D81)와의 불일치를 기록하고 아키텍처 재검토 여부를 사용자 결정으로 올린다(새 결정 금지)
- **5a** — dedupe 삭제가 결정된다
  - `__setDedupe`·`src/core/dedupe.ts`의 canonical 비교와 관련 테스트를 제거하고 gate 3개를 재측정해 회귀가 없음을 확인한다
- **Sub-variations**: 실기기 Android는 v1 범위 밖(D77), Reanimated/nav-stack scenario는 실기기에서도 같은 하네스로 실행 가능하나 우선순위는 S3·S4·S9 다음


### UC-11: 예제 앱에서 화면당 관용구 하나씩을 보고 배운다 (user-goal / app-developer)
개발자가 `apps/example`(Expo Router)을 실행해 화면마다 관용구 하나(`static`, `themed`, `variants`, `theme-switch`, `user-theme`, `dynamic-color`, `class-component`, `migration`, `modal-check`)를 본다. 각 화면은 라이브러리 동작을 자체 검증해 PASS/FAIL 텍스트로 노출하므로 시뮬레이터·에뮬레이터에서 한 번 훑는 것으로 관용구 전체가 동작함을 확인한다. `modal-check` 화면은 오버레이 화면(`Modal`)과 `enableFreeze` 아래에서도 `useStyles` 소비자가 theme 전환을 놓치지 않는지(V21) 확인한다. 패키지 README(영/한)는 같은 관용구를 코드 라인·문서명·수치 없이 설명한다.

_승격 트리거: 예제 앱이 배포 대상(Expo Go 링크, EAS)이 되거나 화면 간 상태 공유·인증이 생기면 fully-dressed_


---

## 4. 기능 명세 (Feature Specifications)

### 4.1 기능 목록 (Feature Overview)
| ID | 기능명 | 설명 | 우선순위 | Surface | 상태 |
| --- | --- | --- | --- | --- | --- |
| F001 | static-sheet | `createStyleSheet(obj)`: `StyleSheet.create`를 통과한 객체 그 자체를 반환하는 static sheet(identity 함수이므로 `StyleSheet.create`와의 parity는 측정이 아니라 구성상 성립, D15). variants 키가 있으면 plain 키 부분집합만 `StyleSheet.create`에 넘기고 variants 키는 in-place로 closure로 교체한다. 함수 값(escape hatch)은 그대로 통과하며 라이브러리 캐시가 없다. | Core | library (`stylo-native`, `stylo-native/core`) | Approved |
| F002 | themed-sheet-selector | `createStyleSheet(factory)`가 만드는 themed sheet(brand 클래스 `ThemedSheet` 인스턴스: `factory`, `slots[]`, `canonical`, `meta`)와 선택기 hook `useStyles(def)`(+ `/core`의 `resolveStyles(def, h)`). 캐시 경로는 `def.slots[h.i] → ThemeSlot{ handle, sheet, tables }`. 첫 선택 시 lazy·멱등·동기 build(cold path), 이후는 release hot path(InstanceOf 1 + `useContext` 1 + IC'd GetById 4 + uint32 GetByVal 1 + `===` 3, 라이브러리 할당 0). dedupe는 canonical(= `store.initial` slot) 기준 `shallowEq2`(깊이 ≤ 2, 함수 제외)로 plain 키·entry를 공유하며 기본 on(D27, 실기기 90% 재판정 대상 D78). | Core | library (`stylo-native`, `stylo-native/core`) | Approved |
| F003 | declared-variants | `variants({ base?, axes, defaults? })` 선언과 variant 호출. VariantShape(axes 선언 순서, isBool, values, ord, stride, defaultOrd, defaultIndex, size)를 theme 독립으로 파생하고 VariantTable(shape, base, axisStyles, entries)을 (def, handle, 키)당 둔다. mixed-radix index `idx = Σ ordinal_j × stride_j`, entry는 index별 lazy fill(`StyleSheet.create({ e }).e`, canonical 공유 시 재등록 없음). boolean axis(키 ⊆ {'true','false'})는 `false` 브랜치 `{}` 합성·기본값 false. 적용 순서 base → 축 선언 순서(뒤가 덮음). 인자는 객체 리터럴만(positional overload는 deferred). | Core | library (`stylo-native`, `stylo-native/core`) | Approved |
| F004 | theme-store-bridge | `defineThemes(themes, initial)` → `{ handles, store }`(앱에서 정확히 1회, module scope). ThemeStore `{ initial, get, set, subscribe }`(+ 내부 `_current`/`_names`/`_listeners`, cold path만). root `ThemeProvider store={store}` 1개가 useState + useLayoutEffect로 구독(bridge)해 Context로 ThemeHandle을 내려보낸다. Provider 없음 → fallback `store.initial`. scoped `<ThemeProvider theme={handle}>`는 구독 없이 고정, no-prop 중첩은 상위 상속(판별 유니언 타입). `useTheme()` = `(useContext(ThemeContext) ?? store.initial).theme`. `ThemeContext`는 class component용으로 export. | Core | library (`stylo-native` adapter + core store) | Approved |
| F005 | dynamic-user-themes | `createTheme(obj, name?)` / `releaseTheme(h)`로 사용자별 동적 theme(v1 포함, D36). theme index는 프로세스 전역 단조 카운터 + LIFO free list 재사용(`slots.length` ≤ 동시 live theme 최대), 그래서 hot path의 `slot.handle === h`는 정합성 조건이다(D41·D80). `releaseTheme`는 `G.definitions`(WeakRef 배열, 순회 시 dead ref sweep)의 live definition마다 해당 slot을 비우고 `released = true`, 이름 제거, index 반납. initial/current는 `false` + dev error(자동 전환 없음). 해제된 handle 선택은 detached build. | Core | library (`stylo-native`, `stylo-native/core`) | Approved |
| F006 | dev-diagnostics | `[stylo]` 접두 dev 전용 진단 W1~W26. dev Proxy(`createStyleSheet(factory)` 반환값만 감쌈, allowlist·symbol 통과, non-throwing, `RAW` symbol unwrap), 정책값 검사(W13 defConstructions 500, W14 variant size 256, W17 sheet keys 64, W20 live themes 64), 두 copy 버전 불일치(W18), throw 7종(W10·W11·W12·W21·W23·W24·W25). v1 hardening: W26(`ThemeProvider` store+theme 동시 지정 경고) 추가, `__devInfo` 공개 표면 제거. dev/release 분기는 `__DEV__` 직접 분기 + 지연 `require('./dev')`로 release 번들에서 dev 모듈이 제거된다(D74). | Core | library (`src/core/dev.ts`, dev Proxy, adapter 경고) | Approved |
| F007 | type-safety | theme 타입은 module augmentation(`declare module 'stylo-native' { interface StyloTheme extends AppTheme {} }`, 반드시 `interface`, core 한 모듈 선언 + main/core 양쪽 re-export). 오타 검출: static `S & SheetInput`, factory `S extends FactorySheetInput` + `ValidSheet<S>`. `ThemedSheet<R>` private 멤버 class brand + 공개 phantom `readonly __r?: R`(D76). `Args<A>`, `VariantFn`/`VariantFnOf`(positional 확장 지점 유일), `Resolve<S>`, `StylesOf<D>`, `ThemeStore<N>`, `ThemeProviderProps` 판별 유니언. `@internal` + `stripInternal`. v1 hardening(H13, D79): `ValidSheet`를 factory overload에만 적용하고 `Resolve`를 단순화하되 오타 검출 유지를 우선하며, `h13-tsc.mjs`로 `StyleSheet.create` 프로젝트 대비 check time 1.5배 이내를 수용 기준으로 한다(미달 시 blocked). | Core | library (`src/core/types.ts`, `__typetests__`, `fixtures/*/typeprobes`) | Approved |
| F008 | dual-build-packaging | npm 배포 단위 `packages/stylo-native` 0.1.0: react-native-builder-bob CJS + ESM + `.d.ts`(`stripInternal`), `exports` 순서 `types → require(CJS) → react-native(ESM) → default(ESM)` + `./core` + `./package.json`, `sideEffects: false`, `peerDependencies: { react: '*', 'react-native': '>=0.82' }`, dependencies·postinstall 없음, `files: [src, lib, 테스트 제외]`. v1 hardening: 패키지 README를 사용 문서로 재작성(영/한 두 버전, 특정 코드 라인·문서명·수치 금지, `__DEV__` 요구사항·SSR 제약 유지), LICENSE(MIT) 파일 추가, `repository`(GitHub `onepunch-tk/stylo-native`) 필드, `npm pack --dry-run` 검증, npm/yarn/bun/pnpm 설치 검증. publish와 1.0.0 승격은 사용자 수동. | Core | packaging (`packages/stylo-native/package.json`, README, LICENSE, fixtures) | Approved |
| F009 | benchmark-harness-and-gates | `apps/benchmark`(Expo SDK 57, Hermes, New Architecture, compiler on 기본) 하네스: scenario S1 creation, S2 mount, S3/S3p/S3t rerender, S4 variant, S5 theme switch, S6 alloc, S7 retention, S8 startup, micro H7/H10/H11/H12, 신규 S9 dedupe-90(static 키 90% sheet, dedupe on/off), S10 reanimated(H9), S11 nav-stack(H14, `enableFreeze`). 결과 JSON 스키마(schemaVersion 1: platform, deviceKind, regime, compiler, date, commit, env, scenarios{v, scenario, title, unit, primary, lowerIsBetter, config, compare[], impls{samples[]}}), `collect.mjs`(serve/ingest/summary/compare), noise rule(부호 일관성 ≥ 9/10 AND \|Δ\| > max(p95−median)), gate 3개(S3 d vs b `total`, S4 d vs a `total`, S5 d vs b `second`), baseline 둘(a plain StyleSheet = delta 보고만, b StyleSheet + useContext + useMemo = parity 주장). 하네스 코드(`src/bench/{env,harness,report,stats,types}`)는 `packages/bench-harness`(private workspace)로 분리해 경쟁 벤치 앱과 공유한다. H6 dev regime 1회 측정 포함. | Core | `apps/benchmark`, `packages/bench-harness`(private), `apps/benchmark/results/` | Approved |
| F010 | competitor-bench | NativeWind와 Unistyles 3를 각각 별도 Expo 앱(`apps/bench-nativewind`, `apps/bench-unistyles`)에서 `packages/bench-harness`로 S2/S3/S4/S5만 측정한다. 두 라이브러리는 앱 전역 Babel/Metro 변환을 요구해 `apps/benchmark`의 baseline을 오염하므로 앱을 분리한다. 비교는 각 앱 안의 baseline a(plain StyleSheet) 대비 상대 비교만 기록하고, 앱 간·라이브러리 간 절대값 비교나 순위 주장은 하지 않는다. 버전은 step 실행 시 `npx expo install`이 고르는 SDK 57 호환 최신. | Core | `apps/bench-nativewind`, `apps/bench-unistyles` | Approved |
| F011 | example-app | `apps/example`(Expo Router, SDK 57): 화면당 관용구 1개 — `static`, `themed`, `variants`, `theme-switch`(`store.set` + `Appearance` 추종), `user-theme`(`createTheme`/`releaseTheme`), `dynamic-color`(`DynamicColorIOS`/`PlatformColor` 토큰), `class-component`(`ThemeContext` + `resolveStyles`), `migration`(before/after 병치), `modal-check`(오버레이 화면 + `enableFreeze` 아래 전환 확인, V21). 각 화면은 자체 검증으로 PASS/FAIL 텍스트를 노출한다. 패키지 README의 관용구와 1:1 대응. | Core | `apps/example` (Expo Router) | Approved |
| F012 | device-measurement-and-verdicts | phase `4-device`(맨 뒤): iPhone 실기기 release(`ios-device-release` regime)에서 S3 compiler on·S4 compiler off·S9 dedupe-90을 우선 재확인하고 나머지 scenario를 측정한다. 판정: (1) dedupe 삭제 여부(D78: S9에서 효과 없으면 `__setDedupe`와 `src/core/dedupe.ts` canonical 비교 코드 삭제), (2) positional overload 재확인(D82: S4 compiler off d vs a), (3) gate 3개 실기기 판정, (4) 1.0.0 준비 상태 기록. 승격·publish는 사용자 수동. | Core | `apps/benchmark` + iPhone 실기기 + 결정 기록 | Approved |
| F013 | doc-migration | 설계 정본을 PRD → ADR → ARCHITECTURE → phases로 이관하고 `docs/design`을 삭제한다(원문은 git 이력 커밋 18dc754). 코드 주석의 문서 참조(라이브러리 src 27줄, 벤치 앱 12줄, 패키지 README 2줄 = 41줄)를 제거한다: `Phase N §x`, `D<n>`, `H<n>`, `V<n>`, `docs/design/...` 참조는 지우고 의미가 필요한 곳은 자족적 문장으로 바꾼다. W 번호(dev message 카탈로그)는 코드에 남긴다. `AGENTS.md`의 설계 진입 자료 문구도 새 정본으로 갱신한다. | Core | repo (`packages/stylo-native/src/**`, `apps/benchmark/**`, `packages/stylo-native/README.md`, `AGENTS.md`, `docs/`) | Approved |
| F014 | prewarm | `prewarm(h, defs?)`(`stylo-native/core`만, D82): 명시적 사전 build. `defs` 생략 시 `G.definitions`의 live definition 전부(sweep 겸함), dev Proxy는 `RAW`로 unwrap. plain 키·variant table만 만들고 variant entry는 채우지 않는다. 첫 paint 이후 idle에서 호출 권장. | Support | library (`stylo-native/core`) | Approved |
| F015 | hmr-redefinition | theme 모듈 재실행(`defineThemes` 재호출) 시 이름별 새 handle 발급 + 같은 이름의 옛 handle release + `initial` 교체 + `_current`는 `module.hot`이 있으면 이름으로 승계(없으면 initial + warn), 없으면(Jest) initial로 리셋(W8). handle rebind 없음. sheet 모듈 재실행은 새 definition push, 옛 것은 GC 후 sweep. 컴포넌트 모듈은 라이브러리 관여 없음. Jest는 `__resetForTests()`로 `G` 초기화. | Support | library (`src/core/theme.ts` redefine, `env.ts` `hasModuleHot`) | Approved |
| F016 | rnw-ssr-baseline | react-native-web/SSR v1 = "동작하되 최적화 안 됨"(D6). RNW `StyleSheet.create`를 통과해 atomic class로 등록되고 identity가 유지되며(V1·V8·V12 확인) theme당 클래스가 중복된다. SSR에서는 request-scoped `<ThemeProvider theme={handle}>`만 쓰고 `store.set`을 호출하지 않는다. Metro 밖 번들러는 `__DEV__` define 필요. | Support | library (web 테스트 프로젝트, README 제약) | Approved |
| F017 | dynamic-color-token | static sheet(또는 themed 키)의 값으로 `DynamicColorIOS`/`PlatformColor` 토큰을 그대로 통과시키는 레시피(D14·D34). iOS는 시스템 스킴을 재렌더 없이 따르는 컬러 전용 zero-JS 경로. Android `PlatformColor` live update와 `<Text>`에서의 동작은 미확인(V19)이며 경계를 문서에 명시한다. 시스템 스킴 추종 자체는 앱 코드(`Appearance` 리스너 → `store.set`). | Support | library README 레시피 + `apps/example` `dynamic-color` 화면 | Approved |

### 4.2 기능 상세 (Feature Details)

#### F001 — static-sheet
- **설명**: `createStyleSheet(obj)`: `StyleSheet.create`를 통과한 객체 그 자체를 반환하는 static sheet(identity 함수이므로 `StyleSheet.create`와의 parity는 측정이 아니라 구성상 성립, D15). variants 키가 있으면 plain 키 부분집합만 `StyleSheet.create`에 넘기고 variants 키는 in-place로 closure로 교체한다. 함수 값(escape hatch)은 그대로 통과하며 라이브러리 캐시가 없다.
- **User Story**: app-developer로서, 나는 `StyleSheet.create`와 같은 mental model로 static sheet를 선언하기를 원한다, 왜냐하면 hook 없이 module scope 선언과 `styles.x` 읽기를 그대로 유지하면서 나중에 themed·variants로 확장할 수 있기 때문이다
- **관련 Use Cases**: UC-1, UC-6
- **Acceptance Criteria**:
  - **happy**: GIVEN plain style 객체만 있는 sheet WHEN `createStyleSheet(obj)`를 호출하면 THEN 반환값 `=== obj`이고 `StyleSheet.create(obj)`가 1회 호출되며 dev에서 각 값이 frozen이다(Jest native 프로젝트)
  - **happy**: GIVEN `variants(...)` 키가 섞인 static sheet WHEN `createStyleSheet`를 호출하면 THEN variants 키는 함수로 교체되고 plain 키만 `StyleSheet.create`에 전달된다(marker·함수·배열은 절대 전달되지 않음)
  - **edge**: GIVEN 값이 함수인 키(escape hatch) WHEN `s.swatch(color)`를 매 렌더 호출하면 THEN 캐시 없이 매 호출 실행되며 결과는 dev에서 freeze된다(compiler on이면 호출 지점이 memo될 수 있음을 문서화)
  - **error**: GIVEN 오타 키(`paddin`)가 있는 fresh 리터럴 WHEN tsc를 실행하면 THEN `S & SheetInput` 제약으로 RN과 같은 excess-property 컴파일 에러가 난다(`__typetests__` `@ts-expect-error`)
- **Edge Cases**: static sheet를 `useStyles`에 넘기면 `useContext` 앞 `instanceof` 분기에서 그대로 반환된다(Context 소비자 아님), render 안에서 `createStyleSheet(obj)`를 호출하면 baseline과 같은 비용이라 경고하지 않는다
- **Dependencies**: _없음_
- **Out-of-scope (이 기능 한정)**: RNW `StyleSheet.create` 라우팅 최적화(D6)

#### F002 — themed-sheet-selector
- **설명**: `createStyleSheet(factory)`가 만드는 themed sheet(brand 클래스 `ThemedSheet` 인스턴스: `factory`, `slots[]`, `canonical`, `meta`)와 선택기 hook `useStyles(def)`(+ `/core`의 `resolveStyles(def, h)`). 캐시 경로는 `def.slots[h.i] → ThemeSlot{ handle, sheet, tables }`. 첫 선택 시 lazy·멱등·동기 build(cold path), 이후는 release hot path(InstanceOf 1 + `useContext` 1 + IC'd GetById 4 + uint32 GetByVal 1 + `===` 3, 라이브러리 할당 0). dedupe는 canonical(= `store.initial` slot) 기준 `shallowEq2`(깊이 ≤ 2, 함수 제외)로 plain 키·entry를 공유하며 기본 on(D27, 실기기 90% 재판정 대상 D78).
- **User Story**: app-developer로서, 나는 컴포넌트에 `const s = useStyles(styles)` 한 줄만 더해 현재 theme의 sheet를 얻기를 원한다, 왜냐하면 React Compiler 아래에서 hook 결과만이 반응적이고 sheet identity가 theme당 고정돼야 Fabric bailout이 성립하기 때문이다
- **관련 Use Cases**: UC-2, UC-6
- **Acceptance Criteria**:
  - **happy**: GIVEN `defineThemes` 실행 후 root `<ThemeProvider store={store}>` 아래 컴포넌트 WHEN `useStyles(styles)`를 호출하면 THEN (def, handle)당 같은 객체가 반환되고 같은 렌더 패스의 두 번째 소비자·StrictMode 이중 호출은 slot hit이다
  - **happy**: GIVEN theme 간 구조가 같은 plain 키(`row: { flexDirection: 'row' }`) WHEN dark slot을 build하면 THEN canonical(initial) slot의 객체를 공유하고 `StyleSheet.create`에 다시 넘기지 않는다
  - **edge**: GIVEN Provider가 없는 Jest 렌더 WHEN `useStyles`를 호출하면 THEN fallback `store.initial`로 렌더되고 렌더 중 `store.get()`은 호출되지 않으며 경고가 없다
  - **error**: GIVEN `releaseTheme`로 해제된 handle을 고정한 중첩 Provider WHEN 그 아래에서 `useStyles`를 호출하면 THEN detached build(캐시 미기록)로 옳은 옛 theme 스타일을 반환하고 dev에서 W3를 1회 출력한다
  - **error**: GIVEN `defineThemes`가 실행되지 않은 상태 WHEN themed `useStyles`/`resolveStyles`를 호출하면 THEN dev에서 W25로 throw한다(release는 검사 없음)
- **Edge Cases**: themed definition의 키 직접 읽기(`styles.card`)는 컴파일 에러 + dev Proxy W1(`undefined` 반환, throw 없음), spread된 definition(`{...styles}`)은 brand 소실 → static passthrough + dev W2, factory 예외(W10)·non-fresh 반환(W11)·theme 간 shape 불일치(W12)는 dev throw, sheet 컨테이너는 dev에서 `Object.freeze`(Reanimated dev freeze accessor 차단), sheet 키가 정책값 64를 넘으면 dev W17(Hermes dictionary mode), hot path는 `def`, `h`, `def.slots`, slot 필드만 읽고 가변 전역(`store._current`)은 절대 읽지 않는다, release에서는 freeze가 없어 mutation이 공유 캐시를 오염한다(`StyleSheet`와 같은 dev/prod 차이, 문서화)
- **Dependencies**: F004
- **Out-of-scope (이 기능 한정)**: `/react` 별도 entry(D60), `useThemeHandle`·`store.current` getter(D65)

#### F003 — declared-variants
- **설명**: `variants({ base?, axes, defaults? })` 선언과 variant 호출. VariantShape(axes 선언 순서, isBool, values, ord, stride, defaultOrd, defaultIndex, size)를 theme 독립으로 파생하고 VariantTable(shape, base, axisStyles, entries)을 (def, handle, 키)당 둔다. mixed-radix index `idx = Σ ordinal_j × stride_j`, entry는 index별 lazy fill(`StyleSheet.create({ e }).e`, canonical 공유 시 재등록 없음). boolean axis(키 ⊆ {'true','false'})는 `false` 브랜치 `{}` 합성·기본값 false. 적용 순서 base → 축 선언 순서(뒤가 덮음). 인자는 객체 리터럴만(positional overload는 deferred).
- **User Story**: app-developer로서, 나는 유한한 축을 선언하고 `s.button({ tone, disabled })`로 캐시된 단일 style 객체를 받기를 원한다, 왜냐하면 축 값이 컴파일 타임에 검증되고 배열 합성보다 Fabric bailout이 예측 가능하기 때문이다
- **관련 Use Cases**: UC-3
- **Acceptance Criteria**:
  - **happy**: GIVEN `axes: { tone: { primary, ghost }, disabled: { true } }, defaults: { tone: 'primary' }` WHEN `s.button()`·`s.button({ tone: 'ghost', disabled: true })`를 호출하면 THEN 각각 defaultIndex entry와 해당 index entry를 반환하고 같은 인자로 다시 호출하면 `===`로 같은 객체다
  - **happy**: GIVEN `true` 브랜치만 선언된 boolean axis WHEN `{ disabled: false }` 또는 인자 생략으로 호출하면 THEN ordinal 0(빈 style `{}`) entry가 적용되고 `Args<A>`에서 축 타입은 `boolean`이다
  - **edge**: GIVEN 런타임에 미선언 축 값(`tone: 'primry'`) WHEN variant를 호출하면 THEN default ordinal의 entry를 반환하고 dev에서 W15를 1회 출력한다(release는 조용히 default)
  - **error**: GIVEN `pressed` 축이 없는 variant를 `Pressable` style callback 자리에 넘김 WHEN tsc를 실행하면 THEN `Args<A>` weak type으로 TS2322가 나고 JS 런타임에서는 dev W16이 1회 나온다
- **Edge Cases**: `size` > 정책값 256이면 dev W14 1회, 동작은 계속, 키가 셋 이상(`{ true, false, maybe }`)이면 enum axis로 일관 처리, `const` 타입 파라미터 없음(축 값은 객체 키라 이미 리터럴), 정적 sheet 안의 variants도 같은 규칙(in-place closure 교체), hot path의 유일한 computed string 읽기는 `args[axis]`·`ord[value]`(H3 pass, compiler off median 차이는 실기기 재확인)
- **Dependencies**: F001, F002
- **Out-of-scope (이 기능 한정)**: compound variants(D69), positional overload(D20/D82), `bool()` 헬퍼·`on/off` 예약어(D68)

#### F004 — theme-store-bridge
- **설명**: `defineThemes(themes, initial)` → `{ handles, store }`(앱에서 정확히 1회, module scope). ThemeStore `{ initial, get, set, subscribe }`(+ 내부 `_current`/`_names`/`_listeners`, cold path만). root `ThemeProvider store={store}` 1개가 useState + useLayoutEffect로 구독(bridge)해 Context로 ThemeHandle을 내려보낸다. Provider 없음 → fallback `store.initial`. scoped `<ThemeProvider theme={handle}>`는 구독 없이 고정, no-prop 중첩은 상위 상속(판별 유니언 타입). `useTheme()` = `(useContext(ThemeContext) ?? store.initial).theme`. `ThemeContext`는 class component용으로 export.
- **User Story**: app-developer로서, 나는 `store.set('dark')` 한 줄로 전역 theme를 전환하고 root Provider 하나만 구독자로 두기를 원한다, 왜냐하면 hidden singleton 없이(`inlineRequires` 초기화 순서 안전) Context 소비자만 재렌더돼야 하기 때문이다
- **관련 Use Cases**: UC-4
- **Acceptance Criteria**:
  - **happy**: GIVEN `defineThemes({ light, dark }, 'light')`와 root `<ThemeProvider store={store}>` WHEN `act(() => store.set('dark'))`를 호출하면 THEN Provider state가 dark handle로 바뀌어 `useStyles` 소비자만 재렌더되고 `store.set('light')`로 되돌리면 이전과 `===`인 sheet가 돌아온다
  - **happy**: GIVEN module scope의 `Appearance` 리스너가 첫 mount 전에 `store.set`을 호출 WHEN root Provider가 mount되면 THEN `useState(store.get())` 초기값 + 구독 후 재확인으로 현재 handle이 첫 commit에 반영된다(flash 없음)
  - **error**: GIVEN 존재하지 않는 이름·released handle·plain 객체 WHEN `store.set`에 넘기면 THEN 각각 dev W7·W6(무시), W23(throw)이고 현재 theme는 바뀌지 않는다
  - **edge**: GIVEN 구독자가 없는 상태에서 themed 렌더가 1회 있었음 WHEN `store.set`을 호출하면 THEN dev에서 W19를 출력하고 아무것도 재렌더되지 않는다
  - **error**: GIVEN `<ThemeProvider store={store} theme={handle}>` WHEN tsc와 JS 런타임에서 각각 THEN 판별 유니언 컴파일 에러이고, JS에서는 `theme` 우선 + dev W26 1회(v1 hardening 신규)
- **Edge Cases**: `store.set`은 렌더 중 금지(React setState-while-rendering 경고), `store.get`은 렌더 중 읽으면 compiler가 값을 고정(sentinel-cache) → 문서, 동일 handle `set`은 no-op, `defineThemes` 재호출(HMR 아님)은 W8 + 재정의(옛 handle release), Portal 안 소비자는 scoped theme를 잃음(문서), `ThemeStore<N>`의 `set`은 method 문법(bivariance)이라 `ThemeStore<'light'|'dark'>`가 `ThemeStore<string>`에 할당 가능, transition 중 store는 committed UI보다 앞설 수 있음(문서)
- **Dependencies**: _없음_
- **Out-of-scope (이 기능 한정)**: per-component useSyncExternalStore(D4·D17), 자유 함수 `setTheme`(D64)

#### F005 — dynamic-user-themes
- **설명**: `createTheme(obj, name?)` / `releaseTheme(h)`로 사용자별 동적 theme(v1 포함, D36). theme index는 프로세스 전역 단조 카운터 + LIFO free list 재사용(`slots.length` ≤ 동시 live theme 최대), 그래서 hot path의 `slot.handle === h`는 정합성 조건이다(D41·D80). `releaseTheme`는 `G.definitions`(WeakRef 배열, 순회 시 dead ref sweep)의 live definition마다 해당 slot을 비우고 `released = true`, 이름 제거, index 반납. initial/current는 `false` + dev error(자동 전환 없음). 해제된 handle 선택은 detached build.
- **User Story**: app-developer로서, 나는 handler에서 사용자 accent로 theme를 만들고 전환한 뒤 이전 것을 해제하기를 원한다, 왜냐하면 theme를 무한히 만들고 버려도 slot 배열과 메모리가 동시 live 수로 유계여야 하기 때문이다(우선순위 2)
- **관련 Use Cases**: UC-5
- **Acceptance Criteria**:
  - **happy**: GIVEN `defineThemes` 실행 후 handler WHEN `const next = createTheme({...base, colors: {...}}); store.set(next); releaseTheme(prev)`를 실행하면 THEN `prev.released === true`, 모든 live definition의 `slots[prev.i]`가 `undefined`, `prev.i`가 free list에 있고 다음 `createTheme`가 그 index를 재사용한다
  - **happy**: GIVEN 이름 있는 동적 theme WHEN `createTheme(obj, 'user-accent')` 후 `store.set('user-accent')`를 호출하면 THEN 이름으로 전환되고 `releaseTheme` 후에는 이름이 제거돼 W7 대상이 된다
  - **error**: GIVEN `store.initial` 또는 현재 handle WHEN `releaseTheme`를 호출하면 THEN `false`를 반환하고 dev에서 W4/W5를 출력하며 아무것도 해제되지 않는다
  - **error**: GIVEN `defineThemes` 전 또는 중복 이름 WHEN `createTheme`를 호출하면 THEN dev에서 각각 W21·W24로 throw한다
  - **edge**: GIVEN 해제된 handle의 index가 새 handle에 재배정됨 WHEN 옛 handle로 `useStyles`가 실행되면 THEN `slot.handle === h` 검사가 실패해 다른 theme의 slot을 돌려주지 않고 detached build로 간다(W3 1회)
- **Edge Cases**: 같은 객체로 `createTheme` 2회 → handle 2개(캐시 키는 handle), 동적 theme는 initial과 key-set 동일 계약(타입: augmented `StyloTheme` 전체, dev: W9), 미해제 동적 handle > 정책값 64 → dev W20 1회, StrictMode 이중 `useMemo`는 미렌더 handle 1개 누수(문서: handler/effect에서 생성), sweep은 `releaseTheme`·`prewarm`·64번째 push(정책값)에서만 돌고 GC 시점과 무관하게 정확하다
- **Dependencies**: F004, F002
- **Out-of-scope (이 기능 한정)**: FinalizationRegistry(D40), handle rebind(D53)

#### F006 — dev-diagnostics
- **설명**: `[stylo]` 접두 dev 전용 진단 W1~W26. dev Proxy(`createStyleSheet(factory)` 반환값만 감쌈, allowlist·symbol 통과, non-throwing, `RAW` symbol unwrap), 정책값 검사(W13 defConstructions 500, W14 variant size 256, W17 sheet keys 64, W20 live themes 64), 두 copy 버전 불일치(W18), throw 7종(W10·W11·W12·W21·W23·W24·W25). v1 hardening: W26(`ThemeProvider` store+theme 동시 지정 경고) 추가, `__devInfo` 공개 표면 제거. dev/release 분기는 `__DEV__` 직접 분기 + 지연 `require('./dev')`로 release 번들에서 dev 모듈이 제거된다(D74).
- **User Story**: app-developer로서, 나는 오용 즉시 원인과 조치를 지목하는 dev message를 받기를 원한다, 왜냐하면 자료구조·타입으로 막을 수 없는 오용(렌더 중 생성, 해제된 handle, Provider 누락)이 조용히 잘못된 스타일을 그리면 예측 가능성이 무너지기 때문이다
- **관련 Use Cases**: UC-7, UC-2, UC-4, UC-5
- **Acceptance Criteria**:
  - **happy**: GIVEN dev 빌드 WHEN W1~W26 각각의 트리거를 재현하면 THEN 확정 문구가 문자 단위로 일치하고(`dev-messages.test.tsx` 전체 문자열 고정) 키당 1회만 출력되며 throw 7종 외에는 throw하지 않는다
  - **happy**: GIVEN `<ThemeProvider store={store} theme={handle}>`(JS) WHEN mount하면 THEN `theme`가 우선 적용되고 W26이 인스턴스당 1회 출력된다(신규 Jest 1개)
  - **error**: GIVEN release export(`expo export --platform ios`, web) WHEN 번들을 grep하면 THEN `[stylo]` 문자열 0건, 소스맵 sources에 `core/dev.js` 없음
  - **edge**: GIVEN Jest pretty-format·`await`·`console.log`·DevTools가 themed definition을 프로브 WHEN allowlist 키(`then`, `toJSON`, `$$typeof`, `asymmetricMatch`, `nodeType` 등)·symbol 키를 읽으면 THEN Proxy가 통과시키고 W1을 내지 않는다
  - **error**: GIVEN `__devInfo`를 import하는 코드 WHEN v1 hardening 후 tsc/Jest를 실행하면 THEN `stylo-native/core`에 `__devInfo`가 없어 컴파일 에러이고 smoke 화면은 다른 방법으로 환경을 탐지한다
- **Edge Cases**: W 번호는 코드 카탈로그이므로 코드에 남긴다(문서 참조 제거 대상 아님), dev 상태는 def/handle 객체에 필드를 붙이지 않고 `DevState`의 WeakMap/WeakSet에 둔다(shape 불변), HMR로 새 def·새 Proxy가 생기면 같은 오용이 다시 1회 경고된다(허용), Metro 밖에서 `__DEV__` 미정의 → 모듈 로드 시 ReferenceError(README 요구사항)
- **Dependencies**: F002, F005
- **Out-of-scope (이 기능 한정)**: release 진단 경로, 메시지 억제 설정

#### F007 — type-safety
- **설명**: theme 타입은 module augmentation(`declare module 'stylo-native' { interface StyloTheme extends AppTheme {} }`, 반드시 `interface`, core 한 모듈 선언 + main/core 양쪽 re-export). 오타 검출: static `S & SheetInput`, factory `S extends FactorySheetInput` + `ValidSheet<S>`. `ThemedSheet<R>` private 멤버 class brand + 공개 phantom `readonly __r?: R`(D76). `Args<A>`, `VariantFn`/`VariantFnOf`(positional 확장 지점 유일), `Resolve<S>`, `StylesOf<D>`, `ThemeStore<N>`, `ThemeProviderProps` 판별 유니언. `@internal` + `stripInternal`. v1 hardening(H13, D79): `ValidSheet`를 factory overload에만 적용하고 `Resolve`를 단순화하되 오타 검출 유지를 우선하며, `h13-tsc.mjs`로 `StyleSheet.create` 프로젝트 대비 check time 1.5배 이내를 수용 기준으로 한다(미달 시 blocked).
- **User Story**: app-developer로서, 나는 theme 키·sheet 오타·variant 축 값·Provider props 오용이 전부 컴파일 에러로 드러나기를 원한다, 왜냐하면 themed sheet는 불투명 타입이라 런타임 전에 잡히지 않으면 마이그레이션 체크리스트가 사라지기 때문이다
- **관련 Use Cases**: UC-2, UC-3, UC-6
- **Acceptance Criteria**:
  - **happy**: GIVEN augmentation이 선언된 앱 WHEN factory 안에서 `t.colors.bg`를 읽고 `s.row.flexDirection`을 검사하면 THEN `t`가 `AppTheme`이고 리터럴 `'row'`가 유지되며 `stylo-native/core` specifier에서도 같은 augmentation이 보인다(V15)
  - **happy**: GIVEN `h13-tsc.mjs`(sheet 500 × 10 keys × theme 3, 호스트 regime) WHEN 타입 단순화 후 5회 실행하면 THEN d 프로젝트 check time median이 a(`StyleSheet.create`) 대비 1.5배 이내이고 `__typetests__`·fixture typeprobe의 오타 검출·spread 강등·상호 할당 차단이 모두 유지된다
  - **error**: GIVEN factory 반환에 오타 키·`ThemedSheet<A>`를 `ThemedSheet<B>`에 대입·`{...styles}.card` 읽기 WHEN tsc를 실행하면 THEN 각각 `ValidSheet`(never)·phantom `__r`(TS2322)·static 강등으로 컴파일 에러가 난다
  - **edge**: GIVEN augmentation 누락 WHEN 첫 factory에서 `t.colors`를 읽으면 THEN silent `any`가 아니라 `StyloTheme`을 이름으로 지목하는 컴파일 에러가 난다
- **Edge Cases**: 1.5배 예산 미달 시 step은 blocked로 기록하고 오타 검출을 희생하지 않는다(사용자 결정 iii), `variants`에 `const` 수식자 없음, `VariantFn` 반환은 `Style` 유니언(정밀화는 deferred), Babel 8 이전 시 brand 필드 제거(초기화자 없는 필드) 재확인 필요
- **Dependencies**: F002, F003
- **Out-of-scope (이 기능 한정)**: `createStylo` factory 타입 전략(D62), `VariantFn` 정밀 반환형

#### F008 — dual-build-packaging
- **설명**: npm 배포 단위 `packages/stylo-native` 0.1.0: react-native-builder-bob CJS + ESM + `.d.ts`(`stripInternal`), `exports` 순서 `types → require(CJS) → react-native(ESM) → default(ESM)` + `./core` + `./package.json`, `sideEffects: false`, `peerDependencies: { react: '*', 'react-native': '>=0.82' }`, dependencies·postinstall 없음, `files: [src, lib, 테스트 제외]`. v1 hardening: 패키지 README를 사용 문서로 재작성(영/한 두 버전, 특정 코드 라인·문서명·수치 금지, `__DEV__` 요구사항·SSR 제약 유지), LICENSE(MIT) 파일 추가, `repository`(GitHub `onepunch-tk/stylo-native`) 필드, `npm pack --dry-run` 검증, npm/yarn/bun/pnpm 설치 검증. publish와 1.0.0 승격은 사용자 수동.
- **User Story**: app-developer로서, 나는 어떤 패키지 매니저로든 `stylo-native`를 설치해 Metro·Jest 양쪽에서 바로 쓰기를 원한다, 왜냐하면 pure JS 라이브러리가 설치 단계에서 막히면 RN 호환(우선순위 3)이 무너지기 때문이다
- **관련 Use Cases**: UC-9
- **Acceptance Criteria**:
  - **happy**: GIVEN `corepack yarn workspace stylo-native pack`으로 만든 tarball WHEN `fixtures/jest-rn`(RN 0.87.1 + `@react-native/jest-preset`)과 `fixtures/jest-expo`(jest-expo 57)에서 `npm uninstall stylo-native && npm install ../stylo-native.tgz && npm test && npm run tsc`를 실행하면 THEN 두 preset의 Jest와 typeprobe tsc가 통과하고 tarball 내용이 `lib/**`, `src/**`, `package.json`, `README.md`, `LICENSE`뿐이다
  - **happy**: GIVEN 임시 프로젝트 4개(npm, yarn, bun, pnpm) WHEN 각 매니저로 tarball 또는 workspace 패키지를 설치하고 `require('stylo-native')`·`import 'stylo-native/core'`를 해석하면 THEN 네 매니저 모두 설치·해석에 성공하고 postinstall이 실행되지 않는다
  - **happy**: GIVEN 패키지 README 영/한 WHEN 내용을 검사하면 THEN 요구사항(`__DEV__`, peer 범위, New Architecture), entry 2개, 관용구(static/themed/variants/theme 전환/동적 theme/class component/SSR), 제약이 있고 코드 라인 번호·설계 문서명·성능 수치가 없다
  - **error**: GIVEN `npm publish --dry-run` WHEN 실행하면 THEN LICENSE·repository 필드 누락 경고 없이 파일 목록이 출력되고 실제 publish는 일어나지 않는다(npm 미로그인 상태에서도 dry-run은 성공)
  - **edge**: GIVEN Metro(RN CLI·Expo)와 Jest WHEN `exports` 조건을 해석하면 THEN Metro는 `react-native` 조건으로 `lib/module/*.js`(ESM)를, Jest는 `require` 조건으로 CJS를 고른다(V14 확인 유지)
- **Edge Cases**: deep import(`stylo-native/lib/…`)는 `exports`로 차단, 패키지명 unscoped `stylo-native`(D58), `react-native-` 접두 없음, 1.0.0은 4-device 결과 기록 후 사용자 수동 bump, 자동화 없음, Expo Go 동작(native 코드 없음)
- **Dependencies**: F013, F006, F007
- **Out-of-scope (이 기능 한정)**: 자동 npm publish, CI 배포 파이프라인, optional peer `react-native-web` 선언

#### F009 — benchmark-harness-and-gates
- **설명**: `apps/benchmark`(Expo SDK 57, Hermes, New Architecture, compiler on 기본) 하네스: scenario S1 creation, S2 mount, S3/S3p/S3t rerender, S4 variant, S5 theme switch, S6 alloc, S7 retention, S8 startup, micro H7/H10/H11/H12, 신규 S9 dedupe-90(static 키 90% sheet, dedupe on/off), S10 reanimated(H9), S11 nav-stack(H14, `enableFreeze`). 결과 JSON 스키마(schemaVersion 1: platform, deviceKind, regime, compiler, date, commit, env, scenarios{v, scenario, title, unit, primary, lowerIsBetter, config, compare[], impls{samples[]}}), `collect.mjs`(serve/ingest/summary/compare), noise rule(부호 일관성 ≥ 9/10 AND |Δ| > max(p95−median)), gate 3개(S3 d vs b `total`, S4 d vs a `total`, S5 d vs b `second`), baseline 둘(a plain StyleSheet = delta 보고만, b StyleSheet + useContext + useMemo = parity 주장). 하네스 코드(`src/bench/{env,harness,report,stats,types}`)는 `packages/bench-harness`(private workspace)로 분리해 경쟁 벤치 앱과 공유한다. H6 dev regime 1회 측정 포함.
- **User Story**: maintainer로서, 나는 라이브러리 변경 후 같은 regime에서 재측정해 gate가 발동했는지 기계적으로 판정하기를 원한다, 왜냐하면 runtime perf가 우선순위 1이고 측정 안 된 수치는 주장할 수 없기 때문이다
- **관련 Use Cases**: UC-8
- **Acceptance Criteria**:
  - **happy**: GIVEN iOS 시뮬레이터 release + `collect.mjs serve` WHEN `EXPO_PUBLIC_BENCH_AUTORUN=1 … expo run:ios --configuration Release`로 전 scenario를 실행하면 THEN `results/ios-simulator-release-<date>.json`이 스키마대로 생성되고 `summary.md`에 gate 3개의 '노이즈 이내/밖' 판정이 regime 태그와 함께 기록된다
  - **happy**: GIVEN S9 dedupe-90 scenario 등록 WHEN `EXPO_PUBLIC_BENCH_ONLY=S9`로 dedupe on(d)과 off(dn, `__setDedupe(false)`)를 비교하면 THEN `compare` 행 `H4 dedupe-90 off vs on`이 결과 JSON에 기록된다(판정은 실기기 우선)
  - **happy**: GIVEN `packages/bench-harness` 분리 WHEN `apps/benchmark`가 하네스를 workspace 패키지로 import해 기존 13개 scenario를 재실행하면 THEN 결과 JSON 스키마·compare 태그가 이전과 동일하고 앱 tsc가 통과한다
  - **edge**: GIVEN compiler off 빌드(`experiments.reactCompiler=false`) WHEN S3·S4·S5·H10·H12를 재실행하면 THEN 모든 impl의 `check`가 ok이고 파일명에 `-compiler-off`가 붙으며 gate 판정이 on과 동일하게 기록된다
  - **error**: GIVEN H9(S10) 측정을 위해 Reanimated Babel plugin을 추가한 뒤 WHEN gate 3개를 재측정하면 THEN baseline a/b가 노이즈 밖으로 바뀌지 않아야 하며, 바뀌면 오염으로 기록하고 S10을 별도 앱으로 분리한다
- **Edge Cases**: release는 `ReactFabric-prod`라 `Profiler.onRender`가 없어 `performance.now()`(setState 직전 → 마지막 `useLayoutEffect`)로 측정, regime 간 절대값 비교 금지, 같은 regime·같은 기기끼리만, 측정 중 다른 빌드·에뮬레이터 동시 실행 금지(16 GB 호스트), 시뮬레이터에 Expo Go가 전면이면 release 앱이 프롬프트에 걸림 → `simctl terminate` 후 launch, S11은 `@react-navigation/native` + native-stack + `react-native-screens` + `react-native-safe-area-context` 설치 전제(SDK 57 호환 최신), `STYLO_BENCH` 한 줄 로그 규약으로 시뮬레이터·에뮬레이터·Chrome headless·Metro 로그에서 동일 수집
- **Dependencies**: F002, F003, F004, F005
- **Out-of-scope (이 기능 한정)**: Reassure, CI 기기 측정, dev 성능 주장

#### F010 — competitor-bench
- **설명**: NativeWind와 Unistyles 3를 각각 별도 Expo 앱(`apps/bench-nativewind`, `apps/bench-unistyles`)에서 `packages/bench-harness`로 S2/S3/S4/S5만 측정한다. 두 라이브러리는 앱 전역 Babel/Metro 변환을 요구해 `apps/benchmark`의 baseline을 오염하므로 앱을 분리한다. 비교는 각 앱 안의 baseline a(plain StyleSheet) 대비 상대 비교만 기록하고, 앱 간·라이브러리 간 절대값 비교나 순위 주장은 하지 않는다. 버전은 step 실행 시 `npx expo install`이 고르는 SDK 57 호환 최신.
- **User Story**: maintainer로서, 나는 경쟁 라이브러리를 같은 하네스·같은 scenario로 각자 앱에서 측정하기를 원한다, 왜냐하면 stylo 대비 우열이 아니라 각 앱 안의 baseline 대비 상대 비용만이 오염 없이 말할 수 있는 결과이기 때문이다
- **관련 Use Cases**: UC-8
- **Acceptance Criteria**:
  - **happy**: GIVEN `apps/bench-nativewind`(nativewind + tailwindcss 설정)와 `apps/bench-unistyles`(react-native-unistyles 3 + Babel plugin) WHEN 각 앱에서 iOS 시뮬레이터 release로 S2/S3/S4/S5를 실행하면 THEN `results/`에 앱별 결과 JSON이 생기고 compare 행은 각 앱 내부 a 대비(`x vs a`)만 존재한다
  - **edge**: GIVEN 경쟁 라이브러리가 Expo Go를 지원하지 않음(Unistyles 3: Nitro, New Arch 전용) WHEN 앱을 실행하면 THEN `expo run:ios`(dev client/bare)로 실행하며 Expo Go 경로는 문서에서 제외한다
  - **error**: GIVEN SDK 57 호환 버전이 `npx expo install`로 해결되지 않음 WHEN 설치가 실패하면 THEN 해당 앱은 blocked로 기록하고 다른 앱·phase 진행을 막지 않는다
- **Edge Cases**: 각 앱의 baseline a는 그 앱의 Babel/Metro 변환을 통과한 StyleSheet이므로 `apps/benchmark`의 a와 다르다(상대 비교만), 모든 앱은 하나의 Expo SDK(57)에 맞춘다(Expo 모노레포는 RN 중복 버전 불가)
- **Dependencies**: F009
- **Out-of-scope (이 기능 한정)**: Uniwind·Tamagui·Restyle 벤치, 순위·배수 주장

#### F011 — example-app
- **설명**: `apps/example`(Expo Router, SDK 57): 화면당 관용구 1개 — `static`, `themed`, `variants`, `theme-switch`(`store.set` + `Appearance` 추종), `user-theme`(`createTheme`/`releaseTheme`), `dynamic-color`(`DynamicColorIOS`/`PlatformColor` 토큰), `class-component`(`ThemeContext` + `resolveStyles`), `migration`(before/after 병치), `modal-check`(오버레이 화면 + `enableFreeze` 아래 전환 확인, V21). 각 화면은 자체 검증으로 PASS/FAIL 텍스트를 노출한다. 패키지 README의 관용구와 1:1 대응.
- **User Story**: app-developer로서, 나는 실행 가능한 예제 앱에서 관용구를 화면 하나씩 보고 배우기를 원한다, 왜냐하면 README 텍스트만으로는 hook 위치·handle 수명·SSR 같은 제약을 체감하기 어렵기 때문이다
- **관련 Use Cases**: UC-11, UC-6
- **Acceptance Criteria**:
  - **happy**: GIVEN `apps/example`을 iOS 시뮬레이터·Android 에뮬레이터·web에서 실행 WHEN 9개 화면을 차례로 열면 THEN 각 화면이 PASS를 표시하고 `npx expo-doctor`·앱 tsc가 통과한다
  - **happy**: GIVEN `theme-switch` 화면 WHEN theme를 전환하고 되돌리면 THEN 입력 상태가 유지되고 되돌린 sheet가 이전과 `===`임을 화면이 검증한다
  - **edge**: GIVEN `modal-check` 화면에서 오버레이 화면이 열려 있고 `enableFreeze(true)` WHEN `store.set`으로 전환하면 THEN 오버레이 안 `useStyles` 소비자와 frozen 화면이 전환을 놓치지 않는지 결과를 PASS/FAIL로 기록한다(V21 판정 근거)
  - **error**: GIVEN `user-theme` 화면에서 현재 theme를 해제 시도 WHEN `releaseTheme(current)`를 호출하면 THEN `false`가 반환되고 화면이 dev W5 발생을 확인해 PASS로 표시한다
- **Edge Cases**: web(RNW)에서는 `dynamic-color` 화면이 '동작하되 최적화 안 됨'을 표시, 예제 앱은 workspace의 `lib/`를 읽으므로 라이브러리 변경 시 먼저 build, React Compiler on(Expo 기본)과 off 양쪽에서 PASS
- **Dependencies**: F002, F003, F005, F017, F004
- **Out-of-scope (이 기능 한정)**: EAS 배포, Expo Go 공개 링크

#### F012 — device-measurement-and-verdicts
- **설명**: phase `4-device`(맨 뒤): iPhone 실기기 release(`ios-device-release` regime)에서 S3 compiler on·S4 compiler off·S9 dedupe-90을 우선 재확인하고 나머지 scenario를 측정한다. 판정: (1) dedupe 삭제 여부(D78: S9에서 효과 없으면 `__setDedupe`와 `src/core/dedupe.ts` canonical 비교 코드 삭제), (2) positional overload 재확인(D82: S4 compiler off d vs a), (3) gate 3개 실기기 판정, (4) 1.0.0 준비 상태 기록. 승격·publish는 사용자 수동.
- **User Story**: maintainer로서, 나는 실기기 결과로 dedupe·positional의 조건부 결정을 닫고 1.0.0 준비 상태를 기록하기를 원한다, 왜냐하면 시뮬레이터 판정(D81)만으로는 1.0.0을 승격하지 않기로 했기 때문이다
- **관련 Use Cases**: UC-10
- **Acceptance Criteria**:
  - **happy**: GIVEN iPhone 연결·신뢰 완료 WHEN `collect.mjs serve --device-kind device` + `expo run:ios --device --configuration Release`로 측정하면 THEN `results/ios-device-release-<date>.json`이 생기고 S3·S4·S9·gate 판정이 regime 태그와 함께 기록된다
  - **happy**: GIVEN S9 dedupe on/off 실기기 결과 WHEN noise rule로 판정하면 THEN '효과 있음(유지)' 또는 '효과 없음(코드 삭제)' 중 하나가 결정으로 기록되고, 삭제 시 gate 재측정으로 회귀 없음을 확인한다
  - **error**: GIVEN iPhone이 Offline/`devicectl` unavailable WHEN phase를 시작하면 THEN 판정 없이 blocked로 기록하고 0.1.0을 유지하며 1.0.0 승격을 하지 않는다
  - **edge**: GIVEN 실기기에서 gate가 발동 WHEN 판정을 기록하면 THEN 시뮬레이터 결과와의 불일치를 남기고 아키텍처 재검토 여부는 사용자 결정으로 올린다(PRD·phase가 새 결정을 내리지 않음)
- **Edge Cases**: 실기기 Android 없음(D77), positional overload가 필요해지면 `VariantFnOf` call signature 추가 + 축 순서 튜플을 후속 minor로 기록(구현은 범위 밖), 실기기 수치도 결과 JSON·summary에만 두고 문서 본문에는 판정만
- **Dependencies**: F009, F011, F008
- **Out-of-scope (이 기능 한정)**: 1.0.0 자동 bump, 자동 publish

#### F013 — doc-migration
- **설명**: 설계 정본을 PRD → ADR → ARCHITECTURE → phases로 이관하고 `docs/design`을 삭제한다(원문은 git 이력 커밋 18dc754). 코드 주석의 문서 참조(라이브러리 src 27줄, 벤치 앱 12줄, 패키지 README 2줄 = 41줄)를 제거한다: `Phase N §x`, `D<n>`, `H<n>`, `V<n>`, `docs/design/...` 참조는 지우고 의미가 필요한 곳은 자족적 문장으로 바꾼다. W 번호(dev message 카탈로그)는 코드에 남긴다. `AGENTS.md`의 설계 진입 자료 문구도 새 정본으로 갱신한다.
- **User Story**: maintainer로서, 나는 코드와 README가 삭제될 설계 문서를 가리키지 않게 하기를 원한다, 왜냐하면 정본이 PRD/ADR/ARCHITECTURE로 옮겨진 뒤 끊어진 참조는 오해와 stale 문서를 낳기 때문이다
- **관련 Use Cases**: UC-7
- **Acceptance Criteria**:
  - **happy**: GIVEN 이관 완료 후 저장소 WHEN `packages/stylo-native/src`(테스트 제외), `apps/benchmark`, 패키지 README를 `Phase [0-9]|docs/design|§|\bD[0-9]+\b|\bH[0-9]+\b|\bV[0-9]+\b` 패턴으로 검색하면 THEN 0건이고 `W[0-9]+` 참조는 그대로 남아 있으며 tsc·Jest·bob build가 통과한다
  - **happy**: GIVEN `docs/design` 삭제 WHEN `git log -- docs/design`을 보면 THEN 커밋 18dc754에 원문이 남아 있고 `AGENTS.md`는 새 정본 경로를 가리킨다
  - **error**: GIVEN 참조 제거로 주석의 의미가 사라지는 곳(예: hot path 연산 목록, allowlist 근거) WHEN 주석을 고치면 THEN 문서 포인터 대신 자족적 설명으로 바뀌고 코드 동작·hot path는 변하지 않는다(diff에 비주석 변경 없음)
- **Edge Cases**: 테스트 파일의 문서 참조는 범위 밖(라이브러리 src·벤치 앱·README만), 결과 JSON·summary.md의 regime 표기는 유지
- **Dependencies**: _없음_
- **Out-of-scope (이 기능 한정)**: ADR/ARCHITECTURE 본문 작성(하류 문서 영역)

#### F014 — prewarm
- **설명**: `prewarm(h, defs?)`(`stylo-native/core`만, D82): 명시적 사전 build. `defs` 생략 시 `G.definitions`의 live definition 전부(sweep 겸함), dev Proxy는 `RAW`로 unwrap. plain 키·variant table만 만들고 variant entry는 채우지 않는다. 첫 paint 이후 idle에서 호출 권장.
- **User Story**: app-developer로서, 나는 첫 theme 전환 프레임의 lazy build 비용을 미리 치를 수단을 원한다, 왜냐하면 정의가 많은 앱에서 첫 전환만 cold path를 지나기 때문이다(H2 pass라 main export는 불필요)
- **관련 Use Cases**: UC-8
- **Acceptance Criteria**:
  - **happy**: GIVEN mount된 definition 여러 개와 dark handle WHEN `prewarm(handles.dark)`를 idle에서 호출하면 THEN 각 live definition의 `slots[dark.i]`가 채워지고 이후 `store.set('dark')` 첫 전환이 build 없이 slot hit이며 variant entry는 비어 있다
  - **edge**: GIVEN 해제된 handle WHEN `prewarm`을 호출하면 THEN detached build 규칙에 따라 slot에 기록하지 않는다(dev W3)
- **Edge Cases**: module scope·렌더 중 호출은 권장하지 않음(lazy 이점 상실, 동기 빌드), S5 `dp` impl로 효과를 측정하며 판정은 noise rule
- **Dependencies**: F002
- **Out-of-scope (이 기능 한정)**: main entry export(D82)

#### F015 — hmr-redefinition
- **설명**: theme 모듈 재실행(`defineThemes` 재호출) 시 이름별 새 handle 발급 + 같은 이름의 옛 handle release + `initial` 교체 + `_current`는 `module.hot`이 있으면 이름으로 승계(없으면 initial + warn), 없으면(Jest) initial로 리셋(W8). handle rebind 없음. sheet 모듈 재실행은 새 definition push, 옛 것은 GC 후 sweep. 컴포넌트 모듈은 라이브러리 관여 없음. Jest는 `__resetForTests()`로 `G` 초기화.
- **User Story**: app-developer로서, 나는 theme 파일을 편집해도 앱을 재시작하지 않고 현재 theme가 유지되기를 원한다, 왜냐하면 Fast Refresh 중 옛 handle이 rebind되면 캐시 정합성이 깨지기 때문이다
- **관련 Use Cases**: UC-4
- **Acceptance Criteria**:
  - **happy**: GIVEN `module.hot`이 있는 Metro dev에서 dark가 current WHEN theme 모듈이 재실행되면 THEN 새 dark handle이 current가 되고 옛 handle은 `released`이며 소비자가 새 slot으로 재빌드된다
  - **edge**: GIVEN Jest `resetModules` 후 `__resetForTests()` 없이 `defineThemes` 재호출 WHEN 실행하면 THEN W8을 1회 출력하고 옛 handle을 release한 뒤 initial로 리셋한다
- **Edge Cases**: React state에 남은 옛 handle(중첩 Provider)은 detached build + W3, 옛 index가 즉시 재사용돼도 `slot.handle === h`가 막는다, 현재 이름이 새 집합에 없으면 initial로 전환 + console.warn
- **Dependencies**: F004, F005
- **Out-of-scope (이 기능 한정)**: _없음_

#### F016 — rnw-ssr-baseline
- **설명**: react-native-web/SSR v1 = "동작하되 최적화 안 됨"(D6). RNW `StyleSheet.create`를 통과해 atomic class로 등록되고 identity가 유지되며(V1·V8·V12 확인) theme당 클래스가 중복된다. SSR에서는 request-scoped `<ThemeProvider theme={handle}>`만 쓰고 `store.set`을 호출하지 않는다. Metro 밖 번들러는 `__DEV__` define 필요.
- **User Story**: app-developer로서, 나는 같은 코드가 Expo web/SSR에서도 깨지지 않고 동작하기를 원한다, 왜냐하면 RN 호환(우선순위 3)에 web 타깃이 포함되고 최적화는 뒤로 미룰 수 있기 때문이다
- **관련 Use Cases**: UC-9
- **Acceptance Criteria**:
  - **happy**: GIVEN Jest web 프로젝트(`testEnvironment: node`, RNW 0.21) WHEN `renderToString` 후 `getStyleElement()`를 검사하면 THEN themed·variant 클래스가 수집 CSS에 있고 frozen 컨테이너가 RNW create를 통과한다
  - **edge**: GIVEN Expo web export(compiler on/off) WHEN Chrome headless `--dump-dom`으로 확인하면 THEN 예제·smoke 화면이 PASS이고 `__DEV__: false`로 렌더된다
- **Edge Cases**: React 19 서버 렌더는 jsdom에서 `MessageChannel` 미정의라 web 테스트는 node 환경(SSR만), RNW `StyleSheet.create` 라우팅 최적화는 후속
- **Dependencies**: F002
- **Out-of-scope (이 기능 한정)**: RNW 최적화, web 성능 측정

#### F017 — dynamic-color-token
- **설명**: static sheet(또는 themed 키)의 값으로 `DynamicColorIOS`/`PlatformColor` 토큰을 그대로 통과시키는 레시피(D14·D34). iOS는 시스템 스킴을 재렌더 없이 따르는 컬러 전용 zero-JS 경로. Android `PlatformColor` live update와 `<Text>`에서의 동작은 미확인(V19)이며 경계를 문서에 명시한다. 시스템 스킴 추종 자체는 앱 코드(`Appearance` 리스너 → `store.set`).
- **User Story**: app-developer로서, 나는 컬러 토큰만은 재렌더 없이 시스템 스킴을 따르게 하기를 원한다, 왜냐하면 라이트/다크 컬러 전환에 JS가 개입하지 않는 경로가 iOS에 이미 있기 때문이다
- **관련 Use Cases**: UC-11
- **Acceptance Criteria**:
  - **happy**: GIVEN `DynamicColorIOS({ light, dark })` 값을 가진 static sheet WHEN iOS에서 시스템 스킴을 바꾸면 THEN 재렌더 없이 컬러가 바뀌고 `createStyleSheet`는 값을 변형하지 않는다(예제 화면 PASS)
  - **edge**: GIVEN Android `PlatformColor` 또는 `<Text>` WHEN 같은 레시피를 쓰면 THEN 동작은 미확인(V19)으로 README에 경계가 명시돼 있고 예제 화면은 '미확인'을 표시한다
- **Edge Cases**: dedupe `shallowEq2`는 토큰 객체를 값 `===`로만 비교(깊이 ≤ 2 규칙 그대로)
- **Dependencies**: F001
- **Out-of-scope (이 기능 한정)**: next-launch theming 레시피 구현(문서만)

### 4.3 보류 기능 (Deferred Features)
| 기능명 | 보류 사유 | 검토 시점 |
| --- | --- | --- |
| compound variants | v1 제외(D69). 추가는 순수 additive(`compound?: { when, style }[]`, cold path만). 기능 수는 우선순위 7이며 결합 축·배열·escape hatch로 대체 가능. | 사용자 수요가 생기고 선언 순서 우선 규칙을 문서화할 수 있을 때(후속 minor) |
| 런타임 차원(fontScale·breakpoint·safe-area insets) | D5: v1 theme factory 입력에서 제외. 명시적 두 번째 캐시 차원 설계가 필요하며 v1은 사용자 코드(`useWindowDimensions`)로 처리. | RN core의 ShadowTree 조건부 스타일(RFC #1010) 방향이 정리된 뒤 |
| positional variant overload | H3 pass로 불필요(D82). `VariantFnOf<D>`가 유일한 확장 지점으로 확보돼 있다. | 실기기 S4 compiler off 재확인에서 d vs a가 노이즈 밖으로 나올 때 |
| ESLint 플러그인(module-scope 선택, non-hook 인자, non-use wrapper) | D34 로드맵. 자료구조·타입으로 막을 수 없는 오용의 정적 방어이나 v1 범위 밖. | V2·V20(rules-of-hooks·member-call hook 처리) 확인 문서화 후 |
| V2/V20 eslint 확인 문서화 | 결정 영향 없는 문서화 단계 항목(두 템플릿 기본 eslint 설정·`isHook` 처리 확인). | ESLint 플러그인 검토 시 함께 |
| FinalizationRegistry | D40: WeakRef 배열 + sweep으로 충분. Hermes 260318099(RN 0.88+)부터 가용하나 채택 계획 없음. | peer 하한이 RN 0.88 이상으로 올라갈 때 |
| native ShadowTree accelerator(별도 패키지) | D9·D34: zero-re-render가 hard requirement가 될 때만, 좁은 peer·scoped Metro redirect·commit hook을 가진 별도 패키지로. | 실기기 gate가 발동하고 pure JS로 해소 불가할 때 |
| `VariantFn` 정밀 반환형 | 현재 `Style` 유니언. 축별 정확 타입은 `VariantFn` 한 곳만 바꾸는 후속 minor. | `ImageStyle`→`StyleProp<ViewStyle>` 호환 이슈가 보고될 때 |
| codemod(1단계 기계적, 2단계 반자동) | D70: 1단계는 import 교체, 2단계는 '컴파일 에러 수를 줄이는 도구'. v1은 가이드만. | 마이그레이션 요청이 누적될 때 |
| `createStylo` factory(theme 타입 (a)) | D62: module augmentation 단일. 레지스트리가 프로세스당 1개라 factory의 이점이 성립하지 않으며 type-only wrapper로 non-breaking 추가 가능. | theme 타입 여러 개가 필요한 실제 사례가 나올 때 |
| 1.0.0 승격 | 0.1.0 유지. 4-device 결과(S3·S4·S9·gate·dedupe·positional 판정)를 기록한 뒤 사용자가 수동으로 bump·publish. | phase `4-device` 완료 후 |

---

## 5. 정보 구조 (Surface Map / Information Architecture)

### 5.1 Web Surfaces
_해당 없음_

### 5.2 Mobile Surfaces
| Path | Name | Description | Implements | Access | Group |
| --- | --- | --- | --- | --- | --- |
| / | example index | 예제 앱 진입. 9개 관용구 화면 목록과 각 화면의 PASS/FAIL 요약을 보여준다. | example-app | app-developer | apps/example |
| /static | static | `createStyleSheet(obj)` static sheet 관용구. identity·frozen·variants in-place 교체를 자체 검증한다. | static-sheet, example-app | app-developer | apps/example |
| /themed | themed | `createStyleSheet(factory)` + `useStyles` 관용구. slot hit·dedupe 공유·fallback initial을 검증한다. | themed-sheet-selector, example-app | app-developer | apps/example |
| /variants | variants | enum/boolean 축·defaults·`Pressable` pressed 축 관용구. entry identity와 미선언 값 default를 검증한다. | declared-variants, example-app | app-developer | apps/example |
| /theme-switch | theme-switch | `store.set`과 `Appearance` 추종 관용구. 전환 후 상태 유지와 되돌린 sheet identity를 검증한다. | theme-store-bridge, example-app | app-developer, end-user | apps/example |
| /user-theme | user-theme | `createTheme`/`releaseTheme` 관용구. accent 확정 시 생성·전환·이전 handle 해제와 W4/W5 조건을 검증한다. | dynamic-user-themes, example-app | app-developer, end-user | apps/example |
| /dynamic-color | dynamic-color | `DynamicColorIOS`/`PlatformColor` 토큰 레시피. iOS 시스템 스킴 추종을 확인하고 Android/Text는 미확인으로 표시한다. | dynamic-color-token, example-app | app-developer | apps/example |
| /class-component | class-component | `ThemeContext` + `resolveStyles` 관용구. class component가 같은 slot을 읽고 전환을 따르는지 검증한다. | themed-sheet-selector, example-app | app-developer | apps/example |
| /migration | migration | `StyleSheet.create` before/after 병치. static 1단계와 themed 2단계 결과를 나란히 보여준다. | static-sheet, themed-sheet-selector, example-app | app-developer | apps/example |
| /modal-check | modal-check | 오버레이 화면(`Modal`)과 `enableFreeze` 아래에서 `useStyles` 소비자가 theme 전환을 놓치지 않는지(V21) 검증한다. | theme-store-bridge, example-app | app-developer | apps/example |
| benchmark://smoke | smoke | 벤치 앱 smoke 화면. 라이브러리 자체 검증 13개를 실행해 `STYLO_SMOKE` 로그와 PASS/FAIL 텍스트를 노출한다. | benchmark-harness-and-gates | maintainer | apps/benchmark |
| benchmark://bench | bench | 벤치 scenario 실행 화면. `EXPO_PUBLIC_BENCH_*` 환경변수로 자동 실행·부분 실행하고 `STYLO_BENCH` 줄을 수집기에 POST한다. | benchmark-harness-and-gates, competitor-bench, device-measurement-and-verdicts | maintainer | apps/benchmark |

### 5.3 Backend Surfaces (Endpoint Groups)
_해당 없음_

---

## 6. Surface 상세 (Surface Details)

### 6.1 example index
> **구현 기능**: F011 | **접근 권한**: app-developer | **플랫폼**: Mobile

| 항목 | 내용 |
| --- | --- |
| 역할 (Purpose) | 관용구 화면 9개로 이동하는 진입점이자 전체 PASS/FAIL 요약 |
| 진입 경로 (Entry Path) | / |
| 사용자 행동 (User Actions) | 화면 목록에서 하나를 골라 이동한다. 각 화면의 최근 검증 결과를 본다 |
| 핵심 요소 (Key Elements) | 화면 목록(이름 + 관용구 한 줄 설명 + PASS/FAIL 배지), 현재 theme 이름, compiler on/off 표시 |
| 표시 데이터 (Data Displayed) | 화면별 검증 상태, 현재 ThemeHandle 이름, `__DEV__`·Hermes·compiler 여부 |
| 다음 이동 (Next Navigation) | 각 관용구 화면(Expo Router 경로) |
| 빈 상태 (Empty State) | 아직 열지 않은 화면은 '미검증'으로 표시 |
| 에러 상태 (Error State) | 라이브러리 초기화 실패(예: `defineThemes` 누락 W25)는 에러 텍스트로 표시 |
| 접근 제어 (Access Control) | 없음(로컬 예제 앱) |

### 6.2 theme-switch
> **구현 기능**: F004, F011 | **접근 권한**: app-developer, end-user | **플랫폼**: Mobile

| 항목 | 내용 |
| --- | --- |
| 역할 (Purpose) | `store.set` 수동 전환과 `Appearance` 시스템 스킴 추종 관용구 시연 + 자체 검증 |
| 진입 경로 (Entry Path) | /theme-switch |
| 사용자 행동 (User Actions) | light/dark 전환을 요청한다. 시스템 스킴 추종을 켜고 끈다. 텍스트 입력 후 전환해 상태 유지를 확인한다 |
| 핵심 요소 (Key Elements) | 현재 theme 이름, 전환 컨트롤, 시스템 추종 스위치, 텍스트 입력 필드, 검증 결과 텍스트(PASS/FAIL) |
| 표시 데이터 (Data Displayed) | 현재 handle 이름, 전환 횟수, 되돌린 sheet identity 검증 결과, 입력 상태 유지 여부 |
| 다음 이동 (Next Navigation) | index로 복귀 |
| 빈 상태 (Empty State) | 해당 없음(항상 initial theme로 렌더) |
| 에러 상태 (Error State) | 미등록 이름 전환 시도 시 dev W7 발생을 표시하고 theme는 유지 |
| 접근 제어 (Access Control) | 없음 |

### 6.3 user-theme
> **구현 기능**: F005, F011 | **접근 권한**: app-developer, end-user | **플랫폼**: Mobile

| 항목 | 내용 |
| --- | --- |
| 역할 (Purpose) | 사용자 accent로 `createTheme` → `store.set` → 이전 handle `releaseTheme` 관용구 시연 + 자체 검증 |
| 진입 경로 (Entry Path) | /user-theme |
| 사용자 행동 (User Actions) | accent 값을 고르고 확정한다. 이전 사용자 theme 해제를 확인한다. 현재 theme 해제를 시도해 거부를 확인한다 |
| 핵심 요소 (Key Elements) | accent 선택 컨트롤, 적용 결과 카드, live handle 수, 검증 결과 텍스트 |
| 표시 데이터 (Data Displayed) | 현재 handle 이름/index, 해제된 handle 수, free list 재사용 여부, W4/W5 발생 여부 |
| 다음 이동 (Next Navigation) | index로 복귀 |
| 빈 상태 (Empty State) | 사용자 theme가 없으면 initial theme 표시 |
| 에러 상태 (Error State) | `defineThemes` 누락(W21)·중복 이름(W24)은 dev throw 메시지 표시 |
| 접근 제어 (Access Control) | 없음 |

### 6.4 modal-check
> **구현 기능**: F004, F011 | **접근 권한**: app-developer | **플랫폼**: Mobile

| 항목 | 내용 |
| --- | --- |
| 역할 (Purpose) | 오버레이 화면과 `enableFreeze(true)` 아래에서 `useStyles` 소비자가 전환을 놓치지 않는지(V21) 확인 |
| 진입 경로 (Entry Path) | /modal-check |
| 사용자 행동 (User Actions) | 오버레이 화면을 열고 theme를 전환한다. 다른 화면을 위에 쌓아 frozen 상태에서 전환 후 돌아온다 |
| 핵심 요소 (Key Elements) | 오버레이 열기 컨트롤, 오버레이 안 themed 카드, 스택 쌓기 컨트롤, 검증 결과 텍스트 |
| 표시 데이터 (Data Displayed) | 오버레이 안 렌더 횟수, frozen 화면 복귀 후 sheet identity, PASS/FAIL |
| 다음 이동 (Next Navigation) | index로 복귀 |
| 빈 상태 (Empty State) | 해당 없음 |
| 에러 상태 (Error State) | 전환을 놓치면 FAIL과 함께 어느 소비자가 stale인지 표시(V21 미확인 근거) |
| 접근 제어 (Access Control) | 없음 |

### 6.5 bench
> **구현 기능**: F009, F012 | **접근 권한**: maintainer | **플랫폼**: Mobile

| 항목 | 내용 |
| --- | --- |
| 역할 (Purpose) | scenario 실행과 결과 전송(자동 실행 또는 수동 선택) |
| 진입 경로 (Entry Path) | benchmark://bench |
| 사용자 행동 (User Actions) | scenario를 선택해 실행하거나 `EXPO_PUBLIC_BENCH_AUTORUN=1`로 전체 자동 실행한다. 진행 상황과 마지막 결과 요약을 본다 |
| 핵심 요소 (Key Elements) | scenario 선택 줄, 진행 표시, `STYLO_BENCH` 마지막 줄 요약, 환경 정보(regime, compiler, commit) |
| 표시 데이터 (Data Displayed) | scenario별 라운드 진행, primary metric median(화면 내 참고, 문서 전재 금지), `check` 결과, 수집기 응답 |
| 다음 이동 (Next Navigation) | smoke 화면 |
| 빈 상태 (Empty State) | 수집기 미연결 시 로그 전용 모드로 실행 |
| 에러 상태 (Error State) | POST 실패 시 재시도 없이 로그에 남기고 계속(`ingest`로 나중에 수집) |
| 접근 제어 (Access Control) | 없음(로컬 벤치 앱) |

---

## 7. 데이터 모델 (Data Model)

### 7.1 엔티티 정의 (Entity Definitions)

#### Registry
_프로세스 전역 `G` = `globalThis[Symbol.for('stylo-native/1')]`(major당 1개). core/adapter의 모든 모듈 인스턴스가 로드 시 1회 `const G`에 캡처하고 hot path는 symbol 키를 읽지 않는다. 패키지 중복 설치·레지스트리 2개·HMR에서 공유된다._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| nextIndex | number | 단조 증가, 감소 없음 | 다음 theme index. free list가 비었을 때만 사용 |
| freeIndices | number[] | LIFO | `releaseTheme`가 push, `allocIndex`가 pop → 낮은 index 재사용, `slots` 밀집 유지 |
| definitions | WeakRef<ThemedSheet>[] | raw 인스턴스(Proxy 아님) | live themed sheet 목록. 순회 시 dead ref를 제자리에서 sweep |
| pushesSinceSweep | number | 정책값 64 도달 시 sweep 후 0 | definition push 카운터 |
| store | ThemeStore \| undefined | `defineThemes`가 1회 생성 | 단일 ThemeStore |
| context | unknown(React Context) | adapter가 lazy 생성, 중복 copy는 재사용 | `ThemeContext` 객체(값 `ThemeHandle \| null`) |
| ThemedDef | class ctor | 첫 로더가 등록, 이후 로더는 채택 | `ThemedSheet` 런타임 brand 클래스 슬롯(옛 이름 `ThemedDef`는 슬롯 키에만 남음) → 두 copy에서도 `instanceof` 성립 |
| ThemeHandle | class ctor | 첫 로더가 등록 | `ThemeHandle` 클래스 슬롯(W23 `instanceof`) |
| version | string | 로더 간 불일치 시 dev W18 1회 | 레지스트리를 만든 패키지 버전 |
| dev | DevState \| null | release에서 null | dev 전용 상태 |

#### ThemeStore
_`defineThemes(themes, initial)`가 돌려주는 단일 객체 `{ initial, get, set, subscribe }`. 내부 `_current`/`_names`/`_listeners`는 cold path만(Map/Set은 hot path에 없음). `set`: 문자열은 `_names` 해석, released handle 무시(W6), 동일 handle no-op, 리스너에 handle 전달. 라이브러리는 렌더 중 `get()`을 호출하지 않는다._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| initial | ThemeHandle | 해제 불가(W4). HMR 재정의 시 새 initial로 교체 | no-Provider fallback과 dedupe canonical 기준 |
| _current | ThemeHandle | @internal | 현재 theme. `get()`이 반환. 렌더 중 읽지 않음 |
| _names | Map<string, ThemeHandle> | @internal, 이름 유일(W24) | 이름 → handle(`defineThemes` 키 + 이름 있는 `createTheme`) |
| _listeners | Set<(h: ThemeHandle) => void> | @internal. root Provider 1개가 정상(0이면 dev W19) | `subscribe` 리스너 |

#### ThemeHandle
_theme 객체를 가리키는 불변 handle(고정 필드 순서 → 단형 hidden class). 캐시 키는 theme 객체가 아니라 handle이다._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| i | number | @internal. live handle 간 유일, release 후 재사용 | theme index = `def.slots` 슬롯 번호 |
| name | string \| null | 익명이면 null | `defineThemes` 키 또는 `createTheme(obj, name)`의 이름 |
| theme | StyloTheme | 사용자 객체 그대로(복사·freeze 없음). dev: initial과 key-set parity(W9) | factory 입력 |
| released | boolean | 공개 타입 readonly. `releaseTheme`/HMR 재정의만 true로 씀 | 해제 여부. hot path에서는 읽지 않음(miss 경로·`store.set`에서만) |

#### ThemedSheet
_`createStyleSheet(factory)`의 반환(themed sheet, definition). private 멤버 class brand + 공개 phantom `__r`(둘 다 런타임 필드 없음, 4필드 고정 shape). identity이며 자기 캐시(`slots`)를 소유. dev에서는 allowlist Proxy로 감싸 반환._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| __r | R (phantom, optional) | 런타임 필드 없음(D76) | `ThemedSheet<A>`↔`<B>` 상호 할당 차단용 공변 타입 파라미터 노출 |
| factory | (t: StyloTheme) => object | @internal. 순수 함수, 매 호출 fresh 리터럴(W11) | theme → raw sheet |
| slots | Array<ThemeSlot \| undefined> | @internal. index = `handle.i`, holey 허용, delete 금지(undefined 대입만) | theme별 캐시 |
| canonical | ThemeSlot \| undefined | @internal. === `slots[store.initial.i]`. release/HMR 재정의 시 undefined | dedupe 기준 slot |
| meta | DefMeta \| undefined | @internal. 첫 build에서 확정, theme 독립 | 키·kind·variant shape |

#### ThemeSlot
_`def.slots[h.i]`의 원소. 첫 선택(`buildSlot`)에서 생성되어 `releaseTheme`/HMR 재정의까지 산다. `sheet` identity는 slot 수명 동안 고정._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| handle | ThemeHandle | hot path 정합성 비교 `slot.handle === h` | 소유 handle |
| sheet | object (R) | dev에서 컨테이너 `Object.freeze`. 같은 def의 모든 theme이 같은 key 순서로 조립 | plain 키: `StyleSheet.create` 통과 객체 또는 canonical 공유 객체 / variant 키: closure / function 키: 그대로 |
| tables | readonly VariantTable[] | `meta.shapes`와 평행. sheet 열거로 도달 불가(closure 내부) | variant 키별 table |

#### DefMeta
_factory 결과에서 파생한 theme 독립 메타. 모든 theme에서 key·kind·shape가 같아야 한다(dev W12)._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| keys | readonly string[] | own key 순서. > 정책값 64면 dev W17 | sheet 키 순서 |
| kind | readonly (0 \| 1 \| 2)[] | keys와 평행 | 0 plain style, 1 variant, 2 function(escape hatch) |
| shapes | readonly VariantShape[] | variant 키만, keys 순서 | variant shape 목록 |

#### VariantShape
_def당 variant 키당 1개, theme 독립(canonical build에서 파생). mixed-radix index의 자릿수 정의._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| axes | readonly string[] | 선언 순서 = `Object.keys(decl.axes)` | 축 이름 |
| isBool | readonly boolean[] | 선언 키 ⊆ {'true','false'} | boolean axis 여부 |
| values | readonly (readonly string[])[] | bool axis는 ['false','true'] | 축별 값 목록(ordinal = 위치) |
| ord | readonly (Record<string, number> \| null)[] | `Object.create(null)` 기반, bool은 null | 값 → ordinal |
| stride | readonly number[] | stride[j] = Π_{k>j} card[k], stride[last] = 1 | mixed-radix 자릿수 가중치 |
| defaultOrd | readonly number[] | bool 기본 0(false), enum 기본 첫 선언값 또는 `defaults` | 축별 기본 ordinal |
| defaultIndex | number | Σ defaultOrd[j]·stride[j] | 인자 없는 호출의 index |
| size | number | Π card. > 정책값 256이면 dev W14 | 조합 수 = entries 길이 |

#### VariantTable
_(def, handle, variant 키)당 1개. closure가 소유하며 sheet에서 열거되지 않는다._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| shape | VariantShape | theme 독립 공유 | index 계산 규칙 |
| base | Style \| undefined | 이 theme의 값 | 모든 entry의 바닥 |
| axisStyles | readonly (readonly Style[])[] | [axis][ordinal]. bool 누락 브랜치는 공유 상수 EMPTY(frozen {}) | 이 theme의 축별 style |
| entries | Array<Style \| undefined> | length = size, holey, lazy. 배열은 freeze하지 않음 | index별 entry 캐시 |

#### Entry
_variant table의 index별 lazy 캐시 원소. base → 축 선언 순서 assign → canonical 같은 index와 `shallowEq2` 공유 → fresh면 `StyleSheet.create({ e }).e`. identity는 (def, handle, index)당 고정._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| index | number | mixed-radix, 작은 정수(HV32 boxing 없음) | `entries` 위치 |
| style | Style | dev frozen. canonical 공유 객체이거나 create 통과 객체 | 반환되는 단일 style 객체 |

#### DevState
_`G.dev`(release에서 null). def/handle 객체에 필드를 붙이지 않기 위해 WeakMap/WeakSet으로 보관._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| providerMountedOnce | boolean | W19 arming | Provider가 한 번이라도 mount됨 |
| themedRenderedOnce | boolean | W19 arming | themed `useStyles`가 Provider 없이 1회 실행됨 |
| defConstructions | number | > 정책값 500이면 W13 | themed definition 생성 카운터 |
| liveCreated | number | > 정책값 64면 W20 | 미해제 `createTheme` handle 수 |
| warned | Set<string> | 1회 경고 키 | 출력된 메시지 키 |
| warnedObjects | WeakMap<object, Set<string>> | 인스턴스당 1회(W22·W26) | 객체별 경고 키 |
| lastRaw | WeakMap<object, object> | W11 감지 | def → 직전 factory 반환 |
| createdHandles | WeakSet<object> | liveCreated 감산 판정 | `createTheme`로 만든 handle |
| defIds | WeakMap<object, number> | W1/W14/W15/W16/W17 키 | raw def → dev id |
| staticSeq | number | W14 키 | static sheet dev 일련번호 |

#### BenchResultFile
_`apps/benchmark/results/<platform>-<deviceKind>-<regime>[-compiler-off]-<yyyymmdd>.json`. 이후 회귀 테스트의 baseline. 같은 이름이면 scenario 단위로 덮어쓴다._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| schemaVersion | number | 현재 1 | 결과 스키마 버전 |
| platform | 'ios' \| 'android' \| 'web' |  | 플랫폼 |
| deviceKind | 'simulator' \| 'emulator' \| 'device' |  | 기기 종류 |
| regime | 'release' \| 'dev' | 파일명·판정에 필수 | 빌드 regime(compiler는 별도 필드) |
| compiler | 'on' \| 'off' | off면 파일명에 `-compiler-off` | React Compiler 상태 |
| date | string(yyyymmdd) | 로컬 날짜 | 측정일 |
| commit | string \| null | git short hash | 수집 시점 커밋 |
| collectedAt | string(ISO) |  | 수집 시각 |
| env | object | 앱이 런타임에 수집(os, deviceName, executionEnvironment, rn, react, expo, hermes, newArch, dev, compilerOn, commit, statsKeys) | 환경 정보 |
| scenarios | Record<string, Scenario> | 키 = scenario id(S1…S11, H7/H10/H11/H12) | scenario 결과 |

#### Scenario
_결과 파일의 scenario 하나. `compare[]`가 noise rule 판정 대상 쌍과 gate/H 태그를 정의한다._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| v | number | scenario 스키마 버전 |  |
| scenario | string | S1…S11 / H7·H10·H11·H12 | scenario id |
| title | string |  | 제목 |
| unit | 'ms' \| 'ns' \| 'bytes' |  | primary metric 단위(문서 전재 금지) |
| primary | string | metrics 키 중 하나(render, total, second, …) | 판정에 쓰는 metric |
| lowerIsBetter | boolean |  | 방향 |
| config | { warmup, rounds } | 기본 2 + 10(S8 0+3, S7 0+1) | 라운드 설정 |
| compare | { target, baseline, metric, tag }[] | tag 예: `parity`, `gate1/H1`, `gate2/H3`, `gate3/H2 second switch`, `H4 dedupe off vs on`, `delta(report only)` | 비교 쌍 |
| impls | Record<string, { label, samples: Sample[] }> | a/b/c/d/ds/dp/dn/dt/dtr 등 | 구현별 표본 |
| env / startedAt / durationMs / receivedAt | object / ISO / number / ISO |  | 실행 메타 |

#### Sample
_impl의 라운드 1회 표본. `collect.mjs`가 median·p95(선형 보간)·부호 일관성을 계산한다._

| 필드 | 타입 | 제약 | 설명 |
| --- | --- | --- | --- |
| round | number | 0..rounds−1 | 라운드 번호 |
| metrics | Record<string, number> | primary 포함 | 측정값 |
| steps | number[] | 단계형 scenario만(S3·S4·S5) | tick/flip/switch별 값 |
| alloc | Record<string, number> \| null | `HermesInternal.getInstrumentedStats()` 델타(S6) | 할당·GC 델타 |
| check | boolean | compiler on/off 정확성 게이트 | 렌더 값 검증 결과 |
| note | string |  | 비고 |

### 7.2 엔티티 관계 (Entity Relationships)
- Registry 1 — 0..1 ThemeStore(`G.store`, `defineThemes` 1회). Registry 1 — * ThemedSheet(WeakRef 목록, sweep으로 dead ref 제거).
- ThemeStore 1 — * ThemeHandle(`_names`, `initial`, `_current`). ThemeHandle은 theme 객체를 참조하되 소유·복사하지 않는다.
- ThemedSheet 1 — * ThemeSlot(`slots[handle.i]`, holey). ThemedSheet 1 — 0..1 DefMeta(첫 build에서 확정). ThemedSheet.canonical → `slots[store.initial.i]`.
- ThemeSlot 1 — 1 ThemeHandle(소유, 정합성 비교). ThemeSlot 1 — * VariantTable(`meta.shapes`와 평행).
- DefMeta 1 — * VariantShape(variant 키 순서). VariantTable * — 1 VariantShape(theme 간 공유). VariantTable 1 — * Entry(index별 lazy).
- Entry는 canonical table의 같은 index Entry와 객체를 공유할 수 있다(dedupe, `shallowEq2`).
- root ThemeProvider 1 — 1 ThemeStore(구독). ThemeContext 값 = ThemeHandle | null → `useStyles` 소비자가 ThemedSheet.slots에서 ThemeSlot을 고른다.
- DevState 1 — 1 Registry(`G.dev`, release null).
- BenchResultFile 1 — * Scenario(키 = id). Scenario 1 — * impl, impl 1 — * Sample. Scenario.compare[]는 impl 쌍을 참조한다. 파일은 regime·deviceKind·compiler·date로 식별되며 같은 regime·같은 기기끼리만 비교한다.

### 7.3 데이터 저장 전략 (Data Storage Strategy)
- **서버**: 없음(순수 클라이언트 라이브러리, 서버 컴포넌트·네트워크 없음). SSR은 request-scoped `<ThemeProvider theme={handle}>`로 프로세스 전역 store를 쓰지 않는다.
- **클라이언트**: 프로세스 전역 `globalThis[Symbol.for('stylo-native/1')]` 슬롯 하나(major당 1개)에 Registry(카운터·free list·definitions·store·context·클래스·version·dev)를 둔다. 영속 저장 없음(next-launch theming은 앱 레시피).
- **캐시**: definition이 소유하는 slot/table/entry(모듈 수명; `releaseTheme`/HMR 재정의로 slot 단위 무효화, 사용자 모듈이 def를 놓으면 WeakRef라 함께 GC). 벤치 결과 JSON은 `apps/benchmark/results/`(regime 표기 파일명, baseline).

### 7.4 도메인 용어집 (Ubiquitous Language)
| 용어 | 정의 | 통합된 동의어 |
| --- | --- | --- |
| static sheet | `createStyleSheet(obj)`의 결과. `StyleSheet.create` 통과 객체 그 자체(identity). variants 키만 in-place로 closure 교체. | 정적 sheet |
| themed sheet | `createStyleSheet(factory)`의 결과. `factory`, `slots[]`, `canonical`, `meta`를 소유하는 brand 클래스 인스턴스(런타임 클래스명 `ThemedSheet`; 옛 이름 `ThemedDef`는 전역 슬롯 키에만 남음). | definition, def, ThemedSheet, ThemedDef |
| theme | 사용자 theme 객체(복사·freeze 없음). factory 입력이며 augmented `StyloTheme` 타입. | _해당 없음_ |
| ThemeHandle | `{ i, name\|null, theme, released }`. `i`는 theme index(= 슬롯 번호, LIFO free list 재사용). 캐시 키. | handle, theme index |
| ThemeStore | `defineThemes(themes, initial)`가 돌려주는 단일 객체 `{ initial, get, set, subscribe }`. 'setTheme'이라는 이름은 쓰지 않는다(= `store.set`). | store |
| slot | `def.slots[h.i]` = `{ handle, sheet, tables }`. 첫 선택에서 생성, release/HMR 재정의까지 산다. | ThemeSlot |
| entry | variant table의 index별 lazy 캐시 원소(단일 frozen style 객체). | variant entry |
| variants | `variants({ base?, axes, defaults? })` 선언. 적용 순서 base → 축 선언 순서(뒤가 덮음). 인자는 객체 리터럴만. | 선언형 variants, VariantDecl |
| axis | variants의 축. enum axis(키 = 값, 선언 순서 = ordinal) 또는 boolean axis. | 축 |
| ordinal | 축 값의 정수 순번(values 위치). 기본값은 defaultOrd. | _해당 없음_ |
| mixed-radix index | `idx = Σ ordinal_j × stride_j`. entries 배열 위치. 피연산자는 작은 정수. | variant index |
| boolean axis | 선언 키 ⊆ {'true','false'}인 축. `false` 브랜치 `{}` 합성, 기본값 false, `Args<A>`에서 `boolean`. | _해당 없음_ |
| compound variants | 여러 축이 동시에 일치할 때 적용되는 style. v1 제외(D69), 추가는 additive. | _해당 없음_ |
| escape hatch | sheet 값이 함수인 키. 라이브러리 캐시 없음, 매 렌더 실행, 결과 dev freeze, 순수 함수여야 함. | 함수 값 키 |
| bridge | root `ThemeProvider` 1개가 store를 구독(useState + useLayoutEffect + 구독 후 재확인)해 Context로 handle을 내려보내는 경로. | root Provider 구독 |
| fallback | Provider 없을 때 `store.initial`을 쓰는 것. 렌더 중 `store.get()` 금지. | no-Provider fallback |
| canonical | registry `initial` theme의 slot(`def.canonical`). dedupe 기준. 없으면 initial slot을 먼저 build. | _해당 없음_ |
| dedupe | 다른 theme의 plain 키·entry가 canonical과 구조적으로 같으면(`shallowEq2`, 깊이 ≤ 2, 함수 제외) 객체를 공유하는 것. 기본 on, 실기기 90% 재판정 대상(D78). | 구조적 dedupe, shallowEq2 공유 |
| hot path | themed `useStyles` 진입·variant 호출. release 할당 0, Proxy/Map/Symbol 키/computed string(축 제외) 없음. | warm path |
| cold path | build/fill/dedupe/sweep/HMR/`store.set` 등 hot path 밖의 경로. Map/Set·할당 허용. | _해당 없음_ |
| dev message | `[stylo]` 접두 dev 전용 진단 W1~W26(W26은 이번 추가). throw는 7종(W10·W11·W12·W21·W23·W24·W25). W 번호는 코드 카탈로그. | W1~W26, [stylo] 진단 |
| dev Proxy | dev 전용 themed sheet 래퍼. allowlist·symbol 통과, 그 외 문자열 키는 W1 1회 + `undefined`, non-throwing. release에 없음. | _해당 없음_ |
| detached build | 해제된 handle로 선택 시 캐시에 기록하지 않는 재빌드(매 렌더). dev W3 1회. | _해당 없음_ |
| sweep | `G.definitions`의 dead WeakRef 제거. `releaseTheme`·`prewarm`·64번째 push(정책값)에서만. | _해당 없음_ |
| prewarm | 명시적 사전 build(`/core`만). variant entry는 채우지 않음. | _해당 없음_ |
| HMR 재정의 | theme 모듈 재실행 시 새 handle 발급 + 옛 handle release + `_current` 승계(rebind 없음). | theme 모듈 재실행 |
| regime | 측정 환경 태그: `ios-simulator-release`, `ios-simulator-release-compiler-off`, `android-emulator-release`, `ios-simulator-dev`, `ios-device-release`(실기기, 아직 없음), `host`(tsc). 수치는 regime 없이 쓰지 않는다. | 측정 환경 |
| 실기기 | `ios-device-release` regime(iPhone release 본 측정, D77). 아직 수치 없음. 4-device phase에서 측정. | device regime, iPhone 실기기 |
| gate | 재검토 게이트 3개: S3 d vs b `total`, S4 d vs a `total`, S5 d vs b `second`. 시뮬레이터/에뮬레이터 release에서 모두 미발동(D81). | 재검토 게이트 |
| noise rule | 부호 일관성 ≥ 9/10 AND \|Δ\| > max(p95−median)일 때만 '노이즈 밖'. 그 외 '노이즈 이내'. | 노이즈 이내/밖 판정 |
| baseline | 둘: a = plain StyleSheet(delta 보고만), b = StyleSheet + useContext + useMemo(parity 주장 대상). | baseline a, baseline b, 기준선 |
| hypothesis | H1~H14. 판정은 pass/fail/부분/미측정 + regime. | H1~H14, 가설 |
| verification item | V1~V21. 상태는 확인됨/부분/미확인. | V1~V21, 검증 필요 항목 |
| decision | D1~D83, 변경 금지. ADR이 통합한다. | D1~D83, 확정 결정 |
| policy value | 측정이 아닌 임의 상수: sweep 64, defConstructions 500, variant size 256, sheet keys 64, live themes 64. tsc 예산 1.5배도 정책 기준. | 정책값 |
| scenario | 벤치 scenario: S1 creation, S2 mount, S3/S3p/S3t rerender, S4 variant, S5 theme switch, S6 alloc, S7 retention, S8 startup, micro H7/H10/H11/H12; 신규 S9 dedupe-90, S10 reanimated, S11 nav-stack. | 벤치 시나리오, S1~S11 |
| useStyles | themed sheet 선택기 hook. 미리 계산된 per-theme sheet를 선택만 하고 build하지 않는다(첫 선택 lazy build 제외). | 선택기 hook, selector hook |
| 벤치 하네스 | `apps/benchmark`와 그 하네스 코드(`packages/bench-harness`로 분리 예정). | 벤치 앱, apps/benchmark, bench-harness |
| 경쟁 벤치 | NativeWind/Unistyles를 각자 앱에서 같은 하네스로 측정(앱 내 baseline a 대비 상대 비교만). | apps/bench-nativewind, apps/bench-unistyles |
| Registry | 전역 `G` = `globalThis[Symbol.for('stylo-native/1')]`. | G, 전역 슬롯 |

---

## 8. Backend 명세 (Backend Specifics)

_이 프로젝트는 Backend를 포함하지 않습니다._

---

## 9. Mobile 명세 (Mobile Specifics)

### 9.1 필수 권한
_없음_

### 9.2 플랫폼 차이 (iOS / Android)
| 기능 | iOS | Android |
| --- | --- | --- |
| 컬러 토큰 zero-JS 경로(`DynamicColorIOS`/`PlatformColor`) | `DynamicColorIOS` 값이 static sheet를 그대로 통과해 시스템 스킴을 재렌더 없이 따른다(컬러 한정, D14) | `PlatformColor` live update와 `<Text>`에서의 동작은 미확인(V19). 문서에 경계 명시, 시스템 스킴 추종은 앱 코드(`Appearance` → `store.set`) |
| `__DEV__` 정의 | Metro(RN CLI·Expo)가 리터럴로 인라인해 release 번들에서 dev 모듈 제거 | 동일. RNW를 Metro 밖(webpack/Vite/Next.js)에서 쓸 때만 번들러 define 필요 |
| Hermes 값 표현 | HV64(메모리 특성은 가설, S7 iOS/Android theme당 할당 비율 차이는 결과 JSON에만) | HV32: non-int32 double boxing(mixed-radix index는 작은 정수라 boxing 없음). 실기기 측정은 v1 범위 밖(D77) |
| 벤치 빌드·수집 | `expo run:ios --configuration Release`(시뮬레이터/실기기), 수집기 host LAN IP | Gradle `assembleRelease -PreactNativeArchitectures=arm64-v8a` → `adb install`, 수집기 `10.0.2.2`, `usesCleartextTraffic` |
| React Compiler | on(Expo 기본) 성능 매트릭스 + off 정확성 게이트(D77) | on만(에뮬레이터 참고 측정) |

### 9.3 오프라인 및 동기화 전략
- **Storage**: 해당 없음(라이브러리, 영속 저장·네트워크 없음). 벤치 결과는 로컬 파일(`apps/benchmark/results/`)
- **Conflict Resolution**: 해당 없음
- **Network State**: 해당 없음. 벤치 앱은 수집기 미연결 시 로그 전용으로 동작하고 `ingest`로 나중에 수집

### 9.4 푸시 알림
_없음_

---

## 10. 보안 및 인가 (Security & Authorization)

### 10.1 인증 (Authentication)
- **방식**: 없음(라이브러리, 사용자 계정 없음)
- **제공자**: 없음
- **토큰 라이프사이클**: 해당 없음

### 10.2 인가 (Authorization / RBAC)
| 적용 지점 | 방법 |
| --- | --- |
| 패키지 공개 표면 | `@internal` + `stripInternal`로 내부 필드를 `.d.ts`에서 제거, deep import는 `exports`로 차단, dev Proxy allowlist로 themed 키 직접 접근 차단(dev) |
| npm publish·1.0.0 승격 | 자동화 없음. 사용자가 수동 실행(npm 미로그인 상태 유지) |

### 10.3 데이터 접근 범위 (Data Access Scoping)
| 역할 | 범위 |
| --- | --- |
| app-developer | 공개 API·타입만. `__resetForTests`·`__setDedupe`·`prewarm`은 `stylo-native/core`(테스트·내부 용도) |
| maintainer | 소스·벤치·결과 JSON·배포 준비 전체(D1~D83 범위 내) |
| end-user | 없음(앱을 통한 간접 경험) |

---

## 11. 비기능 요구사항 (Non-Functional Requirements)

> 모든 항목은 **기술적 contract**입니다. KPI/DAU/전환율 등 비즈니스 성과 약속은 포함되지 않습니다.

### 11.1 성능 (Performance)
- themed `useStyles` 렌더당 비용은 baseline b(StyleSheet + useContext + useMemo)와 noise rule 이내여야 한다(gate S3 d vs b `total`, H1). 판정: ios-simulator-release pass, ios-simulator-release-compiler-off pass, android-emulator-release pass, ios-device-release 미측정. baseline a 대비 delta는 보고만 하고 주장하지 않는다.
- variant 호출(객체 인자, computed string 축 읽기)은 손으로 쓴 배열(baseline a)과 noise rule 이내여야 한다(gate S4 d vs a `total`, H3). 판정: 세 참고 regime pass(주의: compiler off의 median 차이는 실기기 재확인 항목, D82).
- theme 전환의 두 번째 전환은 baseline b와 noise rule 이내이고 첫 전환만 lazy build만큼 초과하되 첫−두 번째가 한 프레임 미만이어야 한다(gate S5 d vs b `second`, H2). 판정: 세 참고 regime pass → `prewarm`은 `/core`만.
- release hot path(themed `useStyles` 진입·variant 호출)는 라이브러리 할당 0, Proxy·getter·Map·Symbol 키·dictionary mode 없음, computed string 읽기는 variant 축(`args[axis]`·`ord[value]`)뿐이어야 한다. 연산 목록: InstanceOf 1 + `useContext` 1 + IC'd GetById 4 + uint32 GetByVal 1 + `===` 3.
- `slot.handle === h`·`instanceof` brand는 microbench에서 노이즈 밖이지만 scenario 규모에서 비가시로 종결(H10·H12, D80). 재검토하지 않는다.
- S3p(style 앞 prop 변경)·S3t(`<Text>` 배열 style)에서 라이브러리 고유 delta가 없어야 한다(H8 pass; a 대비 차이는 themed 구현 공통 비용).
- live 메모리는 Σ_{live handle} Σ_{렌더된 def}(sheet + 비공유 style + closure + 채워진 entry)로 선형이어야 한다(H5 부분 pass: 할당 선형성 확인, 해제 후 잔존 heap은 강제 GC 부재로 미측정). `slots.length`는 동시 live theme 최대값으로 유계.
- 정책값(측정으로 바꿀 대상): sweep 64 push, defConstructions 500, variant size 256, sheet keys 64, live themes 64.
- tsc check time은 `h13-tsc.mjs`(sheet 500 × 10 keys × theme 3, host regime)로 `StyleSheet.create` 프로젝트 대비 1.5배 이내여야 한다(정책 기준, D79). 현재 H13 fail → type-safety 기능에서 단순화, 미달 시 blocked.
- 창설 비용(S1 creation, S8 startup)은 cold path이며 gate가 아니다. 보고만 한다.
- dedupe 효과는 S5(static 50%)에서 노이즈 이내(H4 fail). S9(static 90%)를 실기기에서 재측정해 효과 없으면 코드 삭제(D78). 그때까지 기본 on 유지.
- H6(dev/release 차이)·H9(Reanimated worklet 캡처)·H14(nav stack 소비자 수 비례)는 미측정이며 이번 `1-measurement` phase에서 각각 dev regime·S10·S11로 측정한다. dev 빌드 성능은 주장하지 않는다.
- 모든 판정은 regime 태그를 붙이고 수치는 결과 JSON·summary에만 둔다. 실기기 release 측정 전에는 어떤 성능 수치도 사실로 쓰지 않는다.

### 11.2 신뢰성 (Reliability)
- React Compiler on/off에서 같은 동작: S3·S4·S5·H10·H12 `check` 전부 ok(정확성 게이트, iOS), smoke 13/13 PASS(on/off, iOS·web), 컴파일 스냅샷(`s.card`·`cond && s.row`·variant 호출이 deps).
- dev/release 분리 테스트: dev Proxy·HMR stash·freeze는 release에 없으므로 두 경로를 따로 테스트한다. release 번들 `[stylo]` 0건, 소스맵에 `core/dev.js` 없음.
- packed tarball이 `@react-native/jest-preset`(RN 0.87.1)과 `jest-expo`(57) 두 fixture에서 Jest·typeprobe tsc를 통과한다(같은 버전 tarball은 npm 캐시 재사용 → uninstall 후 install).
- npm/yarn/bun/pnpm 설치 검증과 `npm pack --dry-run` 통과. dependencies·postinstall 없음, peer `react: *`, `react-native: >=0.82`.
- hot path 정합성: index 재사용 아래 해제된 handle이 다른 theme의 slot을 받지 않는다(`slot.handle === h` + `released` + detached build). Jest로 고정.
- 두 copy 로드 시 같은 전역 슬롯 공유로 동작(`instanceof`·slot 공유 Jest `isolateModules` 확인, pnpm 실제 중복 fixture는 없음 V11 부분).
- HMR·Jest: `module.hot` 유무로 승계/리셋, `__resetForTests()`로 `G` 초기화, `store.set`은 `act()` 안.
- tsc strict + `__typetests__` `@ts-expect-error` 전부 유효, `expo-doctor` 통과, 앱 tsc 통과(benchmark·example·경쟁 벤치 앱).

### 11.3 접근성 (Accessibility)
- 해당 없음(스타일 라이브러리; 접근성은 앱 컴포넌트 책임). 라이브러리는 `accessibility*` prop을 만지지 않는다.

### 11.4 국제화 (Internationalization)
- 패키지 README는 영/한 두 버전을 제공하고 내용이 동일해야 한다(코드 라인·문서명·수치 없음).
- dev message 문구는 영어 단일(코드 카탈로그 W1~W26, 문자 단위 고정 테스트). 로컬라이즈하지 않는다.
- RTL은 캐시 차원이 아니다(D5).

### 11.5 관측성 (Observability)
- 벤치 앱은 `STYLO_BENCH` 한 줄 로그(JSON)로 결과를 노출하고 수집기(`collect.mjs serve`)에 POST한다. smoke는 `STYLO_SMOKE` 한 줄 + 화면 PASS/FAIL 텍스트.
- 결과 JSON 스키마(schemaVersion 1)와 파일명 규약(`<platform>-<deviceKind>-<regime>[-compiler-off]-<yyyymmdd>.json`)으로 regime을 항상 표기한다. `summary.md`는 `collect.mjs summary`로 재생성.
- `[stylo]` dev message(W1~W26)가 dev 빌드의 유일한 진단 채널이며 키당 1회 출력된다. release에는 진단 경로가 없다.
- `HermesInternal.getInstrumentedStats()` 숫자 키 델타로 S6 할당·GC를 기록한다(강제 GC 없음).

---

## 12. 기술 스택 (Tech Stack)

> 모든 버전은 `package.json`에서 추출. monorepo는 sub-package 우선.

### 12.1 Web
_해당 없음_

### 12.2 Mobile
- **react-native 0.86.3 (Expo SDK 57; `fixtures/jest-rn`은 0.87.1)** — 타깃 런타임(New Architecture, Hermes). peer `>=0.82`
- **react 19.2.3** — adapter(`useContext`, `useState`, `useLayoutEffect`)
- **expo ~57.0.22 (SDK 57)** — 벤치·예제·경쟁 벤치 앱 런타임, `expo run:ios/android`, `expo export`
- **typescript ~5.9.3 (라이브러리) / ~6.0.3 (앱·H13 host)** — strict 타입, `__typetests__`, `h13-tsc.mjs`
- **react-native-builder-bob ^0.43.1** — CJS + ESM + `.d.ts`(`stripInternal`) dual build
- **jest ^29.7.0** — native(`@react-native/jest-preset` 0.86.3) + web(node, SSR) 프로젝트
- **@react-native/jest-preset / jest-expo 0.86.3 / 57 (fixtures)** — packed tarball 검증 두 preset
- **@testing-library/react-native ^14.0.1** — adapter 테스트(`render`, `act`)
- **react-native-web ^0.21.2** — web/SSR 테스트·Expo web export
- **babel-plugin-react-compiler 1.0.0** — 컴파일 스냅샷(V7), Expo `experiments.reactCompiler`
- **react-native-reanimated / react-native-worklets planned — step 실행 시 `npx expo install`이 고르는 SDK 57 호환 최신** — S10(H9) worklet 캡처 scenario
- **@react-navigation/native / @react-navigation/native-stack / react-native-screens / react-native-safe-area-context planned — SDK 57 호환 최신(`npx expo install`)** — S11(H14) 5-deep nav stack + `enableFreeze`
- **expo-router planned — SDK 57 호환 최신(`npx expo install`)** — `apps/example` 화면 라우팅
- **nativewind / tailwindcss planned — SDK 57 호환 최신(`npx expo install`)** — `apps/bench-nativewind`
- **react-native-unistyles planned — 3.x, SDK 57 호환 최신(`npx expo install`)** — `apps/bench-unistyles`(Babel plugin + Nitro, New Arch 전용)

### 12.3 Backend
_해당 없음_

### 12.4 공통 의존성 (Shared Dependencies)
- **Hermes OSS Release 250829098.0.17 (Hermes V1, RN 0.86.3 동봉)** — JS 엔진. `HermesInternal.getInstrumentedStats`/`getRuntimeProperties`
- **Node.js ≥ 22 (개발)** — `collect.mjs`, `h13-tsc.mjs`, `gen-s8.mjs`

### 12.5 패키지 매니저 (Package Manager)
- **yarn 4.18.0 (workspaces: `packages/*`, `apps/*`; `corepack yarn`)**

---

## 13. 가정 및 미결 질문 (Assumptions & Open Questions)

### 13.1 가정 (Assumptions)
- V2·V3·V18·V19·V20·V21은 미확인이며 결정 영향 없이 문서화 단계로 남긴다(V3은 S10, V21은 example `modal-check`·S11에서 확인 기회).
- H6/H9/H14는 미측정이며 `1-measurement` phase에서 dev regime·S10·S11로 측정한다. 측정 전까지 관련 주장은 하지 않는다.
- 실기기(ios-device-release) 수치는 없다. iPhone 12 mini가 현재 Offline이라 `4-device` phase는 blocked 상태로 시작할 수 있다.
- D82의 positional overload 결정은 조건부다(실기기 S4 compiler off 재확인 후 재검토). 그때까지 `VariantFnOf` 확장 지점만 유지한다.
- Reanimated Babel plugin이 `apps/benchmark`의 baseline a/b를 오염하지 않는다고 가정하며 gate 3개 재측정으로 확인한다. 오염되면 S10을 별도 앱으로 분리한다.
- NativeWind/Unistyles/Reanimated/react-navigation/expo-router 버전은 step 실행 시 `npx expo install`이 고르는 SDK 57 호환 최신으로 확정한다(PRD에 고정 버전을 쓰지 않는다).
- 라이브러리 패키지는 ARCHITECTURE의 플랫폼 enum상 `expo`로 매핑한다(pure JS RN 라이브러리를 표현할 별도 enum이 없음).
- LICENSE 파일은 아직 없고 `package.json`의 `license: MIT` 선언만 있다. `0-v1-hardening`에서 파일을 추가한다.
- npm에 로그인돼 있지 않으므로 publish는 사용자 수동이다. `npm pack --dry-run`까지만 자동화 대상이다.
- GitHub 공개 레포는 `onepunch-tk/stylo-native`이며 `repository` 필드가 이를 가리킨다.
- phase 순서는 `0-v1-hardening` → `1-measurement` → `2-competitors` → `3-example` → `4-device`(실기기 맨 뒤)이며, 이 PRD는 phase 내부 순서를 규정하지 않는다.
- `docs/design` 삭제 후 원문 참조는 git 커밋 18dc754로만 한다. 이 PRD의 §2 결정 요약은 ADR이 통합할 때까지 임시 정본이다.
- 코드 주석의 문서 참조 41줄(라이브러리 src 27, 벤치 앱 12, 패키지 README 2)은 탐색 시점 기준이며 실제 제거는 grep 0건으로 검증한다.

### 13.2 미결 질문 (Open Questions)
| ID | 질문 | 차단 영향 | 결정 기한 |
| --- | --- | --- | --- |
| OQ-1 | V2·V3·V18~V21 미확인 항목을 어느 step에서 문서화·확인하는가(결정 영향 없음) | false | `3-example` phase 종료 시(V3·V21은 측정 기회 있음) |
| OQ-2 | H6(dev regime)·H9(S10 Reanimated)·H14(S11 nav stack)의 측정 결과와 판정 | false | `1-measurement` phase 종료 시 |
| OQ-3 | 실기기(ios-device-release) 측정 가능 시점 — iPhone 연결·신뢰 상태 해소 | true (1.0.0 승격에 한함; 0.1.0 진행은 비차단) | `4-device` phase 시작 전 |
| OQ-4 | positional overload 필요 여부(실기기 S4 compiler off d vs a 재확인, D82) | false | `4-device` phase 종료 시 |
| OQ-5 | dedupe 코드 삭제 여부(실기기 S9 static-90% on/off, D78) | false | `4-device` phase 종료 시 |
| OQ-6 | Reanimated Babel plugin이 `apps/benchmark` baseline을 오염하는가(gate 3개 재측정으로 확인) | false | S10 추가 직후, `1-measurement` 내 |
| OQ-7 | H13 타입 단순화가 오타 검출을 유지하면서 1.5배 예산을 만족하는가(미달 시 step blocked) | false | `0-v1-hardening` 내 해당 step |

---

## 14. 부록 (Appendix)

### 14.1 참조 자료 (References)
- git 이력: 커밋 18dc754의 `docs/design/`(README.md 결정 로그 D1~D83·V1~V21·H1~H14, phase3-data-structures.md, phase4-public-api.md, phase5-report.md, phase6-report.md, research/benchmark-methodology.md) — 삭제 후 원문 참조용
- `apps/benchmark/results/`: 실측 JSON(`ios-simulator-release-20260914.json`, `ios-simulator-release-compiler-off-20260914.json`, `android-emulator-release-20260914.json`, `h13-tsc-20260914.json`), 전부 regime 표기, 실기기 파일 없음
- `apps/benchmark/results/README.md`: 결과 JSON 스키마(schemaVersion 1)·측정 정의·절차·실행 명령
- `apps/benchmark/results/summary.md`: `collect.mjs summary` 생성 표(noise rule 규칙 상단)
- 루트 `AGENTS.md`: 저장소 작업 규칙(레이아웃·명령·규율 10개)
- `packages/stylo-native/README.md`(현재 prototype 문서; v1 hardening에서 사용 문서로 재작성)
- `packages/stylo-native/src/core/dev.ts`: dev message 카탈로그 W1~W25(+W26 예정)

### 14.2 문서 변경 이력 (Document History)
| 일자 | 작성자 | 변경 내용 |
| --- | --- | --- |
| 2026-09-14 | harness:brainstorming PRD 생성기(TaekyungHa 승인 통합 의도 기반) | 최초 작성 — Phase 1~6 설계·prototype·benchmark 결과를 v1 PRD로 이관(D1~D83 재론 없음, 성능 수치 없음) |

### 14.3 Addendum 인덱스 (Addendum Index)
_아직 addendum 없음._

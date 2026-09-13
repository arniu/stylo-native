# stylo-native 설계 문서 통합 인덱스

작성일 2026-09-13, 마무리 갱신 2026-09-14(Phase 5·6 완료 반영, `finalize-brief.md`). 이 파일은 Phase 1~6 설계·검증의 **유일한 진입 자료**다. context가 초기화된 새 세션은 이 파일을 먼저 읽고, 필요한 원문만 §1의 포인터로 연다. 새 설계 결정·구현 코드는 이 파일에 없다. 표기 규율: **[fact]** = 소스로 검증됨, **[H<n>]** = 측정 안 된 수치·성능 주장(§5), **[V<n>]** = 미검증 가정(§4), **정책값** = 측정이 아닌 임의 상수. 이 문서의 수치는 가설이거나 외부 vendor 측정치다. Phase 6에서 우리가 측정한 수치는 `phase6-report.md`와 `apps/benchmark/results/`에만 regime 표기와 함께 있고(전부 시뮬레이터/에뮬레이터 release, 실기기 수치 없음), 이 파일은 판정만 싣는다. 현재 상태: **Phase 5·6 완료, 재검토 게이트 미발동**(§6).

**프로젝트 한 줄.** `StyleSheet.create`와 같은 mental model(module scope 선언, plain `<View>`/`<Text>`)로 theme + 선언형 variants + caching + TypeScript를 얹는 pure-JS RN 스타일 라이브러리. Baseline = `StyleSheet.create`. 대상: RN 0.87 / Expo SDK 57 / Hermes V1 / Fabric / React Compiler on·off 모두. 우선순위(변경 금지): **1 runtime perf, 2 allocation, 3 RN 호환, 4 예측 가능성, 5 타입, 6 DX, 7 기능 수**. 최소 API 선호.

---

## 1. 문서 지도

| 순서 | 파일 | 역할 | 크기 | 확정 여부 |
|---|---|---|---|---|
| 0 | `docs/design/README.md` (이 파일) | 통합 인덱스, 결정 로그, V/H 통합표, phase 범위 | — | 확정 내용의 요약(결정 없음) |
| 1 | `docs/design/phase4-public-api.md` | public API `.d.ts`, variants API, 예제, 마이그레이션, 패키지명·entry, dev 메시지 24개, Phase 3 불일치 13건 | 58KB / 648줄 | **확정**(§9 사용자 결정 4개 반영, `PHASE4_AMENDED`) |
| 2 | `docs/design/phase3-data-structures.md` | 객체 소유 그래프, core 자료구조 TS interface, hot path 명세, dedupe·dev Proxy·HMR, 타입 설계, 공격 mitigation 반영표, V1~V12 | 42KB / 434줄 | **확정**(§8 사용자 결정 4개, `PHASE3_AMENDED`) |
| 3 | `docs/design/research/phase2-synthesis.md` | 아키텍처 A/B/C/D 최종 순위, 1위의 sub-variant 결정, 공격 결과(REQUIREMENT/DOCS), grafts, H1~H9, open question 4개(이후 전부 확정) | 10.5KB / 61줄 | 확정(open question은 phase3-brief·phase4에서 답변됨) |
| 4 | `docs/design/research/phase1-facts.md` | 웹 검증 fact(RN core, Hermes V1, React 19/Compiler, 라이브러리 지형, 패키징/Rust), 사용자 결정 7개, 규율 3개, 교정 주장 C1~C10, 완전성 비평 | 168KB / 392줄(줄이 매우 김, offset/limit 필수) | 상단 "Decisions"·"Discipline"·하단 "Adversarially corrected"·"Completeness critic"은 확정. 중간 facts는 summary/surprises 위주로 참조 |
| 5 | `docs/design/phase3-brief.md`, `docs/design/phase4-brief.md` | 각 phase 지시서. "확정된 결정(변경 금지)" 절이 결정 로그의 1차 근거 | 7.6KB, 6.5KB | 확정 |
| 6 | `docs/design/research/phase2-review-notes.txt` | 심사 렌즈 4개 점수·반대의견·**FLAGGED**(미검증 주장 목록), 공격 요약(high 항목), 설계 4개 요약과 A의 api_sketch·sub-variant | 45KB / 152줄 | 참고. FLAGGED 항목은 fact로 쓰지 말 것 |
| 7 | `docs/design/research/phase2-attacks.json` | 공격 시나리오 전체(React 의미론·Hermes/Fabric·DX 3 공격자, mitigation 포함) | 101KB | 참고 |
| 8 | `docs/design/research/phase2-architecture-A.json`, `phase2-architecture-D.json` | 1위 설계 A 상세(data_flow, api_sketch, sub_variants, failure_modes)와 D의 layering | 59KB, 42KB | 참고. A의 sketch 일부는 이후 결정으로 대체됨(§9) |
| 9 | `docs/design/consolidate-brief.md` | 이 README의 작성 지시서 | 4KB | — |
| 10 | `docs/design/phase5-brief.md`, `docs/design/phase5-report.md` | Phase 5 prototype 지시서·보고서: 구현 요약(§1), 설계와 달라진 점 9건(§2), 게이트 결과(§3), 확인된 V 항목(§4), dev 메시지 체크리스트(§5), 미구현(§6), Phase 6 하네스 진입점(§7), 사용자 결정(§8). 인수인계서 `phase5-progress.md`는 이력용 | 6.9KB / 36줄, 15.6KB / 119줄 | **확정**(§8 결정 4개 = D74~D77, `PHASE5_DONE`) |
| 11 | `docs/design/phase6-brief.md`, `docs/design/phase6-report.md` | Phase 6 벤치 지시서·보고서: 환경표(§1), "노이즈 이내" 정의(§2), 시나리오별 결과(§3), compiler on/off 정확성 게이트(§4), H1~H14 판정표(§5), 재검토 게이트 판정(§6), 차단된 단계·실기기 절차(§7), 회귀 테스트 방법(§8), 결정 기록(§9), 사용자 결정(§10), 부록 A 생성 표. 인수인계서 `phase6-progress.md`는 이력용 | 7.2KB / 43줄, 40KB / 608줄(부록 A 428줄은 생성 표, 생략 가능) | **확정**(§10 결정 4개 = D78~D81, `PHASE6_DONE`). 수치는 전부 시뮬레이터/에뮬레이터 release regime |
| 12 | `apps/benchmark/results/` | 실측 JSON 4개(`ios-simulator-release-20260914.json`, `ios-simulator-release-compiler-off-20260914.json`, `android-emulator-release-20260914.json`, `h13-tsc-20260914.json`), 스키마·측정 정의·실행 절차(`README.md`), 생성 요약(`summary.md`). 이후 회귀 테스트의 baseline | JSON 4개, 4.2KB, 48KB | 실측 데이터(regime 표기 필수). 실기기 파일 없음 |
| 13 | `packages/stylo-native/README.md` | 패키지 사용자 문서: 요구사항(`__DEV__` 정의, peer 범위), entry 2개, 제약(`defineThemes` 1회·W25, SSR) | 2.4KB / 36줄 | 확정(D74·D75 반영) |
| 14 | 루트 `AGENTS.md` | 저장소 작업 규칙: 레이아웃, 명령(yarn 4, 빌드·테스트·tarball 검증·벤치 앱), 규율 10개(§8 요약). `CLAUDE.md`는 이 파일을 가리키는 한 줄 | 4.5KB / 48줄 | 확정(규율 변경 금지) |

읽는 순서: 0 → 1 → 2 → 3 → 4(지정 절만) → 5. 6~8은 근거 추적이 필요할 때만. 구현·측정 상태는 10(§1·§2·§4·§8) → 11(§0·§5·§6·§7·§9·§10) → 14. 12·13은 회귀 측정·패키지 문서가 필요할 때.

---

## 2. 확정 결정 로그 D1~D83 (전부 **변경 금지**)

근거 표기: `P1` = phase1-facts.md, `P2` = phase2-synthesis.md, `P3B` = phase3-brief.md, `P3` = phase3-data-structures.md, `P4B` = phase4-brief.md, `P4` = phase4-public-api.md, `P5B` = phase5-brief.md, `P5` = phase5-report.md, `P6B` = phase6-brief.md, `P6` = phase6-report.md, `PKG` = packages/stylo-native/README.md. D74~D83은 2026-09-14 사용자 확정(Phase 5·6 보고서의 질문에 대한 답)이며 D1~D73과 같이 변경 금지다. 앞선 결정과 겹치는 부분은 뒤 번호가 우선한다(D20·D61↔D82, D27↔D78, D35↔D77, D41↔D80, D57↔D83, D71↔D75).

### 2.1 Phase 1 — 사용자 결정과 규율

| # | 결정 | 근거 |
|---|---|---|
| D1 | 아키텍처 family A: **전역 style-ID registry 없음**. definition 객체가 identity이며 자기 캐시(definition → theme → variant table)를 소유. theme 변경은 React가 인식하는 의존 경로(props/state/context)로만 도달 | P1 §Decisions ¶1, C1 |
| D2 | 기본 DX = 선택기 hook(미리 계산된 per-theme sheet를 **선택**만, 절대 build 안 함). 선택된 sheet를 props로 내려보내는 경로도 동등하게 유효 | P1 §Decisions ¶1; P4 §1.1 `StylesOf` |
| D3 | 동적 스타일: 선언된 유한 variants가 1차 경로. 자유 함수는 "no cache, runs every render"로 문서화된 escape hatch만 | P1 §Decisions ¶2 |
| D4 | theme 전달: Context Provider 기본. 명령형 `setTheme()`는 **root Provider 1개가 구독하는 store**(bridge)로 구현, per-component useSyncExternalStore 아님 | P1 §Decisions ¶3 |
| D5 | 런타임 차원(fontScale, breakpoint, safe-area insets)은 v1 theme factory 입력에서 제외. RTL은 캐시 차원 아님 | P1 §Decisions ¶3, 완전성 비평 (a)1; P3B; P4B |
| D6 | RNW/SSR v1 = "동작하되 최적화 안 됨". RNW `StyleSheet.create` 라우팅을 나중에 얹을 수 있게 object identity 규율 유지 | P1 §Decisions ¶4; P4 §6.1 |
| D7 | 벤치마크 기준선 둘: plain `StyleSheet` 대비 delta + "StyleSheet + useContext + useMemo merge" 대비 parity. 실기기 release 측정 전 성능 수치 주장 금지 | P1 §Decisions ¶5 |
| D8 | WeakRef/FinalizationRegistry는 **캐시 수명 관리**의 필수 요소 아님(캐시는 모듈과 함께 죽음; HMR theme 교체는 identity 검사). ※ definitions 목록에는 Phase 3에서 WeakRef 채택(D40, §9-3) | P1 §Decisions ¶6 |
| D9 | Rust/native 불필요. `jsi::Runtime`·Fabric 표면은 C++이며 StyleSheet parity에 native 코드가 필요 없음. 향후 accelerator는 별도 패키지(D34) | P1 §Decisions ¶7, C7 |
| D10 | 규율: 구조적 fact(소스 검증)와 가설(측정 안 된 수치) 분리. 수치는 "hypothesis" 라벨 + 측정 방법 필수 | P1 §Discipline |
| D11 | 단일 버그 리포트(Unistyles #368) 과잉 일반화 금지. compiler 검증 동작: props·hook/use() 결과만 reactive, module-scope 재할당은 **비결정적 적용**(예측 실패이지 "never updates" 아님) | P1 §Discipline |
| D12 | "registry는 항상 손해"는 과장. (definition, theme, variant)별 결과 재사용은 **필수**; 불필요한 것은 definition 위의 전역 ID 간접층 | P1 §Discipline |
| D13 | "no hooks" 제약을 "hook이 build한 collection 없음, 렌더당 style 객체 없음"으로 재정의. 최소 정확 API = `/^use[A-Z0-9]/` 이름의 선택기 1개 | P1 완전성 비평 (b)7, (d) |
| D14 | 색상 전용 zero-JS 경로 = static sheet 안의 `DynamicColorIOS`/`PlatformColor` 토큰(iOS, 색상만; Android·Text는 미검증 V19). 시스템 스킴 추종은 앱 코드(`Appearance` 리스너 → `store.set`) | P1 (a)7, C4/C10; P2 §4 B graft; P4 §5.8 |
| D15 | 정적 sheet는 구성상 StyleSheet 100%(identity 함수 [fact C1]). parity는 벤치마크 주장이 아니라 구성 | P1 C1, (d) |

### 2.2 Phase 2 — 아키텍처 선택과 sub-variant

| # | 결정 | 근거 |
|---|---|---|
| D16 | 최종 순위: **A 1위**(D의 internals로 구성), D/D' 2위(graft), B 3위(remount·state 손실), C 4위(native, private API) | P2 §1 |
| D17 | bridge = `useState` + `useLayoutEffect` 구독 + 구독 후 재확인. uSES 아님(`startTransition` 유지, 구독 전 `store.set` flash 방지) | P2 §2, §3 S21; P3B |
| D18 | `ThemeProvider`는 `store`를 **명시 prop**으로 받음(hidden singleton 없음, RN CLI `inlineRequires` 초기화 순서 크래시 회피) | P2 §2, §3 HIGH; P3B; P4B |
| D19 | 중첩 no-prop Provider는 상위 handle 상속(구독 없음). no-Provider fallback은 registry의 `initial` handle이며 렌더 중 `store.current`를 절대 읽지 않음. scoped `theme` prop은 `ThemeHandle`만 | P2 §2, §3; P3 §3.1 #3 |
| D20 | variant 인자 = **객체 리터럴만**(순서 무관, `Args<A>` 추론, compiler가 s+args로 memo). 축 읽기 `args[axis]`는 computed string GetByVal → H3. **H3 실패 시 positional overload 추가**(확장 지점 `VariantFnOf<D>`) | P2 §2, §6 Q1; P3B; P4B |
| D21 | boolean axis에 `true` branch만 선언되면 `false` branch를 `{}`로 합성, 기본값 false | P2 §2, §3 HIGH; P3 §2.5 |
| D22 | build 시점: 첫 선택 시 lazy, 멱등, slot 동기 기록(StrictMode/transition 안전). variant entry도 index별 lazy | P2 §2, §3 MEDIUM; P3B |
| D23 | 선택기 = 자유 함수 `useStyles(def)`(compiler `/^use[A-Z0-9]/`와 eslint 모두 hook으로 인식하는 유일한 형태). `resolveStyles`는 `/core`에서만 export(인자는 prop 또는 hook 결과) | P2 §2, §3 HIGH; P3B |
| D24 | static 인자는 `useContext` **앞에서** `instanceof ThemedDef`로 분기 → static 컴포넌트는 Context 소비자가 되지 않음 | P2 §2; P3 §3.1 #1 |
| D25 | brand = private 멤버 class(symbol brand는 spread에서 살아남음). themed definition에서 style 키 직접 읽기는 컴파일 에러 | P2 §2, §3; P3B; P3 §5 |
| D26 | **dev 전용 Proxy 필요**: non-throwing, allowlist, `console.error` 1회. release에는 존재하지 않음 | P2 §2, §6 Q2; P3B |
| D27 | **구조적 dedupe 기본 on**(H4 게이트): canonical = registry `initial` theme; own-key 수 동일·값 `===`·plain object/array는 한 단계 더·함수 제외; plain 키와 variant entry에 적용 | P2 §2, §6 Q4; P3B; P3 §4.1 |
| D28 | escape hatch: 함수 값 그대로 통과, 라이브러리 캐시 없음(single-slot memo도 없음), 결과 dev freeze. 문구 "must be pure; the React Compiler may memoize the call site" | P2 §2; P3B |
| D29 | layering: `stylo-native` main이 전체 표면, `stylo-native/core`가 React import 없는 core(비-React 코드·Node 테스트). core는 공개 `StyleSheet`만 import, 한 모듈에 격리 | P2 §2, §4 D graft; P3B |
| D30 | **CJS + ESM dual build**. `exports` 순서 `types → require(CJS) → react-native(ESM) → default(ESM)`; 두 Jest preset 모두 node_modules transform 건너뜀(ESM-only는 첫 `jest`에서 실패) | P2 §2, §3 HIGH |
| D31 | theme index = `Symbol.for` 슬롯의 프로세스 전역 단조 카운터. Context 객체·store도 같은 슬롯 공유(레지스트리 2개, 패키지 중복 설치, HMR) | P2 §2, §3 HIGH; P3B |
| D32 | Phase 3 REQUIREMENT로 승격된 MEDIUM: fallback이 `store.current` 안 읽음, 중첩 Provider 상속, lazy per-entry fill, definition 목록, sheet 컨테이너·table dev freeze(Reanimated dev freeze accessor 차단), non-throwing Proxy, `useLayoutEffect` 구독, class brand, 오타 검출 타입(`S & SheetInput`, `ValidSheet`), 결정적 canonical, `ThemeContext` export, dev 가드(theme key-set parity, 렌더당 `createStyleSheet` 카운터, non-fresh factory 객체, 첫 mount 후 zero-subscriber 경고, `module.hot` 아래서만 HMR stash) | P2 §3 |
| D33 | DOCS-only 항목: list row는 `useStyles` 직접 호출 또는 `extraData`; non-use 이름 wrapper·`resolve(def, store.get())`는 sentinel-cache(throw 없음); module-scope `useStyles`는 RN CLI silent/Expo crash; transition 중 store가 committed UI보다 앞섬; portal은 scoped theme 무시; factory 순수; worklet은 primitive 캡처 + `s` deps; release mutation은 양 theme 오염; SSR은 per-request Provider | P2 §3 |
| D34 | grafts: `DynamicColorIOS`/`PlatformColor` 토큰(D14), next-launch theming 레시피, zero-subscriber dev 단언, "capture the sheet, not its properties", ESLint 규칙 로드맵(module-scope 선택·non-hook 인자), 향후 accelerator는 **별도 패키지**(좁은 peer, scoped Metro redirect, commit hook). direct-property 재할당은 거부(brand·C5 모순) | P2 §4 |
| D35 | Phase 6 측정 환경: release 빌드, 실기기 iPhone + 중급 Android, compiler on/off, Reassure + React Performance Tracks, 기준선 둘(D7) | P2 §5 |

### 2.3 Phase 3 — 내부 자료구조

| # | 결정 | 근거 |
|---|---|---|
| D36 | **사용자별 동적 theme v1 포함**: `createTheme(obj)` / `releaseTheme(handle)`. Phase 2의 "유한 theme" 가정 폐기(§2.8 표) | P3B; P3 §2.8; P4B |
| D37 | 명시적 `prewarm(h, defs?)` 시그니처 제공(export 조건은 D61) | P3B; P3 §2.7 |
| D38 | core는 공개 `StyleSheet`만 import. **deep import 금지**(RN 0.87 Strict TypeScript API, `react-native/src/private/*` 제거) | P3B; P1 packaging surprises 5 |
| D39 | 전역 슬롯 `globalThis[Symbol.for('stylo-native/1')]`(major당 1개): `nextIndex`, `freeIndices`, `definitions`, `pushesSinceSweep`, `store`, `context`, `ThemedDef` 클래스, `version`, `dev`. 로드 시 1회 `const G` 캡처; hot path는 symbol 키를 읽지 않음 | P3 §2.1 |
| D40 | `G.definitions` = **WeakRef 원소 배열** + dead ref sweep(`releaseTheme`·`prewarm`·64번째 push, 정책값). FinalizationRegistry 미사용(RN 0.88+ 전용 [fact C9]). strong 배열 폐기 | P3 §2.1, §8-1 |
| D41 | **index LIFO free list 재사용**(`slots.length` ≤ 동시 live theme 최대). hot path의 `slot.handle === h`는 dev 단언이 아니라 **정합성 조건**(H10) | P3 §2.2, §8-2 |
| D42 | 해제된 handle로 선택 시 **detached build**(캐시 미기록, 매 렌더 재빌드) + dev error 1회 | P3 §2.6, §8-3 |
| D43 | `releaseTheme(initial \| current)` → `false` 반환 + dev error, 자동 전환 없음. `releaseTheme`는 모든 live def의 slot 비움 → `released = true` → 이름 제거 → index 반납. 즉시 회수가 아니라 "새 선택 차단 + 참조 절단" | P3 §2.7, §8-4 |
| D44 | `ThemeHandle = { i, name \| null, theme(사용자 객체 그대로, 복사·freeze 없음), released }`, 고정 필드 순서. `ThemeSlot`은 theme 객체가 아니라 **handle**을 저장(같은 obj로 `createTheme` 2회 → handle 2개) | P3 §2.2, §2.4 |
| D45 | `ThemeStore = { initial, get, set(name \| handle), subscribe }` + 내부 `_current`/`_names`(Map)/`_listeners`(Set)는 cold path만. `set`: released handle 무시, 동일 handle no-op, 리스너에 handle 전달. 라이브러리는 렌더 중 `get()`을 호출하지 않음 | P3 §2.2 |
| D46 | `defineThemes(themes, initial 필수)` → `{ handles, store }`. `createTheme`는 `G.store` 필수(없으면 dev throw), 이름 중복 dev throw | P3 §2.2; P4 W21/W24 |
| D47 | `ThemedDef = { factory, slots[], canonical, meta }`; `DefMeta = { keys, kind(0 plain/1 variant/2 function), shapes }`. theme 간 key·kind·variant shape 동일해야 함(dev 검사) | P3 §2.3 |
| D48 | variant = mixed-radix 정수 index. `VariantShape = { axes(선언 순서), isBool, values, ord(Object.create(null)), stride, defaultOrd, defaultIndex, size }`; `VariantTable = { shape, base, axisStyles, entries(holey, lazy) }`; `idx = Σ ordinal_j × stride_j`, 피연산자는 작은 정수(HV32 boxing 없음) | P3 §2.5 |
| D49 | `fillEntry`: base → 축 선언 순서 assign(뒤가 덮음) → canonical 같은 index와 `shallowEq2`로 공유 → fresh면 `StyleSheet.create({ e }).e`. `StyleSheet.create`에는 plain style 객체만(배열·함수·marker 절대 안 넘김) | P3 §2.5, §2.6 |
| D50 | `buildSheet`: `factory(h.theme)` → dev non-fresh 객체 throw → meta 파생/검증 → plain 키 dedupe → `StyleSheet.create(plain)` 1회 → 같은 key 순서로 sheet 조립(H7) → dev 컨테이너 freeze → slot 기록(initial이면 canonical). canonical 없으면 initial slot 먼저 build | P3 §2.6 |
| D51 | release hot path(themed `useStyles`) = InstanceOf 1 + `useContext` 1 + IC'd GetById 4 + uint32 GetByVal 1 + `===` 3 + **라이브러리 할당 0**. Proxy/getter/Symbol 키/Map/computed string/dictionary mode 없음. 유일한 computed string 읽기는 variant 호출 내부 `args[axis]`·`ord[value]`(H3) | P3 §3.1~3.3 |
| D52 | dev Proxy: `createStyleSheet(factory)` 반환값만 감쌈. allowlist(`slots`, `factory`, `canonical`, `meta`, `constructor`, `then`, `toJSON`, `$$typeof`, `asymmetricMatch`, `nodeType`, `toString`, `valueOf`, `hasOwnProperty`, `@@__IMMUTABLE_*`, `_reactFragment`, `length`) 통과, symbol 키 통과, 그 외 문자열 키는 `defId:key`당 `console.error` 1회 + `undefined`. dev `RAW` symbol로 unwrap. spread된 def는 static passthrough + 경고 | P3 §4.2 |
| D53 | HMR: theme 모듈 재실행 = 이름별 새 handle 발급 + 옛 handle release + `_current`를 이름으로 승계(`module.hot` 있을 때), 없으면(Jest) initial로 리셋. **handle rebind 없음**. sheet 모듈 = 새 def push, 옛 것은 GC 후 sweep. 컴포넌트 모듈 = 라이브러리 관여 없음 | P3 §4.3 |
| D54 | Jest: `__resetForTests()`(core)가 `G` 초기화. `store.set`은 `act()` 안 | P3 §4.3; P4 §5.10 |
| D55 | 타입: `Args<A>`, `VariantFn<A>`/`VariantFnOf<D>`(positional 확장 지점 **유일**), `Resolve<S>`, `SheetInput`, `ValidSheet<S>`; static은 `S & SheetInput`, factory는 `S & ValidSheet<S>`로 StyleSheet.create 수준 오타 검출; `ThemedSheet<R>` = private 멤버 class(nominal, spread 시 static overload로 강등); `variants`에 `const` 수식자 없음; Pressable 오용은 `Args<A>` weak type으로 TS2322 | P3 §5; P4 §3.1 |
| D56 | dev 정책값: sweep 64 push, `defConstructions` 500, variant `size` 256, sheet keys 64(Hermes dictionary mode 경고), 로더 version 불일치 warn | P3 §2.1, §2.5; P4 §7.5 |

### 2.4 Phase 4 — public API·패키지

| # | 결정 | 근거 |
|---|---|---|
| D57 | 패키지: pure JS, `peerDependencies: { react: '*', 'react-native': '>=0.82' }`, `exports`(types 우선, `./package.json` 포함), `sideEffects: false`, `main` CJS / `module` ESM / `types`. `npx expo install`로 설치 가능(pure JS라 별도 조치 없음; expo install은 미등록 패키지를 그대로 통과 [fact C8]). ※ P1의 `'*'` 범위와 차이(§9-2) | P4B; P4 §7.4 |
| D58 | 패키지명 **unscoped `stylo-native`**(2026-09-13 npm 404 확인). `react-native-` 접두·스코프명 채택 안 함 | P4 §7.1, §9-1 |
| D59 | main public surface: 함수 7 `createStyleSheet`·`variants`·`defineThemes`·`createTheme`·`releaseTheme`·`useStyles`·`useTheme` + `ThemeProvider` + `ThemeContext` + `defineThemes`가 돌려주는 `store`(별도 export 아님). 타입 `StyloTheme`, `Style`, `Args`, `VariantDecl`, `VariantFn`, `VariantFnOf`, `Resolve`, `SheetInput`, `ValidSheet`, `ThemedSheet`, `StylesOf`, `ThemeHandle`, `ThemeStore`, `ThemeProviderProps` | P4 §1.1, §7.3 |
| D60 | `/core` = React 없는 부분집합 + `resolveStyles` + `__resetForTests` (+ `prewarm`, H2 실패 시). **별도 `/react` entry 없음**. deep import(`stylo-native/lib/…`)는 `exports`로 차단 | P4 §7.2 |
| D61 | `prewarm`: 시그니처 확정, **export는 H2 실패 시에만**(통과 시 내부/테스트 전용). 첫 paint 이후 idle에서 호출 권장; variant entry는 채우지 않음 | P4 §1.1, §5.11, §9-4 |
| D62 | theme 타입 전략 = **(b) module augmentation** `declare module 'stylo-native' { interface StyloTheme extends AppTheme {} }`. `createStylo` factory는 v1 없음. `StyloTheme`은 반드시 `interface`(alias는 augmentation 불가 [fact]), core 한 모듈에 선언 + main/core 양쪽 re-export(V15) | P4 §2, §9-2 |
| D63 | `createTheme(obj)`의 `obj` 타입 = augmented `StyloTheme` 전체(partial 불가). 런타임 dev key-set parity(W9)와 같은 계약. 관용구 `createTheme({ ...handles.light.theme, colors: {...} }, name)` | P4 §2.3 |
| D64 | 이름 유지: `createTheme`/`releaseTheme`(동적), `defineThemes`(집합 등록 + initial), `store.set`(원안 `setTheme`). 원안 3개 → 함수 7 + 컴포넌트 1 + Context 1(+ core 2, H2 실패 시 1) | P4 §1.2, §9-3 |
| D65 | 제외: `useThemeHandle`, `createStylo`, `store.current` getter, `StyleSheet` 재export, `flatten`류 유틸(RN 것 사용) | P4 §1.1 |
| D66 | type-only 추가 3: `ThemeStore<N extends string = string>`(method 문법으로 bivariance), `StylesOf<D>`, `ThemeProviderProps` 판별 유니언(`store` xor `theme` xor 상속; 동시 지정은 컴파일 에러) | P4 §3.1, §8 #1·#3·#7 |
| D67 | `ThemeHandle` 공개 타입: `name`, `theme`, `readonly released`; `i`는 `@internal`. 내부 필드(`ThemedSheet.slots/factory`, `VariantDecl.__v`, `G`, `store._*`) 전부 `@internal` + `stripInternal`. 공개 `.d.ts`는 `declare class ThemedSheet<R>`(런타임 클래스명 `ThemedDef` 유지) | P4 §3.1, §7.4, §8 #2·#11·#13 |
| D68 | `variants({ base?, axes, defaults? })`: 적용 순서 base → 축 선언 순서(뒤가 덮음); boolean 판정 = 키 ⊆ `{'true','false'}`(키 셋이면 enum); 기본값 enum 첫 선언값/boolean false; 미선언 값은 default ordinal + dev W15; `const` 타입 파라미터 없음; `bool()` 헬퍼·`on/off` 예약어 제외 | P4 §4.1~4.4 |
| D69 | **compound variants v1 제외**(추가는 순수 additive). 대체: 결합 축, 배열 `[s.button({tone}), disabled && s.x]`, escape hatch | P4 §4.3 |
| D70 | 마이그레이션: static = import 한 줄 교체(codemod 완전 기계적); themed = factory로 감싸기 + 컴포넌트마다 `const s = useStyles(styles)` 한 줄(codemod 반자동, 남은 `styles.x`는 컴파일 에러가 체크리스트); class component = `ThemeContext` + `resolveStyles` | P4 §5.12, §6 |
| D71 | dev 메시지 24개(W1~W24) 문구·트리거·수준 확정. 접두 `[stylo]`, "무엇이 일어났다 → 무엇을 하라". Proxy 경로(W1) 절대 throw 안 함. throw는 build/init 시점 프로그래머 오류 6종(W10 factory 예외, W11 non-fresh, W12 shape 불일치, W21 `defineThemes` 전 `createTheme`, W23 unbranded theme 객체, W24 이름 중복)만 | P4 §7.5 |
| D72 | 허용 호출 컨텍스트 표(module scope / render / handler·effect / Jest)와 dev·release 차이표 확정. 예: `store.set`은 렌더 중 금지, `useStyles`는 module scope 금지(런타임 가드 불가 → rules-of-hooks), `createTheme`는 handler/effect에서 | P4 §3.3, §3.4 |
| D73 | Phase 3와의 불일치 13건은 **제안만**(type-only/dev-only). 자료구조·hot path 연산 수 불변. 적용 여부는 실행 phase에서 결정 | P4 §8 |

### 2.5 Phase 5 후 — 사용자 결정(2026-09-14)

| # | 결정 | 근거 |
|---|---|---|
| D74 | dev/release 분기는 각 모듈에서 **`__DEV__` 직접 분기** 유지(`process.env.NODE_ENV` 폴백 없음; Metro가 리터럴 인라인 + 상수 접기로 `dev.js`를 release 번들에서 제거). Metro 밖(webpack/Next.js/Vite 등)에서 RNW로 쓸 때 `__DEV__`를 define해야 한다는 것은 **패키지 README 요구사항**으로 명시(반영 완료) | P5 §2 #4, §3 DCE, §8 결정 1; PKG 요구사항 |
| D75 | `defineThemes` 전에 themed `useStyles`/`resolveStyles`가 호출되면 **dev 전용 W25 throw**(구현 완료, Jest 1개, `src/core/dev.ts` `w25NoThemes`). dev 메시지는 **25개**(W1~W24 = P4 §7.5, W25 = Phase 6 사전 작업), throw는 D71의 6종 + W25 = 7종. release는 검사 없음 | P5 §6, §8 결정 2; P6B 사전 작업; AGENTS.md 레이아웃; PKG 제약 |
| D76 | `ThemedSheet<R>`의 **공개 phantom `readonly __r?: R` 확정**(P4 §8 #8 대안). 산출 d.ts에서 private brand의 `R`이 소거되어 `ThemedSheet<A>`↔`ThemedSheet<B>` 상호 할당이 허용됐던 것(V13(iii))을 막는다. 런타임 필드 없음, `prewarm`의 공변 유지, 자동완성에 `__r`이 보이는 대가 수용 | P5 §2 #3, §4 V13, §8 결정 3; P6B 사전 작업 |
| D77 | Phase 6 regime: **iPhone 실기기 release 본 측정** + Android 에뮬레이터 release·iOS 시뮬레이터 release는 **참고 측정**. React Compiler on/off는 **iOS에서 정확성 게이트**(결과 동일 여부)로만 확인하고 성능 매트릭스는 compiler on(Expo 기본)으로 고정. 4조합 × 3플랫폼은 하지 않는다. ※ D35의 "실기기 중급 Android"·Reassure는 이 결정으로 대체(§9-18) | P5 §8 결정 4; P6B 확정된 측정 조건 |

### 2.6 Phase 6 후 — 사용자 결정(2026-09-14)

| # | 결정 | 근거 |
|---|---|---|
| D78 | **H4(dedupe) fail 처리**: 지금 제거하지 않는다. iPhone 실기기 측정 시 static 키 **90%** sheet 시나리오로 dedupe on/off를 재측정하고, 그때도 효과가 없으면 제거(기본 off가 아니라 **코드 삭제**: `__setDedupe` 스위치와 `src/core/dedupe.ts`의 canonical 비교). 그때까지 현재 코드(dedupe on, D27) 유지 | P6 §5 H4, §9, §10 결정 1 |
| D79 | **H13(tsc) fail 처리**: 다음 단계(`harness:executing`의 step)에서 `ValidSheet`를 **factory overload에만** 적용하고 `Resolve`를 단순화하는 type-only 작업을 넣는다. 수용 기준: 같은 `apps/benchmark/scripts/h13-tsc.mjs`로 `StyleSheet.create` 프로젝트 대비 **check time 1.5배 이내**. hot path·런타임 변경 없음 | P6 §3.6, §5 H13, §10 결정 2; §5 H13 조치 열 |
| D80 | **H10·H12 microbench fail 종결**: "시나리오 규모에서 비가시(S3 1회당 `slot.handle === h` + `instanceof` 합계 2.6 ms 미만, 시뮬레이터/에뮬레이터 release)"로 문서화하고 닫는다. `instanceof` class brand(D25)와 handle 정합성 비교(D41)는 **유지**. data-property tag 비교·index 재사용 재검토는 하지 않는다 | P6 §3.5, §5 H10·H12, §9, §10 결정 3 |
| D81 | **재검토 게이트 판정(3개 모두 미발동)은 시뮬레이터/에뮬레이터 release 결과로 인정**한다 → 아키텍처 유지, Phase 6 종결. iPhone 실기기 측정은 기기 연결 시 P6 §7 절차(`collect.mjs serve --device-kind device` + `expo run:ios --device --configuration Release`)로 **별도 실행**하며, **S3 iOS compiler on(8/10 라운드 d 느림)과 S4 compiler off(median 차이)를 우선 재확인**한다. 실기기 수치는 아직 없다 | P6 §6, §7, §10 결정 4 |
| D82 | **H2 pass** → `prewarm` main export **불필요**, `stylo-native/core`에만 유지(D61의 조건 종결, §9-5 해소). **H3 pass** → positional overload **불필요**(D20의 조건부 확장 미발동); 단 iOS compiler off에서 median 차이가 있어 실기기 재확인 후 재검토. 둘 다 구현 변경 없음 | P6 §5 H2·H3, §9 |
| D83 | `peerDependencies` 하한 **`react-native >=0.82`의 근거**(§9-2 해소): (1) 라이브러리는 **New Architecture 전용**이며 0.82부터 legacy architecture를 비활성화할 수 없다. (2) 캐시 자료구조가 쓰는 **WeakRef**(D40 `G.definitions`)는 New Arch에서만 동작(RN ≥ 0.75). 상한 없음(`npx expo install` 호환, D57). P1의 `'*'`는 이 결정으로 대체 | D57, D40; P4 §7.4; P1 C8 |

---

## 3. 아키텍처 한 페이지 요약

**객체 소유 그래프**(P3 §1). 프로세스 전역 `G`(Symbol.for 슬롯) → `store`(1개: `initial`, `_current`, named handles) · `context` · `definitions[]`(WeakRef). 사용자 모듈 → `ThemedDef`(strong; `factory`, `slots[]`, `canonical`, `meta`) → `slots[h.i]` → `ThemeSlot{ handle, sheet, tables }` → `sheet[k]`(plain: `StyleSheet.create` 통과 객체 또는 canonical 공유 객체 / variant: closure / function: 그대로), `tables[j].entries[idx]`(lazy). React 측: root `ThemeProvider` state(handle) → Context → `useStyles` 소비자. static sheet = 사용자 객체 그대로(variants 키만 in-place로 closure 교체). 안정성: `sheet`·entry identity는 slot 수명(= `releaseTheme`/HMR 재정의까지) 동안 고정; hot path는 `def`, `h`, `def.slots`, slot 필드만 읽고 가변 전역은 절대 안 읽음. 시점별 흐름(module init → 첫 선택 → 렌더 → 전환 → variant 호출 → release → HMR)은 P3 §1.2.

**release hot path**(P3 §3). themed `useStyles(def)`: ① `def instanceof G.ThemedDef`(static이면 즉시 반환) ② `useContext(ThemeContext)` ③ `h === null`이면 `G.store.initial` ④ `def.slots` ⑤ `h.i` ⑥ `slots[i]`(uint32) ⑦ `!== undefined` ⑧ `slot.handle` ⑨ `=== h` ⑩ `slot.sheet` 반환. miss → `buildSlot`(cold). variant 호출 `s.button(args)`: `args === undefined ? entries[defaultIndex]` : 축마다 `args[axes[j]]`(computed string) → bool 분기 또는 `ord[j][v]` → `idx += o × stride[j]` → `entries[idx]` → `undefined`면 `fillEntry`. 할당 0(인자 리터럴은 사용자 측, compiler가 memo).

**public API 표면**(P4 §7.3).

| entry | 값 | React import |
|---|---|---|
| `stylo-native` | `createStyleSheet`, `variants`, `defineThemes`, `createTheme`, `releaseTheme`, `useStyles`, `useTheme`, `ThemeProvider`, `ThemeContext` (`prewarm`은 H2 pass로 추가 안 함, D82) | 있음 |
| `stylo-native/core` | 위의 비-React 함수 + `resolveStyles`, `__resetForTests`, `prewarm`(D82) | 없음(`react-native`의 `StyleSheet`만, 한 모듈에 격리) |
| `stylo-native/package.json` | 도구용 | — |

**파일 layering**(P2 §2, P3B). core(React 없음: 레지스트리, `ThemedDef`, build/fill/dedupe, dev Proxy, HMR, 타입) → adapter(React: `ThemeProvider` bridge, `useStyles`, `useTheme`, `ThemeContext`) → main entry = core 재export(`resolveStyles`·`__resetForTests` 제외) + adapter. 빌드: CJS + ESM dual, `exports` 순서 D30. dev/release 코드 경로가 갈리는 곳은 dev Proxy와 HMR stash 두 곳뿐(따로 테스트).

---

## 4. 검증 필요 항목 통합표 V1~V21

V1~V12는 P3 §7, V13~V17은 P4 부록. V18~V21은 Phase 2 FLAGGED/공격 mitigation에서 번호 없이 남아 있던 설계 의존 가정을 이 문서가 이어 번호 매긴 것(새 결정 아님). "처리 단계"는 Phase 5 prototype(프로브·단위 테스트 포함) / Phase 6 benchmark / 문서화 중 하나. "상태(Phase 5·6)"는 확인됨 / 부분 확인 / 미확인이며 근거는 P5 §4·P6 §1·§5 또는 `packages/stylo-native/src/__tests__/` 아래 Jest 파일. 미확인 항목은 새 결정 없이 미확인으로 남긴다.

| # | 가정 | 확인 방법 | 처리 단계 | 상태(Phase 5·6) | 근거 |
|---|---|---|---|---|---|
| V1 | `StyleSheet.create({ e })`로 variant entry를 1개씩 등록해도 native(identity·dev freeze)와 RNW(WeakMap 등록)가 정상이고, 등록된 객체 재전달이 무해 | RN 0.87 Jest preset + RNW 0.21 단위 테스트(identity, `Object.isFrozen`, `getStyleElement`) | Phase 5 | 확인됨 | P5 §4 V1(`web/rnw.test.tsx`: RNW 등록·identity). native 경로는 P5 §3 Jest native 프로젝트 + iOS/Android smoke 통과 |
| V2 | eslint-plugin-react-hooks의 member-call hook 처리(FLAGGED). 설계는 `def.useStyles()`를 제공하지 않아 결정 영향 없음 | 플러그인 소스 `isHook` 확인 | 문서화 | 미확인(문서화 단계, 결정 영향 없음) | — |
| V3 | Reanimated `freezeObjectInDev`가 frozen 객체를 건너뛰고 non-frozen 컨테이너에 accessor를 설치 | Reanimated 4.5.1 예제에서 `useAnimatedStyle`에 `s` 캡처 후 descriptor 확인 | Phase 5 | 미확인 | Reanimated 미설치(P6 §5 H9와 같은 이유) |
| V4 | `module.hot`이 Metro dev에서 node_modules 모듈에도 존재하고 Jest에는 없음 | 두 템플릿에서 `typeof module.hot` 로그 | Phase 5 | 확인됨 | P5 §4 V4(smoke 로그 `hasModuleHot`: Metro dev true, Jest/Node/web release false) |
| V5 | Hermes V1이 holey 배열(`slots`, `entries`)을 어느 밀도까지 indexed storage로 유지하고 hole 읽기가 uint32 fast path인지 | Hermes V1 CLI microbench(길이 8/64/1024, 홀 비율) + `-dump-bytecode` [H11] | Phase 6 | 부분 확인 | `HermesInternal.getInstrumentedStats` V1 가용(P6 §1). holey `slots`/`entries` 읽기 = dense 노이즈 이내(P6 §5 H11, iOS sim·Android emu release). `-dump-bytecode`·밀도별 microbench는 미수행 |
| V6 | 같은 key 순서로 조립한 sheet가 theme 간 hidden class 공유(< 64키) | `hermesc -O -dump-bytecode` + 교대 읽기 microbench [H7] | Phase 6 | 미확인 | `hermesc` dump 미수행(런타임 hidden class를 보여주지 못함). 교대 읽기 microbench는 노이즈 밖으로 느려 H7 fail, 원인 미확정(P6 §5 H7) |
| V7 | React Compiler 1.0.0이 `const s = useStyles(def)` 정확한 샘플에서 JSX deps에 `s.card`·`cond && s.row`·variant 호출을 넣음(Phase 2는 `styles.useSheet()` 유사형만 검증) | CI 컴파일 스냅샷 | Phase 5 | 확인됨 | P5 §3·§4 V7(`compiler-snapshot.test.ts`) |
| V8 | Expo Router web SSR에서 렌더 중 삽입된 RNW 규칙이 수집 CSS에 포함 | `renderToString` 후 `getStyleElement()` 단언 | Phase 5 | 확인됨 | P5 §4 V8(`web/rnw.test.tsx` SSR `renderToString` + `getStyleElement`) |
| V9 | `S & SheetInput`·`S & ValidSheet<S>` 오타 검출이 RN 0.87 실제 `.d.ts`에서 성립(Phase 2는 stub) | 실제 타입으로 tsc 5.9 probe | Phase 5 | 확인됨(제약 변경) | RN 실제 타입에서는 `S extends SheetInput`이 오타를 못 잡아 factory 제약을 `FactorySheetInput`으로 바꿔 성립(P5 §2 #1, §4) |
| V10 | `ImageStyle` 멤버가 `StyleProp<ViewStyle>`에 할당 가능(variant 반환형) | tsc probe | Phase 5 | 확인됨 | P5 §4 V9/V10(`__typetests__/api.test-d.tsx`, fixture 프로브) |
| V11 | `Symbol.for` 슬롯의 `ThemedDef` 클래스를 두 번째 패키지 copy가 채택해도 `instanceof`·필드 shape 호환 | pnpm 중복 설치 fixture + Jest | Phase 5 | 부분 확인 | Jest `isolateModules`로 두 core copy를 띄워 `instanceof`·slot 공유 확인(`duplicate-copy.test.ts`). pnpm 실제 중복 설치 fixture는 없음(fixtures는 npm tarball) |
| V12 | `Object.freeze`한 sheet 컨테이너를 RN `View`/`Text`/RNW `createDOMProps`가 변경하려 들지 않음 | dev 예제 앱 전 화면 + RNW smoke | Phase 5 | 확인됨 | P5 §4 V12(`web/rnw.test.tsx`) + iOS/Android/web smoke 13/13(P5 §3) |
| V13 | `private declare readonly __stylo: R`의 선언 emit이 `R`을 소거해도 `useStyles`의 `R` 추론·`StylesOf`·spread 강등이 유지되는지, `ThemedSheet<A>`↔`<B>` 상호 할당이 생기는지 | 빌드 산출 `.d.ts`로 tsc probe 3건 | Phase 5 | 확인됨((iii)는 phantom으로 차단) | (i)(ii) 유지, (iii) 소거 확인 → `readonly __r?: R`(D76). `fixtures/jest-rn/typeprobes/probe.tsx`(P5 §2 #3, §4) |
| V14 | `exports` 조건 순서 `types → require → react-native → default`에서 Metro(RN CLI·Expo)가 어느 파일을 고르는지(`require` 조건이면 CJS를 받아 ESM 출하가 Metro에 무의미할 수 있음; 순서는 바꾸지 않음) | 두 템플릿 번들 소스맵 resolved path; Expo tree-shaker on/off 번들 크기 | Phase 5 | 확인됨 | Metro는 iOS·web 모두 `react-native` 조건 → `lib/module/*.js`(ESM)(P5 §4, export 소스맵). tree-shaker on/off 번들 크기 비교는 미수행 |
| V15 | `StyloTheme`을 core에 선언하고 main에서 re-export할 때 양쪽 specifier의 augmentation이 같은 interface에 병합. 누락 시 첫 factory에서 `StyloTheme` 지목 에러 | tarball 기준 tsc probe 3건 | Phase 5 | 확인됨 | P5 §4 V15(fixture 프로브 `viaCore`) |
| V16 | `ThemeProviderProps` 판별 유니언이 React 19.2 `@types/react` JSX에서 동시 지정 거부·단독/무지정 허용 | tsc probe 4건 | Phase 5 | 확인됨 | P5 §4 V16(프로브·타입 테스트: store+theme 동시 지정 에러) |
| V17 | RN 0.87 `Pressable` style callback 상태 타입에 `pressed` 외 키(`hovered`·`focused`) 유무; W16 트리거와 §5.6의 TS2322가 실제 타입에서 성립 | `.d.ts` 확인 + tsc probe | Phase 5 | 부분 확인 | TS2322 성립(`api.test-d.tsx`, P5 §4). `hovered`/`focused` 키 유무는 보고서에 기재 없음 |
| V18 | `useState` + `useLayoutEffect` bridge는 `startTransition`을 유지하고 uSES는 sync로 강제한다(FLAGGED: React 문서와 일치하나 facts 밖). D17의 전제 | 5-deep 스택에서 `startTransition(() => store.set())` 후 lane 관찰(React Performance Tracks) | Phase 5 | 미확인 | `startTransition` lane 관찰 미수행(테스트·시나리오 없음) |
| V19 | Android `PlatformColor` live update와 `<Text>`에서의 `DynamicColorIOS` 동작(D14의 iOS·색상 한정 경계) | 실기기 Android/iOS에서 시스템 스킴 전환 후 색상 확인 | 문서화(경계 명시) | 미확인(문서화 단계) | 실기기 미측정 |
| V20 | rules-of-hooks 규칙이 Expo·RN CLI 두 템플릿의 기본 eslint 설정에 존재(module-scope `useStyles` 함정의 유일한 방어) | 두 템플릿 eslint config 확인 | 문서화 | 미확인(문서화 단계) | 두 템플릿 eslint 설정 미확인 |
| V21 | `Modal`·FlashList v2 recycling·react-freeze 아래에서 `useStyles` 소비자가 전환을 놓치지 않음(FLAGGED; react-freeze는 공격자가 소스 확인, Modal은 미검토) | 예제 앱 시나리오 + `enableFreeze(true)` | Phase 5 | 미확인 | 예제 시나리오 미구현(P6 §5 H14와 같은 사유: 내비게이션 스택 없음) |

---

## 5. 가설 통합표 H1~H14

H1~H9는 P2 §5, H10~H12는 P3 부록, H13은 P4 부록. H14는 phase2-attacks(React 공격 S-navigation)에 번호 없이 있던 가설에 이 문서가 번호를 부여한 것. 공통 환경 = D35. "미기재"는 원문에 조치가 없음을 뜻하며 이 문서가 채우지 않는다. "Phase 6 판정"은 P6 §5 그대로(pass / fail / 부분 pass / 미측정)이고 판정 후 조치는 D78~D82. regime 약어: **iS** = iOS 시뮬레이터 release(compiler on), **iSoff** = 같은 것 compiler off, **AE** = Android 에뮬레이터 release, **host** = 호스트 tsc. 실기기 regime은 없다(D81).

| # | 주장 | pass 기준 | 측정 방법 | 실패 시 조치 | Phase 6 판정 | regime |
|---|---|---|---|---|---|---|
| H1 | themed 렌더당 비용은 `useContext + useMemo` 기준선과 노이즈 이내 | 1000 themed View에서 Reassure 유의차 없음. plain StyleSheet 대비 delta는 보고만, 주장 금지 | Reassure, compiler on/off | 차이가 너무 크면 아키텍처 재검토(§6 Phase 6 규칙) | **pass**(S3 d vs b 노이즈 이내; a 대비 delta는 보고만) | iS·iSoff·AE |
| H2 | 두 번째 전환 = context 기준선 전환 시간; 첫 전환만 lazy build만큼 초과 | 첫 − 두 번째 < 1 프레임 | `store.set` → commit 마크(Performance Tracks) | `prewarm` export(D61) | **pass**(첫−두 번째 < 1 프레임, d vs b second 노이즈 이내; prewarm 효과는 50 defs 규모에서 노이즈 아래) → D82 | iS·iSoff·AE |
| H3 | 객체 인자 variant 호출(computed string 축 읽기)이 삼항과 노이즈 이내 | 1000 Pressable toggling, compiler off | 세 구현 비교: computed 읽기 / 선형 `===` 스캔(축 ≤ 4) / positional | positional overload 추가(`VariantFnOf` 확장, D20) | **pass(주의)**(S4 d vs a 노이즈 이내; iSoff median 차이는 실기기 재확인 항목) → D82 | iS·iSoff·AE |
| H4 | dedupe가 static 키 50% sheet에서 switch-to-commit 시간을 줄임 | themed 키 뒤 배열 포함 측정 가능한 감소(C2 조건부 bailout 감안) | dedupe on/off 두 빌드 | dedupe 제거(기본 off) | **fail**(dedupe off vs on 노이즈 이내 = 측정 가능한 감소 없음) → D78(실기기 90% 재측정 후 결정) | iS·iSoff·AE |
| H5 | (P3 재정의) live 메모리 = Σ_{live handle} Σ_{렌더된 def}(sheet + 비공유 style + closure + 채워진 entry) | 선형성 확인(원문에 수치 기준 없음) | N theme prewarm → release → 재렌더 → GC → heap, HV32/HV64 각각. `HermesInternal.getInstrumentedStats` V1 가용성 먼저 확인 | 미기재(문서화) | **부분 pass**(할당 N=4/8/16 선형; 해제 후 잔존 heap은 강제 GC 부재로 측정 불가) | iS·AE |
| H6 | dev/release 차이는 dev Proxy 읽기(`def.slots` 1회)와 freeze뿐 | 동일 시나리오 dev 측정과 release 차이가 그 둘로 설명됨 | 같은 시나리오 dev 빌드 | 문서화("dev에서 벤치마크 금지") | **미측정**(dev regime 미실행; 방법은 P6 §5) | — |
| H7 | 한 factory의 sheet들은 64키 미만에서 hidden class 공유 | bytecode dump에서 같은 transition chain; 교대 읽기 microbench 노이즈 이내 | `hermesc` dump + microbench(V6) | 미기재 | **fail(microbench)**(교대 읽기가 단일 sheet 반복보다 노이즈 밖으로 느림, 대조군보다는 빠름, 원인 미확정) → 문서화만(P6 §9) | iS·AE |
| H8 | 앞선 prop 변경 후 `style`, `<Text>` 배열 style 시나리오에서 라이브러리 고유 delta 없음 | StyleSheet와 노이즈 이내 | 해당 시나리오 Reassure(완전성 비평 (a)5) | 미기재 | **pass**(S3p·S3t d vs b 노이즈 이내; AE의 d vs a 차이는 b vs a도 같은 크기 = themed 공통 비용) | iS·AE |
| H9 | 전체 sheet worklet 캡처 비용은 sheet 크기에 비례 | — | 100 animated card + 전환 | 문서화(worklet은 primitive 캡처 + `s` deps) | **미측정**(Reanimated 미설치) | — |
| H10 | hot path `slot.handle === h` 비교는 없을 때와 노이즈 이내 | 1000 themed View, compiler off, 두 selector 빌드 Reassure | 비교 있음/없음 | index 재사용(D41) 재검토 | **fail(microbench)**, 시나리오 규모에서 비가시 → D80 종결(비교 유지) | iS·iSoff·AE |
| H11 | 동시 live theme ≤ 64에서 holey `slots`/`entries` 읽기는 dense와 노이즈 이내 | — | V5 microbench + 실기기 1000 View | 미기재 | **pass**(holey = dense 노이즈 이내) | iS·AE |
| H12 | `useStyles` 진입 `instanceof`는 data-property tag 비교와 노이즈 이내 | — | selector microbench, compiler off | 미기재 | **fail(microbench)**, 시나리오 규모에서 비가시 → D80 종결(`instanceof` 유지) | iS·iSoff·AE |
| H13 | `ValidSheet`·`Resolve`·`ThemeStore<N>` 매핑 타입이 sheet 500 × theme 3 규모에서 tsc 시간을 StyleSheet 대비 노이즈 이내로 유지 | check time·instantiations 유의차 없음 | 합성 프로젝트 `tsc --extendedDiagnostics` 두 버전 | `ValidSheet`를 factory overload에만, `Resolve` 단순화 검토 | **fail**(check time·instantiations 노이즈 밖) → D79(다음 step에서 타입 단순화, 1.5배 기준) | host(TS 6.0.3) |
| H14 | 전환 비용은 mount된 모든 non-frozen 화면의 소비자 수에 비례(보이는 화면만이 아님) | — | 5-deep 스택, `enableFreeze(true)` 유무 Performance Tracks | 문서화(unfocused·unfrozen 화면 재렌더 명시) | **미측정**(5-deep 스택 시나리오 미구현) | — |

외부 vendor 측정치(우리 측정 아님, 주장 금지): uniwind-benchmarks(2026-03, release, iPhone 17 Pro) StyleSheet 49.7 ms < Uniwind Pro 57 < Unistyles 66 < Uniwind 81 < NativeWind 4/5 197/258 ms [P1 landscape]. 2024 DEV 시뮬레이터 벤치마크는 전부 노이즈 이내. Hermes ns 수치(call ~10–25 ns, Map.get ~5x, Proxy ~4–8x)는 legacy 데스크톱 지표 [P1 Hermes].

Phase 6 실측 수치(median/p95, Δ, 부호 일관성)는 P6 §3·§5·부록 A와 `apps/benchmark/results/summary.md`에만 있고 전부 시뮬레이터/에뮬레이터 release다. 이 표에는 옮기지 않는다.

---

## 6. 실행 phase 범위(초기 프롬프트 원문 준수)

**Phase 5 prototype.** static style / theme style / dynamic style / cache **4가지만** 구현한다. production 품질을 목표하지 않는다. 자료구조는 P3, API는 P4를 그대로 따르며 새 설계 결정을 내리지 않는다. §4의 Phase 5 항목(tsc/Jest 프로브, 컴파일 스냅샷, RNW smoke, pnpm fixture)은 이 단계의 부산물로 처리한다. 테스트 매트릭스(P2 A/D 설계 원문): RN jest preset(core + adapter), compiler on/off 컴파일 스냅샷, RNW smoke, 두 Jest preset(`@react-native/jest-preset`, `jest-expo`)으로 packed tarball 실행.

**Phase 6 benchmark.** prototype을 `StyleSheet.create`와 inline style과 **먼저** 비교한다. 조건: release 빌드, 실기기(iPhone + 중급 Android), compiler on/off, 기준선 둘 — plain StyleSheet 대비 **delta**와 "StyleSheet + useContext + useMemo" 대비 **parity**(D7). 차이가 너무 크면 아키텍처 재검토. NativeWind/Unistyles 비교는 **그 다음**. 어떤 수치도 이 단계 전에 발표하지 않는다(D7, D10).

**모노레포 구조.** consolidate-brief 원문이 지정한 구조: `packages/stylo-native`(라이브러리), `apps/example`(예제), `apps/benchmark`(벤치마크) 또는 경쟁 라이브러리별 앱 분리. ※ 지시서가 근거로 지목한 phase2-review-notes의 packaging·monorepo·benchmark addendum은 파일에 존재하지 않는다(§9-1). 아래는 존재하는 원문에서 재구성한 근거이며 새 결정이 아니다.
- 분리 이유 [P1 landscape/packaging fact]: NativeWind v4는 Babel, v5는 Metro import-rewrite + Tailwind 설정; Unistyles 3은 필수 Babel plugin + Nitro + New-Arch 전용 + Expo Go 불가; Uniwind는 Metro resolver에서 `react-native` 모듈 자체를 redirect. 전부 **앱 전역** Babel/Metro 설정이므로 한 앱에 같이 두면 baseline(plain StyleSheet)과 stylo 측정이 오염된다. 따라서 `apps/benchmark`는 변환 없이 stylo vs StyleSheet vs inline만, 경쟁 라이브러리는 각자 앱.
- 도구 관행 [P1 packaging]: create-react-native-library 'JavaScript library' 타입, `packages/*` + `apps/*`, yarn 4 workspaces(Reanimated) 또는 bun(Unistyles, Legend List); pnpm은 Expo SDK 54+에서 동작하지만 이 라이브러리들의 관행은 아님. 중복 설치(pnpm/monorepo hoisting)는 V11·W18의 대상.

**벤치마크 시나리오·도구**(P2 §5, P3 부록, phase2-attacks, P1 완전성 비평 (a)5·(a)6에서 재구성).
- 시나리오: (a) 1000 themed View 렌더당(H1); (b) 전환 1회차/2회차 `store.set` → commit(H2); (c) 1000 Pressable variant toggling, compiler off, 3 구현(H3); (d) static 50% sheet dedupe on/off, themed 키 뒤 배열 포함(H4); (e) N theme prewarm → release → GC heap, 플랫폼별(H5); (f) 같은 시나리오 dev 빌드(H6); (g) hermesc bytecode + 교대 읽기(H7, V6); (h) **`style` 앞에 바뀐 non-style prop** + `<Text>` 배열 style + Text-with-overrides(H8, 완전성 비평 (a)5 — 없으면 best case만 측정하는 것); (i) 100 animated card 전환(H9); (j) handle 비교·holey 배열·instanceof microbench(H10~H12); (k) 5-deep 스택 freeze 유무(H14); (l) tsc 규모(H13).
- 도구(2026 표준 [P1 landscape]): Reassure 1.6(React.Profiler, CI), RN DevTools Performance panel + React Performance Tracks(0.83+), Rozenite, Expo Observe(프로덕션). Flashlight·@shopify/react-native-performance는 stale/archived. 메모리는 RN DevTools Memory / Hermes heap snapshot, `HermesInternal.getInstrumentedStats`는 V1 가용성 선확인.
- 함정: 사용자는 dev에서 벤치마크한다(dev Proxy·freeze·비최적화 bytecode 차이, H6); 0.87 이하는 색상 키 변경마다 `normalizeColor` 재실행(0.88-rc부터 캐시 [P1 (b)4]); iOS HV64는 legacy Hermes 대비 메모리 증가 이슈, Android HV32는 non-int32 double을 boxing [P1 Hermes surprises 2].

**Phase 5·6 상태(2026-09-14): 완료, 재검토 게이트 미발동(D81).** Phase 5는 P5 §3 게이트 전부 통과(tsc strict, Jest native+web, tarball 두 preset, React Compiler 스냅샷, expo-doctor, iOS/Android/web smoke, release DCE). Phase 6는 iOS 시뮬레이터 release(compiler on/off)·Android 에뮬레이터 release에서 13개 시나리오 실측, 게이트 (1) S3 d vs b, (2) S4 d vs a, (3) S5 second d vs b 모두 노이즈 이내(P6 §6) → 아키텍처 유지. compiler on/off 정확성 게이트 통과(P6 §4). regime은 D77, 판정 인정은 D81.

남은 후속 작업(순서 무관, 새 결정 아님):
- **iPhone 실기기 release 측정**: 기기 연결 시 P6 §7 절차로 별도 실행. S3 iOS compiler on·S4 compiler off 우선 재확인(D81). 결과 파일 `apps/benchmark/results/ios-device-release-<date>.json`.
- **H4 dedupe 90% 재측정**: 실기기 측정 시 static 키 90% sheet 시나리오로 on/off 재측정, 효과 없으면 코드 삭제(D78). 그때까지 dedupe on 유지.
- **H13 타입 단순화 step**: `ValidSheet`를 factory overload에만, `Resolve` 단순화. 수용 기준 `h13-tsc.mjs`로 `StyleSheet.create` 대비 check time 1.5배 이내(D79). `harness:executing` step으로 넣는다.
- **미측정 H6/H9/H14**: H6는 dev regime 1회(`expo start` + `collect.mjs ingest --regime dev`), H9는 Reanimated 설치 전제, H14는 내비게이션 스택 시나리오 전제(P6 §9). 결정 없음.
- **여전히 제외**: `apps/example`, compound variants(D69), 런타임 차원(D5), positional overload(H3 pass → 불필요, 실기기 재확인 후 재검토, D82). NativeWind/Unistyles 비교는 미착수(P6B 범위 밖).
- 종결된 것: H2 pass → `prewarm` main export 없음(`/core`만, D82). H10·H12 종결(D80). H7은 문서화만(P6 §9).

---

## 7. v1 제외 / 추후 항목과 조건

| 항목 | v1 | 추후 조건 | 근거 |
|---|---|---|---|
| positional variant overload | 제외 | H3 실패 시. `VariantFnOf<D>`에 call signature 추가 + 축 순서 튜플. Phase 6: H3 pass → 불필요, 실기기 재확인 후 재검토(D82) | D20, P3 §5, D82 |
| `prewarm` export | main 제외, `/core`에서 export(P5B 9) | H2 실패 시 main export. Phase 6: H2 pass → main export 불필요(D82) | D61, D82 |
| compound variants | 제외 | 수요 발생 시 additive 추가(`compound?: { when, style }[]`, cold path만; 선언 순서 우선 규칙 문서화 필요) | D69 |
| 런타임 차원(fontScale, breakpoint, insets) | 제외 | 명시적 두 번째 캐시 차원으로 설계 후. v1은 사용자 코드(`useWindowDimensions`) | D5 |
| RNW 최적화 / SSR | "동작하되 최적화 안 됨" | RNW `StyleSheet.create` 라우팅 추가; SSR per-request Provider는 문서 | D6, D33 |
| native ShadowTree accelerator | 없음 | zero-re-render가 hard requirement가 될 때, **별도 패키지**(좁은 peer, scoped Metro redirect, commit hook) | D9, D34 |
| Rust | 없음 | 정당화 불가(C++ shim 필수, Nitro 미지원, EAS 툴체인 없음) | D9 |
| `createStylo` factory(theme 타입 (a)) | 없음 | 필요 시 type-only wrapper로 non-breaking 추가 가능 | D62 |
| ESLint 플러그인(module-scope 선택, non-hook 인자, non-use wrapper) | 없음(로드맵) | 자료구조로 못 막는 오용을 lint로 | D34, P3 §6 |
| single-slot memo / 다중 entry arg 캐시(escape hatch) | 없음 | 없음(C6: per-call-site memo가 Fabric bailout에 충분) | D28, P1 C6 |
| dedupe | on | H4 실패 시 제거. Phase 6: H4 fail(효과 측정 불가) → 실기기에서 static 90% 재측정 후 결정, 그때까지 유지(D78) | D27, D78 |
| index LIFO 재사용 | on | H10 실패 시 재검토. Phase 6: H10 microbench fail이나 시나리오 비가시 → 유지, 종결(D80) | D41, D80 |
| FinalizationRegistry | 미사용 | Hermes 260318099(RN 0.88+)부터 가용하나 채택 계획 없음 | D40, C9 |
| `VariantFn` 정밀 반환형(`Style` union → 축별 정확 타입) | union | 후속 minor, `VariantFn` 한 곳만 변경 | P3 §5, P4 §4.1 |
| codemod 2단계(themed) | 반자동 | "컴파일 에러 수를 줄이는 도구"로 포지셔닝 | D70 |
| next-launch theming, `DynamicColorIOS` 토큰 | 문서 레시피 | — | D14, D34 |
| Phase 4 §8 제안 13건(type-only/dev-only) | Phase 5에서 채택 | P5B 읽을 것 2가 채택 지시, 결과는 P5 §2(#3의 store+theme 동시 지정 JS 경고만 미구현, P5 §5) | D73, P5B, P5 §2·§5 |
| `useThemeHandle`, `store.current`, `StyleSheet` 재export | 제외 | — | D65 |

---

## 8. 작업 규율

1. **fact / hypothesis 분리.** 소스로 검증된 것만 [fact]. 측정 안 된 수치·성능 주장은 전부 [H<n>] + 측정 방법. 단일 버그 리포트를 일반화하지 않는다(D10, D11).
2. **수치 금지.** 실기기 release 측정 전에는 어떤 성능 수치도 사실로 쓰지 않는다. 외부 vendor 수치는 출처와 함께 "vendor 측정"으로만(D7).
3. **`CLAUDE.md`는 `AGENTS.md`를 참조하는 한 줄만.** 프로젝트 규칙 본문은 `AGENTS.md`에 둔다.
4. **pure JS · `npx expo install` 호환.** native 코드 없음, `peerDependencies` 넓은 범위(D57), `expo install`은 미등록 패키지를 그대로 통과하므로 별도 조치 없음. deep import 금지(D38).
5. **우선순위 7개 고정**: 1 runtime perf, 2 allocation, 3 RN 호환, 4 예측 가능성, 5 타입, 6 DX, 7 기능 수. 충돌 시 앞 번호가 이긴다.
6. **변경 금지 결정(§2)은 재논의하지 않는다.** 새 결정이 필요하면 사용자 질문으로 올린다. 설계 문서 간 불일치는 고치지 말고 §9에 추가한다.
7. **compiler on·off 양쪽 정확성.** Expo 템플릿(compiler on)과 RN CLI(off, `inlineRequires`) 두 regime에서 같은 동작이어야 한다(P1 React surprises 1).
8. **dev/release 분리 테스트.** dev Proxy·HMR stash·freeze는 release에 없으므로 두 경로를 따로 테스트한다(H6).
9. **정책값은 정책값으로 표기**(64, 500, 256 등). 측정으로 바꿀 대상이다(D56).

---

## 9. 문서 간 모순 목록(수정하지 않음)

| # | 파일·절 | 내용 |
|---|---|---|
| 1 | `consolidate-brief.md` 읽을 것 3 · 산출물 6 ↔ `phase2-review-notes.txt` | 지시서는 review-notes의 "마지막 addendum(패키징·모노레포·벤치마크 방법론)"을 지목하지만, 파일(152줄)은 Architecture D verdict로 끝나고 addendum·monorepo·`packages/`·`apps/` 언급이 없다. §6은 다른 원문으로 재구성했다 |
| 2 | `phase1-facts.md` C8·packaging summary ↔ `phase4-brief.md`·`phase4-public-api.md` §7.4 | peerDependencies 범위: P1은 `react-native: '*'`(또는 wide range), P4는 `'>=0.82'`. 하한 근거(New Arch 전용·WeakRef 가용 RN ≥ 0.75 vs 0.82)가 어느 문서에도 명시돼 있지 않다. **해소됨(D83)**: 하한 근거 = New Architecture 전용(0.82부터 legacy 비활성 불가) + WeakRef가 New Arch에서만 동작(RN ≥ 0.75) |
| 3 | `phase1-facts.md` Decisions ¶6 · `phase3-brief.md` "definition 목록(strong array; WeakRef… 필수 요소 아님)" · `phase2-synthesis.md` §2 "plain strong array" ↔ `phase3-data-structures.md` §2.1·§8-1 | definitions 목록 보관: 앞선 문서는 strong 배열/WeakRef 불필요, Phase 3 확정은 **WeakRef 원소 배열 + sweep**. 후자가 최신 사용자 확정 |
| 4 | `phase2-synthesis.md` §6 Q3 · §3 DOCS "finite theme model" ↔ `phase3-brief.md` | Phase 2는 동적 per-user theme를 v1 밖으로 확인 요청, Phase 3 지시서는 **v1 포함**으로 확정. 후자 우선 |
| 5 | `phase2-synthesis.md` §2 Build timing "shipped only if H2 fails" · `phase3-brief.md` "명시적 `prewarm` 제공" ↔ `phase4-public-api.md` §9-4 | prewarm 출하 조건이 세 문서에서 다르다(H2 실패 시 / 무조건 제공 / 시그니처만 + H2 실패 시 export). Phase 4 §9가 최신 확정. **해소됨(D82)**: H2 pass → main export 없음, `/core`에서만 export(P5 §1 범위 9) |
| 6 | `phase2-synthesis.md` §2 Layering "HMR mints new handles at new indices, so the hot-path identity compare becomes a dev assertion" ↔ `phase3-data-structures.md` §2.2·§3.1 | index LIFO 재사용으로 `slot.handle === h`가 **정합성 조건**이 됨. Phase 3가 명시적으로 바꿨다(H10) |
| 7 | `phase3-brief.md` 확정 결정 1행 "`stylo-native/react` adapter" ↔ `phase2-synthesis.md` §2 Layering · `phase4-public-api.md` §7.2 | Phase 3 지시서는 `/react` adapter entry를 언급하지만 Phase 2·4는 main이 전체 표면이고 별도 `/react` entry 없음. **해소됨(D60)**: Phase 5 구현은 main + `/core` 두 entry뿐(P5 §1, PKG 엔트리) |
| 8 | `phase2-review-notes.txt` A api_sketch / `phase2-architecture-A.json` ↔ Phase 2 synthesis·Phase 3·4 | A 스케치의 (i) `ThemeProvider({ theme? })`에 hidden store, (ii) no-Provider fallback = `store.get()` + dev warning(sub-variant g), (iii) dev Proxy `get` trap **throw**, (iv) `variants<const A>`, (v) `defineThemes(themes, initial?)` optional, (vi) bridge `useState + useEffect`는 모두 이후 결정(D18, D19, D26, D68, D46, D17)으로 대체됨. 스케치를 근거로 쓰지 말 것 |
| 9 | `phase2-architecture-A.json` 가설 번호 ↔ `phase2-synthesis.md` §5 | A json은 "H4 = string-axis 선형 `===` 스캔이 computed lookup보다 빠름(축 ≤ 4)"으로 쓰지만 synthesis H4는 dedupe. A의 선형 스캔 가설은 Phase 3에서 H3 보강으로 흡수됨. H 번호는 synthesis·P3·P4 체계만 유효 |
| 10 | `phase3-data-structures.md` §1.1 "variants는 marker만 in-place 교체" ↔ `phase4-public-api.md` §8 #10 | static sheet에 variants marker가 있을 때 `StyleSheet.create`에 marker를 넘기면 dev `validateStyle`이 throw할 수 있음. Phase 4는 plain 키 부분집합만 넘기자고 제안(미적용). **해소됨(D73 → P5B 2)**: Phase 5가 plain 키 부분집합만 `StyleSheet.create`에 넘기고 marker 키는 closure로 교체(P5 §1 범위 2) |
| 11 | `phase3-data-structures.md` §5 `ThemeProvider(p: { store?; theme? })` · §2.2 `ThemeStore` 비제네릭 · `ThemeHandle.released` writable/`i` 공개 ↔ `phase4-public-api.md` §3.1 | Phase 4는 판별 유니언·`ThemeStore<N>`·`readonly released`/`@internal i`. Phase 4 §8 #1~#3에 제안으로만 기록, Phase 3 미수정. **해소됨(D66·D67 → P5B 2)**: Phase 5가 판별 유니언·`readonly released`·`@internal i`로 구현(P5 §1 범위 3, §4 V16) |
| 12 | `phase3-data-structures.md` §2.1 zero-subscriber arming = `providerMountedOnce` ↔ `phase4-public-api.md` §7.5 W19·§8 #5 | Phase 4는 "Provider 없이 themed `useStyles` 1회 실행"도 arming 조건에 넣자고 제안. 미적용 |
| 13 | `phase3-data-structures.md` §2.5 미선언 variant 값 = `ord[j][v] ?? defaultOrd[j]`(dev 동작 미지정) · A json "throw" ↔ `phase4-public-api.md` W15 | Phase 4는 dev error 1회 + default로 확정 제안(§8 #6). Phase 3 본문 미수정. **해소됨(D71 → P5)**: W15 = dev error 1회 + default ordinal로 구현(P5 §5) |
| 14 | `phase1-facts.md` 완전성 비평 (b)4 · landscape facts | `normalizeColor` 캐시 도입 버전: landscape는 0.87.0, core facts·commit 날짜는 0.88-rc. 비평이 0.88+로 해소했으나 landscape 본문은 그대로 |
| 15 | `phase2-review-notes.txt` FLAGGED(렌즈 1·2·4) ↔ `phase2-architecture-A.json` HMR | A 원문은 handle이 "immutable"이면서 HMR이 "rebinds each handle"이라고 씀. Phase 3 §4.3이 "rebind 없음, 새 handle 발급"으로 해소했으나 A json 본문은 그대로 |
| 16 | `phase2-review-notes.txt` DX 공격 packaging mitigation 원문 | "Also document the `tr" 에서 잘려 있다(원본 파일 자체의 절단). Jest transform 관련 문서화 지시로 추정되나 원문 복원 불가 |
| 17 | `phase4-public-api.md` §1.1 `store` "별도 export 아님" ↔ §5.12·§5.10 예제 | 예제는 `store`를 앱 모듈(`./theme`)에서 import한다. 모순은 아니지만 "라이브러리 export가 아니라 `defineThemes` 반환값"임을 실행 phase에서 혼동하지 말 것 |
| 18 | D35(`phase2-synthesis.md` §5: 실기기 iPhone + 중급 Android, Reassure + React Performance Tracks) ↔ D77 · `phase6-brief.md` 확정된 측정 조건 · `phase6-report.md` §1 | Phase 6 실제 regime은 iPhone 실기기(차단됨) + iOS 시뮬레이터/Android 에뮬레이터 release, compiler on/off는 iOS 정확성 게이트만. release는 `ReactFabric-prod`라 `Profiler.onRender`가 없어 Reassure 대신 자체 하네스(`performance.now()`)를 썼다. D77·P6가 최신. §6 "Phase 6 benchmark" 문단의 "실기기(iPhone + 중급 Android)"는 초기 프롬프트 원문이므로 그대로 둠 |
| 19 | D67 "런타임 클래스명 `ThemedDef` 유지" · §3 요약의 `ThemedDef` ↔ `phase5-report.md` §2 #5 | Phase 5는 Phase 4 §8 #13을 채택해 런타임 클래스명을 공개 d.ts와 같은 `ThemedSheet`로 바꿨다(`G.ThemedDef` 슬롯 키는 유지, `G.ThemeHandle` 슬롯 추가). P5가 최신. D67 본문·§3은 수정하지 않음 |
| 20 | D71 "dev 메시지 24개, throw 6종" · `phase4-public-api.md` §7.5 · `phase5-report.md` §1·§5 "24개" ↔ D75 · `AGENTS.md` · `packages/stylo-native/README.md` | W25(`defineThemes` 전 themed 해석, throw) 추가로 25개·throw 7종. P4 §7.5·P5 원문은 24개 그대로(W25 문구는 `src/core/dev.ts` `w25NoThemes`에만). D75가 최신 |
| 21 | §9-1 · §1 표 6행 "45KB / 152줄" ↔ 현재 `phase2-review-notes.txt`(266KB / 529줄) · `docs/design/research/benchmark-methodology.md` | README 작성 후 review-notes가 갱신되어 §9-1이 "없다"고 한 monorepo/benchmark addendum이 이제 파일 안에 있고(311행 "Monorepo/benchmark structure for the winner"), 같은 내용이 `benchmark-methodology.md`(26.7KB, S1~S8·도구·절차)로 정리돼 있다. `phase5-brief.md`·`phase6-brief.md`는 이 파일을 "먼저 읽을 것"으로 지목하지만 §1 문서 지도에는 없다. §6은 다른 원문으로 재구성한 상태 그대로(내용 충돌 없음) |
| 22 | `AGENTS.md` 레이아웃 "web 프로젝트 = react-native-web + jsdom" · `packages/stylo-native/jest.config.js` 상단 주석 ↔ `phase5-report.md` §2 #7 · 같은 파일의 web 프로젝트 설정 | 실제 web 프로젝트는 `testEnvironment: 'node'`(SSR만; React 19 서버 렌더가 jsdom에서 `MessageChannel` 미정의). P5 §2 #7이 최신 |
| 23 | 이 파일 상단 "대상: RN 0.87 / Expo SDK 57" ↔ `phase6-report.md` §1 · `phase5-report.md` §1 | Expo SDK 57 = RN 0.86.3이므로 `apps/benchmark`와 모든 Phase 6 수치는 RN 0.86.3이다. RN 0.87은 `fixtures/jest-rn`(0.87.1, Jest + tsc 프로브)에서만 확인됐다 |
| 24 | §8 규율 2 · `AGENTS.md` 규율 2 "실기기 release 측정 전에는 어떤 성능 수치도 사실로 쓰지 않는다" ↔ D81 "게이트 판정은 시뮬레이터/에뮬레이터 결과로 인정" | 모순이 아니라 읽는 법: 판정(pass/fail/미발동)은 D81로 확정됐지만 수치는 regime 표기와 함께 P6·`results/`에만 두고, README·패키지 README·PR 문구에는 수치를 쓰지 않는다. 실기기 수치는 아직 없다 |

CONSOLIDATE_DONE

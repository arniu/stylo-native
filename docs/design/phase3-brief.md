# Phase 3 brief — stylo-native 내부 자료구조 설계

당신은 React Native / Hermes / Fabric / React Compiler / TypeScript 타입 시스템에 깊은 경험이 있는 Principal Engineer다.
이 문서는 오케스트레이터가 넘기는 Phase 3 작업 지시서다. **구현 코드는 작성하지 않는다.** TypeScript interface / type 시그니처와 짧은 의사코드 수준까지만 작성한다. 패키지 스캐폴딩도 만들지 않는다.

## 프로젝트 한 줄 요약
`StyleSheet.create`와 같은 mental model(module scope 선언, plain `<View>`/`<Text>`)로 theme + 선언형 variants + caching + TypeScript를 얹는 pure-JS RN 스타일 라이브러리. Baseline은 StyleSheet.create. 우선순위: 1 runtime perf, 2 allocation, 3 RN 호환, 4 예측 가능성, 5 타입, 6 DX, 7 기능 수. 대상: RN 0.87 / Expo SDK 57 / Hermes V1 / Fabric / React Compiler on·off 모두.

## 먼저 읽을 것 (순서대로, 전부)
1. `docs/design/research/phase1-facts.md` — 웹 검증된 사실(StyleSheet.create는 identity, Fabric `===` bailout, React Compiler reactivity 규칙, Hermes 비용 모델, 패키징)과 사용자가 확정한 결정, 그리고 **fact/hypothesis 구분 규율**. 170KB이므로 offset/limit으로 나눠 읽는다.
2. `docs/design/research/phase2-synthesis.md` — Phase 2 최종 순위, 1위 설계의 sub-variant 결정, 공격 결과(Phase 3 요구사항으로 승격된 항목), Phase 6 가설 H1~H9.
3. `docs/design/research/phase2-architecture-A.json` — 1위 설계 A의 상세(data_flow, api_sketch, sub_variants, failure_modes). D의 layering(`phase2-architecture-D.json`)을 내부 구조로 채택한다.
4. `docs/design/research/phase2-review-notes.txt` — 심사 렌즈 4개의 점수·반대의견·**미검증으로 걸러진 주장 목록(FLAGGED)**과 공격 시나리오. FLAGGED 항목은 사실로 쓰지 말고 "검증 필요"로 표기한다.
5. `docs/design/research/phase2-attacks.json` — 공격 시나리오 전체(mitigation 포함).

## 확정된 결정 (변경 금지)
- 아키텍처: A의 public surface(`createStyleSheet`, `variants`, `useStyles(def)`, `defineThemes`, `ThemeProvider`) + D의 내부 layering(React import 없는 core + `stylo-native/react` adapter, `/core` subpath).
- 전역 style ID registry 없음. definition 객체가 identity이며 자기 캐시(definition → theme slot → variant table)를 소유.
- theme 전달: store + root `ThemeProvider` 1개 bridge(useState + useLayoutEffect 구독, useSyncExternalStore 아님), consumer는 `useContext`. Provider는 `store`를 **명시 prop**으로 받는다(RN CLI inlineRequires 초기화 순서 문제 회피). 중첩 Provider는 상위 handle 상속. fallback은 렌더 중 `store.current`를 읽지 않는다.
- variant 인자: 객체 리터럴이 기본. **H3(객체 인자 호출이 삼항과 노이즈 이내) 실패 시 positional overload 추가** — 타입 설계에 그 확장 지점을 미리 남겨둔다.
- build 시점: 첫 선택 시 lazy, 멱등, slot 동기 기록. variant 항목도 index별 lazy. 명시적 `prewarm` 제공.
- selector: 자유 함수 `useStyles(def)`. static 인자는 `useContext` 전에 `instanceof`로 분기. `resolveStyles`는 `/core`에서만 export.
- brand: private member를 가진 class brand(symbol brand는 spread에서 살아남음). themed definition에서 style 키 직접 읽기는 컴파일 에러.
- **dev 전용 Proxy 필요**: dev에서 themed definition을 Proxy로 감싸 미선택 키 읽기를 console.error(1회, non-throwing, allowlist). release에는 존재하지 않는다.
- **구조적 dedupe 기본 on**: build 시 canonical(레지스트리 initial theme) 결과와 1단계 깊이 비교(own-key 수 동일, 값 `===`, plain object/array는 한 단계 더), 함수 제외. H4로 게이트되지만 기본은 on.
- **사용자별 동적 theme 포함(v1)**: 런타임에 theme를 만들고(`createTheme(obj)` 등) 버릴 수 있어야 한다. 따라서 theme index 재사용/eviction, definition 목록(strong array; WeakRef/FinalizationRegistry는 필수 요소가 아님), `releaseTheme(handle)`이 모든 definition의 해당 slot과 variant table을 비우는 경로가 필요하다. 이 요구가 Phase 2의 "유한 theme" 가정을 어떻게 바꾸는지 분석하고 자료구조에 반영한다.
- theme index: `globalThis[Symbol.for('stylo-native.…')]` 슬롯의 프로세스 전역 단조 카운터. Context 객체와 store도 같은 Symbol.for 슬롯 공유(레지스트리 2개, 패키지 중복 설치, HMR 대응).
- boolean axis에 `true` branch만 선언되면 `false` branch를 `{}`로 합성, 기본값 false.
- 자유 함수 값은 uncached escape hatch(그대로 통과, dev에서 결과 freeze).
- 빌드: CJS + ESM dual, core는 공개 `StyleSheet`만 import(deep import 금지, RN 0.87 Strict TypeScript API).
- 런타임 차원(fontScale, breakpoint, insets)은 v1 theme 입력에서 제외. RNW/SSR은 v1 "동작하되 최적화 안 됨".
- 측정 안 된 수치는 절대 사실로 쓰지 않는다. 수치가 필요하면 "가설 H<n>"으로 표기하고 측정 방법을 적는다.

## Phase 3 산출물
`docs/design/phase3-data-structures.md` 한 파일. 한국어로 쓰되 코드 식별자는 영어. 맨 위에 **"핵심 요약"**(10줄 이내)을 둔다. 포함할 것:

1. **객체 소유 그래프**: 어떤 객체가 존재하고 누가 소유하며 어떤 참조가 언제까지 안정적인지(module init → 첫 선택 → 렌더 읽기 → theme 전환 → variant 호출 → theme release → HMR).
2. **core 자료구조 (TS interface)**: `StyleDefinition`/`ThemedDef`(factory, slots, canonical, …), `ThemeSlot`(theme ref, sheet, variant tables), `VariantTable`(axis 순서, cardinality, index 계산식, lazy 채움, defaults, boolean 합성), `ThemeHandle`, `ThemeStore`, theme 레지스트리(전역 카운터, 동적 theme 생성/해제, index 재사용 여부와 근거, definition 목록과 sweep 전략), `prewarm`, `releaseTheme`.
3. **hot path 명세**: `useStyles`/`resolveStyles`와 variant 호출이 정확히 어떤 연산(IC'd 읽기, uint32 index, compare, call)만 수행하는지. Hermes 느린 경로(getter, Proxy, Symbol key, computed string key, Map, 64키 초과 dictionary mode)를 release hot path에서 배제했음을 항목별로 확인.
4. **dedupe 명세**와 **dev Proxy 명세**(허용 키 allowlist, 경고 1회 정책, `instanceof`/brand와의 상호작용, HMR 재평가 시 동작), **HMR 처리**(theme 모듈·sheet 모듈·컴포넌트 모듈 각각).
5. **타입 설계**: `Args<A>`, `Resolve<S>`, `ThemedSheet<R>` brand, `S & SheetInput`과 `ValidSheet<S>`로 StyleSheet.create 수준의 오타 검출 복구, factory return 위치에서 literal freshness 소실 문제의 처리, `variants()` 선언의 `const` 추론, positional overload를 나중에 추가할 수 있는 타입 확장 지점, `StyleProp` 호환(배열 사용), Pressable style callback 오용 방지.
6. **Phase 2 공격 mitigation 반영표**: high/medium 요구사항 각각이 자료구조의 어디에 반영됐는지.
7. **검증 필요 항목**: 설계가 의존하는 미검증 가정 목록(예: 배열에 `StyleSheet.create(table)` 호출의 native/RNW 동작, eslint-plugin-react-hooks의 member-call 처리, Reanimated shareable freeze 동작). 각 항목에 확인 방법.
8. **사용자에게 물을 질문(최대 4개)**: 자료구조 수준에서 사용자만 결정할 수 있는 것.

분량은 A4 8~12쪽 상당을 넘기지 않는다. 마지막 줄에 `PHASE3_DONE` 이라고 적는다.

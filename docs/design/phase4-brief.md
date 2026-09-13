# Phase 4 brief — stylo-native public API 결정

당신은 React Native / TypeScript 타입 시스템 / 라이브러리 API 설계에 깊은 경험이 있는 Principal Engineer다. 이 문서는 오케스트레이터가 넘기는 Phase 4 작업 지시서다. **구현 코드는 작성하지 않는다.** `.d.ts` 수준의 시그니처, 사용 예제, 표만 작성한다. 패키지 스캐폴딩도 만들지 않는다.

## 프로젝트 한 줄 요약
`StyleSheet.create`와 같은 mental model(module scope 선언, plain `<View>`/`<Text>`)로 theme + 선언형 variants + caching + TypeScript를 얹는 pure-JS RN 스타일 라이브러리. Baseline은 StyleSheet.create. 우선순위: 1 runtime perf, 2 allocation, 3 RN 호환, 4 예측 가능성, 5 타입, 6 DX, 7 기능 수. **최소 API를 선호한다.** 대상: RN 0.87 / Expo SDK 57 / Hermes V1 / Fabric / React Compiler on·off 모두.

## 먼저 읽을 것 (순서대로)
1. `docs/design/phase3-data-structures.md` — 전부. 내부 자료구조가 확정돼 있다. public API는 이 자료구조 위에 얹힌다. 특히 §2.2(ThemeHandle/ThemeStore/레지스트리), §2.7(prewarm/releaseTheme), §5(타입 설계), §8(사용자 결정: 전부 권장안으로 확정됨 — definitions는 WeakRef 원소 + sweep, index LIFO 재사용, 해제된 handle은 detached build + dev error 1회, `releaseTheme(current|initial)`은 false 반환 + dev error).
2. `docs/design/research/phase2-synthesis.md` — 전부(1위 설계의 sub-variant 결정, 공격 mitigation 중 DOCS 항목).
3. `docs/design/research/phase2-architecture-A.json` — `api_sketch`, `sub_variants`, `failure_modes` 필드.
4. `docs/design/research/phase2-review-notes.txt` — "LENS: TypeScript inference and DX" 섹션 전체(FLAGGED, GRAFTS 포함)와 "Adversarial DX/misuse reviewer" 섹션.
5. `docs/design/research/phase1-facts.md` — 상단 "Decisions confirmed by the user", "Discipline" 섹션과, React Compiler 주제·packaging 주제의 summary/surprises. 나머지는 필요할 때만 참조(170KB, offset/limit 사용).

## 확정된 결정 (변경 금지)
- 아키텍처 A의 public surface + D의 layering: React import 없는 core + React adapter. 전역 style ID 없음. definition이 자기 캐시 소유.
- theme 전달: store + root `ThemeProvider` 1개 bridge(`store` 명시 prop), consumer는 `useContext`. 자유 함수 `useStyles(def)`. static sheet는 `StyleSheet.create` 결과 그대로이며 hook 불필요.
- variants: 객체 인자 기본, H3 실패 시 positional overload 추가(타입 확장 지점 `VariantFnOf<D>`). boolean axis `false` 합성. 자유 함수 값은 uncached escape hatch.
- dev 전용 Proxy(themed definition의 미선택 키 읽기 경고), 구조적 dedupe 기본 on, 사용자별 동적 theme 포함(`createTheme`/`releaseTheme`), 런타임 차원(fontScale 등)은 v1 theme 입력 제외.
- 패키지: pure JS, `peerDependencies: { react: '*', 'react-native': '>=0.82' }`, CJS + ESM dual, `exports`(types 우선, `./package.json` 포함), `sideEffects: false`, deep import 금지. `npx expo install`로 설치 가능(pure JS라 별도 조치 없음).
- RNW/SSR은 v1 "동작하되 최적화 안 됨". 측정 안 된 수치는 사실로 쓰지 않는다(가설 H<n>으로만).

## Phase 4 산출물
`docs/design/phase4-public-api.md` 한 파일. 한국어, 코드 식별자는 영어. 맨 위에 **"핵심 요약"**(10줄 이내). 포함할 것:

1. **최소 API 검토표.** 후보: `createStyleSheet`, `variants`, `defineThemes`(→ handles, store), `createTheme`, `releaseTheme`, `prewarm`, `ThemeProvider`, `useStyles`, `useTheme`, `/core`의 `resolveStyles`. 각 항목에 "없어도 되는가? 없으면 사용자가 무엇을 잃는가?"를 답하고 v1 포함/제외를 결정한다. 사용자 원안(`createStyleSheet()`, `createTheme()`, `setTheme()` 세 개)과 비교해 왜 더 필요하거나 덜 필요한지 설명한다.
2. **theme 타입 전략 결정.** (a) factory 패턴 — `const { createStyleSheet, useStyles, ThemeProvider, store } = createStylo({ themes })`처럼 앱이 자기 모듈에서 typed API를 꺼냄(Restyle 방식, 재사용 컴포넌트 라이브러리 친화, 앱 코드가 라이브러리에서 직접 import하지 않음). (b) module augmentation — `declare module 'stylo-native' { interface StyloTheme extends AppTheme {} }`(라이브러리에서 직접 import, 프로세스당 theme 타입 1개). (c) 둘 다. 하나를 추천하고 근거를 쓴다. 동적 theme(`createTheme(obj)`)의 `obj` 타입 제약과의 관계도 다룬다.
3. **각 public 함수의 `.d.ts` 시그니처**: 타입 파라미터, 오버로드(static/factory), 반환 타입(brand 포함), dev/release 동작 차이, 허용 호출 컨텍스트(module scope / render / event handler / 테스트), 오용 시 결과(컴파일 에러 / dev 경고 / 무해). Phase 3의 타입 설계(`Args<A>`, `Resolve<S>`, `ThemedSheet<R>`, `S & SheetInput`, `S & ValidSheet<S>`)와 정확히 정합해야 한다.
4. **variants 선언 API 확정**: axes/base/defaults의 형태, boolean axis 표기, compound variants를 v1에 넣을지(넣으면 index 계산과 타입에 미치는 영향, 안 넣으면 대체 표현), enum axis 값의 리터럴 추론(`const` 타입 파라미터).
5. **사용 예제 세트**(각 10줄 내외): static sheet, themed sheet, variants(boolean/enum/defaults), escape hatch 함수, style array, `Pressable` style callback과의 조합, 동적 theme 생성/전환/해제, `Appearance` 리스너에서 `store.set`, 중첩 Provider(scoped theme), Jest 테스트에서 Provider 없이 렌더, `prewarm` 시점.
6. **StyleSheet.create 대비 mental model 차이표**와 마이그레이션 가이드 초안(정적 sheet는 import 교체만으로 끝나야 함, themed는 hook 추가; codemod 가능성).
7. **이름·엔트리 결정**: 패키지명(`stylo-native` 가정, 대안 있으면 제시), entry points(`stylo-native`, `stylo-native/core`, React adapter 분리 여부), export 목록, 명명 규칙, dev 경고 메시지 문구 목록(각 경고의 트리거 조건 포함).
8. **Phase 3 자료구조와의 불일치표**: API가 요구하는데 자료구조에 없는 것, 자료구조에 있는데 API로 노출할 필요 없는 것. 수정은 하지 말고 제안만.
9. **사용자에게 물을 질문(최대 4개)**: API 수준에서 사용자만 결정할 수 있는 것.

분량은 A4 8~12쪽 상당. 마지막 줄에 `PHASE4_DONE`.

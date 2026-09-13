# Phase 4 — stylo-native public API 결정

작성일 2026-09-13. 입력: `phase4-brief.md`, `phase3-data-structures.md`(§8의 4개 질문은 전부 권장안으로 확정된 것으로 간주: definitions = WeakRef 원소 + sweep, index LIFO 재사용, 해제된 handle = detached build + dev error 1회, `releaseTheme(current|initial)` = `false` 반환 + dev error), `research/phase2-synthesis.md`, `research/phase2-architecture-A.json`(`api_sketch`·`sub_variants`·`failure_modes`), `research/phase2-review-notes.txt`(TypeScript 렌즈, Adversarial DX), `research/phase1-facts.md`(사용자 결정·규율·React Compiler·packaging). 구현 코드 없음 — `.d.ts` 수준 시그니처, 사용 예제, 표만. 표기 규율: **[fact]** = Phase 1~3에서 소스로 검증됨, **[H<n>]** = 측정 안 된 수치·성능 주장(Phase 2 H1~H9, Phase 3 H10~H12에 이어 번호), **[검증 필요 V<n>]** = 이 문서가 새로 의존하는 미검증 가정(Phase 3 V1~V12에 이어 번호), **정책값** = 측정이 아닌 임의 상수. 수정 이력: 2026-09-13 §9의 4개 질문이 전부 권장안으로 확정되어(패키지명 unscoped `stylo-native`, theme 타입 (b) module augmentation, `createTheme`/`releaseTheme` 이름 유지, `prewarm`은 H2 실패 시에만 export) §9를 '사용자 결정(확정)'으로 바꾸고 본문의 관련 문구를 확정 표현으로 정리했다.

## 핵심 요약

1. v1 main entry(`stylo-native`)의 public surface: 함수 7개 `createStyleSheet`·`variants`·`defineThemes`·`createTheme`·`releaseTheme`·`useStyles`·`useTheme`, 컴포넌트 `ThemeProvider`, Context `ThemeContext`, 그리고 `defineThemes`가 돌려주는 `store`. `prewarm`은 시그니처만 확정하고 H2 실패 시에만 export한다(§1, 사용자 확정).
2. `stylo-native/core`는 React import 없는 부분집합 + `resolveStyles` + `__resetForTests`. 별도 `/react` entry는 없다(Phase 2 확정: main이 전체 표면).
3. theme 타입 전략은 **(b) module augmentation**(`declare module 'stylo-native' { interface StyloTheme extends AppTheme {} }`)으로 확정. 근거: 자료구조가 프로세스당 레지스트리 1개(`G.store`)라 factory 패턴의 핵심 이점(theme 타입 여러 개)이 구조적으로 성립하지 않고, augmentation 누락은 silent `any`가 아니라 `StyloTheme`을 이름으로 지목하는 컴파일 에러로 드러난다(§2).
4. 사용자 원안 3개(`createStyleSheet`/`createTheme`/`setTheme`) 대비 추가된 항목은 전부 확정 결정(store + root Provider bridge, 선언형 variants, 동적 theme, React Compiler 반응성 경로)으로 역추적된다. `setTheme()`은 `store.set()`이 되었고, 원안의 `createTheme()` 역할은 `defineThemes()`가, `createTheme()` 이름은 동적 theme 생성이 가져갔고 이 이름은 유지로 확정됐다(§1.2, §9).
5. variants: `variants({ base?, axes, defaults? })` 객체 인자 하나. boolean axis는 `{ true: {...} }`만 선언해도 `false`가 `{}`로 합성되고 기본값 false. compound variants는 v1 제외(추가가 non-breaking, 대체 표현 3가지). `const` 타입 파라미터는 불필요(축 값은 객체 키라 항상 리터럴로 추론됨)(§4).
6. 타입은 Phase 3 §5를 그대로 쓴다: `S & SheetInput`(static 오타 검출), `S & ValidSheet<S>`(factory 오타 검출), `Resolve<S>`·`VariantFnOf<D>`(positional 확장 지점), `ThemedSheet<R>`(private 멤버 class brand). 이 문서가 더하는 것은 type-only 3개 — `ThemeStore<N>` 제네릭, `StylesOf<D>`, `ThemeProvider` props 판별 유니언(§3).
7. 마이그레이션: static sheet는 import 한 줄 교체(`StyleSheet.create` → `createStyleSheet`, codemod 가능). themed는 factory로 감싸고 컴포넌트마다 `const s = useStyles(styles)` 한 줄. 옮기지 않은 읽기는 `ThemedSheet`가 불투명 타입이라 전부 컴파일 에러로 드러난다(§6).
8. dev 메시지 24개를 문구·트리거·수준과 함께 확정(§7.5). 경고는 전부 non-throwing 1회. throw는 build 시점 프로그래머 오류 6종(factory 예외 rethrow, non-fresh factory, theme 간 sheet shape 불일치, unbranded theme 객체, `defineThemes` 전 `createTheme`, 중복 theme 이름)에만.
9. Phase 3와의 불일치 13건(§8)은 전부 type-only 또는 dev-only 제안이며 hot path·자료구조 변경은 없다. 새 검증 필요 V13~V17, 새 가설 H13(부록).
10. 패키지명은 unscoped `stylo-native`로 확정(2026-09-13 npm registry 404로 미점유 확인; `stylo`는 점유됨). §9의 4개 질문은 전부 권장안으로 확정됐다.

---

## 1. 최소 API 검토표

판단 기준은 brief의 우선순위(1 runtime perf … 7 기능 수)와 "최소 API". 각 후보에 "없어도 되는가? 없으면 사용자가 무엇을 잃는가?"를 답한다. "잃는 것"이 확정 결정 자체이거나 React의 구조적 제약이면 포함, 편의라면 제외한다.

### 1.1 후보별 결정

| 후보 | 없어도 되는가? | 없으면 사용자가 잃는 것 | v1 결정 | entry |
|---|---|---|---|---|
| `createStyleSheet` | 아니오 | 라이브러리 자체. static overload는 `StyleSheet.create`와 identity 동일 [fact C1], factory overload는 `ThemedSheet` 생성 | **포함** | core, main |
| `variants` | 기술적으로 가능(style 배열 `[s.base, tone === 'primary' && s.primary]`로 대체) | (i) 캐시된 단일 객체 entry — 배열은 앞선 prop이 payload를 만든 뒤 요소별 비교로 떨어짐 [fact C2], (ii) 축 값의 컴파일 타임 검증(`Args<A>`, A7 [fact]), (iii) boolean 합성. "선언형 variants가 동적 스타일의 1차 경로"는 Phase 1 확정 결정 | **포함** | core, main |
| `defineThemes` | 아니오 | 레지스트리 1회 생성(`G.store`), named handle, `initial`(canonical·no-Provider fallback 기준). `createTheme`만으로는 `initial`이 정의되지 않아 dedupe·fallback이 성립하지 않음 | **포함** | core, main |
| `createTheme` | v1에서 아니오 | 동적 theme(사용자별 accent, tenant) — Phase 3에서 v1 포함 확정. 없으면 유한 theme 모델로 회귀 | **포함** | core, main |
| `releaseTheme` | `createTheme`이 있으면 아니오 | 동적 theme의 slot·index 회수. 없으면 `slots`가 역대 theme 수로 성장(우선순위 2 위반) | **포함** | core, main |
| `prewarm` | 예(lazy build가 기본) | 첫 전환 프레임에서 마운트된 모든 def의 build 비용을 미리 치를 수단. 크기는 H2 | **확정(조건부 export)**: 시그니처 확정, H2 실패 시에만 export. 통과 시 내부 전용(테스트) | core, main(H2 실패 시) |
| `ThemeProvider` | 아니오 | Context 전달 경로. consumer는 `useContext`만 읽는다는 확정 결정의 다른 반쪽 | **포함** | main |
| `useStyles` | 아니오 | React Compiler 아래 유일한 반응성 경로(hook 결과) [fact]. 없으면 themed sheet를 읽을 방법이 없음 | **포함** | main |
| `useTheme` | 예(`useContext(ThemeContext)?.theme ?? store.initial.theme`로 대체) | 한 줄짜리 대체식이 정확히 "렌더 중 `store.get()`을 읽지 말라"는 규칙을 사용자가 매번 기억해야 함. 함수 한 개로 오용 경로를 닫음 | **포함**(1줄 함수) | main |
| `/core` `resolveStyles` | React 함수 컴포넌트만 쓴다면 예 | class component(hook 불가), Node 테스트, handle을 prop으로 받은 비-hook 코드. Phase 2 HIGH 공격(`resolve(def, store.get())` sentinel-cache)이 main에서 제외한 이유 | **포함, `/core`만** | core |
| `ThemeContext` (brief 후보 외, Phase 2 REQUIREMENT) | class component를 포기하면 예 | `static contextType = ThemeContext` + `resolveStyles(def, this.context)` — class component의 유일한 경로. 값 타입 `ThemeHandle \| null` | **포함** | main |
| `__resetForTests` (Phase 3 §4.3) | Jest `resetModules`를 안 쓰면 예 | `globalThis` 슬롯 `G`는 `resetModules`로 초기화되지 않아 테스트 간 store·카운터가 누수 | **포함, `/core`만** | core |
| `store` 객체(`defineThemes` 반환) | 아니오 | `set`(= 원안의 `setTheme`)·`subscribe`·`initial`. root Provider가 명시 prop으로 받는 대상(hidden singleton 금지 — Phase 2 REQUIREMENT) | **포함**(반환값, 별도 export 아님) | — |
| type `StylesOf<D>` (신규, type-only) | 예 | 선택된 sheet를 prop으로 내려보내는 경로("equally valid path", Phase 1 확정)에서 prop 타입을 `ReturnType<typeof useStyles<…>>`로 써야 함 | **포함**(런타임 0) | core, main |

제외: `useThemeHandle`(`ThemeContext`로 충분), `createStylo` factory(§2), `store.current` getter(렌더 중 읽기 유도), `StyleSheet` 재export(사용자는 `react-native`에서 직접 import), `flatten`류 유틸(RN 것 사용).

### 1.2 사용자 원안과의 비교

| 원안 | v1 대응 | 왜 바뀌었나 |
|---|---|---|
| `createStyleSheet()` | `createStyleSheet(obj \| factory)` 그대로 | static은 identity 통과, factory는 `ThemedSheet`. 이름 유지 |
| `createTheme()` (앱 theme 정의) | `defineThemes({ light, dark }, 'light')` | theme가 여러 개이고 `initial`이 canonical·fallback 기준이라 "집합 + initial"을 한 번에 등록해야 함. 반환값에 `handles`(scoped Provider 인자)와 `store`(원안의 `setTheme`)가 실림 |
| — | `createTheme(obj, name?)` | 동적 theme 확정으로 이름이 재배정됨. 이름은 유지로 확정(§9): 짧고 `releaseTheme`과 짝을 이룬다. 문서 첫 줄에 `defineThemes`(집합 등록)와의 역할 차이를 명시한다 |
| `setTheme()` | `store.set(nameOrHandle)` | 자유 함수 `setTheme`은 hidden singleton을 전제로 하는데, `inlineRequires` 아래 Provider가 store를 못 찾는 공격이 HIGH로 판정되어 Provider가 `store`를 명시 prop으로 받게 됨. 같은 호출을 객체에 매달았을 뿐 |
| — | `variants` | 선언형 variants 확정 결정 |
| — | `ThemeProvider`, `useStyles` | React Compiler 아래 hook 결과만 반응적 [fact]. 이 둘 없이는 themed 읽기가 sentinel-cache됨 |
| — | `useTheme`, `releaseTheme`, `ThemeContext`, `/core` `resolveStyles`, `__resetForTests` | 각각 오용 경로 차단, 동적 theme 회수, class component, 테스트 |

원안 3개 → 함수 7 + 컴포넌트 1 + Context 1 (+ `/core` 2, H2 실패 시 1). 늘어난 모든 항목이 "없으면 확정 결정 중 하나가 무너진다"에 해당하며, 편의만을 위한 항목은 `useTheme` 하나이고 그것도 오용 차단 근거가 있다.

---

## 2. theme 타입 전략 결정

### 2.1 세 안 비교

| 기준 | (a) factory `createStylo({ themes })` | (b) module augmentation | (c) 둘 다 |
|---|---|---|---|
| 프로세스당 theme 타입 수 | 이론상 여러 개 | 1개 | 여러 개(a 경로) |
| 자료구조 정합 | **불일치**: `G.store`는 프로세스당 1개, 두 번째 `defineThemes`는 재정의(Phase 3 §4.3). 두 번째 `createStylo`는 첫 번째 theme들을 release함 | 일치: 타입 1개 = 레지스트리 1개 | (a)와 같은 불일치 |
| hook 인식 | `stylo.useStyles(def)` 멤버 호출은 compiler가 hook으로 봄(`styles.useSheet()` 컴파일 검증 [fact]); eslint의 멤버 호출 처리는 [검증 필요 V2] — 구조분해 관례에 의존 | `useStyles` 자유 식별자: compiler(`/^use[A-Z0-9]/`)·eslint 모두 hook [fact] | (a) 경로에서 같은 의존 |
| 재사용 컴포넌트 라이브러리 | 라이브러리가 자기 `createStylo`를 호출 → 앱과 레지스트리 충돌(위) | 계층형 계약: 라이브러리가 `interface StyloTheme extends DsTheme {}`를 출하, 앱이 덧붙임. 같은 키를 다른 타입으로 선언하면 컴파일 에러 = 런타임 현실(레지스트리 1개)과 일치 | — |
| 앱 import 경로 | 앱 모듈(`src/stylo.ts`)에서 | 라이브러리에서 직접. 원하면 앱이 `export * from 'stylo-native'` 한 줄로 같은 효과(라이브러리 기능 아님) | 두 경로 병존 → 문서·테스트 2배 |
| 누락/오용 시 실패 양상 | 없음(타입이 값에서 추론) | 누락 시 `StyloTheme = {}` → `defineThemes`는 통과하지만 첫 factory의 `t.colors`가 "Property 'colors' does not exist on type 'StyloTheme'" — 에러 문구가 해결책(augmentation 대상)을 지목 [검증 필요 V15] | — |
| 동적 theme 인자 타입 | `createTheme: (obj: T) => ThemeHandle`(추론) | `createTheme(obj: StyloTheme)`(선언) | — |
| API 표면(우선순위 7) | 함수 1개가 표면 전체를 돌려줌. 모든 반환 함수의 타입이 클로저에 종속 | §1의 표면 + interface 1개 | 최대 |

### 2.2 확정: (b) module augmentation

사용자 확정(2026-09-13): (b) 단일. (a) factory는 v1에 넣지 않으며, 재사용 컴포넌트 라이브러리는 §2.1의 계층형 augmentation 계약으로 대응한다.

```ts
// src/theme.ts (앱)
export interface AppTheme { colors: { bg: string; fg: string; accent: string }; space: { sm: number; md: number } }
declare module 'stylo-native' { interface StyloTheme extends AppTheme {} }

export const light = { colors: { bg: '#fff', fg: '#111', accent: '#06f' }, space: { sm: 4, md: 8 } } satisfies AppTheme;
export const dark  = { colors: { bg: '#000', fg: '#eee', accent: '#6af' }, space: { sm: 4, md: 8 } } satisfies AppTheme;
export const { handles, store } = defineThemes({ light, dark }, 'light');
```

근거 순서대로: (1) 자료구조가 레지스트리 1개이므로 (a)의 차별 이점이 없다. (2) `useStyles`가 자유 식별자여야 compiler와 eslint가 동시에 hook으로 본다는 것은 선택기 명명 확정 결정의 전제다. (3) 기능 수는 최하위 우선순위이고 (a)는 API 표면을 두 배로 만든다. (4) (a)는 필요가 생기면 type-only wrapper로 non-breaking하게 얹을 수 있지만, (a)를 먼저 출하하면 뺄 수 없다.

제약(문서에 명시): `StyloTheme`은 반드시 `interface`여야 한다 — alias는 augmentation이 안 된다(Phase 2 B 설계가 이 점에서 CONTRADICTED [fact]). 선언은 `core`의 한 모듈에 두고 main과 `/core` 양쪽에서 re-export하며, 양쪽 specifier로 augmentation이 도달하는지 CI tsc probe로 확인한다(V15). Augmentation 충돌(두 패키지가 같은 키를 다른 타입으로)은 컴파일 에러이며 의도된 동작이다.

### 2.3 동적 theme(`createTheme(obj)`)의 `obj` 타입

- 타입은 augmented `StyloTheme` 전체. partial 불가(컴파일 에러). 이는 Phase 3의 dev 런타임 검사(initial theme와 key-set 동일성, 1단계 재귀)와 정확히 같은 계약을 타입으로 먼저 말하는 것이다. JS 사용자는 런타임 검사(W9)로 같은 정보를 받는다.
- 관용구: `createTheme({ ...handles.light.theme, colors: { ...handles.light.theme.colors, accent } }, 'user-accent')`. `handles.light.theme`은 `StyloTheme` 타입이므로 spread가 그대로 맞는다.
- `satisfies AppTheme`를 theme 상수에 쓰면 리터럴 타입이 보존된 채 계약이 검사된다. `defineThemes<T extends Record<string, StyloTheme>>`는 `T`의 키만 `handles`·`store.set` 이름 유니언에 쓰고 값은 `StyloTheme` 할당 가능성만 본다.
- (a)였다면 `obj: T`가 추론으로 얻어지지만, 결과는 같다(두 안 모두 "initial과 같은 shape").

---

## 3. public 함수 `.d.ts` 시그니처

### 3.1 `.d.ts` 전문(핵심 타입은 Phase 3 §5와 문자 단위로 동일)

```ts
// ===================== stylo-native/core (React import 없음; 'react-native'에서 StyleSheet만) =====================
import type { ViewStyle, TextStyle, ImageStyle } from 'react-native';

/** augmentation 대상. 반드시 interface. 비어 있으면 themed factory의 theme 인자는 {} */
export interface StyloTheme {}

export type Style = ViewStyle | TextStyle | ImageStyle;
type StyleKeys = keyof ViewStyle | keyof TextStyle | keyof ImageStyle;
type Axes = Record<string, Record<string, Style>>;

// ---- variants (Phase 3 §5 그대로) ----
type IsBoolAxis<V> = keyof V extends 'true' | 'false' ? true : false;
export type Args<A extends Axes> = {
  readonly [K in keyof A]?: IsBoolAxis<A[K]> extends true ? boolean : keyof A[K] & string;
};
export interface VariantDecl<A extends Axes> {
  /** @internal */ readonly __v: 1;
  readonly base?: Style; readonly axes: A; readonly defaults?: Args<A>;
}
export interface VariantFn<A extends Axes> { (args?: Args<A>): Style }           // 캐시된 frozen entry 반환
export type VariantFnOf<D> = D extends VariantDecl<infer A> ? VariantFn<A> : never; // positional overload 확장 지점(유일)
export type Resolve<S> = { readonly [K in keyof S]: S[K] extends VariantDecl<any> ? VariantFnOf<S[K]> : S[K] };

// ---- 오타 검출 (Phase 3 §5 그대로) ----
export type SheetInput = Record<string, Style | VariantDecl<any> | ((...a: any[]) => Style)>;
type ValidStyle<T> = { [P in keyof T]: P extends StyleKeys ? T[P] : never };
export type ValidSheet<S> = {
  [K in keyof S]: S[K] extends VariantDecl<any> | ((...a: any[]) => any) ? S[K] : ValidStyle<S[K]>;
};

// ---- brand ----
/** createStyleSheet(factory)의 반환. style 키에 타입으로 도달 불가. useStyles / resolveStyles만 R을 꺼낸다.
 *  런타임 클래스는 Phase 3의 ThemedDef 그 자체이며 공개 선언 이름만 ThemedSheet(§8 #13) */
export declare class ThemedSheet<R> {
  private constructor();
  private readonly __stylo: R;            // 소스는 `private declare readonly __stylo: R` (런타임 필드 없음). 선언 emit 시 타입 소거 → V13
  /** @internal */ readonly factory: (t: StyloTheme) => object;
  /** @internal */ readonly slots: unknown[];
}
export type StylesOf<D> = D extends ThemedSheet<infer R> ? R : D;   // prop 타입용. static sheet는 자기 자신

// ---- theme ----
export declare class ThemeHandle {
  private constructor();
  readonly name: string | null;           // defineThemes 키 또는 createTheme의 name, 익명이면 null
  readonly theme: StyloTheme;             // 사용자 객체 그대로(복사·freeze 없음)
  readonly released: boolean;             // releaseTheme 이후 true. 공개 타입에서는 readonly (§8 #2)
  /** @internal */ readonly i: number;
}
export interface ThemeStore<N extends string = string> {
  readonly initial: ThemeHandle;          // no-Provider fallback · dedupe canonical. 해제 불가
  get(): ThemeHandle;                     // 렌더 중 호출 금지(문서·W23). bridge와 비-React 코드 전용
  set(next: N | ThemeHandle): void;       // method 문법 → ThemeStore<'light'|'dark'>가 ThemeStore<string>에 할당 가능(bivariance)
  subscribe(listener: (h: ThemeHandle) => void): () => void;
}
export declare function defineThemes<T extends Record<string, StyloTheme>>(
  themes: T, initial: keyof T & string,
): { readonly handles: { readonly [K in keyof T]: ThemeHandle }; readonly store: ThemeStore<keyof T & string> };
export declare function createTheme(theme: StyloTheme, name?: string): ThemeHandle;
export declare function releaseTheme(h: ThemeHandle): boolean;    // false: 이미 해제 / initial / current
/** H2 실패 시에만 export(확정 규칙). defs 생략 = 살아있는 모든 정의. 첫 paint 이후 idle에서 호출 */
export declare function prewarm(h: ThemeHandle, defs?: ReadonlyArray<ThemedSheet<unknown>>): void;

// ---- sheet ----
export declare function variants<A extends Axes>(
  decl: { base?: Style; axes: A; defaults?: Args<A> },
): VariantDecl<A>;                                                  // const 수식자 없음(§4.4)
export declare function createStyleSheet<S extends SheetInput>(sheet: S & SheetInput): Resolve<S>;            // static: 같은 객체
export declare function createStyleSheet<S extends SheetInput>(
  factory: (t: StyloTheme) => S & ValidSheet<S>,
): ThemedSheet<Resolve<S>>;                                         // themed

// ---- core 전용 ----
/** 비-hook 선택기. 렌더 중 쓸 때 h는 prop·Context 값·hook 결과여야 한다(store.get()이면 compiler가 결과를 고정한다) */
export declare function resolveStyles<R>(def: ThemedSheet<R>, h: ThemeHandle): R;
/** Jest 전용. G의 카운터·free list·definitions·store 초기화 */
export declare function __resetForTests(): void;

// ===================== stylo-native (main) = core 재export(resolveStyles·__resetForTests 제외) + adapter =====================
import type { Context, ReactElement, ReactNode } from 'react';

export declare function useStyles<R>(def: ThemedSheet<R>): R;       // themed 우선
export declare function useStyles<S extends object>(sheet: S): S;   // static passthrough: useContext 전에 instanceof로 분기
export declare function useTheme(): StyloTheme;                     // = (useContext(ThemeContext) ?? store.initial).theme
export declare const ThemeContext: Context<ThemeHandle | null>;     // class component: static contextType

export type ThemeProviderProps =
  | { store: ThemeStore; theme?: undefined; children?: ReactNode }  // root bridge (useState + useLayoutEffect 구독)
  | { theme: ThemeHandle; store?: undefined; children?: ReactNode } // scoped: 구독 없음, handle 고정
  | { store?: undefined; theme?: undefined; children?: ReactNode }; // 상위 handle 상속(중첩 전용). root면 W22
export declare function ThemeProvider(props: ThemeProviderProps): ReactElement | null;
```

### 3.2 함수별 시그니처 결정 요지

| 함수 | 타입 파라미터·오버로드 | 반환 | 비고 |
|---|---|---|---|
| `createStyleSheet(obj)` | `S extends SheetInput`, 인자 `S & SheetInput` | `Resolve<S>` — variant 키만 `VariantFn`, 나머지는 사용자 리터럴 타입 그대로(`'row'` 유지, A11 [fact]) | fresh 리터럴 excess-property check 복구(Phase 2 tsc [fact]). 런타임 반환은 인자 객체 자체; variant 키는 제자리에서 함수로 교체 |
| `createStyleSheet(factory)` | `S extends SheetInput`, factory 반환 `S & ValidSheet<S>` | `ThemedSheet<Resolve<S>>` | 콜백 반환 위치에서 freshness가 사라져 `ValidSheet`가 오타 키를 `never`로 만듦(Phase 2 tsc [fact]). 반환값은 dev에서 Proxy |
| `variants` | `A extends Axes` | `VariantDecl<A>` | `defaults?: Args<A>` — 선언되지 않은 값은 컴파일 에러 |
| `defineThemes` | `T extends Record<string, StyloTheme>` | `{ handles, store: ThemeStore<keyof T & string> }` | `initial` 필수(Phase 3). `store.set('drak')` 컴파일 에러 |
| `createTheme` | 없음 | `ThemeHandle` | `name`은 고유 라벨. `store.set(name)`은 런타임에 동작하지만 타입은 `defineThemes` 이름만 아므로 동적 theme는 handle로 set |
| `releaseTheme` | 없음 | `boolean` | false 3경우. throw 없음 |
| `prewarm` | 없음 | `void` | 공변 brand라 `ReadonlyArray<ThemedSheet<unknown>>`가 모든 def를 받음 |
| `useStyles` | 오버로드 2: `ThemedSheet<R>` → `R`, `S extends object` → `S` | | `{...styles}`는 private 멤버를 잃어 static overload로 떨어지고 `.card`가 에러(Phase 2 tsc [fact]) |
| `useTheme` | 없음 | `StyloTheme` | |
| `ThemeProvider` | props 판별 유니언 | `ReactElement \| null` | `store`+`theme` 동시 지정은 컴파일 에러 |
| `resolveStyles` | `R` | `R` | `/core`만 |

### 3.3 허용 호출 컨텍스트와 오용 시 결과

| 함수 | module scope | render(컴포넌트·custom hook) | event handler / effect | Jest |
|---|---|---|---|---|
| `createStyleSheet(obj)` | ✔ 기본 | 동작. 매 렌더 `StyleSheet.create`와 같은 비용(baseline과 동일하므로 경고 없음) | 무의미 | ✔ |
| `createStyleSheet(factory)` | ✔ 기본 | ✘ 매 렌더 새 def. dev: 정책값 500 초과 시 W13. release: WeakRef라 GC 가능 — 누수가 아니라 낭비 | 무의미 | ✔ |
| `variants(...)` | sheet 리터럴/factory 안에서만 의미 | 단독 사용 시 marker 객체. `<View style={marker}>`는 컴파일 에러, 런타임 무해(스타일 없음) | — | — |
| `defineThemes` | ✔ 정확히 1회 | ✘ 호출마다 재정의(옛 handle release). dev W8 | ✘ 같음 | ✔ `jest.resetModules()`를 쓰면 `__resetForTests()`와 짝 |
| `createTheme` | ✔ | ✘ 매 렌더 handle+index. `useMemo`로 감싸도 StrictMode 이중 호출로 index 1개 누수(Phase 3 §2.8). dev W20(제안 §8 #4) | ✔ 기본(결과를 state에 저장) | ✔ |
| `releaseTheme` | ✔ | ✘ 동작하지만 같은 패스의 소비자가 detached build. 경고 없음(감지 불가) | ✔ 기본 | ✔ |
| `prewarm` | ✘ 권장 안 함(lazy 이점 상실, 시작 비용) | ✘ 동기 빌드가 렌더 안에서 | ✔ 첫 paint 후 `setTimeout`/`requestIdleCallback` | ✔ |
| `store.set` | ✔ | ✘ Provider `setState` → React "Cannot update a component while rendering a different component" | ✔ 기본 | ✔ `act()` 안 |
| `store.subscribe` | ✔ | ✘(effect 안에서) | ✔ | ✔ |
| `store.get` | ✔ | ✘ compiler가 값을 고정(sentinel-cache) [fact]. 감지 불가 → 문서 | ✔ | ✔ |
| `useStyles` / `useTheme` | ✘ Expo 템플릿: "Invalid hook call" 크래시. RN CLI: `inlineRequires`로 부모 렌더 안에서 실행되어 silent·timing-dependent(Phase 2 DX 공격 HIGH). 런타임 가드 불가 → rules-of-hooks | ✔ 기본 | ✘ dev "Invalid hook call", release null dispatcher TypeError [fact] | ✔ Provider 없이 가능(`store.initial` fallback, 경고 없음) |
| `useStyles(staticSheet)` | 조용히 동작(내부 hook 호출 없음) — sheet를 나중에 themed로 바꾸면 그때 크래시. 문서 | ✔ | 조용히 동작(같은 함정) | ✔ |
| `resolveStyles` | ✘(handle 없음) | 비-hook이라 가능. `h`가 prop·Context·hook 결과면 옳고, `store.get()`이면 stale [fact] | ✔ `h`가 있으면 | ✔ |
| `ThemeProvider` | JSX | JSX | — | 선택(없어도 initial로 렌더) |
| `ThemeContext` | class `contextType` | `useContext` | — | — |

### 3.4 dev / release 동작 차이

| 항목 | dev (`__DEV__`) | release |
|---|---|---|
| themed def 반환값 | allowlist Proxy, 미선택 키 읽기 W1 1회 후 `undefined`, non-throwing | raw `ThemedDef` |
| sheet 컨테이너·style 값·variant entry | `Object.freeze`(RN `StyleSheet.create` dev 동작 + 컨테이너 freeze) | freeze 없음 → mutation이 공유 캐시 오염(StyleSheet와 같은 dev/prod 차이, 문서) |
| escape hatch 함수 결과 | freeze | 그대로 |
| factory 검사 | 예외 rethrow(W10), non-fresh 객체 throw(W11), theme 간 key/kind/shape 불일치 throw(W12), theme key-set parity(W9) | 없음 |
| variant 인자 | 미선언 값 W15, `pressed`-only 인자 W16 | 미선언 값은 default ordinal, 경고 없음 |
| released handle 선택 | W3 1회 + detached build | detached build만 |
| 카운터 | `defConstructions`(W13), 제안 `themeCreations`(W20) | 없음 |
| HMR | `module.hot` 있으면 theme 재정의·`_current` 이어붙임 | 없음 |
| 두 copy 버전 불일치 | W18 | 없음(공유는 동작) |
| hot path 차이 | `def.slots` 읽기 1회가 Proxy 트랩 통과 [H6] | — |

---

## 4. variants 선언 API 확정

### 4.1 형태

```ts
button: variants({
  base: { borderRadius: 8, paddingHorizontal: t.space.md },           // 선택. 모든 entry의 바닥
  axes: {
    tone: { primary: { backgroundColor: t.colors.accent }, ghost: {} }, // enum axis: 키 = 값, 선언 순서 = ordinal
    size: { sm: { height: 32 }, md: { height: 40 } },
    disabled: { true: { opacity: 0.4 } },                              // boolean axis: false는 {}로 합성
  },
  defaults: { tone: 'primary', size: 'md' },                           // 선택. 생략 시 enum은 첫 선언값, boolean은 false
}),
```

규칙(Phase 3 §2.5와 일치):
- 적용 순서 = `base` → 축 선언 순서. 뒤 축이 앞 축을 덮는다. 축 순서가 의미를 가지므로 문서에 명시한다.
- boolean axis 판정 = 선언 키 ⊆ `{'true','false'}`. `Args<A>`에서 `boolean`, 호출은 `s.button({ disabled })`. 기본값은 `defaults.disabled === true`가 아닌 한 false. `{ true, false, maybe }`처럼 키가 셋이면 enum axis(`'true' | 'false' | 'maybe'`)로 타입·런타임이 일관되게 처리된다.
- 호출: `s.button()` → `defaults` entry. 인자 객체의 키는 축 이름, 모르는 키는 fresh 리터럴 excess-property 에러(A7 [fact]), 모르는 값은 유니언 에러. 런타임에 미선언 값(JS·untyped 데이터)은 default ordinal + dev W15.
- entry identity는 (def, handle, index)당 고정, lazy 생성(Phase 3 `fillEntry`). 렌더된 조합만 만들어진다.
- 반환 타입은 `Style` 유니언. `<Text>`에 통과 확인(A15 [fact]), `ImageStyle` → `StyleProp<ViewStyle>`은 V10. 정밀화는 `VariantFn` 한 곳만 바꾸는 후속 minor.

### 4.2 boolean axis 표기 결정(대안 비교)

| 표기 | 결정 | 이유 |
|---|---|---|
| `disabled: { true: {...} }` (키 문자열) | **채택** | export 추가 없음, `Args`가 `boolean`으로 떨어짐, `false` 합성으로 single-branch 함정(DX high) 제거 |
| `disabled: bool({...})` 헬퍼 | 제외 | export 1개 추가, 같은 표현력 |
| `disabled: { on: …, off: … }` 예약어 | 제외 | `true`/`false`가 이미 유효한 프로퍼티 이름이고 TS가 `boolean`으로 매핑해 줌 |

### 4.3 compound variants: v1 제외

| | 넣으면 | 안 넣으면(v1) |
|---|---|---|
| 선언 | `compound?: ReadonlyArray<{ when: Args<A>; style: Style }>` — `when`에 적은 축이 모두 일치할 때 적용 | — |
| index 계산 | 변화 없음(축을 추가하지 않음). `fillEntry`가 index를 ordinal로 decode한 뒤 `when` 마스크와 비교해 축 적용 후 덮어씀 — cold path만 | — |
| 자료구조 | `VariantShape`에 `compounds: readonly { mask: readonly number[] /* -1 = any */; }[]`, `VariantTable`에 theme별 compound style 배열 추가 | — |
| 타입 | `VariantDecl<A>`에 optional 필드 1개. `Args<A>` 불변. `when`의 축 값 검증은 기존 `Args<A>`가 해줌 | — |
| 우선 규칙 | 여러 compound가 동시에 맞을 때의 순서(선언 순서) 문서화 필요 — 예측 가능성 비용 | — |
| 대체 표현 | — | (1) 결합 축 `state: { primaryDisabled: … }`, (2) 배열 `[s.button({ tone }), disabled && s.buttonDisabled]` — baseline의 배열과 동일 비용 [fact C2], (3) escape hatch 함수 |

추가가 순수 additive(타입·런타임 모두)라 나중에 넣어도 breaking이 아니다. 기능 수는 최하위 우선순위이므로 v1에서 제외한다.

### 4.4 enum 값 리터럴 추론과 `const` 타입 파라미터

`const` 수식자는 불필요하다. 축 값은 `axes[axis]`의 **키**이고, 객체 리터럴의 키는 `const` 없이도 항상 리터럴 타입으로 추론된다(`keyof A[K]`가 이미 `'primary' | 'ghost'`). `const`를 붙이면 바뀌는 것은 **값**(style 객체)이 `readonly`가 되는 것뿐이며, 그러면 `transform: [{ scale: 1 }]`이 `readonly [...]`가 되어 RN prop 타입이 `ReadonlyArray`를 받는지에 의존하게 된다(Phase 3 §5). Architecture A 스케치의 `<const A extends Axes>`는 채택하지 않는다(Phase 3와 동일).

---

## 5. 사용 예제 세트

공통 전제: §2.2의 `src/theme.ts`가 `handles`·`store`를 export하고 `AppTheme`으로 `StyloTheme`을 augmentation했다.

### 5.1 static sheet — `StyleSheet.create`와 동일

```tsx
import { createStyleSheet } from 'stylo-native';
const styles = createStyleSheet({
  row: { flexDirection: 'row', alignItems: 'center' },
  gap: { width: 8 },
});
export function Row({ children }) {
  return <View style={styles.row}>{children}</View>;   // hook 없음. styles === 넘긴 객체 [fact C1]
}
```

### 5.2 themed sheet

```tsx
import { createStyleSheet, useStyles } from 'stylo-native';
const styles = createStyleSheet((t) => ({
  card: { backgroundColor: t.colors.bg, padding: t.space.md },
  title: { color: t.colors.fg, fontWeight: '600' },
  row: { flexDirection: 'row' },                       // theme 무관 키: initial slot의 객체와 구조 동일 → 공유(dedupe)
}));
export function Card({ title }) {
  const s = useStyles(styles);                         // 컴포넌트 최상위, 무조건 호출
  return <View style={s.card}><Text style={s.title}>{title}</Text></View>;
}
// styles.card  → 컴파일 에러(ThemedSheet에 card 없음) + dev W1
```

### 5.3 variants — boolean / enum / defaults

```tsx
const styles = createStyleSheet((t) => ({
  button: variants({
    base: { borderRadius: 8, height: 40 },
    axes: {
      tone: { primary: { backgroundColor: t.colors.accent }, ghost: { borderWidth: 1, borderColor: t.colors.accent } },
      disabled: { true: { opacity: 0.4 } },
    },
    defaults: { tone: 'primary' },
  }),
}));
export function Button({ tone, disabled }: { tone?: 'primary' | 'ghost'; disabled?: boolean }) {
  const s = useStyles(styles);
  return <View style={s.button({ tone, disabled })} />;   // s.button()은 {tone:'primary', disabled:false} entry
}
```

### 5.4 escape hatch 함수 — 캐시 없음, 매 호출 실행

```tsx
const styles = createStyleSheet((t) => ({
  swatch: (color?: string) => ({ backgroundColor: color ?? t.colors.accent, width: 24, height: 24 }),
}));
export function Swatch({ color }: { color?: string }) {
  const s = useStyles(styles);
  return <View style={s.swatch(color)} />;   // compiler on: s+color로 memo. off: inline style과 같은 비용(fresh 객체)
}
// 규칙: 순수 함수여야 한다. 결과는 dev에서 freeze. 유한 집합이면 variants를 쓴다.
```

### 5.5 style 배열

```tsx
export function Item({ selected, style }: { selected: boolean; style?: StyleProp<ViewStyle> }) {
  const s = useStyles(styles);
  return <View style={[s.card, selected && s.cardSelected, style]} />;
}
// 배열 요소 identity는 slot이 살아있는 동안 고정 → payload가 null인 동안 요소별 bailout [fact C2].
// 앞선 prop이 바뀐 뒤에는 요소별 key 비교(StyleSheet와 동일).
```

### 5.6 `Pressable` style callback과의 조합

```tsx
const styles = createStyleSheet((t) => ({
  press: variants({
    base: { padding: 12 },
    axes: { pressed: { true: { opacity: 0.6 } } },      // pressed 축 선언 = opt-in
  }),
}));
export function Tap() {
  const s = useStyles(styles);
  return <Pressable style={s.press} />;                  // Pressable이 {pressed}로 호출 → 캐시된 entry
}
// pressed 축이 없는 variant를 넘기면 Args<A>가 weak type이라 TS2322 [fact]. JS에서는 dev W16.
```

### 5.7 동적 theme 생성 / 전환 / 해제

```tsx
import { createTheme, releaseTheme } from 'stylo-native';
import { handles, store } from './theme';
export function AccentPicker() {
  const [custom, setCustom] = useState<ThemeHandle | null>(null);
  const apply = (accent: string) => {                   // event handler: 렌더 밖
    const base = handles.light.theme;
    const next = createTheme({ ...base, colors: { ...base.colors, accent } });
    store.set(next);
    if (custom) releaseTheme(custom);                    // 이전 것은 current가 아니게 된 뒤 해제 → true
    setCustom(next);
  };
  return <ColorSlider onCommit={apply} />;               // 드래그 중이 아니라 commit 시점에만 생성
}
// releaseTheme(store.get()) → false + dev W4. 먼저 store.set(handles.light) 후 해제.
```

### 5.8 `Appearance` 리스너에서 `store.set`

```tsx
// src/appearance.ts — module scope, React 밖
import { Appearance } from 'react-native';
import { store } from './theme';
store.set(Appearance.getColorScheme() === 'dark' ? 'dark' : 'light');          // 첫 Provider mount 전 호출도 안전:
Appearance.addChangeListener(({ colorScheme }) => {                            //   bridge가 useState(store.get())로 시작
  store.set(colorScheme === 'dark' ? 'dark' : 'light');                        //   + useLayoutEffect 구독 후 재확인
});
// 타입: store.set은 'light' | 'dark' | ThemeHandle만 받음 → 'drak'은 컴파일 에러
```

### 5.9 중첩 Provider(scoped theme)

```tsx
import { ThemeProvider } from 'stylo-native';
import { handles, store } from './theme';
export function App() {
  return (
    <ThemeProvider store={store}>                       {/* root: 유일한 구독자 */}
      <Screen />
      <ThemeProvider theme={handles.dark}>              {/* scoped: 고정 handle, 구독 없음, store.set 영향 없음 */}
        <PromoCard />                                    {/* 안의 useStyles는 dark slot을 읽음 */}
      </ThemeProvider>
    </ThemeProvider>
  );
}
// <ThemeProvider store={store} theme={handles.dark}> → 컴파일 에러(판별 유니언). Portal 안은 scoped theme를 잃음(문서).
```

### 5.10 Jest — Provider 없이 렌더

```tsx
import { render, act } from '@testing-library/react-native';
// jest.resetModules()를 쓰는 테스트만: 그 직후 stylo-native/core의 __resetForTests()를 호출한 뒤 theme 모듈을 다시 require
test('renders with initial theme', () => {
  const { getByText } = render(<Card title="hi" />);     // Provider 없음 → store.initial, 경고 없음
  expect(getByText('hi')).toBeTruthy();
});
test('switches', () => {
  const r = render(<ThemeProvider store={store}><Card title="hi" /></ThemeProvider>);
  act(() => store.set('dark'));                          // setState는 act 안에서
});
```

### 5.11 `prewarm` 시점(확정 규칙: H2 실패 시 export)

```tsx
import { prewarm } from 'stylo-native';
import { handles } from './theme';
export function App() {
  useEffect(() => {
    const id = setTimeout(() => prewarm(handles.dark), 0);   // 첫 paint 이후. 시작 시점 동기 호출은 lazy 이점을 없앰
    return () => clearTimeout(id);
  }, []);
  return <ThemeProvider store={store}>…</ThemeProvider>;
}
// prewarm은 plain 키·variant table만 만들고 variant entry는 채우지 않는다(조합을 모름).
```

### 5.12 class component — `ThemeContext` + `resolveStyles`

```tsx
import { ThemeContext } from 'stylo-native';
import { resolveStyles } from 'stylo-native/core';
class Legacy extends React.Component {
  static contextType = ThemeContext;
  declare context: React.ContextType<typeof ThemeContext>;
  render() {
    const s = resolveStyles(styles, this.context ?? store.initial);   // Context 값 = 반응적 입력
    return <View style={s.card} />;
  }
}
```

---

## 6. `StyleSheet.create` 대비 mental model 차이표와 마이그레이션

### 6.1 차이표

| 항목 | `StyleSheet.create` | stylo-native static | stylo-native themed |
|---|---|---|---|
| 선언 위치 | module scope | 동일 | 동일(factory도 module scope; theme 모듈과 import 순서 무관 — factory는 첫 선택 때 호출) |
| 읽기 | `styles.card` 바로 | 동일(같은 객체) | `const s = useStyles(styles)` 뒤 `s.card`. `styles.card`는 컴파일 에러 |
| identity | 객체 1개, 앱 수명 | 동일 | (def, theme)당 1개, slot 수명. 전환 시 다른 객체, 되돌리면 같은 객체 |
| theme 접근 | 없음(상수 import) | 없음 | factory 인자 `t`. 컴포넌트에서는 `useTheme()` |
| 조건부 스타일 | 배열 `[a, cond && b]` | 동일 + `variants` | 동일 + `variants` |
| 동적 값 | inline `{…}` | escape hatch 함수 또는 inline | 동일 |
| dev freeze | style 값 | 동일 | 값 + sheet 컨테이너 + variant entry |
| 전환 비용 | 해당 없음 | 해당 없음 | consumer 재렌더(Context). 첫 전환은 lazy build 포함 [H2] |
| 테스트 | 그대로 | 그대로 | Provider 없이 initial로 렌더. `store.set`은 `act()` |
| HMR | 모듈 재실행 | 동일 | 동일 + theme 모듈 재정의 시 handle 재발급 |
| react-native-web | 원자 클래스 | 동일 | 동작, theme당 클래스 중복(최적화 안 됨, v1 결정) |
| 런타임 차원(fontScale 등) | 컴포넌트 코드 | 동일 | 동일 — theme 입력 아님(v1 결정). factory 안의 `Dimensions.get`은 첫 build 값으로 고정(문서) |

### 6.2 마이그레이션 가이드 초안

**1단계 — static sheet(import 교체만).**
```diff
- import { StyleSheet } from 'react-native';
+ import { createStyleSheet } from 'stylo-native';
- const styles = StyleSheet.create({ … });
+ const styles = createStyleSheet({ … });
```
컴포넌트 코드 변경 없음. 타입은 `S & SheetInput`로 RN과 같은 오타 검출. `StyleSheet.flatten`·`hairlineWidth`·`absoluteFill`은 그대로 `react-native`에서 쓴다(재export 안 함).

**codemod(1단계, 완전 기계적).** jscodeshift: `react-native`에서 import된 `StyleSheet`의 `.create(` 멤버 호출 → `createStyleSheet(` + import 추가; `StyleSheet`의 다른 멤버가 남아 있으면 import 유지, 아니면 제거. 인자 형태를 보지 않으므로 안전하다.

**2단계 — themed sheet.**
1. sheet 안에서 theme 상수를 읽는 키(`Colors.bg`, `themes.light.…`)를 찾아 sheet 전체를 `(t) => ({ … })`로 감싸고 상수를 `t.…`로 바꾼다. 정적 키는 그대로 두어도 된다(dedupe).
2. 해당 sheet를 읽는 각 함수 컴포넌트 최상위에 `const s = useStyles(styles);`를 넣고 렌더 안의 `styles.x`를 `s.x`로 바꾼다.
3. 컴파일한다. 옮기지 않은 `styles.x` 읽기는 전부 에러(`ThemedSheet`에 키 없음)로 드러난다 — 컴파일러가 체크리스트다.
4. 예외: class component → `contextType` + `resolveStyles`(§5.12); `renderItem`·`screenOptions` 같은 비-컴포넌트 콜백 → 컴포넌트로 추출하거나 부모에서 `s`를 prop으로 전달(`StylesOf<typeof styles>`로 타입).

**codemod(2단계, 반자동).** 가능한 것: themed로 바뀐 sheet 식별자를 렌더 본문에서 읽는 함수 컴포넌트에 hook 한 줄 삽입 + `styles.` → `s.` 치환. 불가능한 것: theme 상수 추출(의미 판단), class component, early return 뒤의 hook 위치, 콜백 안 읽기. 후자는 3의 컴파일 에러로 수렴하므로 codemod는 "컴파일 에러 수를 줄이는 도구"로 포지셔닝한다.

---

## 7. 이름·엔트리 결정

### 7.1 패키지명

unscoped `stylo-native`로 확정(사용자 결정 2026-09-13). 근거: 2026-09-13 npm registry 조회에서 `stylo-native` 404(미점유), `stylo` 점유(1.0.0-alpha.1, 2022), `react-native-stylo` 2026-01-16 unpublish 상태. 스코프명은 채택하지 않는다. `react-native-` 접두는 Expo/RN Directory가 네이티브 모듈 신호로 읽을 수 있어 pure-JS에 부적합(expo-doctor는 autolinked 네이티브 모듈만 검사 [fact]라 기능 영향은 없음).

### 7.2 entry points

| specifier | 내용 | React import |
|---|---|---|
| `stylo-native` | 전체 표면 = core 재export(`resolveStyles`·`__resetForTests` 제외) + adapter | 있음 |
| `stylo-native/core` | React 없는 core + `resolveStyles` + `__resetForTests` (+ `prewarm`, H2 실패 시) | 없음(`react-native`의 `StyleSheet`만, 한 모듈에 격리) |
| `stylo-native/package.json` | 도구용 | — |

별도 `/react` entry는 두지 않는다(Phase 2: RN 앱에 React는 항상 있음; 렌즈 1~3의 core-as-main 의견은 기각됨). deep import(`stylo-native/lib/…`)는 `exports`로 차단.

### 7.3 export 목록

| entry | 값 | 타입 |
|---|---|---|
| `stylo-native/core` | `createStyleSheet`, `variants`, `defineThemes`, `createTheme`, `releaseTheme`, `resolveStyles`, `__resetForTests`, (`prewarm`) | `StyloTheme`, `Style`, `Args`, `VariantDecl`, `VariantFn`, `VariantFnOf`, `Resolve`, `SheetInput`, `ValidSheet`, `ThemedSheet`, `StylesOf`, `ThemeHandle`, `ThemeStore` |
| `stylo-native` | core의 값(`resolveStyles`·`__resetForTests` 제외) + `useStyles`, `useTheme`, `ThemeProvider`, `ThemeContext` | core의 타입 전부 + `ThemeProviderProps` |

### 7.4 명명 규칙

- 값 생성은 동사+명사: `createStyleSheet`, `createTheme`, `defineThemes`(집합 등록), `releaseTheme`(자원 회수 — `destroy`/`dispose`는 GC 즉시성을 암시하므로 피함). hook은 `use*` 자유 식별자만. 컴포넌트·Context·타입은 PascalCase. 라이브러리 접두 `Stylo`는 augmentation 대상 `StyloTheme` 한 곳에만.
- 내부 필드는 `@internal` JSDoc + `stripInternal`로 공개 `.d.ts`에서 제거(`ThemedSheet.slots/factory`, `ThemeHandle.i`, `VariantDecl.__v`).
- dev 메시지 접두 `[stylo]`. 문구는 "무엇이 일어났다 → 무엇을 하라" 두 문장, 식별자는 사용자 코드의 이름(`styles.card`, handle name)을 넣는다.
- package.json 골격(확정 결정 반영): `main` CJS, `module` ESM, `types`, `exports['.']`/`['./core']` 순서 `types` → `require`(CJS) → `react-native`(ESM) → `default`(ESM), `./package.json`, `sideEffects: false`, `peerDependencies: { react: '*', 'react-native': '>=0.82' }`. 조건 순서와 Metro 조건 집합의 상호작용은 V14.

### 7.5 dev 메시지 목록(문구·트리거)

수준: **E** = `console.error` 1회, **W** = `console.warn` 1회, **T** = throw(dev). "1회" 키는 괄호에.

| # | 수준 | 트리거 | 문구 |
|---|---|---|---|
| W1 | E (def, key) | dev Proxy `get`에 allowlist 밖 문자열 키 | `[stylo] styles.<key> was read on a themed definition. Call useStyles(styles) inside a component (or resolveStyles(styles, handle) outside React) and read .<key> on the result.` |
| W2 | E (객체) | `useStyles` static 분기 인자에 own key `slots`·`factory` 존재(spread된 def) | `[stylo] useStyles() received a plain object that looks like a spread ThemedSheet ({...styles}). Pass the original definition; spreading removes the brand.` |
| W3 | E (handle) | `buildSlot`에 `h.released === true` | `[stylo] Theme "<name or #i>" was released but is still selected (a nested <ThemeProvider theme>, stale state, or a handle kept after releaseTheme). Styles are rebuilt on every render for this handle.` |
| W4 | E | `releaseTheme(store.initial)` | `[stylo] releaseTheme(): the initial theme cannot be released; it is the fallback and dedupe baseline.` |
| W5 | E | `releaseTheme(store.current)` | `[stylo] releaseTheme(): "<name>" is the current theme. Call store.set(other) first, then release it.` |
| W6 | E | `store.set(handle)`에 `handle.released` | `[stylo] store.set() ignored: theme "<name>" was released.` |
| W7 | E | `store.set(name)`에 `_names`에 없는 이름 | `[stylo] store.set("<name>"): no theme with that name. Known names: <list>.` |
| W8 | W | `defineThemes` 재호출 시 `G.store` 존재하고 `module.hot` 없음 | `[stylo] defineThemes() was called again; previous themes were replaced and their handles released. An app must define themes exactly once (tests: call __resetForTests() right after jest.resetModules()).` |
| W9 | E (handle) | `defineThemes`/`createTheme`의 theme가 initial과 key-set 불일치(1단계 재귀) | `[stylo] Theme "<name>" differs from the initial theme: missing [<paths>], extra [<paths>]. Factories will read undefined.` |
| W10 | T | factory가 build 중 throw | 원 예외를 `[stylo] The style factory threw while building theme "<name>": <original message>`로 감싸 rethrow(stack 보존) |
| W11 | T | factory 반환 객체가 직전 반환·기존 `slot.sheet`와 동일 identity | `[stylo] createStyleSheet(factory): the factory returned the same object twice. Return a fresh literal on every call: (t) => ({ ... }).` |
| W12 | T | 두 번째 theme build에서 key·kind·variant shape가 `def.meta`와 불일치 | `[stylo] The factory produced a different sheet shape for theme "<name>" than for the initial theme (<diff>). All themes must produce the same keys, the same variant axes and the same value kinds.` |
| W13 | W | `dev.defConstructions > 500`(정책값) | `[stylo] More than 500 themed definitions were created. createStyleSheet(factory) belongs at module scope, not inside a component or render function.` |
| W14 | W (def, key) | `VariantShape.size > 256`(정책값) | `[stylo] Variant "<key>" has <n> combinations (> 256). Split the axes or use an escape-hatch function for unbounded inputs.` |
| W15 | E (def, key, axis, value) | variant 호출에 `ord[axis][value] === undefined`(값은 정의됨) | `[stylo] s.<key>(): "<value>" is not a value of axis "<axis>" (<declared>). The default was used.` |
| W16 | W (def, key) | variant 인자에 `pressed` 키가 있고 shape에 `pressed` 축 없음 | `[stylo] s.<key> was used as a Pressable style callback but declares no "pressed" axis; the pressed state is ignored. Declare axes: { pressed: { true: {...} } } to opt in.` |
| W17 | W (def) | `meta.keys.length > 64`(Hermes dictionary mode 경계 [fact]) | `[stylo] Sheet has <n> keys (> 64). Hermes stores it in dictionary mode and property reads lose inline caching; split the sheet.` |
| W18 | W | 두 번째 로더의 `version !== G.version` | `[stylo] Two copies of stylo-native are loaded (<a>, <b>). They share one registry; align the versions.` |
| W19 | E | `store.set()` 시 `_listeners.size === 0`이고 arming 조건(§8 #5) 충족 | `[stylo] store.set() was called but no <ThemeProvider store={store}> is mounted; nothing will re-render. Pass store={store} to the root Provider.` |
| W20 | W | 제안(§8 #4): 미해제 `createTheme` handle 수 > 64(정책값) | `[stylo] <n> themes created with createTheme() are still alive. Create themes in event handlers or effects, store the handle in state, and release the previous one.` |
| W21 | T | `createTheme` 호출 시 `G.store` 없음 | `[stylo] createTheme() requires defineThemes() to have run first.` |
| W22 | W (인스턴스) | root `ThemeProvider`에 `store`·`theme` 모두 없고 상위 Context도 null | `[stylo] <ThemeProvider> has neither "store" nor "theme" and no ancestor Provider; it renders the initial theme and will not follow store.set(). Pass store={store} at the root.` |
| W23 | T | `ThemeProvider theme=` 또는 `store.set()`에 `ThemeHandle` 인스턴스가 아닌 객체(JS) | `[stylo] Expected a ThemeHandle from defineThemes() or createTheme(), received a plain object. Theme objects are not handles.` |
| W24 | T | `createTheme(obj, name)`에 `_names`가 이미 가진 이름 | `[stylo] createTheme(): a theme named "<name>" already exists. Release it first or use another name.` |

Proxy 경로(W1)는 절대 throw하지 않는다(Jest pretty-format·`await`·DevTools 프로브, Phase 2 S19). throw는 module init·build 시점의 프로그래머 오류(W10~W12, W21, W23, W24)에만 쓴다 — 렌더 경로에서 발생하는 W10~W12는 첫 선택 렌더를 실패시키지만, 그 자리에서 조용히 잘못된 스타일을 그리는 것보다 예측 가능하다.

---

## 8. Phase 3 자료구조와의 불일치표

수정하지 않고 제안만 한다. 전부 type-only 또는 dev-only이며 hot path 연산 수(§3.1 Phase 3)는 변하지 않는다.

| # | 구분 | API가 요구하는 것 | Phase 3 현재 | 제안 |
|---|---|---|---|---|
| 1 | 요구/없음 | `ThemeStore<N extends string = string>` — `store.set`의 이름 인자가 `defineThemes` 키 유니언 | `set(next: string \| ThemeHandle)` 비제네릭 | 공개 타입만 제네릭화. 런타임 불변. `set`은 method 문법으로 선언해 `ThemeStore<'light'\|'dark'>` → `ThemeStore<string>` 할당 허용 |
| 2 | 요구/다름 | `ThemeHandle.released`가 공개 타입에서 `readonly`, `i`는 비공개 | class에 `released: boolean`(내부 쓰기), `readonly i` 공개 | 소스는 그대로, `.d.ts`는 `readonly released` + `/** @internal */ i` + `stripInternal`. `releaseTheme` 내부 쓰기는 cast 1곳 |
| 3 | 요구/다름 | `ThemeProvider` props가 `store` xor `theme` 판별 유니언 | `{ store?: ThemeStore; theme?: ThemeHandle }` 둘 다 optional | 타입만 유니언으로. JS에서 둘 다 오면 `theme` 우선 + W22 계열 경고 1회(추가 제안) |
| 4 | 요구/없음 | `createTheme` 남용(렌더 중 생성) dev 감지 | `DevState`에 `defConstructions`만 | `DevState.liveCreated: number`(createTheme +1, releaseTheme −1) 추가, 정책값 64 초과 시 W20. cold path |
| 5 | 요구/다름 | zero-subscriber 경고(W19)가 "Provider를 한 번도 안 둔 앱"도 잡아야 함 | arming = `providerMountedOnce` | arming을 "Provider mount 또는 themed `useStyles`가 Provider 없이 1회 실행"으로 확장(`themedRenderedOnce`). Node 스크립트·단위 테스트의 `store.set`은 여전히 조용함 |
| 6 | 요구/미정 | variant 호출의 미선언 값 dev 동작 | index 공식 `ord[j][v] ?? defaultOrd[j]`만 있고 dev 동작 미지정(A는 throw라고 썼음) | dev: W15(error 1회) + default, release: 공식 그대로. `pressed` 경고와 같은 dev 전용 closure wrapper에 두어 release closure는 불변 |
| 7 | 요구/없음 | `StylesOf<D>` 타입 | 없음 | type-only 추가. `D extends ThemedSheet<infer R> ? R : D` |
| 8 | 요구/위험 | `ThemedSheet<R>`의 `R` 분산(variance)이 공개 `.d.ts`에 남아야 함 | `private declare readonly __stylo: R` — 선언 emit에서 private 멤버의 타입이 소거되어 `R` 미참조 | V13으로 확인. 소거되면 `ThemedSheet<A>`↔`ThemedSheet<B>`가 상호 할당 가능(추론은 type-argument 매칭으로 유지). 문제 시 `private` brand + 공개 phantom `readonly __r?: R` 병행(nominal은 private이 담당하므로 spread 방어 유지) |
| 9 | 요구/다름 | `defineThemes` 재호출 경고(W8) | §4.3은 `module.hot` 유무로 HMR vs Jest만 구분, 진짜 이중 호출은 조용한 재정의 | `module.hot` 없고 `G.store` 있으면 W8 1회. Jest는 `__resetForTests`로 회피 |
| 10 | 요구/다름 | static sheet에 `variants`가 있을 때 `StyleSheet.create`에 marker를 넘기면 dev `validateStyle`이 throw할 수 있음 | §1.1 "variants는 marker만 in-place 교체"라고만 기술 | 명시: marker 키를 제외한 plain 키 부분집합만 `StyleSheet.create`에 넘기고(값은 같은 객체라 freeze 효과 동일), marker 키는 사용자 컨테이너에서 closure로 교체. marker가 없으면 `StyleSheet.create(obj)` 그대로(키 1회 스캔은 module init) |
| 11 | 있음/비노출 | — | `ThemedDef.factory/slots/canonical/meta`, `ThemeSlot`, `VariantShape/Table`, `DefMeta`, `G` 전체, `store._current/_names/_listeners`, `VariantDecl.__v` | 전부 `@internal`. 공개 `.d.ts`에 없어야 Proxy allowlist와 타입이 같은 말을 한다 |
| 12 | 있음/비노출 | — | `G.context`(Context 객체)는 `unknown`으로 보관 | adapter가 `ThemeContext`로 export(Phase 2 REQUIREMENT). core 타입은 그대로 `unknown` |
| 13 | 이름 | 공개 타입 이름 `ThemedSheet<R>` | `type ThemedSheet<R> = ThemedDef<R>` alias + class `ThemedDef` | 공개 `.d.ts`에서는 alias 대신 `declare class ThemedSheet<R>`로 직접 선언(alias는 `instanceof`·nominal 설명에 이름이 둘 생김). 런타임 클래스명은 `ThemedDef` 유지 가능(`G.ThemedDef` 슬롯 이름 불변) |

---

## 9. 사용자 결정(확정)

2026-09-13 사용자가 4개 질문을 전부 권장안으로 확정했다. 결정 결과만 기록한다(근거는 각 절).

1. **패키지명.** unscoped `stylo-native`(§7.1).
2. **theme 타입 전략.** (b) module augmentation — `declare module 'stylo-native' { interface StyloTheme extends AppTheme {} }`. factory `createStylo`는 v1에 없음(§2).
3. **동적 theme 함수 이름.** `createTheme` / `releaseTheme` 유지(§1.2).
4. **`prewarm`.** 시그니처는 확정, export는 Phase 6 H2 실패 시에만(§1.1, §3.1, §5.11).

---

## 부록. 이 문서가 추가하는 가설·검증 항목

**가설**
- **H13** "`ValidSheet<S>`·`Resolve<S>`·`ThemeStore<N>` 매핑 타입이 sheet 500개·theme 3개 규모의 앱에서 `tsc` 시간을 `StyleSheet.create` 타입 대비 노이즈 이내로 유지한다." 방법: 합성 프로젝트 `tsc --extendedDiagnostics`(check time·instantiations) 두 버전 비교. 실패 시 `ValidSheet`를 factory overload에서만 유지하고 `Resolve` 단순화 검토.

**검증 필요**
| # | 가정 | 확인 방법 |
|---|---|---|
| V13 | `private declare readonly __stylo: R`의 선언 emit이 `R`을 소거해도 (i) `useStyles(def)`의 `R` 추론과 `StylesOf<infer R>`는 type-argument 매칭으로 유지되고, (ii) `{...styles}`의 static overload 강등은 유지된다. 소거로 `ThemedSheet<A>`↔`ThemedSheet<B>` 상호 할당이 생기는지 | 패키지 빌드 산출 `.d.ts`로 tsc 5.9 probe: 추론·spread·상호 할당 3건 |
| V14 | `exports` 조건 순서 `types → require → react-native → default`에서 Metro(RN CLI·Expo 양쪽 기본 `unstable_conditionNames`)가 어느 파일을 고르는지. `require`가 조건 집합에 있으면 Metro도 CJS를 받아 ESM 출하가 Metro에는 무의미할 수 있다(기능은 동작). 확정 결정의 순서를 바꾸지 않되 사실을 확인 | 두 템플릿에서 번들 소스맵으로 resolved path 확인; Expo 실험적 tree-shaker on/off 번들 크기 |
| V15 | `StyloTheme`을 core 모듈에 선언하고 main에서 re-export할 때 `declare module 'stylo-native'`와 `declare module 'stylo-native/core'` 양쪽 augmentation이 같은 interface에 병합된다. 누락 시 `defineThemes`는 통과하고 첫 factory에서 `StyloTheme`을 지목하는 에러가 난다 | 패키지 tarball 기준 tsc probe 3건(main 경로, core 경로, 누락) |
| V16 | `ThemeProviderProps` 판별 유니언(`theme?: undefined`)이 React 19.2 `@types/react` 아래 JSX에서 `store`+`theme` 동시 지정을 거부하고, 단독 지정·무지정을 허용한다 | tsc probe 4건 |
| V17 | RN 0.87 `Pressable` style callback의 상태 타입에 `pressed` 외 키(`hovered`·`focused`)가 있는지. W16의 트리거("`pressed` 키 존재")와 §5.6 예제의 `Args<A>` weak-type 거부(TS2322)가 실제 타입에서 성립하는지 | `react-native` 0.87 `.d.ts` 확인 + tsc probe |

PHASE4_DONE
PHASE4_AMENDED

// 공개 `.d.ts` 시그니처. 핵심 타입(variants·오타 검출·brand)은 여기서만 선언한다.
import type { ViewStyle, TextStyle, ImageStyle } from 'react-native';

/** augmentation 대상. 반드시 interface. 비어 있으면 themed factory의 theme 인자는 {} */
export interface StyloTheme {}

export type Style = ViewStyle | TextStyle | ImageStyle;
type StyleKeys = keyof ViewStyle | keyof TextStyle | keyof ImageStyle;
export type Axes = Record<string, Record<string, Style>>;

// ---- variants ----
type IsBoolAxis<V> = keyof V extends 'true' | 'false' ? true : false;
export type Args<A extends Axes> = {
  readonly [K in keyof A]?: IsBoolAxis<A[K]> extends true ? boolean : keyof A[K] & string;
};
export interface VariantDecl<A extends Axes> {
  /** @internal */ readonly __v: 1;
  readonly base?: Style;
  readonly axes: A;
  readonly defaults?: Args<A>;
}
/** 캐시된 frozen entry 반환 */
export interface VariantFn<A extends Axes> {
  (args?: Args<A>): Style;
}
/** positional overload 확장 지점(유일) */
export type VariantFnOf<D> = D extends VariantDecl<infer A> ? VariantFn<A> : never;
export type Resolve<S> = {
  readonly [K in keyof S]: S[K] extends VariantDecl<any> ? VariantFnOf<S[K]> : S[K];
};

// ---- 오타 검출 ----
export type SheetInput = Record<string, Style | VariantDecl<any> | ((...a: any[]) => Style)>;
/**
 * factory overload의 제약(타입 프로브로 확인한 결과). `SheetInput`만 두면 오타 리터럴이 제약을 만족하지 못해 S가 제약 자체로
 * 후퇴하고(ValidSheet<SheetInput> ≡ SheetInput) 오타가 검출되지 않는다. `Record<string, unknown>`을 더해 S가 항상
 * 리터럴로 추론되게 하고, 오타 검출은 `ValidSheet<S>`가, 리터럴 유지('row')는 `Style` 멤버의 contextual type이 맡는다.
 */
export type FactorySheetInput = Record<string, Style | VariantDecl<any> | ((...a: any[]) => Style) | Record<string, unknown>>;
type ValidStyle<T> = { [P in keyof T]: P extends StyleKeys ? T[P] : never };
/**
 * factory overload의 반환 타입. 단독으로 쓴다(`S & ValidSheet<S>` 교집합 아님) — S는 homomorphic mapped type의 역추론으로 얻는다.
 * 교집합으로 두면 반환 리터럴의 contextual typing·추론이 두 구성원을 모두 거쳐 sheet 수에 비례해 check time이 커진다(합성 프로젝트 tsc 측정).
 * `ValidStyle`을 `keyof T extends StyleKeys` 한 줄로 바꾸는 것은 instantiation 수는 줄여도 check time은 늘린다(같은 측정).
 */
export type ValidSheet<S> = {
  [K in keyof S]: S[K] extends VariantDecl<any> | ((...a: any[]) => any) ? S[K] : ValidStyle<S[K]>;
};

// ---- brand ----
/** prop 타입용. static sheet는 자기 자신 */
export type StylesOf<D> = D extends ThemedSheet<infer R> ? R : D;

// ThemedSheet / ThemeHandle 클래스는 global.ts에서 선언(런타임 값). 여기서는 타입만 재export한다.
import type { ThemedSheet, ThemeHandle } from './global';
export type { ThemedSheet, ThemeHandle };

export interface ThemeStore<N extends string = string> {
  /** no-Provider fallback · dedupe canonical. 해제 불가 */
  readonly initial: ThemeHandle;
  /** 렌더 중 호출 금지. bridge와 비-React 코드 전용 */
  get(): ThemeHandle;
  /** method 문법 → ThemeStore<'light'|'dark'>가 ThemeStore<string>에 할당 가능(bivariance) */
  set(next: N | ThemeHandle): void;
  subscribe(listener: (h: ThemeHandle) => void): () => void;
}

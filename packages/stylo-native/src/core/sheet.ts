// createStyleSheet(static/themed), buildSlot/buildSheet(cold path: factory 실행 → dedupe → StyleSheet.create), resolveStyles, dev Proxy 적용, static sheet의 variants marker 부분집합 처리.
import { G, registerDef } from './global';
import type { ThemedSheet, ThemeHandle } from './global';
import { createStyles } from './rn';
import { isDedupeEnabled, shallowEq2 } from './dedupe';
import { deriveShape, isVariantDecl, makeTable, makeVariantFn } from './variants';
import type { DefMeta, ThemeSlot, VariantShape, VariantTable } from './internal';
import type { Axes, FactorySheetInput, Resolve, SheetInput, StyloTheme, ValidSheet, VariantDecl } from './types';
// release 번들 제외: Metro가 __DEV__를 리터럴로 인라인 → 상수 접기로 require 호출이 사라져 dev 모듈이 의존성에서 빠진다(release 번들에 `[stylo]` 문자열 0건·소스맵에 dev 모듈 없음으로 확인).
const dev: typeof import('./dev') = __DEV__ ? require('./dev') : (null as never);

/** static: 같은 객체 */
export function createStyleSheet<S extends SheetInput>(sheet: S & SheetInput): Resolve<S>;
/** themed. 제약은 FactorySheetInput(`S extends SheetInput`으로는 오타 리터럴이 제약으로 후퇴해 검출되지 않는다. type-only 조정, 근거는 types.ts 주석) */
export function createStyleSheet<S extends FactorySheetInput>(
  factory: (t: StyloTheme) => S & ValidSheet<S>,
): ThemedSheet<Resolve<S>>;
export function createStyleSheet(arg: object | ((t: StyloTheme) => object)): unknown {
  if (typeof arg === 'function') {
    const def = new G.ThemedDef(arg as (t: StyloTheme) => object);
    registerDef(def);
    if (__DEV__) {
      const d = G.dev!;
      const id = ++d.defConstructions;
      if (id > dev.DEF_CONSTRUCTIONS_LIMIT) dev.w13TooManyDefs();
      d.defIds.set(def, id);
      return dev.wrapDevProxy(def, id);
    }
    return def;
  }
  return createStatic(arg as Record<string, unknown>);
}

function createStatic(obj: Record<string, unknown>): object {
  const keys = Object.keys(obj);
  let hasVariant = false;
  for (let i = 0; i < keys.length; i++) {
    if (isVariantDecl(obj[keys[i]])) {
      hasVariant = true;
      break;
    }
  }
  if (!hasVariant) return createStyles(obj);
  // variants marker가 있으면 plain 키 부분집합만 StyleSheet.create에 넘긴다(StyleSheet.create에는 plain style 객체만 들어가야 한다).
  const plain: Record<string, unknown> = {};
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!isVariantDecl(obj[k])) plain[k] = obj[k];
  }
  createStyles(plain);
  const staticId = __DEV__ ? ++G.dev!.staticSeq : 0;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const v = obj[k];
    if (isVariantDecl(v)) {
      const shape = deriveShape(v);
      if (__DEV__ && shape.size > dev.VARIANT_SIZE_LIMIT) dev.w14VariantTooLarge(-staticId, k, shape.size);
      obj[k] = makeVariantFn(makeTable(shape, v), undefined, 0, -staticId, k);
    } else {
      obj[k] = plain[k]; // RN: 같은 객체(no-op). RNW: create가 값을 바꾸면 그 결과를 따른다.
    }
  }
  return obj;
}

/** 비-hook 선택기(core). h는 prop·Context 값·hook 결과여야 한다. */
export function resolveStyles<R>(def: ThemedSheet<R>, h: ThemeHandle): R {
  const slots = def.slots;
  const slot = slots[h.i];
  if (slot !== undefined && slot.handle === h) return slot.sheet as R;
  return buildSlot(def, h) as R;
}

/** miss 경로(cold). @internal */
export function buildSlot(def: ThemedSheet<unknown>, h: ThemeHandle): object {
  if (h.released) {
    if (__DEV__) dev.w3ReleasedSelected(h);
    return buildSheet(def, h, false); // detached: 캐시 미기록, 매 렌더 재빌드
  }
  if (__DEV__ && G.store === undefined) dev.w25NoThemes();
  const initial = G.store!.initial;
  if (def.canonical === undefined && h !== initial) buildSlot(def, initial); // canonical 결정성
  return buildSheet(def, h, true);
}

function deriveMeta(raw: Record<string, unknown>, defId: number): DefMeta {
  const keys = Object.keys(raw);
  const kind: (0 | 1 | 2)[] = new Array(keys.length);
  const shapes: VariantShape[] = [];
  for (let i = 0; i < keys.length; i++) {
    const v = raw[keys[i]];
    if (isVariantDecl(v)) {
      kind[i] = 1;
      const sh = deriveShape(v);
      shapes.push(sh);
      if (__DEV__ && sh.size > dev.VARIANT_SIZE_LIMIT) dev.w14VariantTooLarge(defId, keys[i], sh.size);
    } else if (typeof v === 'function') {
      kind[i] = 2;
    } else {
      kind[i] = 0;
    }
  }
  if (__DEV__ && keys.length > dev.SHEET_KEYS_LIMIT) dev.w17TooManyKeys(defId, keys.length);
  return { keys, kind, shapes };
}

function buildSheet(def: ThemedSheet<unknown>, h: ThemeHandle, store: boolean): object {
  let raw: Record<string, unknown>;
  let defId = 0;
  if (__DEV__) {
    const d = G.dev!;
    const rawDef = dev.unwrap(def);
    defId = d.defIds.get(rawDef) ?? 0;
    try {
      raw = def.factory(h.theme) as Record<string, unknown>;
    } catch (e) {
      dev.w10FactoryThrew(h, e);
    }
    if (d.lastRaw.get(rawDef) === raw) dev.w11NonFresh();
    const slots = def.slots;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s !== undefined && s.sheet === raw) dev.w11NonFresh();
    }
    d.lastRaw.set(rawDef, raw);
  } else {
    raw = def.factory(h.theme) as Record<string, unknown>;
  }

  let meta = def.meta;
  if (meta === undefined) {
    meta = deriveMeta(raw, defId);
    def.meta = meta;
  } else if (__DEV__) {
    const m2 = deriveMeta(raw, defId);
    const diff = dev.describeShapeDiff(meta.keys, meta.kind, meta.shapes, m2.keys, m2.kind, m2.shapes);
    if (diff !== null) dev.w12ShapeMismatch(h, diff);
  }

  const keys = meta.keys;
  const kind = meta.kind;
  const shapes = meta.shapes;
  const plain: Record<string, unknown> = {};
  const tables: VariantTable[] = [];
  const canon = isDedupeEnabled() ? def.canonical : undefined;
  const canonSheet = canon !== undefined ? (canon.sheet as Record<string, unknown>) : undefined;
  for (let i = 0, j = 0; i < keys.length; i++) {
    const k = keys[i];
    const kd = kind[i];
    if (kd === 1) {
      tables.push(makeTable(shapes[j++], raw[k] as VariantDecl<Axes>));
    } else if (kd === 0) {
      const v = raw[k];
      if (!(canonSheet !== undefined && shallowEq2(v, canonSheet[k]))) plain[k] = v;
    }
  }
  createStyles(plain); // plain style 객체만. 1회. dedupe된 객체는 다시 넘기지 않음

  const sheet: Record<string, unknown> = {};
  for (let i = 0, j = 0; i < keys.length; i++) {
    const k = keys[i];
    const kd = kind[i];
    if (kd === 1) {
      sheet[k] = makeVariantFn(tables[j], __DEV__ ? dev.unwrap(def) : def, j, defId, k);
      j++;
    } else if (kd === 2) {
      const fn = raw[k] as (...a: unknown[]) => object;
      sheet[k] = __DEV__ ? (...a: unknown[]): object => Object.freeze(fn(...a)) : fn;
    } else {
      sheet[k] = Object.prototype.hasOwnProperty.call(plain, k) ? plain[k] : canonSheet![k];
    }
  }
  if (__DEV__) Object.freeze(sheet);
  const slot: ThemeSlot = { handle: h, sheet, tables };
  if (store) {
    def.slots[h.i] = slot;
    if (h === G.store!.initial) def.canonical = slot;
  }
  return sheet;
}

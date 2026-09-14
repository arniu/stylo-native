// variants: mixed-radix 정수 index, entry index별 lazy, boolean axis false 합성, StyleSheet.create에는 plain 객체만.
import { createStyles } from './rn';
import { isDedupeEnabled, shallowEq2 } from './dedupe';
import type { Args, Axes, Style, VariantDecl, VariantFn } from './types';
import type { VariantShape, VariantTable } from './internal';
import type { ThemedSheet } from './global';
// release 번들 제외: Metro가 __DEV__를 리터럴로 인라인 → 상수 접기로 require 호출이 사라져 dev 모듈이 의존성에서 빠진다(release 번들에 `[stylo]` 문자열 0건·소스맵에 dev 모듈 없음으로 확인).
const dev: typeof import('./dev') = __DEV__ ? require('./dev') : (null as never);

/** bool 누락 브랜치용 공유 상수 */
export const EMPTY: Style = Object.freeze({}) as Style;

export function variants<A extends Axes>(decl: {
  base?: Style;
  axes: A;
  defaults?: Args<A>;
}): VariantDecl<A> {
  return { __v: 1, base: decl.base, axes: decl.axes, defaults: decl.defaults };
}

/** @internal */
export function isVariantDecl(v: unknown): v is VariantDecl<Axes> {
  return typeof v === 'object' && v !== null && (v as { __v?: unknown }).__v === 1;
}

/** theme 독립 shape. canonical build에서 파생. @internal */
export function deriveShape(decl: VariantDecl<Axes>): VariantShape {
  const axes = Object.keys(decl.axes);
  const n = axes.length;
  const isBool: boolean[] = new Array(n);
  const values: string[][] = new Array(n);
  const ord: (Record<string, number> | null)[] = new Array(n);
  const card: number[] = new Array(n);
  for (let j = 0; j < n; j++) {
    const keys = Object.keys(decl.axes[axes[j]]);
    let bool = true;
    for (let i = 0; i < keys.length; i++) {
      if (keys[i] !== 'true' && keys[i] !== 'false') {
        bool = false;
        break;
      }
    }
    isBool[j] = bool;
    if (bool) {
      values[j] = ['false', 'true'];
      ord[j] = null;
      card[j] = 2;
    } else {
      values[j] = keys;
      const o: Record<string, number> = Object.create(null);
      for (let i = 0; i < keys.length; i++) o[keys[i]] = i;
      ord[j] = o;
      card[j] = keys.length;
    }
  }
  const stride: number[] = new Array(n);
  let size = 1;
  for (let j = n - 1; j >= 0; j--) {
    stride[j] = size;
    size *= card[j];
  }
  const defaults = decl.defaults as Record<string, unknown> | undefined;
  const defaultOrd: number[] = new Array(n);
  let defaultIndex = 0;
  for (let j = 0; j < n; j++) {
    const d = defaults !== undefined ? defaults[axes[j]] : undefined;
    let o = 0;
    if (isBool[j]) {
      o = d === true ? 1 : 0;
    } else if (d !== undefined) {
      const x = ord[j]![d as string];
      o = x !== undefined ? x : 0;
    }
    defaultOrd[j] = o;
    defaultIndex += o * stride[j];
  }
  return { axes, isBool, values, ord, stride, defaultOrd, defaultIndex, size };
}

/** (def, handle, variant 키)당 1개. entries는 비워 둔다. @internal */
export function makeTable(shape: VariantShape, decl: VariantDecl<Axes>): VariantTable {
  const n = shape.axes.length;
  const axisStyles: Style[][] = new Array(n);
  for (let j = 0; j < n; j++) {
    const axis = decl.axes[shape.axes[j]] as Record<string, Style> | undefined;
    if (shape.isBool[j]) {
      const f = axis !== undefined ? axis['false'] : undefined;
      const t = axis !== undefined ? axis['true'] : undefined;
      axisStyles[j] = [f !== undefined ? f : EMPTY, t !== undefined ? t : EMPTY];
    } else {
      const vals = shape.values[j];
      const arr: Style[] = new Array(vals.length);
      for (let i = 0; i < vals.length; i++) arr[i] = axis !== undefined ? axis[vals[i]] : EMPTY;
      axisStyles[j] = arr;
    }
  }
  return { shape, base: decl.base, axisStyles, entries: new Array<Style | undefined>(shape.size) };
}

/** cold path. base → 축 선언 순서 assign → canonical 같은 index와 shallowEq2로 공유 → fresh면 StyleSheet.create({ e }).e. @internal */
export function fillEntry(table: VariantTable, idx: number, canonical: VariantTable | undefined): Style {
  const shape = table.shape;
  const n = shape.axes.length;
  const e: Record<string, unknown> = {};
  if (table.base !== undefined) Object.assign(e, table.base);
  let rem = idx;
  for (let j = 0; j < n; j++) {
    const st = shape.stride[j];
    const o = Math.floor(rem / st);
    rem -= o * st;
    Object.assign(e, table.axisStyles[j][o]);
  }
  if (canonical !== undefined && canonical !== table) {
    let c = canonical.entries[idx];
    if (c === undefined) c = fillEntry(canonical, idx, undefined);
    if (shallowEq2(e, c)) {
      table.entries[idx] = c;
      return c;
    }
  }
  const fresh = createStyles({ e: e as Style }).e;
  table.entries[idx] = fresh;
  return fresh;
}

/** sheet 값이 되는 closure. release 경로는 mixed-radix index 계산 + entries 조회만(할당 0, 미스 시에만 fillEntry). dev는 W15/W16 wrapper를 덧씌운다. @internal */
export function makeVariantFn(
  table: VariantTable,
  def: ThemedSheet<unknown> | undefined,
  j: number,
  defId: number,
  key: string,
): VariantFn<Axes> {
  const shape = table.shape;
  const entries = table.entries;
  const axes = shape.axes;
  const isBool = shape.isBool;
  const ord = shape.ord;
  const stride = shape.stride;
  const defaultOrd = shape.defaultOrd;
  const defaultIndex = shape.defaultIndex;
  const n = axes.length;
  const canonicalTable = (): VariantTable | undefined =>
    def !== undefined && def.canonical !== undefined && isDedupeEnabled() ? def.canonical.tables[j] : undefined;

  const fn: VariantFn<Axes> = function variantFn(args?: Args<Axes>): Style {
    if (args === undefined) {
      const d = entries[defaultIndex];
      return d !== undefined ? d : fillEntry(table, defaultIndex, canonicalTable());
    }
    let idx = 0;
    for (let k = 0; k < n; k++) {
      const v = (args as Record<string, unknown>)[axes[k]];
      let o: number;
      if (isBool[k]) {
        o = v === true ? 1 : v === undefined ? defaultOrd[k] : 0;
      } else if (v === undefined) {
        o = defaultOrd[k];
      } else {
        const x = ord[k]![v as string];
        o = x !== undefined ? x : defaultOrd[k];
      }
      idx += o * stride[k];
    }
    const e = entries[idx];
    return e !== undefined ? e : fillEntry(table, idx, canonicalTable());
  };
  if (!__DEV__) return fn;
  return function devVariantFn(args?: Args<Axes>): Style {
    if (args !== undefined) {
      const a = args as Record<string, unknown>;
      if ('pressed' in a && axes.indexOf('pressed') === -1) dev.w16PressedWithoutAxis(defId, key);
      for (let k = 0; k < n; k++) {
        if (isBool[k]) continue;
        const v = a[axes[k]];
        if (v !== undefined && ord[k]![v as string] === undefined) {
          dev.w15UnknownValue(defId, key, axes[k], String(v), shape.values[k]);
        }
      }
    }
    return fn(args);
  };
}

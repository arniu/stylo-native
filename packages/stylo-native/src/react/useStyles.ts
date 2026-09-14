// hot path 연산 예산: InstanceOf 1 + useContext 1 + IC'd GetById 4 + uint32 GetByVal 1 + === 3 + 할당 0(Proxy·getter·Map·Symbol 키·computed string 없음).
import { useContext } from 'react';
import { G } from '../core/global';
import type { ThemedSheet } from '../core/global';
import { buildSlot } from '../core/sheet';
import { ThemeContext } from './context';
// release 번들 제외(src/core/theme.ts 참조)
const dev: typeof import('../core/dev') = __DEV__ ? require('../core/dev') : (null as never);

const ThemedDef = G.ThemedDef;
const hasOwn = Object.prototype.hasOwnProperty;

/** themed 우선 */
export function useStyles<R>(def: ThemedSheet<R>): R;
/** static passthrough: useContext 전에 instanceof로 분기 */
export function useStyles<S extends object>(sheet: S): S;
export function useStyles(def: object): unknown {
  if (!(def instanceof ThemedDef)) {
    if (__DEV__ && hasOwn.call(def, 'slots') && hasOwn.call(def, 'factory')) dev.w2SpreadDef(def);
    return def;
  }
  let h = useContext(ThemeContext);
  if (h === null) {
    if (__DEV__) {
      if (G.store === undefined) dev.w25NoThemes();
      G.dev!.themedRenderedOnce = true;
    }
    h = G.store!.initial; // 가변 _current는 절대 아님
  }
  const slots = def.slots;
  const slot = slots[h.i];
  if (slot !== undefined && slot.handle === h) return slot.sheet;
  return buildSlot(def, h);
}

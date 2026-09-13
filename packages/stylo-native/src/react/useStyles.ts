// Phase 3 §3.1 hot path: InstanceOf 1 + useContext 1 + IC'd GetById 4 + uint32 GetByVal 1 + === 3 + 할당 0.
import { useContext } from 'react';
import { DEV } from '../core/env';
import { G } from '../core/global';
import type { ThemedSheet } from '../core/global';
import { buildSlot } from '../core/sheet';
import { w2SpreadDef } from '../core/dev';
import { ThemeContext } from './context';

const ThemedDef = G.ThemedDef;
const hasOwn = Object.prototype.hasOwnProperty;

/** themed 우선 */
export function useStyles<R>(def: ThemedSheet<R>): R;
/** static passthrough: useContext 전에 instanceof로 분기 */
export function useStyles<S extends object>(sheet: S): S;
export function useStyles(def: object): unknown {
  if (!(def instanceof ThemedDef)) {
    if (DEV && hasOwn.call(def, 'slots') && hasOwn.call(def, 'factory')) w2SpreadDef(def);
    return def;
  }
  let h = useContext(ThemeContext);
  if (h === null) {
    if (DEV) G.dev!.themedRenderedOnce = true;
    h = G.store!.initial; // 가변 _current는 절대 아님
  }
  const slots = def.slots;
  const slot = slots[h.i];
  if (slot !== undefined && slot.handle === h) return slot.sheet;
  return buildSlot(def, h);
}

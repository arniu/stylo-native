// Phase 2 D17/D18/D19: root bridge = useState + useLayoutEffect 구독 + 구독 후 재확인. store 명시 prop. 중첩 no-prop은 상위 상속.
import { createElement, useContext, useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { DEV } from '../core/env';
import { G } from '../core/global';
import type { ThemeHandle } from '../core/global';
import type { ThemeStore } from '../core/types';
import { w22ProviderWithoutSource, w23NotAHandle } from '../core/dev';
import { ThemeContext } from './context';

export type ThemeProviderProps =
  | { store: ThemeStore; theme?: undefined; children?: ReactNode } // root bridge
  | { theme: ThemeHandle; store?: undefined; children?: ReactNode } // scoped: 구독 없음, handle 고정
  | { store?: undefined; theme?: undefined; children?: ReactNode }; // 상위 handle 상속(중첩 전용). root면 W22

export function ThemeProvider(props: ThemeProviderProps): ReactElement | null {
  const store = props.store;
  const theme = props.theme;
  const parent = useContext(ThemeContext);
  const [state, setState] = useState<ThemeHandle | null>(() => (store !== undefined ? store.get() : null));
  const instance = useRef<object | null>(null);
  if (instance.current === null) instance.current = {};
  useLayoutEffect(() => {
    if (DEV) G.dev!.providerMountedOnce = true;
    if (store === undefined) return undefined;
    const unsubscribe = store.subscribe(setState);
    setState(store.get()); // 구독 전 store.set 재확인(S21)
    return unsubscribe;
  }, [store]);
  let value: ThemeHandle | null;
  if (theme !== undefined) {
    if (DEV && !(theme instanceof G.ThemeHandle)) w23NotAHandle();
    value = theme;
  } else if (store !== undefined) {
    value = state;
  } else {
    value = parent;
    if (DEV && parent === null) w22ProviderWithoutSource(instance.current);
  }
  return createElement(ThemeContext.Provider, { value }, props.children);
}

// root bridge: useState + useLayoutEffect 구독 + 구독 후 재확인(구독 전 store.set 누락 방지). store는 명시 prop, 중첩 no-prop Provider는 상위 handle 상속.
import { createElement, useContext, useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { G } from '../core/global';
import type { ThemeHandle } from '../core/global';
import type { ThemeStore } from '../core/types';
import { ThemeContext } from './context';
// release 번들 제외(src/core/theme.ts 참조)
const dev: typeof import('../core/dev') = __DEV__ ? require('../core/dev') : (null as never);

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
  if (__DEV__ && store !== undefined && theme !== undefined) dev.w26StoreAndTheme(instance.current);
  useLayoutEffect(() => {
    if (__DEV__) G.dev!.providerMountedOnce = true;
    if (store === undefined) return undefined;
    const unsubscribe = store.subscribe(setState);
    setState(store.get()); // 구독 전 store.set 재확인(S21)
    return unsubscribe;
  }, [store]);
  let value: ThemeHandle | null;
  if (theme !== undefined) {
    if (__DEV__ && !(theme instanceof G.ThemeHandle)) dev.w23NotAHandle();
    value = theme;
  } else if (store !== undefined) {
    value = state;
  } else {
    value = parent;
    if (__DEV__ && parent === null) dev.w22ProviderWithoutSource(instance.current);
  }
  return createElement(ThemeContext.Provider, { value }, props.children);
}

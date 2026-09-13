// Phase 3 §2.2 ThemeStore/defineThemes, §2.7 prewarm/releaseTheme, §4.3 HMR 재정의, Phase 4 §7.5 W4~W9·W19~W24.
import { DEV, hasModuleHot } from './env';
import { G, allocIndex, forEachLiveDef } from './global';
import type { ThemedSheet, ThemeHandle } from './global';
import { buildSlot } from './sheet';
import * as dev from './dev';
import type { ThemeStoreInternal } from './internal';
import type { StyloTheme, ThemeStore } from './types';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

function newHandle(i: number, name: string | null, theme: StyloTheme): ThemeHandle {
  return new G.ThemeHandle(i, name, theme);
}

export function defineThemes<T extends Record<string, StyloTheme>>(
  themes: T,
  initial: keyof T & string,
): {
  readonly handles: { readonly [K in keyof T]: ThemeHandle };
  readonly store: ThemeStore<keyof T & string>;
} {
  const names = Object.keys(themes);
  const handles: Record<string, ThemeHandle> = {};
  for (let i = 0; i < names.length; i++) {
    const n = names[i];
    handles[n] = newHandle(allocIndex(), n, themes[n]);
  }
  const init = handles[initial];
  if (DEV) {
    for (let i = 0; i < names.length; i++) {
      const h = handles[names[i]];
      if (h !== init) dev.w9KeySetParity(h, init);
    }
  }
  let store = G.store;
  if (store === undefined) {
    store = createStore(init, handles);
    G.store = store;
  } else {
    redefine(store, init, handles);
  }
  return {
    handles: handles as { readonly [K in keyof T]: ThemeHandle },
    store: store as ThemeStore<keyof T & string>,
  };
}

function createStore(init: ThemeHandle, handles: Record<string, ThemeHandle>): ThemeStoreInternal {
  const store: ThemeStoreInternal = {
    initial: init,
    _current: init,
    _names: new Map(Object.entries(handles)),
    _listeners: new Set(),
    get(): ThemeHandle {
      return store._current;
    },
    set(next: string | ThemeHandle): void {
      let h: ThemeHandle;
      if (typeof next === 'string') {
        const found = store._names.get(next);
        if (found === undefined) {
          if (DEV) dev.w7UnknownName(next, store._names.keys());
          return;
        }
        h = found;
      } else {
        if (DEV && !(next instanceof G.ThemeHandle)) dev.w23NotAHandle();
        h = next;
      }
      if (h.released) {
        if (DEV) dev.w6SetReleased(h);
        return;
      }
      if (DEV) {
        const d = G.dev!;
        if (store._listeners.size === 0 && (d.providerMountedOnce || d.themedRenderedOnce)) {
          dev.w19NoSubscriber();
        }
      }
      if (h === store._current) return;
      store._current = h;
      store._listeners.forEach((l) => l(h));
    },
    subscribe(l: (h: ThemeHandle) => void): () => void {
      store._listeners.add(l);
      return () => {
        store._listeners.delete(l);
      };
    },
  };
  return store;
}

/** 내부 release(HMR 재정의 전용): initial/current 여부와 무관. */
function releaseInternal(h: ThemeHandle): void {
  if (h.released) return;
  const i = h.i;
  forEachLiveDef((def) => {
    const s = def.slots[i];
    if (s !== undefined && s.handle === h) def.slots[i] = undefined;
    if (def.canonical !== undefined && def.canonical.handle === h) def.canonical = undefined;
  });
  (h as Mutable<ThemeHandle>).released = true;
  G.freeIndices.push(i);
  if (DEV) {
    const d = G.dev!;
    if (d.createdHandles.has(h)) d.liveCreated--;
  }
}

/** defineThemes 재실행(Phase 3 §4.3): 이름별 새 handle 발급 → 같은 이름의 옛 handle release → _current 승계/리셋. */
function redefine(store: ThemeStoreInternal, init: ThemeHandle, handles: Record<string, ThemeHandle>): void {
  const hot = hasModuleHot();
  if (DEV && !hot) dev.w8DefineThemesAgain();
  const oldCurrent = store._current;
  const names = Object.keys(handles);
  for (let i = 0; i < names.length; i++) {
    const old = store._names.get(names[i]);
    if (old !== undefined) releaseInternal(old);
    store._names.set(names[i], handles[names[i]]);
  }
  store.initial = init;
  let next = init;
  if (hot) {
    const byName = oldCurrent.name !== null ? handles[oldCurrent.name] : undefined;
    if (byName !== undefined) {
      next = byName;
    } else if (DEV) {
      console.warn(
        `[stylo] defineThemes() re-ran (HMR) and the current theme "${dev.handleLabel(oldCurrent)}" no longer exists; switched to the initial theme "${dev.handleLabel(init)}".`,
      );
    }
  }
  store._current = next;
  store._listeners.forEach((l) => l(next));
}

/** 동적 theme 생성(defineThemes와 달리 집합 등록이 아니라 handle 1개 추가). event handler/effect에서 호출. */
export function createTheme(theme: StyloTheme, name?: string): ThemeHandle {
  const store = G.store;
  if (store === undefined && DEV) dev.w21NoStore();
  const n = name !== undefined ? name : null;
  if (n !== null && store !== undefined && DEV && store._names.has(n)) dev.w24DuplicateName(n);
  const h = newHandle(allocIndex(), n, theme);
  if (n !== null && store !== undefined) store._names.set(n, h);
  if (DEV) {
    if (store !== undefined) dev.w9KeySetParity(h, store.initial);
    const d = G.dev!;
    d.createdHandles.add(h);
    if (++d.liveCreated > dev.LIVE_THEMES_LIMIT) dev.w20TooManyLiveThemes(d.liveCreated);
  }
  return h;
}

/** false: 이미 해제 / initial / current. throw 없음. */
export function releaseTheme(h: ThemeHandle): boolean {
  if (h.released) return false;
  const store = G.store;
  if (store !== undefined) {
    if (h === store.initial) {
      if (DEV) dev.w4ReleaseInitial();
      return false;
    }
    if (h === store._current) {
      if (DEV) dev.w5ReleaseCurrent(h);
      return false;
    }
  }
  const i = h.i;
  forEachLiveDef((def) => {
    const s = def.slots[i];
    if (s !== undefined && s.handle === h) def.slots[i] = undefined;
  });
  (h as Mutable<ThemeHandle>).released = true;
  if (h.name !== null && store !== undefined && store._names.get(h.name) === h) store._names.delete(h.name);
  G.freeIndices.push(i);
  if (DEV) {
    const d = G.dev!;
    if (d.createdHandles.has(h)) d.liveCreated--;
  }
  return true;
}

function warm(def: ThemedSheet<unknown>, h: ThemeHandle): void {
  const s = def.slots[h.i];
  if (s === undefined || s.handle !== h) buildSlot(def, h);
}

/** defs 생략 = 살아있는 모든 정의(sweep 겸함). variant entry는 채우지 않는다. 첫 paint 이후 idle에서 호출. */
export function prewarm(h: ThemeHandle, defs?: ReadonlyArray<ThemedSheet<unknown>>): void {
  if (defs === undefined) {
    forEachLiveDef((def) => warm(def, h));
  } else {
    for (let i = 0; i < defs.length; i++) warm(DEV ? dev.unwrap(defs[i]) : defs[i], h);
  }
}

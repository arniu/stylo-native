/** dev 메시지 W1~W26: 트리거 조건과 1회성. 전부 non-throwing(throw는 W10·W11·W12·W21·W23·W24·W25만). */
import React from 'react';
import { View } from 'react-native';
import { render, act } from '@testing-library/react-native';
import { createStyleSheet, defineThemes, createTheme, releaseTheme, useStyles, ThemeProvider } from '../index';
import { __resetForTests, resolveStyles, variants } from '../core/index';
import { G } from '../core/global';
import { light, dark } from './theme';

let err: jest.SpyInstance;
let warn: jest.SpyInstance;
beforeEach(() => {
  __resetForTests();
  err = jest.spyOn(console, 'error').mockImplementation(() => {});
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  err.mockRestore();
  warn.mockRestore();
});
const errs = () => err.mock.calls.map((c) => String(c[0]));
const warns = () => warn.mock.calls.map((c) => String(c[0]));
const stylo = (m: string[]) => m.filter((x) => x.startsWith('[stylo]'));

describe('dev messages W1~W26', () => {
  test('W1 themed def에서 키 직접 읽기 → error 1회(def,key), undefined', () => {
    const s = createStyleSheet((t) => ({ card: { color: t.colors.fg } })) as unknown as Record<string, unknown>;
    expect(s.card).toBeUndefined();
    expect(s.card).toBeUndefined();
    expect(stylo(errs())).toEqual([
      '[stylo] styles.card was read on a themed definition. Call useStyles(styles) inside a component (or resolveStyles(styles, handle) outside React) and read .card on the result.',
    ]);
  });

  test('W2 spread된 def를 useStyles에 → error 1회(객체)', () => {
    defineThemes({ light, dark }, 'light');
    const spread = { ...(createStyleSheet((t) => ({ card: { color: t.colors.fg } })) as object) };
    useStyles(spread);
    useStyles(spread);
    expect(stylo(errs())).toEqual([
      '[stylo] useStyles() received a plain object that looks like a spread ThemedSheet ({...styles}). Pass the original definition; spreading removes the brand.',
    ]);
  });

  test('W3 해제된 handle 선택 → error 1회(handle)', () => {
    defineThemes({ light, dark }, 'light');
    const h = createTheme({ ...light }, 'tmp');
    releaseTheme(h);
    const styles = createStyleSheet((t) => ({ card: { color: t.colors.fg } }));
    resolveStyles(styles, h);
    resolveStyles(styles, h);
    expect(stylo(errs())).toEqual([
      '[stylo] Theme "tmp" was released but is still selected (a nested <ThemeProvider theme>, stale state, or a handle kept after releaseTheme). Styles are rebuilt on every render for this handle.',
    ]);
  });

  test('W4 releaseTheme(initial) → false + error 1회', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    expect(releaseTheme(handles.light)).toBe(false);
    expect(releaseTheme(handles.light)).toBe(false);
    expect(stylo(errs())).toEqual([
      '[stylo] releaseTheme(): the initial theme cannot be released; it is the fallback.',
    ]);
  });

  test('W5 releaseTheme(current) → false + error 1회(handle)', () => {
    const { handles, store } = defineThemes({ light, dark }, 'light');
    store.set('dark');
    expect(releaseTheme(handles.dark)).toBe(false);
    expect(releaseTheme(handles.dark)).toBe(false);
    expect(stylo(errs())).toEqual([
      '[stylo] releaseTheme(): "dark" is the current theme. Call store.set(other) first, then release it.',
    ]);
  });

  test('W6 store.set(released) → 무시 + error 1회(handle)', () => {
    const { store } = defineThemes({ light, dark }, 'light');
    const h = createTheme({ ...light }, 'x');
    releaseTheme(h);
    store.set(h);
    store.set(h);
    expect(store.get().name).toBe('light');
    expect(stylo(errs())).toEqual(['[stylo] store.set() ignored: theme "x" was released.']);
  });

  test('W7 store.set(모르는 이름) → error 1회(이름) + known names', () => {
    const { store } = defineThemes({ light, dark }, 'light');
    (store as { set(n: string): void }).set('drak');
    (store as { set(n: string): void }).set('drak');
    expect(stylo(errs())).toEqual(['[stylo] store.set("drak"): no theme with that name. Known names: light, dark.']);
  });

  test('W8 defineThemes 재호출(module.hot 없음) → warn 1회, 옛 handle release, _current 리셋', () => {
    const first = defineThemes({ light, dark }, 'light');
    first.store.set('dark');
    const second = defineThemes({ light, dark }, 'light');
    expect(second.store).toBe(first.store);
    expect(first.handles.light.released).toBe(true);
    expect(first.handles.dark.released).toBe(true);
    expect(second.store.get()).toBe(second.handles.light);
    expect(second.store.initial).toBe(second.handles.light);
    defineThemes({ light, dark }, 'light');
    expect(stylo(warns())).toEqual([
      '[stylo] defineThemes() was called again; previous themes were replaced and their handles released. An app must define themes exactly once (tests: call __resetForTests() right after jest.resetModules()).',
    ]);
  });

  test('W9 theme key-set 불일치(1단계 재귀) → error 1회(handle), defineThemes와 createTheme 모두', () => {
    const odd = { colors: { bg: '#fff', fg: '#111' }, space: { sm: 4, md: 8 }, radius: 2 } as unknown as typeof light;
    defineThemes({ light, odd }, 'light');
    expect(stylo(errs())).toEqual([
      '[stylo] Theme "odd" differs from the initial theme: missing [colors.accent], extra [radius]. Factories will read undefined.',
    ]);
    createTheme({ colors: light.colors } as unknown as typeof light, 'partial');
    expect(stylo(errs())[1]).toBe(
      '[stylo] Theme "partial" differs from the initial theme: missing [space], extra []. Factories will read undefined.',
    );
  });

  test('W10 factory throw → 감싸서 rethrow(원 메시지·stack 보존)', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const styles = createStyleSheet(() => {
      throw new Error('boom');
    });
    let caught: Error | undefined;
    try {
      resolveStyles(styles, handles.light);
    } catch (e) {
      caught = e as Error;
    }
    expect(caught!.message).toBe('[stylo] The style factory threw while building theme "light": boom');
    expect(caught!.stack).toContain('boom');
    expect((caught as { cause?: Error }).cause!.message).toBe('boom');
  });

  test('W11 non-fresh factory 객체 → throw', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const same = { card: { width: 1 } };
    const styles = createStyleSheet(() => same);
    resolveStyles(styles, handles.light);
    expect(() => resolveStyles(styles, handles.dark)).toThrow(
      '[stylo] createStyleSheet(factory): the factory returned the same object twice. Return a fresh literal on every call: (t) => ({ ... }).',
    );
  });

  test('W12 theme 간 sheet shape 불일치(첫 build 기준) → throw(키/kind/variant shape)', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const keys = createStyleSheet((t) => {
      const shape: Record<string, { width: number }> = t === light ? { a: { width: 1 } } : { b: { width: 1 } };
      return shape;
    });
    resolveStyles(keys, handles.light);
    expect(() => resolveStyles(keys, handles.dark)).toThrow(
      '[stylo] The factory produced a different sheet shape for theme "dark" than for the theme built first (key #0 "a" vs "b"). All themes must produce the same keys, the same variant axes and the same value kinds.',
    );
    const kinds = createStyleSheet((t) => ({ a: t === light ? { width: 1 } : () => ({ width: 1 }) }) as never);
    resolveStyles(kinds, handles.light);
    expect(() => resolveStyles(kinds, handles.dark)).toThrow(/kind of "a" style vs function/);
    const shapes = createStyleSheet((t) => ({
      v: variants({ axes: { tone: t === light ? { a: {}, b: {} } : { a: {}, c: {} } } }),
    }));
    resolveStyles(shapes, handles.light);
    expect(() => resolveStyles(shapes, handles.dark)).toThrow(/variant axis "tone" values a\|b vs a\|c/);
  });

  test('W13 themed def 500개 초과(정책값) → warn 1회', () => {
    for (let i = 0; i < 500; i++) createStyleSheet(() => ({ a: { width: 1 } }));
    expect(stylo(warns())).toEqual([]);
    createStyleSheet(() => ({ a: { width: 1 } })); // 501번째
    createStyleSheet(() => ({ a: { width: 1 } }));
    expect(stylo(warns())).toEqual([
      '[stylo] More than 500 themed definitions were created. createStyleSheet(factory) belongs at module scope, not inside a component or render function.',
    ]);
  });

  test('W14 variant 조합 256 초과(정책값) → warn 1회(def,key); themed와 static 모두', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const seven = { a: {}, b: {}, c: {}, d: {}, e: {}, f: {}, g: {} };
    const styles = createStyleSheet(() => ({ big: variants({ axes: { x: seven, y: seven, z: seven } }) }));
    resolveStyles(styles, handles.light);
    resolveStyles(styles, handles.dark);
    expect(stylo(warns())).toEqual([
      '[stylo] Variant "big" has 343 combinations (> 256). Split the axes or use an escape-hatch function for unbounded inputs.',
    ]);
    createStyleSheet({ big: variants({ axes: { x: seven, y: seven, z: seven } }) });
    expect(stylo(warns()).length).toBe(2);
  });

  test('W15 미선언 variant 값 → error 1회(def,key,axis,value) + default', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const styles = createStyleSheet(() => ({ v: variants({ axes: { tone: { a: { width: 1 }, b: { width: 2 } } } }) }));
    const s = resolveStyles(styles, handles.light);
    const call = s.v as unknown as (a: object) => object;
    expect(call({ tone: 'zzz' })).toEqual({ width: 1 });
    call({ tone: 'zzz' });
    call({ tone: 'yyy' });
    expect(stylo(errs())).toEqual([
      '[stylo] s.v(): "zzz" is not a value of axis "tone" (a | b). The default was used.',
      '[stylo] s.v(): "yyy" is not a value of axis "tone" (a | b). The default was used.',
    ]);
  });

  test('W16 pressed 인자 + pressed 축 없음 → warn 1회(def,key)', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const styles = createStyleSheet(() => ({
      v: variants({ axes: { tone: { a: {}, b: {} } } }),
      p: variants({ axes: { pressed: { true: { opacity: 0.5 } } } }),
    }));
    const s = resolveStyles(styles, handles.light);
    (s.v as unknown as (a: object) => object)({ pressed: true });
    (s.v as unknown as (a: object) => object)({ pressed: false });
    expect(s.p({ pressed: true })).toEqual({ opacity: 0.5 });
    expect(stylo(warns())).toEqual([
      '[stylo] s.v was used as a Pressable style callback but declares no "pressed" axis; the pressed state is ignored. Declare axes: { pressed: { true: {...} } } to opt in.',
    ]);
  });

  test('W17 sheet 키 64 초과 → warn 1회(def)', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const many: Record<string, { width: number }> = {};
    for (let i = 0; i < 65; i++) many['k' + i] = { width: i };
    const styles = createStyleSheet(() => ({ ...many }));
    resolveStyles(styles, handles.light);
    resolveStyles(styles, handles.dark);
    expect(stylo(warns())).toEqual([
      '[stylo] Sheet has 65 keys (> 64). Hermes stores it in dictionary mode and property reads lose inline caching; split the sheet.',
    ]);
  });

  test('W18 두 번째 로더의 버전 불일치 → warn 1회', () => {
    G.version = '0.0.1-other';
    jest.isolateModules(() => {
      require('../core/global');
    });
    jest.isolateModules(() => {
      require('../core/global');
    });
    expect(stylo(warns())).toEqual([
      '[stylo] Two copies of stylo-native are loaded (0.0.1-other, 0.1.0). They share one registry; align the versions.',
    ]);
    G.version = '0.1.0';
  });

  test('W19 구독자 0 + arming(Provider mount 또는 Provider 없이 themed useStyles 1회) → error 1회', async () => {
    const { store } = defineThemes({ light, dark }, 'light');
    store.set('dark'); // arming 전: 조용함
    expect(stylo(errs())).toEqual([]);
    const styles = createStyleSheet((t) => ({ card: { backgroundColor: t.colors.bg } }));
    function C() {
      const s = useStyles(styles);
      return <View style={s.card} />;
    }
    await render(<C />); // Provider 없이 themed 1회 → armed
    store.set('light');
    store.set('dark');
    expect(stylo(errs())).toEqual([
      '[stylo] store.set() was called but no <ThemeProvider store={store}> is mounted; nothing will re-render. Pass store={store} to the root Provider.',
    ]);
  });

  test('W19 arming: Provider mount 후 unmount', async () => {
    const { store } = defineThemes({ light, dark }, 'light');
    const r = await render(
      <ThemeProvider store={store}>
        <View />
      </ThemeProvider>,
    );
    await act(async () => r.unmount());
    store.set('dark');
    expect(stylo(errs()).length).toBe(1);
  });

  test('W20 미해제 createTheme handle 64 초과(정책값) → warn 1회', () => {
    defineThemes({ light, dark }, 'light');
    const hs = [];
    for (let i = 0; i < 64; i++) hs.push(createTheme({ ...light }));
    expect(stylo(warns())).toEqual([]);
    createTheme({ ...light });
    createTheme({ ...light });
    expect(stylo(warns())).toEqual([
      '[stylo] 65 themes created with createTheme() are still alive. Create themes in event handlers or effects, store the handle in state, and release the previous one.',
    ]);
    releaseTheme(hs[0]);
    expect(G.dev!.liveCreated).toBe(65);
  });

  test('W21 defineThemes 전 createTheme → throw', () => {
    expect(() => createTheme({ ...light })).toThrow('[stylo] createTheme() requires defineThemes() to have run first.');
  });

  test('W22 root Provider에 store/theme 없음 → warn 1회(인스턴스); 중첩은 조용함', async () => {
    const { store } = defineThemes({ light, dark }, 'light');
    function Root() {
      const [, force] = React.useState(0);
      React.useEffect(() => force(1), []);
      return (
        <ThemeProvider>
          <View />
        </ThemeProvider>
      );
    }
    await render(<Root />);
    expect(stylo(warns())).toEqual([
      '[stylo] <ThemeProvider> has neither "store" nor "theme" and no ancestor Provider; it renders the initial theme and will not follow store.set(). Pass store={store} at the root.',
    ]);
    await render(
      <ThemeProvider store={store}>
        <ThemeProvider>
          <View />
        </ThemeProvider>
      </ThemeProvider>,
    );
    expect(stylo(warns()).length).toBe(1);
  });

  test('W23 ThemeHandle이 아닌 객체(theme prop / store.set) → throw', async () => {
    const { store } = defineThemes({ light, dark }, 'light');
    const msg =
      '[stylo] Expected a ThemeHandle from defineThemes() or createTheme(), received a plain object. Theme objects are not handles.';
    expect(() => store.set(light as never)).toThrow(msg);
    await expect(
      render(
        <ThemeProvider theme={light as never}>
          <View />
        </ThemeProvider>,
      ),
    ).rejects.toThrow(msg);
  });

  test('W24 createTheme 이름 중복 → throw(index 미할당)', () => {
    defineThemes({ light, dark }, 'light');
    const before = G.nextIndex;
    expect(() => createTheme({ ...light }, 'light')).toThrow(
      '[stylo] createTheme(): a theme named "light" already exists. Release it first or use another name.',
    );
    expect(G.nextIndex).toBe(before);
  });

  test('W25 defineThemes 전 themed useStyles / resolveStyles → throw', async () => {
    const msg =
      '[stylo] A themed sheet was resolved before defineThemes() ran. Call defineThemes({ ... }, initialName) once at module scope, before the first render or resolveStyles().';
    const styles = createStyleSheet((t) => ({ card: { backgroundColor: t.colors.bg } }));
    expect(() => resolveStyles(styles, new G.ThemeHandle(0, 'detached', light))).toThrow(msg);
    function C() {
      const s = useStyles(styles);
      return <View style={s.card} />;
    }
    await expect(render(<C />)).rejects.toThrow(msg);
    defineThemes({ light, dark }, 'light');
    await render(<C />); // defineThemes 이후에는 정상
  });

  test('W26 store와 theme 동시 지정 → error 1회(인스턴스), throw 없음, theme 우선; 같은 인스턴스 재렌더는 조용함', async () => {
    const { store, handles } = defineThemes({ light, dark }, 'light');
    const styles = createStyleSheet((t) => ({ card: { backgroundColor: t.colors.bg } }));
    let rendered: object | undefined;
    function C() {
      const s = useStyles(styles);
      rendered = s.card;
      return <View style={s.card} />;
    }
    function Root() {
      const [, force] = React.useState(0);
      React.useEffect(() => force(1), []); // 같은 Provider 인스턴스 재렌더
      return (
        // @ts-expect-error store와 theme 동시 지정은 판별 유니언이 막는다 — JS·as any 경로의 런타임 경고를 검증
        <ThemeProvider store={store} theme={handles.dark}>
          <C />
        </ThemeProvider>
      );
    }
    await render(<Root />);
    expect(stylo(errs())).toEqual([
      '[stylo] <ThemeProvider> received both "store" and "theme"; "theme" is used and the store is ignored. Pass only one of them.',
    ]);
    expect(rendered).toBe(resolveStyles(styles, handles.dark).card);
  });
});

import React from 'react';
import { View } from 'react-native';
import { render, act } from '@testing-library/react-native';
import { createStyleSheet, defineThemes, createTheme, releaseTheme, useStyles, ThemeProvider } from '../index';
import { __resetForTests, resolveStyles, prewarm } from '../core/index';
import { G } from '../core/global';
import { unwrap } from '../core/dev';
import { light, dark } from './theme';

beforeEach(() => __resetForTests());
const silence = () => jest.spyOn(console, 'error').mockImplementation(() => {});

describe('createTheme / releaseTheme', () => {
  test('index LIFO 재사용: release된 index를 다음 createTheme가 받고 slots.length는 동시 live 수로 유계', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    expect(handles.light.i).toBe(0);
    expect(handles.dark.i).toBe(1);
    const a = createTheme({ ...light, colors: { ...light.colors, accent: 'red' } });
    const b = createTheme({ ...light, colors: { ...light.colors, accent: 'blue' } });
    expect([a.i, b.i]).toEqual([2, 3]);
    const styles = createStyleSheet((t) => ({ x: { backgroundColor: t.colors.accent } }));
    resolveStyles(styles, a);
    resolveStyles(styles, b);
    expect(unwrap(styles).slots.length).toBe(4);
    expect(releaseTheme(a)).toBe(true);
    expect(a.released).toBe(true);
    expect(unwrap(styles).slots[2]).toBeUndefined(); // slot 비움
    expect(G.freeIndices).toEqual([2]);
    const c = createTheme({ ...light, colors: { ...light.colors, accent: 'green' } });
    expect(c.i).toBe(2); // LIFO 재사용
    expect(G.freeIndices).toEqual([]);
    expect(resolveStyles(styles, c).x).toEqual({ backgroundColor: 'green' });
    expect(unwrap(styles).slots.length).toBe(4);
    expect(releaseTheme(a)).toBe(false); // 이미 해제
  });

  test('해제된 handle 렌더 = detached build(캐시 미기록, 매 호출 재빌드) + W3 dev error 1회', () => {
    const spy = silence();
    defineThemes({ light, dark }, 'light');
    const a = createTheme({ ...light });
    const styles = createStyleSheet((t) => ({ x: { backgroundColor: t.colors.bg } }));
    const before = resolveStyles(styles, a);
    releaseTheme(a);
    const b = createTheme({ ...dark }); // 같은 index 재배정
    expect(b.i).toBe(a.i);
    const sB = resolveStyles(styles, b);
    expect(sB.x).toEqual({ backgroundColor: '#000' });
    const s1 = resolveStyles(styles, a);
    const s2 = resolveStyles(styles, a);
    expect(s1).not.toBe(before);
    expect(s1).not.toBe(s2); // detached: 매번 재빌드
    expect(s1.x).toEqual({ backgroundColor: '#fff' }); // 옛 theme 그대로(옳은 값)
    expect(resolveStyles(styles, b)).toBe(sB); // 캐시 오염 없음
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toMatch(/was released but is still selected/);
    spy.mockRestore();
  });

  test('releaseTheme(initial) / releaseTheme(current) → false + dev error, 자동 전환 없음', () => {
    const spy = silence();
    const { handles, store } = defineThemes({ light, dark }, 'light');
    expect(releaseTheme(handles.light)).toBe(false);
    expect(spy.mock.calls[0][0]).toMatch(/initial theme cannot be released/);
    store.set('dark');
    expect(releaseTheme(handles.dark)).toBe(false);
    expect(spy.mock.calls[1][0]).toMatch(/"dark" is the current theme/);
    expect(store.get()).toBe(handles.dark);
    expect(handles.dark.released).toBe(false);
    store.set('light');
    expect(releaseTheme(handles.dark)).toBe(true);
    expect(store.get()).toBe(handles.light);
    spy.mockRestore();
  });

  test('store.set(released handle)는 무시(W6), 이름은 _names에서 제거되어 재사용 가능', () => {
    const spy = silence();
    const { store } = defineThemes({ light, dark }, 'light');
    const a = createTheme({ ...light }, 'custom');
    expect(releaseTheme(a)).toBe(true);
    store.set(a);
    expect(store.get().name).toBe('light');
    expect(spy).toHaveBeenCalledTimes(1);
    const a2 = createTheme({ ...light }, 'custom'); // 중복 이름 아님(해제됨)
    expect(a2.i).toBe(a.i);
    spy.mockRestore();
  });

  test('definitions는 WeakRef 원소이며 releaseTheme/prewarm에서 dead ref를 sweep한다', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const keep = createStyleSheet(() => ({ x: { width: 1 } }));
    // 이미 수집된 ref를 흉내 낸다(GC 시점과 무관하게 sweep이 정확해야 함)
    G.definitions.push({ deref: () => undefined } as unknown as WeakRef<never>);
    G.definitions.push({ deref: () => undefined } as unknown as WeakRef<never>);
    expect(G.definitions.length).toBe(3);
    prewarm(handles.dark);
    expect(G.definitions.length).toBe(1);
    expect(G.definitions[0].deref()).toBe(unwrap(keep));
    G.definitions.push({ deref: () => undefined } as unknown as WeakRef<never>);
    const t = createTheme({ ...light });
    releaseTheme(t);
    expect(G.definitions.length).toBe(1);
  });

  test('64번째 push마다 sweep(정책값)', () => {
    defineThemes({ light, dark }, 'light');
    G.definitions.push({ deref: () => undefined } as unknown as WeakRef<never>);
    const defs = [];
    for (let i = 0; i < 63; i++) defs.push(createStyleSheet(() => ({ x: { width: i } })));
    expect(G.definitions.length).toBe(64);
    defs.push(createStyleSheet(() => ({ x: { width: 99 } })));
    expect(G.definitions.length).toBe(64); // dead 1개 제거
    expect(G.pushesSinceSweep).toBe(0);
  });

  const hasGc = typeof (globalThis as { gc?: () => void }).gc === 'function';
  (hasGc ? test : test.skip)('실제 GC 후 sweep이 놓은 def를 제거한다(--expose-gc 필요)', async () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    (() => {
      createStyleSheet(() => ({ x: { width: 1 } }));
    })();
    await new Promise<void>((r) => setTimeout(() => r(), 0));
    (globalThis as { gc?: () => void }).gc!();
    await new Promise<void>((r) => setTimeout(() => r(), 0));
    prewarm(handles.dark);
    expect(G.definitions.length).toBe(0);
  });

  test('Provider + 동적 theme 전환 후 해제(Phase 4 §5.7 관용구)', async () => {
    const spy = silence();
    const { handles, store } = defineThemes({ light, dark }, 'light');
    const styles = createStyleSheet((t) => ({ x: { backgroundColor: t.colors.accent } }));
    const seen: Array<{ x: object }> = [];
    function C() {
      const s = useStyles(styles);
      seen.push(s);
      return <View style={s.x} />;
    }
    await render(
      <ThemeProvider store={store}>
        <C />
      </ThemeProvider>,
    );
    const custom = createTheme({ ...handles.light.theme, colors: { ...handles.light.theme.colors, accent: 'hotpink' } });
    await act(async () => store.set(custom));
    expect(seen[seen.length - 1].x).toEqual({ backgroundColor: 'hotpink' });
    expect(releaseTheme(custom)).toBe(false); // current
    await act(async () => store.set(handles.light));
    expect(releaseTheme(custom)).toBe(true);
    expect(seen[seen.length - 1]).toBe(seen[0]); // 되돌리면 같은 sheet
    spy.mockRestore();
  });
});

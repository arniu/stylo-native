import React, { StrictMode } from 'react';
import { StyleSheet, View } from 'react-native';
import { render, act } from '@testing-library/react-native';
import { createStyleSheet, defineThemes, useStyles, ThemeProvider } from '../index';
import { __resetForTests, resolveStyles } from '../core/index';
import { light, dark } from './theme';

beforeEach(() => __resetForTests());

const makeSheet = () =>
  createStyleSheet((t) => ({
    card: { backgroundColor: t.colors.bg, padding: t.space.md },
    row: { flexDirection: 'row' },
    shadow: { shadowOffset: { width: 0, height: 1 } },
    transform: { transform: [{ scale: 1 }] },
  }));

describe('themed sheet', () => {
  test('lazy build, 멱등(StrictMode 이중 호출), key 순서 유지, dev 컨테이너 freeze', async () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const styles = makeSheet();
    const factorySpy = jest.spyOn(styles, 'factory');
    const seen: object[] = [];
    function Card() {
      const s = useStyles(styles);
      seen.push(s);
      return <View style={s.card} />;
    }
    await render(
      <StrictMode>
        <Card />
        <Card />
      </StrictMode>,
    );
    expect(seen.length).toBeGreaterThanOrEqual(2);
    for (const s of seen) expect(s).toBe(seen[0]);
    expect(factorySpy).toHaveBeenCalledTimes(1); // 첫 선택 1회만 build
    expect(Object.keys(seen[0])).toEqual(['card', 'row', 'shadow', 'transform']);
    expect(Object.isFrozen(seen[0])).toBe(true);
    expect(resolveStyles(styles, handles.light)).toBe(seen[0]);
  });

  test('theme 전환 시 sheet identity swap(theme마다 StyleSheet.create 1회, 같은 key 순서) + 되돌리면 같은 객체', async () => {
    const { handles, store } = defineThemes({ light, dark }, 'light');
    const styles = makeSheet();
    const seen: Array<Record<string, unknown>> = [];
    function Card() {
      const s = useStyles(styles) as unknown as Record<string, unknown>;
      seen.push(s);
      return <View style={s.card as never} />;
    }
    const spy = jest.spyOn(StyleSheet, 'create');
    await render(
      <ThemeProvider store={store}>
        <Card />
      </ThemeProvider>,
    );
    const sLight = seen[seen.length - 1];
    expect(spy).toHaveBeenCalledTimes(1);
    expect(Object.keys(spy.mock.calls[0][0])).toEqual(['card', 'row', 'shadow', 'transform']); // plain 키 전부 1회
    await act(async () => store.set('dark'));
    const sDark = seen[seen.length - 1];
    expect(spy).toHaveBeenCalledTimes(2);
    expect(Object.keys(spy.mock.calls[1][0])).toEqual(['card', 'row', 'shadow', 'transform']);
    spy.mockRestore();
    expect(sDark).not.toBe(sLight);
    expect(sDark.card).not.toBe(sLight.card);
    expect(Object.keys(sDark)).toEqual(Object.keys(sLight)); // theme 간 key 순서 동일
    await act(async () => store.set(handles.light));
    expect(seen[seen.length - 1]).toBe(sLight);
    await act(async () => store.set('dark'));
    expect(seen[seen.length - 1]).toBe(sDark);
  });

  test('다른 theme를 먼저 선택하면 그 theme만 build(initial 선행 build 없음)', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const styles = makeSheet();
    const factorySpy = jest.spyOn(styles, 'factory');
    resolveStyles(styles, handles.dark);
    expect(factorySpy).toHaveBeenCalledTimes(1);
    expect(factorySpy.mock.calls[0][0]).toBe(dark);
    resolveStyles(styles, handles.light);
    expect(factorySpy).toHaveBeenCalledTimes(2);
    expect(factorySpy.mock.calls[1][0]).toBe(light);
  });

  test('escape hatch 함수는 그대로 통과(uncached), dev에서 결과 freeze', () => {
    const styles = createStyleSheet((t) => ({
      swatch: (color?: string) => ({ backgroundColor: color ?? t.colors.accent, width: 24 }),
    }));
    const { handles } = defineThemes({ light, dark }, 'light');
    const s = resolveStyles(styles, handles.light);
    const a = s.swatch('red');
    const b = s.swatch('red');
    expect(a).not.toBe(b);
    expect(a).toEqual({ backgroundColor: 'red', width: 24 });
    expect(Object.isFrozen(a)).toBe(true);
  });
});

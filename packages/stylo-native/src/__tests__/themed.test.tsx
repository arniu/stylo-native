import React, { StrictMode } from 'react';
import { View } from 'react-native';
import { render, act } from '@testing-library/react-native';
import { createStyleSheet, defineThemes, useStyles, ThemeProvider } from '../index';
import { __resetForTests, __setDedupe, resolveStyles } from '../core/index';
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

  test('theme 전환 시 sheet identity swap + static 키 dedupe(깊이 ≤ 2) + 되돌리면 같은 객체', async () => {
    const { handles, store } = defineThemes({ light, dark }, 'light');
    const styles = makeSheet();
    const seen: Array<Record<string, unknown>> = [];
    function Card() {
      const s = useStyles(styles) as unknown as Record<string, unknown>;
      seen.push(s);
      return <View style={s.card as never} />;
    }
    await render(
      <ThemeProvider store={store}>
        <Card />
      </ThemeProvider>,
    );
    const sLight = seen[seen.length - 1];
    await act(async () => store.set('dark'));
    const sDark = seen[seen.length - 1];
    expect(sDark).not.toBe(sLight);
    expect(sDark.card).not.toBe(sLight.card);
    expect(sDark.row).toBe(sLight.row); // theme 무관 키 공유
    expect(sDark.shadow).toBe(sLight.shadow); // 중첩 plain object 한 단계 더 비교 → 공유
    expect(sDark.transform).not.toBe(sLight.transform); // 배열 원소가 theme마다 새 객체 → 공유 안 함
    await act(async () => store.set(handles.light));
    expect(seen[seen.length - 1]).toBe(sLight);
    await act(async () => store.set('dark'));
    expect(seen[seen.length - 1]).toBe(sDark);
  });

  test('__setDedupe(false)(벤치용 dedupe 스위치): static 키·중첩 객체를 theme 간 공유하지 않음, 되돌리면 공유', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    __setDedupe(false);
    try {
      const styles = makeSheet();
      const sLight = resolveStyles(styles, handles.light);
      const sDark = resolveStyles(styles, handles.dark);
      expect(sDark.row).not.toBe(sLight.row);
      expect(sDark.shadow).not.toBe(sLight.shadow);
    } finally {
      __setDedupe(true);
    }
    const styles2 = makeSheet();
    expect(resolveStyles(styles2, handles.dark).row).toBe(resolveStyles(styles2, handles.light).row);
  });

  test('다른 theme를 먼저 선택해도 canonical = initial(먼저 build)', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const styles = makeSheet();
    const factorySpy = jest.spyOn(styles, 'factory');
    const sDark = resolveStyles(styles, handles.dark);
    expect(factorySpy).toHaveBeenCalledTimes(2);
    expect(factorySpy.mock.calls[0][0]).toBe(light);
    expect(factorySpy.mock.calls[1][0]).toBe(dark);
    const sLight = resolveStyles(styles, handles.light);
    expect(factorySpy).toHaveBeenCalledTimes(2);
    expect(sDark.row).toBe(sLight.row);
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

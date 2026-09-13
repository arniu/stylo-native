import React from 'react';
import { View } from 'react-native';
import { render, act } from '@testing-library/react-native';
import { createStyleSheet, defineThemes, variants, useStyles, ThemeProvider } from 'stylo-native';
import { resolveStyles, __resetForTests, prewarm } from 'stylo-native/core';
import { light, dark } from './theme';

beforeEach(() => __resetForTests());

test('tarball: static identity, themed switch, variants (jest-expo preset)', async () => {
  const st = createStyleSheet({ row: { flexDirection: 'row' } });
  expect(st).toBe(st);
  const { handles, store } = defineThemes({ light, dark }, 'light');
  const styles = createStyleSheet((t) => ({
    card: { backgroundColor: t.colors.bg },
    row: { flexDirection: 'row' },
    button: variants({ axes: { tone: { a: { opacity: 1 }, b: { opacity: 0.5 } }, disabled: { true: { opacity: 0.1 } } } }),
  }));
  const seen: Array<Record<string, unknown>> = [];
  function C() {
    const s = useStyles(styles);
    seen.push(s as unknown as Record<string, unknown>);
    return <View style={[s.card, s.row, s.button({ tone: 'b' })]} />;
  }
  await render(
    <ThemeProvider store={store}>
      <C />
    </ThemeProvider>,
  );
  const first = seen[seen.length - 1];
  await act(async () => store.set('dark'));
  const second = seen[seen.length - 1];
  expect(second).not.toBe(first);
  expect(second.row).toBe(first.row);
  expect(resolveStyles(styles, handles.dark)).toBe(second);
  const sD = resolveStyles(styles, handles.dark);
  expect(sD.button({ tone: 'b' })).toBe(sD.button({ tone: 'b', disabled: false }));
  expect(sD.button({ disabled: true })).toEqual({ opacity: 0.1 });
  prewarm(handles.light);
});

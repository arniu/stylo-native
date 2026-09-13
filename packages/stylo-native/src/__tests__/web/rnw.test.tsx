/**
 * react-native-web 경로(V1·V8·V12): 모든 resolved sheet와 variant entry가 RNW StyleSheet.create를 거쳐
 * atomic CSS로 등록되고, SSR(renderToString)에서 getStyleElement()에 themed/variant 클래스가 존재한다.
 * SSR 제약: 서버에서는 <ThemeProvider theme={handle}>(request-scoped)만 쓰고 store.set을 호출하지 않는다.
 */
import React from 'react';
import { renderToString } from 'react-dom/server';
import { AppRegistry, StyleSheet, View, Text, Pressable } from 'react-native';
import { createStyleSheet, defineThemes, variants, useStyles, ThemeProvider } from '../../index';
import { __resetForTests, resolveStyles } from '../../core/index';
import { light, dark } from '../theme';

beforeEach(() => __resetForTests());

const cssText = (): string => {
  const sheet = (StyleSheet as unknown as { getSheet(): { textContent: string } }).getSheet();
  return sheet.textContent;
};

describe('react-native-web', () => {
  test('static sheet: 같은 객체, StyleSheet.create 통과(atomic 등록), dev freeze', () => {
    const input = { row: { flexDirection: 'row' as const, paddingLeft: 17 } };
    const s = createStyleSheet(input);
    expect(s).toBe(input);
    expect(Object.isFrozen(s.row)).toBe(true);
    expect(cssText()).toMatch(/padding-left:17px/);
  });

  test('themed sheet + variant entry가 theme별 atomic CSS로 등록되고 SSR HTML에 클래스가 붙는다(V8)', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const styles = createStyleSheet((t) => ({
      card: { backgroundColor: t.colors.bg, paddingTop: 13 },
      title: { color: t.colors.fg },
      button: variants({
        base: { borderRadius: 7 },
        axes: { tone: { primary: { backgroundColor: t.colors.accent }, ghost: {} }, disabled: { true: { opacity: 0.41 } } },
      }),
    }));
    function Card({ disabled }: { disabled?: boolean }) {
      const s = useStyles(styles);
      return (
        <View style={s.card}>
          <Text style={s.title}>hi</Text>
          <Pressable style={s.button({ tone: 'ghost', disabled })} />
        </View>
      );
    }
    const App = ({ theme, disabled }: { theme: 'light' | 'dark'; disabled?: boolean }) => (
      <ThemeProvider theme={handles[theme]}>
        <Card disabled={disabled} />
      </ThemeProvider>
    );
    AppRegistry.registerComponent('App', () => App);
    const htmlLight = renderToString(<App theme="light" />);
    const htmlDark = renderToString(<App theme="dark" disabled />);
    expect(htmlLight).toMatch(/class="[^"]+"/);
    expect(htmlLight).not.toMatch(/style="[^"]*background-color/); // inline style이 아니라 클래스
    const { getStyleElement } = (
      AppRegistry as unknown as { getApplication(n: string, p: object): { getStyleElement(): React.ReactElement } }
    ).getApplication('App', { initialProps: {} });
    const css = renderToString(getStyleElement());
    expect(css).toMatch(/padding-top:13px/);
    expect(css).toMatch(/background-color:rgba\(255,255,255,1(\.00)?\)/); // light bg
    expect(css).toMatch(/background-color:rgba\(0,0,0,1(\.00)?\)/); // dark bg
    expect(css).toMatch(/border-(top-left-)?radius:7px/); // variant entry(RNW는 shorthand를 longhand로 전개)
    expect(css).toMatch(/opacity:0\.41/); // dark + disabled entry
    expect(htmlDark).toMatch(/class="[^"]+"/);
    // identity 규율: 같은 (def, theme, index) → 같은 객체, 등록된 객체 재전달 무해(V1)
    const sD = resolveStyles(styles, handles.dark);
    expect(sD.button({ tone: 'ghost', disabled: true })).toBe(sD.button({ disabled: true, tone: 'ghost' }));
    expect(Object.isFrozen(sD)).toBe(true); // V12: frozen 컨테이너가 createDOMProps를 통과했다
    expect(Object.isFrozen(sD.card)).toBe(true);
  });

  test('StyleSheet.create에는 plain 객체만(배열·함수·marker 없음)', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const spy = jest.spyOn(StyleSheet, 'create');
    const styles = createStyleSheet((t) => ({
      a: { color: t.colors.fg },
      v: variants({ axes: { on: { true: { opacity: 0.2 } } } }),
      f: () => ({ width: 1 }),
    }));
    const s = resolveStyles(styles, handles.dark);
    s.v({ on: true });
    for (const call of spy.mock.calls) {
      const arg = call[0] as Record<string, unknown>;
      for (const k of Object.keys(arg)) {
        const v = arg[k];
        expect(typeof v).toBe('object');
        expect(Array.isArray(v)).toBe(false);
        expect((v as { __v?: unknown }).__v).toBeUndefined();
      }
    }
    spy.mockRestore();
  });
});

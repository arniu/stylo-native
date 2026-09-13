// tsc 전용 타입 테스트(jest는 실행하지 않음). 기대 에러는 @ts-expect-error로 고정한다(V9·V10·V13·V16·V17).
import * as React from 'react';
import { Pressable, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import {
  createStyleSheet,
  defineThemes,
  variants,
  useStyles,
  ThemeProvider,
  createTheme,
  type StylesOf,
  type ThemedSheet,
} from '../index';
import { light, dark } from '../__tests__/theme';

const { handles, store } = defineThemes({ light, dark }, 'light');

// ---- static: S & SheetInput → fresh 리터럴 오타 검출(V9) ----
const st = createStyleSheet({ row: { flexDirection: 'row' }, gap: { width: 8 } });
const literal: 'row' = st.row.flexDirection; // 리터럴 유지
void literal;
// @ts-expect-error paddin은 ViewStyle/TextStyle/ImageStyle 키가 아니다
createStyleSheet({ a: { paddin: 1 } });

// ---- factory: S & ValidSheet<S> → 오타 검출(V9) ----
// @ts-expect-error paddin은 never로 매핑된다
createStyleSheet((t) => ({ a: { paddin: t.space.md } }));
const themed = createStyleSheet((t) => ({
  card: { backgroundColor: t.colors.bg, padding: t.space.md },
  row: { flexDirection: 'row' },
  button: variants({
    base: { borderRadius: 8 },
    axes: {
      tone: { primary: { backgroundColor: t.colors.accent }, ghost: {} },
      disabled: { true: { opacity: 0.4 } },
    },
    defaults: { tone: 'primary' },
  }),
  press: variants({ axes: { pressed: { true: { opacity: 0.6 } } } }),
  swatch: (color?: string) => ({ backgroundColor: color ?? t.colors.accent }),
}));

// ---- ThemedSheet 키 직접 읽기 = 컴파일 에러 ----
// @ts-expect-error card는 ThemedSheet에 없다
themed.card;
// @ts-expect-error slots는 @internal(공개 타입에는 있지만 사용자 코드에서 읽을 이유가 없음) — 여기서는 brand 확인용
const _brand: ThemedSheet<{ nope: 1 }> = themed;
void _brand;

function Comp({ tone, disabled, cond }: { tone?: 'primary' | 'ghost'; disabled?: boolean; cond: boolean }) {
  const s = useStyles(themed);
  const a: 'row' = s.row.flexDirection; // 리터럴 유지
  void a;
  // variant 인자 추론(V9/V10/V13)
  s.button();
  s.button({ tone, disabled });
  s.button({ tone: 'ghost' });
  // @ts-expect-error 'nope'는 tone 값이 아니다
  s.button({ tone: 'nope' });
  // @ts-expect-error disabled는 boolean
  s.button({ disabled: 'x' });
  // @ts-expect-error 모르는 축
  s.button({ size: 'sm' });
  // @ts-expect-error defaults의 미선언 값
  variants({ axes: { tone: { a: {} } }, defaults: { tone: 'b' } });
  const v: StyleProp<ViewStyle> = s.button({ tone }); // V10: Style union → StyleProp<ViewStyle>
  void v;
  const sw = s.swatch('red');
  void sw;
  // Pressable(V17): pressed 축 선언 = opt-in, 없으면 TS2322
  const ok = <Pressable style={s.press} />;
  // @ts-expect-error pressed 축이 없는 variant는 Pressable 콜백 타입에 맞지 않는다
  const bad = <Pressable style={s.button} />;
  void ok;
  void bad;
  // spread → static overload로 강등 → 키 없음(V13)
  const s2 = useStyles({ ...themed });
  // @ts-expect-error spread된 def에는 card가 없다
  s2.card;
  return <View style={[s.card, cond && s.row]} />;
}
void Comp;

// ---- StylesOf ----
type Props = { s: StylesOf<typeof themed>; st: StylesOf<typeof st> };
function Child({ s, st: st2 }: Props) {
  return <View style={[s.card, st2.row, s.button({ tone: 'ghost' })]} />;
}
void Child;

// ---- store.set 이름 유니언, createTheme 전체 shape ----
store.set('dark');
store.set(handles.light);
// @ts-expect-error 오타
store.set('drak');
createTheme({ ...handles.light.theme, colors: { ...handles.light.theme.colors, accent: '#f0f' } });
// @ts-expect-error partial 불가
createTheme({ colors: light.colors });

// ---- ThemeProviderProps 판별 유니언(V16) ----
const p1 = <ThemeProvider store={store}>x</ThemeProvider>;
const p2 = <ThemeProvider theme={handles.dark}>x</ThemeProvider>;
const p3 = <ThemeProvider>x</ThemeProvider>;
// @ts-expect-error store와 theme 동시 지정 불가
const p4 = <ThemeProvider store={store} theme={handles.dark}>x</ThemeProvider>;
void [p1, p2, p3, p4, React];

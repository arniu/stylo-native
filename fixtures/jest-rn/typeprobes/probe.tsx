// 빌드 산출 .d.ts 기준 프로브: V13(brand·spread·상호 할당), V15(augmentation, main/core 양쪽), V16(Provider props 유니언)
import * as React from 'react';
import { View } from 'react-native';
import { createStyleSheet, defineThemes, variants, useStyles, ThemeProvider, type ThemedSheet, type StylesOf } from 'stylo-native';
import { resolveStyles } from 'stylo-native/core';
import type { StyloTheme as CoreStyloTheme } from 'stylo-native/core';
import { light, dark } from '../__tests__/theme';

const { handles, store } = defineThemes({ light, dark }, 'light');
// V15: core specifier에서도 augmentation이 보인다
const viaCore: CoreStyloTheme = light;
const accent: string = viaCore.colors.accent;
void accent;

const a = createStyleSheet((t) => ({ card: { backgroundColor: t.colors.bg }, v: variants({ axes: { on: { true: { opacity: 0.5 } } } }) }));
const b = createStyleSheet((t) => ({ title: { color: t.colors.fg } }));
// @ts-expect-error factory 오타(ValidSheet)
createStyleSheet((t) => ({ x: { paddin: t.space.md } }));
// @ts-expect-error static 오타(S & SheetInput)
createStyleSheet({ x: { paddin: 1 } });

// V13(i): R 추론
const sa = resolveStyles(a, handles.light);
const lit: 'row' | undefined = (createStyleSheet({ r: { flexDirection: 'row' } }).r.flexDirection);
void lit;
sa.v({ on: true });
// @ts-expect-error card는 ThemedSheet에 없다
a.card;
type SA = StylesOf<typeof a>;
const sa2: SA = sa;
void sa2;
// V13(ii): spread 강등
function C() {
  const s2 = useStyles({ ...a });
  // @ts-expect-error spread → static overload
  s2.card;
  const s = useStyles(a);
  return <View style={s.card} />;
}
void C;
// V13(iii): ThemedSheet<A> ↔ ThemedSheet<B> 상호 할당 — 산출 .d.ts에서 R이 소거되면 아래 줄이 에러가 아니게 된다(결과는 보고서에 기록)
type A = StylesOf<typeof a>;
type B = StylesOf<typeof b>;
// @ts-expect-error V13(iii): 공개 phantom __r?: R로 상호 할당 차단(2026-09-14 결정)
const cross: ThemedSheet<A> = b as ThemedSheet<B>;
void cross;
// V16
const p1 = <ThemeProvider store={store}>x</ThemeProvider>;
const p2 = <ThemeProvider theme={handles.dark}>x</ThemeProvider>;
const p3 = <ThemeProvider>x</ThemeProvider>;
// @ts-expect-error store+theme 동시 지정
const p4 = <ThemeProvider store={store} theme={handles.dark}>x</ThemeProvider>;
void [p1, p2, p3, p4, React];

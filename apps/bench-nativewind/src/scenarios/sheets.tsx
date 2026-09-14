// 시나리오 공용: baseline a의 sheet(apps/benchmark의 makeStyles·sheetA와 동일), 정확성 검사용 Sentinel, NativeWind 해석 결과를 기록하는 ProbeView.
import { createContext, useLayoutEffect, type ReactNode } from 'react';
import { StyleSheet, View, processColor, type StyleProp, type ViewStyle } from 'react-native';
import { cssInterop } from 'nativewind';
import { dark, light, type AppTheme } from '../theme';

export function makeStyles(t: AppTheme) {
  return {
    row: { flexDirection: 'row' as const, alignItems: 'center' as const, height: 20 },
    pad: { paddingHorizontal: 8, paddingVertical: 2 },
    bold: { fontWeight: '700' as const },
    card: { backgroundColor: t.colors.card, borderRadius: t.radius.sm },
    text: { color: t.colors.fg, fontSize: 12 },
    title: { color: t.colors.accent, fontSize: 12, marginLeft: t.space.sm },
  };
}
export type Styles = ReturnType<typeof makeStyles>;

/** (a) plain StyleSheet.create, module scope. S5의 a는 light/dark 두 sheet를 미리 만들어 Context 값으로 고른다 */
export const sheetA = StyleSheet.create(makeStyles(light));
export const sheetADark = StyleSheet.create(makeStyles(dark));
export const ThemeObjCtx = createContext<AppTheme>(light);

/** 정확성 검사용: 렌더된 값을 layout effect에서 기록(렌더 본문 mutation 없음 → React Compiler 규칙 준수) */
export const sentinelLog: Array<{ step: number; value: unknown }> = [];
export function Sentinel({ value, step }: { value: unknown; step: number }) {
  useLayoutEffect(() => {
    sentinelLog.push({ step, value });
  }, [value, step]);
  return null;
}
export function resetSentinel(): void {
  sentinelLog.length = 0;
}

/** NativeWind가 className을 해석해 넘긴 style을 layout effect에서 기록하는 item 0 전용 View(cssInterop 등록 컴포넌트) */
function ProbeViewImpl({ style, step = 0, children }: { style?: StyleProp<ViewStyle>; step?: number; children?: ReactNode }) {
  const color = bg(style);
  useLayoutEffect(() => {
    sentinelLog.push({ step, value: color });
  }, [color, step]);
  return (
    <View style={style} cssInterop={false}>
      {children}
    </View>
  );
}
export const ProbeView = cssInterop(ProbeViewImpl, { className: 'style' });

/** 렌더된 style(객체·배열)의 backgroundColor. 이미 색 문자열이면 그대로 */
export function bg(v: unknown): unknown {
  if (typeof v === 'string') return v;
  const f = StyleSheet.flatten(v as never) as { backgroundColor?: unknown } | undefined;
  return f ? f.backgroundColor : undefined;
}
/** 색 문자열 표기(hex vs rgb)가 달라도 같은 색이면 true */
export function sameColor(a: unknown, b: string): boolean {
  return typeof a === 'string' && processColor(a) === processColor(b);
}

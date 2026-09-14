// baseline a 공용(src/ 밖: Unistyles babel plugin의 root 밖이라 react-native의 View/Text가 그대로 쓰인다): sheet(apps/benchmark의 makeStyles·sheetA와 동일), 정확성 검사용 Sentinel, 색 비교.
import { createContext, useLayoutEffect } from 'react';
import { StyleSheet, processColor } from 'react-native';
import { dark, light, type AppTheme } from '../src/theme';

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

/** 렌더된 style(객체·배열)의 backgroundColor. 이미 색 문자열이면 그대로 */
export function bg(v: unknown): unknown {
  if (typeof v === 'string') return v;
  const f = StyleSheet.flatten(v as never) as { backgroundColor?: unknown } | undefined;
  return f ? f.backgroundColor : undefined;
}
/** 색 표기(hex 문자열 vs rgb 문자열 vs Unistyles가 processColor로 바꾼 숫자)가 달라도 같은 색이면 true */
export function sameColor(a: unknown, b: string): boolean {
  const pb = processColor(b);
  if (typeof a === 'number') return a === pb;
  return typeof a === 'string' && processColor(a) === pb;
}

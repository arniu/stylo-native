// 시나리오 공용 sheet 정의. 키 6개 중 3개는 theme 무관(static, dedupe 대상), 3개는 themed.
import { createContext, useLayoutEffect } from 'react';
import { StyleSheet } from 'react-native';
import { createStyleSheet } from 'stylo-native';
import { light, type AppTheme } from '../../theme';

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

/** (a) plain StyleSheet.create, module scope */
export const sheetA = StyleSheet.create(makeStyles(light));
/** (d) stylo themed definition, module scope */
export const sheetD = createStyleSheet((t) => makeStyles(t));
/** (b)·(c) 기준선용 theme 객체 Context */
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

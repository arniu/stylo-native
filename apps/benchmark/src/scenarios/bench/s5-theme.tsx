// S5 theme switch ×20: 1000 items(50 distinct defs), light↔dark. b = StyleSheet+useContext+useMemo, d = stylo, dp = d + prewarm, dn = d + dedupe off(H4)
// 매 run마다 dark handle을 createTheme으로 새로 만들어(cold slots) 첫 전환이 항상 lazy build를 포함하게 한다. first = step1(→dark cold), second = step3(→dark warm)
import { useContext, useMemo, type ComponentType } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ThemeProvider, createStyleSheet, createTheme, releaseTheme, useStyles, type ThemeHandle } from 'stylo-native';
import { __setDedupe, prewarm } from 'stylo-native/core';
import type { BenchRoot, BenchScenario, Impl } from '../../bench/harness';
import { median, sum } from '../../bench/stats';
import { dark, handles, light, type AppTheme } from '../../theme';
import { Sentinel, ThemeObjCtx, makeStyles, resetSentinel, sentinelLog } from './sheets';

const N = 1000;
const K = 50;
const SWITCHES = 20;
type ItemProps = { i: number };

const defs = [] as Array<ReturnType<typeof createStyleSheet<ReturnType<typeof makeStyles>>>>;
for (let k = 0; k < K; k++) defs.push(createStyleSheet((t) => makeStyles(t)));

let darkObj: AppTheme = dark; // run마다 새 객체(b: useMemo 재계산)
let darkHandle: ThemeHandle | null = null; // run마다 createTheme

function ItemB({ i }: ItemProps) {
  const t = useContext(ThemeObjCtx);
  const s = useMemo(() => StyleSheet.create(makeStyles(t)), [t]);
  return (
    <View style={[s.card, s.row]}>
      <Text style={[s.text, s.bold]}>{i}</Text>
      {i === 0 ? <Sentinel value={s.card.backgroundColor} step={t === light ? 0 : 1} /> : null}
    </View>
  );
}
function ItemD({ i }: ItemProps) {
  const s = useStyles(defs[i % K]);
  return (
    <View style={[s.card, s.row]}>
      <Text style={[s.text, s.bold]}>{i}</Text>
      {i === 0 ? <Sentinel value={s.card.backgroundColor} step={s.card.backgroundColor === light.colors.card ? 0 : 1} /> : null}
    </View>
  );
}
const indices: number[] = [];
for (let i = 0; i < N; i++) indices.push(i);

const RootB: BenchRoot = ({ step, onLayout }) => (
  <ThemeObjCtx.Provider value={step % 2 === 1 ? darkObj : light}>
    <View style={{ flex: 1, overflow: 'hidden' }} onLayout={onLayout}>
      {indices.map((i) => (
        <ItemB key={i} i={i} />
      ))}
    </View>
  </ThemeObjCtx.Provider>
);
const RootD: BenchRoot = ({ step, onLayout }) => (
  <ThemeProvider theme={step % 2 === 1 ? darkHandle! : handles.light}>
    <View style={{ flex: 1, overflow: 'hidden' }} onLayout={onLayout}>
      {indices.map((i) => (
        <ItemD key={i} i={i} />
      ))}
    </View>
  </ThemeProvider>
);

function verify(): boolean {
  if (sentinelLog.length < SWITCHES + 1) return false;
  return sentinelLog.every((e, idx) => e.value === (idx % 2 === 1 ? dark.colors.card : light.colors.card));
}

function impl(key: string, label: string, Root: BenchRoot, mode: 'b' | 'd' | 'dp' | 'dn'): Impl {
  return {
    key,
    label,
    run: async (ctx) => {
      resetSentinel();
      darkObj = { ...dark, colors: { ...dark.colors } };
      if (mode !== 'b') {
        if (mode === 'dn') __setDedupe(false);
        darkHandle = createTheme(darkObj);
        if (mode === 'dp') prewarm(darkHandle, defs);
      }
      await ctx.mount(Root, 1);
      const steps: number[] = [];
      for (let k = 1; k <= SWITCHES; k++) {
        const r = await ctx.step(k, 0);
        steps.push(r.commit - r.t0);
      }
      return {
        metrics: { first: steps[0], second: steps[2], total: sum(steps), perSwitch: median(steps.slice(1)) },
        steps,
        check: verify(),
      };
    },
    after: () => {
      if (darkHandle !== null) {
        releaseTheme(darkHandle);
        darkHandle = null;
      }
      __setDedupe(true);
    },
  };
}

export const S5: BenchScenario = {
  id: 'S5',
  title: 'S5 theme switch ×20 (1000 items, 50 defs)',
  unit: 'ms',
  primary: 'second',
  compare: [
    { target: 'd', baseline: 'b', metric: 'second', tag: 'gate3/H2 second switch' },
    { target: 'd', baseline: 'b', metric: 'first', tag: 'H2 first switch(cold)' },
    { target: 'd', baseline: 'b', metric: 'perSwitch', tag: 'parity steady' },
    { target: 'dp', baseline: 'd', metric: 'first', tag: 'H2 prewarm' },
    { target: 'dn', baseline: 'd', metric: 'perSwitch', tag: 'H4 dedupe off vs on' },
    { target: 'dn', baseline: 'd', metric: 'first', tag: 'H4 dedupe off vs on(first)' },
  ],
  impls: [impl('b', 'StyleSheet + useContext + useMemo', RootB, 'b'), impl('d', 'stylo', RootD, 'd'), impl('dp', 'stylo + prewarm', RootD, 'dp'), impl('dn', 'stylo dedupe off', RootD, 'dn')],
};

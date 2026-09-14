// S5 theme switch ×20: 1000 items, light↔dark. a = StyleSheet.create light/dark 두 sheet를 Context로 선택(하네스 step commit), nativewind = dark: variant + colorScheme.set.
// nativewind 전환은 Appearance.setColorScheme → 네이티브 이벤트 → observable 갱신으로 하네스 step 밖에서 commit되므로, 창 = colorScheme.set 호출(t0) → scheme이 바뀐 commit의 SchemeProbe layout effect.
// first = 1번째 전환(→dark), second = 3번째 전환(→dark), perSwitch = 2~20번째 중앙값(apps/benchmark S5와 같은 인덱스)
import { useContext, useLayoutEffect } from 'react';
import { Text, View } from 'react-native';
import { colorScheme, useColorScheme } from 'nativewind';
import { median, sum, type BenchRoot, type BenchScenario, type Impl } from 'bench-harness';
import { dark, light } from '../theme';
import { ProbeView, Sentinel, ThemeObjCtx, bg, resetSentinel, sameColor, sentinelLog, sheetA, sheetADark } from './sheets';

const N = 1000;
const SWITCHES = 20;
type ItemProps = { i: number };

function ItemA({ i }: ItemProps) {
  const t = useContext(ThemeObjCtx);
  const s = t === light ? sheetA : sheetADark;
  return (
    <View style={[s.card, s.row]}>
      <Text style={[s.text, s.bold]}>{i}</Text>
      {i === 0 ? <Sentinel value={s.card.backgroundColor} step={t === light ? 0 : 1} /> : null}
    </View>
  );
}
const CARD = 'bg-card dark:bg-card-dark rounded-sm flex-row items-center h-[20px]';
const TEXT = 'text-fg dark:text-fg-dark text-[12px] font-bold';
function ItemNW({ i }: ItemProps) {
  if (i === 0) {
    return (
      <ProbeView className={CARD}>
        <Text className={TEXT}>{i}</Text>
      </ProbeView>
    );
  }
  return (
    <View className={CARD}>
      <Text className={TEXT}>{i}</Text>
    </View>
  );
}

/** scheme이 바뀐 commit의 layout effect 시각을 알린다(Root의 마지막 자식) */
let schemeCb: ((t: number) => void) | null = null;
function SchemeProbe() {
  const { colorScheme: scheme } = useColorScheme();
  useLayoutEffect(() => {
    if (schemeCb !== null) schemeCb(performance.now());
  }, [scheme]);
  return null;
}
/** colorScheme.set 호출 → SchemeProbe commit 시각. 2초 안에 commit이 없으면 NaN(check가 false가 된다) */
function switchScheme(to: 'light' | 'dark'): Promise<number> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      schemeCb = null;
      resolve(NaN);
    }, 2000);
    schemeCb = (t) => {
      schemeCb = null;
      clearTimeout(timer);
      resolve(t);
    };
    colorScheme.set(to);
  });
}

const indices: number[] = [];
for (let i = 0; i < N; i++) indices.push(i);

const RootA: BenchRoot = ({ step, onLayout }) => (
  <ThemeObjCtx.Provider value={step % 2 === 1 ? dark : light}>
    <View style={{ flex: 1, overflow: 'hidden' }} onLayout={onLayout}>
      {indices.map((i) => (
        <ItemA key={i} i={i} />
      ))}
    </View>
  </ThemeObjCtx.Provider>
);
const RootNW: BenchRoot = ({ onLayout }) => (
  <View style={{ flex: 1, overflow: 'hidden' }} onLayout={onLayout}>
    {indices.map((i) => (
      <ItemNW key={i} i={i} />
    ))}
    <SchemeProbe />
  </View>
);

/** item 0의 렌더된 backgroundColor가 mount(light) 뒤 dark/light로 번갈아 commit됐는지 */
function verify(): boolean {
  if (sentinelLog.length < SWITCHES + 1) return false;
  return sentinelLog.every((e, idx) => sameColor(bg(e.value), idx % 2 === 1 ? dark.colors.card : light.colors.card));
}
function metrics(steps: number[]) {
  return { first: steps[0], second: steps[2], total: sum(steps), perSwitch: median(steps.slice(1)) };
}

const implA: Impl = {
  key: 'a',
  label: 'StyleSheet.create ×2 (light/dark) + useContext',
  run: async (ctx) => {
    resetSentinel();
    await ctx.mount(RootA, 1);
    const steps: number[] = [];
    for (let k = 1; k <= SWITCHES; k++) {
      const r = await ctx.step(k, 0);
      steps.push(r.commit - r.t0);
    }
    return { metrics: metrics(steps), steps, check: verify() };
  },
};
const implNW: Impl = {
  key: 'nativewind',
  label: 'NativeWind dark: variant + colorScheme.set',
  run: async (ctx) => {
    resetSentinel();
    await ctx.mount(RootNW, 1);
    const steps: number[] = [];
    for (let k = 1; k <= SWITCHES; k++) {
      const t0 = performance.now();
      const commit = await switchScheme(k % 2 === 1 ? 'dark' : 'light');
      steps.push(commit - t0);
    }
    return {
      metrics: metrics(steps),
      steps,
      check: verify() && steps.every(Number.isFinite),
      note: 'window: colorScheme.set → SchemeProbe layout effect (Appearance round trip included)',
    };
  },
  after: () => {
    colorScheme.set('light');
  },
};

export const S5: BenchScenario = {
  id: 'S5',
  title: 'S5 theme switch ×20 (1000 items)',
  unit: 'ms',
  primary: 'second',
  compare: [
    { target: 'nativewind', baseline: 'a', metric: 'second', tag: 'competitor' },
    { target: 'nativewind', baseline: 'a', metric: 'first', tag: 'competitor first switch' },
    { target: 'nativewind', baseline: 'a', metric: 'perSwitch', tag: 'competitor perSwitch' },
  ],
  impls: [implA, implNW],
};

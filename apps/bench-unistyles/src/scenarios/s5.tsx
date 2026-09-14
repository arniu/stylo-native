// S5 theme switch ×20: 1000 items, light↔dark. a = baseline/s5(StyleSheet.create light/dark 두 sheet를 Context로 선택, 하네스 step commit), unistyles = themed sheet + UnistylesRuntime.setTheme.
// unistyles 전환은 C++ core가 등록된 shadow node의 props를 직접 갱신하고(item 재렌더 없음) JS 리스너에 알리므로 하네스 step 밖에서 일어난다.
// 창 = setTheme 호출(t0) → 같은 JS 태스크에서 스타일 재계산·shadow tree commit이 끝난 뒤 리스너로 재렌더된 SchemeProbe의 layout effect.
// first = 1번째 전환(→dark), second = 3번째 전환(→dark), perSwitch = 2~20번째 중앙값(apps/benchmark S5와 같은 인덱스)
import { useLayoutEffect } from 'react';
import { Text, View } from 'react-native';
import { UnistylesRuntime, useUnistyles } from 'react-native-unistyles';
import type { BenchRoot, BenchScenario, Impl } from 'bench-harness';
import { S5_N, S5_SWITCHES, implA, metricsS5, verifyS5 } from '../../baseline/s5';
import { resetSentinel, sentinelLog } from '../../baseline/sheets';
import { su } from './sheets';

type ItemProps = { i: number };

function ItemU({ i }: ItemProps) {
  return (
    <View style={[su.card, su.row]}>
      <Text style={[su.text, su.bold]}>{i}</Text>
    </View>
  );
}
/** item 0: useUnistyles 구독으로 테마가 바뀐 commit에 다시 렌더되어, 그 layout effect에서 su.card.backgroundColor(재계산된 값 = C++가 shadow node에 넣는 값)를 기록 */
function ItemUProbe() {
  const { rt } = useUnistyles();
  const step = rt.themeName === 'light' ? 0 : 1;
  useLayoutEffect(() => {
    sentinelLog.push({ step, value: su.card.backgroundColor });
  }, [step]);
  return (
    <View style={[su.card, su.row]}>
      <Text style={[su.text, su.bold]}>0</Text>
    </View>
  );
}

/** 테마가 바뀐 commit의 layout effect 시각을 알린다(Root의 마지막 자식) */
let themeCb: ((t: number) => void) | null = null;
function SchemeProbe() {
  const { rt } = useUnistyles();
  const name = rt.themeName;
  useLayoutEffect(() => {
    if (themeCb !== null) themeCb(performance.now());
  }, [name]);
  return null;
}
/** UnistylesRuntime.setTheme 호출 → SchemeProbe commit 시각. 2초 안에 commit이 없으면 NaN(check가 false가 된다) */
function switchTheme(to: 'light' | 'dark'): Promise<number> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      themeCb = null;
      resolve(NaN);
    }, 2000);
    themeCb = (t) => {
      themeCb = null;
      clearTimeout(timer);
      resolve(t);
    };
    UnistylesRuntime.setTheme(to);
  });
}

const indices: number[] = [];
for (let i = 0; i < S5_N; i++) indices.push(i);

const RootU: BenchRoot = ({ onLayout }) => (
  <View style={{ flex: 1, overflow: 'hidden' }} onLayout={onLayout}>
    {indices.map((i) => (i === 0 ? <ItemUProbe key={i} /> : <ItemU key={i} i={i} />))}
    <SchemeProbe />
  </View>
);

const implU: Impl = {
  key: 'unistyles',
  label: 'Unistyles themed StyleSheet + UnistylesRuntime.setTheme',
  run: async (ctx) => {
    resetSentinel();
    await ctx.mount(RootU, 1);
    const steps: number[] = [];
    for (let k = 1; k <= S5_SWITCHES; k++) {
      const t0 = performance.now();
      const commit = await switchTheme(k % 2 === 1 ? 'dark' : 'light');
      steps.push(commit - t0);
    }
    return {
      metrics: metricsS5(steps),
      steps,
      check: verifyS5() && steps.every(Number.isFinite),
      note: 'window: UnistylesRuntime.setTheme → SchemeProbe layout effect (C++ shadow tree update included; items not re-rendered)',
    };
  },
  after: () => {
    UnistylesRuntime.setTheme('light');
  },
};

export const S5: BenchScenario = {
  id: 'S5',
  title: 'S5 theme switch ×20 (1000 items)',
  unit: 'ms',
  primary: 'second',
  compare: [
    { target: 'unistyles', baseline: 'a', metric: 'second', tag: 'competitor' },
    { target: 'unistyles', baseline: 'a', metric: 'first', tag: 'competitor first switch' },
    { target: 'unistyles', baseline: 'a', metric: 'perSwitch', tag: 'competitor perSwitch' },
  ],
  impls: [implA, implU],
};

// S11 nav stack theme switch: run마다 새 NavigationContainer + native stack을 mount하고 Screen1(초기) → Screen5까지 프로그램적으로 push해 5-deep을 만든 뒤
// 앱 root ThemeProvider의 store로 store.set('dark') 전환. 화면마다 themed 소비자 N개(useStyles + View), 소비자는 useLayoutEffect에서 전역 카운터를 증가.
// switch = t0 → 전환 commit의 마지막 useLayoutEffect(store.set과 ctx.step을 같은 tick에 호출해 한 commit으로 batch). rerendered = 그 commit에서 layout effect가 실행된 소비자 수(전환 직전 0으로 리셋).
// impl: freeze-off / freeze-on = react-native-screens enableFreeze(false|true)를 컨테이너 mount 전에 설정하고 run 종료 후 원래 값으로 복원(전역 설정).
// freeze-on에서 unfocused 화면은 react-freeze(Suspense)로 숨겨져 소비자가 전환을 받지 않으므로 rerendered가 그 사실을 기록한다.
// Fabric에서 native-stack은 포커스 바로 아래 화면(Screen4)은 freeze하지 않으므로(Animated 값 갱신 유지) freeze-on의 rerendered는 Screen4+Screen5 소비자 수다.
// 각 push는 push된 화면의 onLayout이 온 뒤 다음 push를 하고, 마지막 화면 onLayout 뒤 잠시 기다려 DelayedFreeze(setTimeout 0)의 freeze commit이 끝난 상태에서 전환한다.
// check = 포커스된 depth 5 화면(Screen5)이 전환 commit에서 기록한 배경색이 dark theme의 bg와 같은지(unfocused 화면은 판정하지 않음).
import { NavigationContainer, StackActions, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack';
import { memo, useLayoutEffect } from 'react';
import { View } from 'react-native';
import { enableFreeze, freezeEnabled } from 'react-native-screens';
import { createStyleSheet, useStyles } from 'stylo-native';
import type { BenchRoot, BenchScenario, Impl } from '../../bench/harness';
import { sleep } from '../../bench/stats';
import { dark, store } from '../../theme';

const N = 200;
const SCREENS = ['Screen1', 'Screen2', 'Screen3', 'Screen4', 'Screen5'] as const;
type ScreenName = (typeof SCREENS)[number];
type ParamList = Record<ScreenName, undefined>;

const def = createStyleSheet((t) => ({
  screen: { flex: 1, overflow: 'hidden' as const, backgroundColor: t.colors.bg },
  item: { height: 2, marginBottom: 1, backgroundColor: t.colors.card },
}));

/** 전환 commit에서 layout effect가 실행된 소비자 수 */
let rendered = 0;
/** 화면별로 마지막 commit에서 렌더된 배경색(전환 직전 비움) */
const screenBg = new Map<ScreenName, string>();
/** push된 화면의 onLayout 대기 */
let screenLayoutCb: ((name: ScreenName) => void) | null = null;
function waitScreenLayout(name: ScreenName): Promise<boolean> {
  return new Promise((res) => {
    const timer = setTimeout(() => {
      screenLayoutCb = null;
      res(false); // onLayout이 안 오면 2초 후 종료(check로 드러남)
    }, 2000);
    screenLayoutCb = (n) => {
      if (n !== name) return;
      clearTimeout(timer);
      screenLayoutCb = null;
      res(true);
    };
  });
}

function Consumer() {
  const s = useStyles(def);
  useLayoutEffect(() => {
    rendered++;
  });
  return <View style={s.item} />;
}

const indices: number[] = [];
for (let i = 0; i < N; i++) indices.push(i);

function Screen({ route }: NativeStackScreenProps<ParamList, ScreenName>) {
  const s = useStyles(def);
  const name = route.name;
  const bg = s.screen.backgroundColor;
  useLayoutEffect(() => {
    screenBg.set(name, bg);
  }, [name, bg]);
  return (
    <View
      style={s.screen}
      onLayout={() => {
        if (screenLayoutCb !== null) screenLayoutCb(name);
      }}
    >
      {indices.map((i) => (
        <Consumer key={i} />
      ))}
    </View>
  );
}

const navRef = createNavigationContainerRef<ParamList>();
const Stack = createNativeStackNavigator<ParamList>();
/** props 없음 + memo: Root가 step으로 재렌더돼도 내비게이터 트리는 재렌더되지 않는다(전환 commit에는 Context 소비자만 남음) */
const NavStack = memo(function NavStack() {
  return (
    <NavigationContainer ref={navRef}>
      <Stack.Navigator initialRouteName="Screen1" screenOptions={{ headerShown: false, animation: 'none' }}>
        {SCREENS.map((name) => (
          <Stack.Screen key={name} name={name} component={Screen} />
        ))}
      </Stack.Navigator>
    </NavigationContainer>
  );
});
const Root: BenchRoot = () => <NavStack />;

let prevFreeze = false;

function impl(key: string, label: string, freeze: boolean): Impl {
  return {
    key,
    label,
    run: async (ctx) => {
      prevFreeze = freezeEnabled();
      enableFreeze(freeze);
      const first = waitScreenLayout(SCREENS[0]);
      await ctx.mount(Root, 0);
      let depthOk = await first;
      for (let k = 1; k < SCREENS.length; k++) {
        const laid = waitScreenLayout(SCREENS[k]);
        navRef.dispatch(StackActions.push(SCREENS[k]));
        depthOk = (await laid) && depthOk;
      }
      await sleep(100);
      screenBg.clear();
      rendered = 0;
      store.set('dark');
      const r = await ctx.step(1, 0);
      return {
        metrics: { switch: r.commit - r.t0, rerendered: rendered },
        check: depthOk && screenBg.get('Screen5') === dark.colors.bg,
      };
    },
    after: () => {
      enableFreeze(prevFreeze);
      store.set('light');
    },
  };
}

export const S11: BenchScenario = {
  id: 'S11',
  title: 'S11 nav stack theme switch',
  unit: 'ms',
  primary: 'switch',
  compare: [
    { target: 'freeze-on', baseline: 'freeze-off', metric: 'switch', tag: 'H14 freeze' },
    { target: 'freeze-on', baseline: 'freeze-off', metric: 'rerendered', tag: 'H14 rerendered consumers' },
  ],
  impls: [impl('freeze-off', 'native stack 5-deep, enableFreeze(false)', false), impl('freeze-on', 'native stack 5-deep, enableFreeze(true)', true)],
};

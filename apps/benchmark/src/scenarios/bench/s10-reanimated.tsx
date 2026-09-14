// S10 reanimated worklet capture: 100 animated card(Animated.View + useAnimatedStyle, 카드마다 shared value 1개가 opacity/translate를 구동), def 50개(카드 2개가 sheet 1개 공유), light↔dark 전환 ×4.
// whole-sheet = worklet이 useStyles 결과 s 전체를 캡처해 안에서 s.card.backgroundColor를 읽음(deps는 closure에서 자동) / primitives = 렌더에서 bg만 뽑아 worklet은 그 문자열만 캡처(deps [s] 명시).
// -s = sheet 키 8개, -l = 키 48개. 모든 키가 theme color를 읽어 light/dark 사이 dedupe 공유 객체가 없다(캡처 시 sheet 전체가 새 객체).
// run마다 createTheme(dark)로 dark sheet가 새 객체: first(1번째 전환 →dark)는 stylo build와 worklets 직렬화 모두 cold, switch(2번째 전환 →light)는 둘 다 warm
// (worklets의 serializable cache는 객체 identity 기준이라 mount 때 직렬화한 light sheet를 재사용).
// mount = t0→마지막 onLayout(컨테이너 + 마지막 카드). first/switch = t0→commit(마지막 useLayoutEffect). settleFirst/settle = 같은 전환의 t0→passive effect 뒤 microtask
// (useAnimatedStyle의 startMapper가 큐에 넣은 worklet 직렬화 microtask 다음에 실행되므로 캡처 객체의 직렬화 비용을 포함한다. release는 직렬화가 effect가 아니라 이 microtask에서 일어난다).
// check = 카드 0의 useAnimatedReaction이 UI 런타임에서 캡처된 값(s.card.backgroundColor 또는 bg)을 읽어 scheduleOnRN으로 보고한 값이 mount·전환마다 기대 theme의 card 색과 같은지.
// 보고는 다음 UI 프레임의 mapper 실행 뒤 도착하므로 mount·전환마다 도착을 기다린 뒤 다음 전환을 한다(기다리지 않으면 전환 k의 mapper가 실행 전에 전환 k+1의 stopMapper로 제거돼 보고가 빠진다).
import { useEffect, type ComponentType } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { ThemeProvider, createStyleSheet, createTheme, releaseTheme, useStyles, type ThemeHandle } from 'stylo-native';
import type { BenchRoot, BenchScenario, Impl } from '../../bench/harness';
import { sleep } from '../../bench/stats';
import { dark, handles, light, type AppTheme } from '../../theme';

const N = 100;
const K = 50;
const SWITCHES = 4;

function makeStylesS(t: AppTheme) {
  const c = t.colors;
  return {
    card: { backgroundColor: c.card, borderRadius: 4 },
    text: { color: c.fg, fontSize: 12 },
    title: { color: c.accent, fontSize: 12, marginLeft: 4 },
    row: { flexDirection: 'row' as const, alignItems: 'center' as const, height: 20, borderColor: c.card },
    pad: { paddingHorizontal: 8, paddingVertical: 2, borderColor: c.bg },
    bold: { fontWeight: '700' as const, color: c.fg },
    border: { borderWidth: 1, borderColor: c.accent },
    badge: { backgroundColor: c.accent, borderRadius: 8 },
  };
}
function makeStylesL(t: AppTheme) {
  const c = t.colors;
  const extra = {} as Record<string, { color: string; padding: number }>;
  for (let i = 0; i < 40; i++) extra['x' + i] = { color: c.fg, padding: i };
  return { ...makeStylesS(t), ...extra };
}
type DefS = ReturnType<typeof createStyleSheet<ReturnType<typeof makeStylesS>>>;
type DefL = ReturnType<typeof createStyleSheet<ReturnType<typeof makeStylesL>>>;
type Def = DefS | DefL;

const defsS: DefS[] = [];
const defsL: DefL[] = [];
for (let k = 0; k < K; k++) {
  defsS.push(createStyleSheet((t) => makeStylesS(t)));
  defsL.push(createStyleSheet((t) => makeStylesL(t)));
}

let darkHandle: ThemeHandle | null = null; // run마다 createTheme

/** UI 런타임에서 읽어 보고된 카드 0 배경색(mount + 전환마다 1건) */
const uiLog: string[] = [];
function recordUi(v: string): void {
  uiLog.push(v);
}
function ProbeWhole({ s }: { s: { card: { backgroundColor: string } } }) {
  useAnimatedReaction(
    () => s.card.backgroundColor,
    (cur, prev) => {
      if (cur !== prev) scheduleOnRN(recordUi, cur);
    },
  );
  return null;
}
function ProbePrim({ bg }: { bg: string }) {
  useAnimatedReaction(
    () => bg,
    (cur, prev) => {
      if (cur !== prev) scheduleOnRN(recordUi, cur);
    },
  );
  return null;
}

/** passive effect 뒤 microtask 시각(worklet 직렬화 microtask 다음) */
let settleCb: ((t: number) => void) | null = null;
function SettleProbe({ step }: { step: number }) {
  useEffect(() => {
    queueMicrotask(() => {
      if (settleCb !== null) settleCb(performance.now());
    });
  }, [step]);
  return null;
}

type CardProps = { def: Def; i: number; onLayout: (() => void) | undefined };

function useDrive() {
  const sv = useSharedValue(0);
  useEffect(() => {
    sv.value = withRepeat(withTiming(1, { duration: 500 }), -1, true);
  }, [sv]);
  return sv;
}
function CardWhole({ def, i, onLayout }: CardProps) {
  const s = useStyles(def);
  const sv = useDrive();
  const anim = useAnimatedStyle(() => ({ opacity: 0.5 + sv.value * 0.5, transform: [{ translateX: sv.value * 8 }], backgroundColor: s.card.backgroundColor }));
  return (
    <Animated.View style={[s.row, anim]} onLayout={onLayout}>
      <Text style={s.text}>{i}</Text>
      {i === 0 ? <ProbeWhole s={s} /> : null}
    </Animated.View>
  );
}
function CardPrim({ def, i, onLayout }: CardProps) {
  const s = useStyles(def);
  const sv = useDrive();
  const bg = s.card.backgroundColor;
  const anim = useAnimatedStyle(() => ({ opacity: 0.5 + sv.value * 0.5, transform: [{ translateX: sv.value * 8 }], backgroundColor: bg }), [s]);
  return (
    <Animated.View style={[s.row, anim]} onLayout={onLayout}>
      <Text style={s.text}>{i}</Text>
      {i === 0 ? <ProbePrim bg={bg} /> : null}
    </Animated.View>
  );
}

const indices: number[] = [];
for (let i = 0; i < N; i++) indices.push(i);

function makeRoot(Card: ComponentType<CardProps>, defs: readonly Def[]): BenchRoot {
  return function Root({ step, onLayout }) {
    return (
      <ThemeProvider theme={step % 2 === 1 ? darkHandle! : handles.light}>
        <View style={{ flex: 1, overflow: 'hidden' }} onLayout={onLayout}>
          {indices.map((i) => (
            <Card key={i} def={defs[i % K]} i={i} onLayout={i === N - 1 ? onLayout : undefined} />
          ))}
          <SettleProbe step={step} />
        </View>
      </ThemeProvider>
    );
  };
}

function verify(): boolean {
  if (uiLog.length !== SWITCHES + 1) return false;
  return uiLog.every((v, idx) => v === (idx % 2 === 1 ? dark.colors.card : light.colors.card));
}
/** UI 런타임 보고가 n건 도착할 때까지 대기(상한 있음; 못 받으면 verify가 false) */
async function waitUi(n: number): Promise<void> {
  for (let i = 0; i < 60 && uiLog.length < n; i++) await sleep(16);
}

function impl(key: string, label: string, Card: ComponentType<CardProps>, defs: readonly Def[]): Impl {
  const Root = makeRoot(Card, defs);
  return {
    key,
    label,
    run: async (ctx) => {
      uiLog.length = 0;
      darkHandle = createTheme(dark);
      const m = await ctx.mount(Root, 2);
      await waitUi(1);
      const steps: number[] = [];
      const settles: number[] = [];
      for (let k = 1; k <= SWITCHES; k++) {
        const settled = new Promise<number>((res) => {
          settleCb = res;
        });
        const r = await ctx.step(k, 0);
        const ts = await settled;
        settleCb = null;
        steps.push(r.commit - r.t0);
        settles.push(ts - r.t0);
        await waitUi(k + 1);
      }
      return {
        metrics: { mount: m.layout - m.t0, first: steps[0], switch: steps[1], settleFirst: settles[0], settle: settles[1] },
        steps,
        check: m.layouts === 2 && verify(),
      };
    },
    after: () => {
      if (darkHandle !== null) {
        releaseTheme(darkHandle);
        darkHandle = null;
      }
    },
  };
}

export const S10: BenchScenario = {
  id: 'S10',
  title: 'S10 reanimated worklet capture',
  unit: 'ms',
  primary: 'switch',
  compare: [
    { target: 'whole-sheet-s', baseline: 'primitives-s', metric: 'switch', tag: 'H9 small' },
    { target: 'whole-sheet-l', baseline: 'primitives-l', metric: 'switch', tag: 'H9 large' },
    { target: 'whole-sheet-l', baseline: 'whole-sheet-s', metric: 'switch', tag: 'H9 size scaling' },
    { target: 'whole-sheet-s', baseline: 'primitives-s', metric: 'settle', tag: 'H9 small (settle)' },
    { target: 'whole-sheet-l', baseline: 'primitives-l', metric: 'settle', tag: 'H9 large (settle)' },
    { target: 'whole-sheet-l', baseline: 'whole-sheet-s', metric: 'settle', tag: 'H9 size scaling (settle)' },
    { target: 'whole-sheet-s', baseline: 'primitives-s', metric: 'settleFirst', tag: 'H9 small (settle first)' },
    { target: 'whole-sheet-l', baseline: 'primitives-l', metric: 'settleFirst', tag: 'H9 large (settle first)' },
    { target: 'whole-sheet-l', baseline: 'whole-sheet-s', metric: 'settleFirst', tag: 'H9 size scaling (settle first)' },
  ],
  impls: [
    impl('whole-sheet-s', 'worklet captures whole sheet (8 keys)', CardWhole, defsS),
    impl('primitives-s', 'worklet captures primitives (8 keys)', CardPrim, defsS),
    impl('whole-sheet-l', 'worklet captures whole sheet (48 keys)', CardWhole, defsL),
    impl('primitives-l', 'worklet captures primitives (48 keys)', CardPrim, defsL),
  ],
};

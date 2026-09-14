# stylo-native

[English](./README.md)

`StyleSheet.create`와 같은 mental model — module scope에서 선언하고 plain `View`/`Text`를 렌더 — 을 그대로 유지하면서 theme, 선언형 variants, caching, TypeScript를 얹는 pure-JS React Native 스타일 라이브러리입니다. 비교 기준(baseline)이자 호환 대상은 `StyleSheet.create`입니다.

## 설치

```sh
npx expo install stylo-native
# 또는
npm i stylo-native
yarn add stylo-native
pnpm add stylo-native
bun add stylo-native
```

## 요구사항

- **New Architecture 전용.** peer dependency는 `react-native >= 0.82`와 `react`(`*`)입니다. 상한은 없습니다.
- **Pure JS.** native 코드·dependency·postinstall이 없습니다. Expo Go에서 동작합니다.
- **`__DEV__`가 정의돼 있어야 합니다.** 라이브러리는 dev/release 코드 경로를 나누기 위해 `__DEV__` 전역을 직접 읽습니다. Metro(React Native CLI, Expo), `@react-native/jest-preset`, `jest-expo`는 이를 정의해 줍니다. react-native-web을 **Metro 밖**(webpack, Vite, Next.js 등)에서 번들링한다면 직접 정의해야 하며, 정의하지 않으면 모듈 로드 시 `ReferenceError: __DEV__ is not defined`가 납니다.

```js
// webpack
new webpack.DefinePlugin({
  __DEV__: JSON.stringify(process.env.NODE_ENV !== 'production'),
});

// vite.config.js
export default defineConfig(({ mode }) => ({
  define: { __DEV__: JSON.stringify(mode !== 'production') },
}));
```

## Quick start

1. module augmentation으로 theme 타입을 한 번 선언하고, theme을 **앱에서 정확히 1회, module scope에서** 정의합니다. `defineThemes`는 `{ handles, store }`를 반환합니다 — `store`는 라이브러리 export가 아니라 이 반환값입니다.

```ts
// theme.ts
import { defineThemes } from 'stylo-native';

export interface AppTheme {
  colors: { bg: string; fg: string; accent: string };
  space: { sm: number; md: number };
}

declare module 'stylo-native' {
  interface StyloTheme extends AppTheme {}
}

const light = {
  colors: { bg: '#ffffff', fg: '#111111', accent: '#0066ff' },
  space: { sm: 4, md: 8 },
} satisfies AppTheme;

const dark = {
  colors: { bg: '#000000', fg: '#eeeeee', accent: '#66aaff' },
  space: { sm: 4, md: 8 },
} satisfies AppTheme;

export const { handles, store } = defineThemes({ light, dark }, 'light');
```

2. root에 `<ThemeProvider store={store}>`를 하나 mount합니다.

```tsx
// App.tsx
import { ThemeProvider } from 'stylo-native';
import { store } from './theme';

export default function App() {
  return (
    <ThemeProvider store={store}>
      <Root />
    </ThemeProvider>
  );
}
```

3. sheet는 module scope에서 factory로 선언하고, 컴포넌트에서는 `useStyles`로 현재 theme의 sheet를 선택합니다.

```tsx
// Card.tsx
import { Text, View } from 'react-native';
import { createStyleSheet, useStyles } from 'stylo-native';

const styles = createStyleSheet((t) => ({
  card: { backgroundColor: t.colors.bg, padding: t.space.md },
  title: { color: t.colors.fg },
}));

export function Card({ title }: { title: string }) {
  const s = useStyles(styles);
  return (
    <View style={s.card}>
      <Text style={s.title}>{title}</Text>
    </View>
  );
}
```

factory는 sheet 선언 시점에 호출되지 않으므로 theme 모듈과 sheet 모듈의 import 순서는 무관합니다. `defineThemes`는 첫 themed 렌더 전에만 실행되면 되며, root 컴포넌트에서 `store`를 import하면 그것이 보장됩니다.

## Static sheet

`createStyleSheet(객체)`는 `StyleSheet.create`입니다. **같은 객체**(identity)를 반환하고 hook 없이 `styles.row`처럼 바로 읽습니다.

```ts
import { createStyleSheet } from 'stylo-native';

const styles = createStyleSheet({
  row: { flexDirection: 'row' },
  gap: { width: 8 },
});

// styles.row — StyleSheet.create가 돌려줬을 바로 그 객체
```

static sheet를 `useStyles`에 넘겨도 됩니다. context를 건드리지 않고 같은 객체를 그대로 돌려주므로 컴포넌트가 static/themed sheet를 같은 방식으로 다룰 수 있습니다.

## Themed sheet

`createStyleSheet((t) => ({ ... }))`는 themed sheet를 선언합니다. factory는 현재 theme(augmentation 후의 `StyloTheme`)을 받습니다.

- factory는 **순수**해야 하고 **매 호출마다 새 객체 리터럴을 반환**해야 합니다 — `(t) => ({ ... })`. 같은 객체를 두 번 반환하면 dev에서 throw합니다.
- 모든 theme이 **같은 shape**를 만들어야 합니다: 같은 키, 같은 variant 축, 같은 값 종류. 불일치는 dev에서 throw합니다.
- theme별 sheet는 그 theme이 처음 선택될 때 **lazy build**되고 이후 **캐시**됩니다. 같은 theme을 선택하면 항상 같은 객체가 돌아오므로 `style={s.card}`의 identity가 안정적이고, React Native가 바뀌지 않은 스타일의 diff를 건너뛸 수 있습니다.
- themed sheet는 불투명합니다. `styles.card`처럼 직접 읽으면 **컴파일 에러**입니다. dev에서는 런타임도 1회 경고하고 `undefined`를 돌려주며, 이 경우에는 throw하지 않습니다.
- themed sheet를 spread하지 마세요(`{ ...styles }`). spread된 복사본은 brand를 잃어 static sheet로 취급됩니다(dev 경고).

```tsx
const styles = createStyleSheet((t) => ({
  card: { backgroundColor: t.colors.bg },
  row: { flexDirection: 'row' },
}));

function Row({ highlighted }: { highlighted: boolean }) {
  const s = useStyles(styles);
  return <View style={[s.row, highlighted && s.card]} />;
}
```

## Variants

`variants({ base?, axes, defaults? })`는 유한한 스타일 조합 집합을 선언합니다. 해당 sheet 키는 **객체 인자**로 호출하는 함수가 되고, 결과는 조합당 하나의 캐시된 스타일 객체입니다.

```tsx
import { Pressable, View } from 'react-native';
import { createStyleSheet, useStyles, variants } from 'stylo-native';

const styles = createStyleSheet((t) => ({
  button: variants({
    base: { borderRadius: 8, padding: t.space.md },
    axes: {
      tone: {
        primary: { backgroundColor: t.colors.accent },
        ghost: { backgroundColor: 'transparent' },
      },
      disabled: { true: { opacity: 0.4 } },
    },
    defaults: { tone: 'primary' },
  }),
  press: variants({ axes: { pressed: { true: { opacity: 0.6 } } } }),
}));

function Button({ tone, disabled }: { tone?: 'primary' | 'ghost'; disabled?: boolean }) {
  const s = useStyles(styles);
  return <View style={s.button({ tone, disabled })} />;
}

function PressTarget() {
  const s = useStyles(styles);
  // `pressed` 축이 있는 variant는 Pressable의 style 콜백 자리에 그대로 넘길 수 있습니다.
  return <Pressable style={s.press} />;
}
```

규칙:

- **객체로 호출합니다.** `s.button({ tone: 'ghost', disabled: true })`; 키 순서는 무관합니다. `s.button()`은 기본값을 씁니다. 축 이름과 값은 컴파일 타임에 검사됩니다.
- **적용 순서**는 `base` → 축 선언 순서이며, 뒤의 축이 앞을 덮습니다.
- **boolean axis**: 키가 `true`/`false`뿐인 축. `false` branch를 생략하면 빈 스타일로 자동 합성되고, 기본값은 `false`, 인자 타입은 `boolean`입니다.
- **enum axis의 기본값**은 `defaults`가 없으면 첫 번째로 선언한 값입니다.
- 런타임에 들어온 **미선언 값**(untyped 데이터)은 기본값으로 대체됩니다 — variant 호출은 절대 throw하지 않습니다. dev에서는 값당 1회 경고합니다.
- **같은 인자 → 같은 객체.** 각 조합은 첫 사용 시 한 번만 만들어집니다.
- **`pressed`는 opt-in입니다.** `pressed` 축을 선언한 variant만 `Pressable`의 style 콜백 타입에 맞습니다.
- **compound variants는 없습니다.** 특정 조합만 다르게 하려면 축을 하나로 결합하거나(`toneDisabled: { primaryOn, primaryOff, … }`), 배열로 합성하거나(`[s.button({ tone }), disabled && s.dim]`), escape hatch 함수를 씁니다.

static sheet 안에도 variants를 둘 수 있으며 규칙은 같습니다.

## 전역 theme 전환

```ts
import { handles, store } from './theme';

store.set('dark');        // 이름으로
store.set(handles.dark);  // handle로
```

- `store.set`은 **이벤트 핸들러·effect·module scope에서 호출하고, 렌더 중에는 절대 호출하지 않습니다**. 테스트에서는 `act()`로 감쌉니다.
- store를 구독하는 것은 root `<ThemeProvider store={store}>` 하나뿐입니다. 전환되면 context 값이 바뀌고, `useStyles`나 `useTheme`을 호출한 컴포넌트가 재렌더되어 새 theme의 캐시된 sheet(첫 사용 시 build)를 받습니다. 되돌리면 이전에 build한 객체가 그대로 돌아옵니다.
- 모르는 이름과 해제된 handle은 무시됩니다(dev 경고). handle 대신 plain theme 객체를 넘기면 dev에서 throw합니다.
- **시스템 컬러 스킴 추종**은 앱 코드입니다 — 라이브러리는 `Appearance`를 구독하지 않습니다:

```ts
import { Appearance } from 'react-native';
import { store } from './theme';

Appearance.addChangeListener(({ colorScheme }) => {
  store.set(colorScheme === 'dark' ? 'dark' : 'light');
});
```

scoped·중첩 Provider:

- `<ThemeProvider theme={handles.dark}>`는 하위 트리를 한 theme에 고정합니다. 구독하지 않으므로 `store.set`의 영향을 받지 않습니다.
- prop 없는 중첩 `<ThemeProvider>`는 상위 theme을 상속합니다.
- `store`와 `theme`을 동시에 줄 수 없습니다(컴파일 에러; plain JS에서는 `theme`이 우선되고 dev 경고).
- Provider가 전혀 없으면(Jest, Storybook) `useStyles`와 `useTheme`은 경고 없이 initial theme으로 fallback합니다.

## 사용자별 동적 theme

`createTheme(theme, name?)`은 런타임에 새 theme handle을 만들고, `releaseTheme(handle)`은 그것을 해제합니다.

```ts
import { createTheme, releaseTheme, type ThemeHandle } from 'stylo-native';
import { handles, store } from './theme';

let current: ThemeHandle | undefined;

function applyAccent(accent: string) {
  const next = createTheme(
    { ...handles.light.theme, colors: { ...handles.light.theme.colors, accent } },
    'user-accent',
  );
  store.set(next);
  if (current !== undefined) releaseTheme(current);
  current = next;
}
```

- theme 객체는 **전체 theme**(initial theme과 같은 키 집합)이어야 합니다 — 기존 theme을 spread하고 바뀌는 부분만 덮어쓰세요. partial 객체는 컴파일 에러이고, 누락 키는 dev에서 경고합니다.
- `createTheme`은 **`defineThemes` 이후에**(아니면 dev에서 throw), 그리고 렌더 중이 아니라 **핸들러나 effect에서** 호출합니다. StrictMode는 렌더를 두 번 실행하므로 렌더 중 생성은 handle을 누수시킵니다. 컴포넌트에 필요하면 handle을 state에 보관하세요.
- `releaseTheme`은 성공 시 `true`를 반환합니다. **initial** theme, **current** theme(먼저 `store.set(other)`로 전환), 이미 해제된 handle에는 `false`를 반환하고 아무것도 해제하지 않습니다. 자동 전환은 없습니다.
- 해제하면 살아 있는 모든 sheet 정의에서 그 theme의 캐시가 비워집니다. 해제된 handle이 아직 어딘가에서 선택돼 있으면(중첩 Provider, 남은 state) 올바른 스타일을 그리긴 하지만 캐시 없이 매 렌더 재빌드됩니다. dev에서 1회 경고합니다.
- 이름은 선택이며, dev 메시지에 표시되고 런타임에 `store.set(name)`이 해석하는 값입니다. store의 이름 타입은 `defineThemes`에 준 이름의 유니언이므로, TypeScript에서는 handle로 전환하거나(`store.set(next)`) store를 한 번 넓혀 쓰세요: `const anyStore: ThemeStore<string> = store`. 아직 쓰이는 이름으로 두 번째 theme을 만들면 dev에서 throw하므로 이전 것을 먼저 해제하세요.

## `DynamicColorIOS` / `PlatformColor` 토큰

React Native의 컬러 토큰은 sheet를 그대로 통과합니다. iOS에서는 라이브러리의 theme 전환과 별개로, **JavaScript 재렌더 없이** 시스템 라이트/다크 스킴을 따르는 컬러를 얻을 수 있습니다.

```ts
import { DynamicColorIOS, PlatformColor } from 'react-native';
import { createStyleSheet } from 'stylo-native';

const styles = createStyleSheet({
  surface: { backgroundColor: DynamicColorIOS({ light: '#ffffff', dark: '#000000' }) },
  label: { color: PlatformColor('label') },
});
```

**iOS 컬러에 한해** 확인된 동작입니다. Android `PlatformColor`의 live update와 `Text`에서의 동작은 확인되지 않았습니다.

## Class component

class component는 hook을 호출할 수 없습니다. `ThemeContext`를 `contextType`으로 쓰고 `stylo-native/core`의 `resolveStyles`로 sheet를 해석합니다. `useStyles`와 같은 theme별 캐시를 읽습니다.

```tsx
import { Component, type ContextType } from 'react';
import { View } from 'react-native';
import { createStyleSheet, ThemeContext } from 'stylo-native';
import { resolveStyles } from 'stylo-native/core';
import { store } from './theme';

const styles = createStyleSheet((t) => ({
  card: { backgroundColor: t.colors.bg },
}));

class LegacyCard extends Component {
  static contextType = ThemeContext;
  declare context: ContextType<typeof ThemeContext>;

  render() {
    const s = resolveStyles(styles, this.context ?? store.initial);
    return <View style={s.card} />;
  }
}
```

상위에 Provider가 없으면 `this.context`는 `null`이므로 위처럼 `store.initial`로 fallback합니다.

## Escape hatch: 함수 값

sheet 값이 함수면 그대로 통과됩니다.

```tsx
const styles = createStyleSheet((t) => ({
  swatch: (color?: string) => ({ backgroundColor: color ?? t.colors.accent }),
}));

function Swatch({ color }: { color?: string }) {
  const s = useStyles(styles);
  return <View style={s.swatch(color)} />;
}
```

- 라이브러리는 이 결과를 **캐시하지 않습니다**. 함수는 **매 렌더** 실행됩니다.
- **순수해야 합니다** — React Compiler가 호출 지점을 memo할 수 있으므로 외부 가변 상태를 읽으면 stale이 됩니다.
- themed sheet에서는 dev가 반환 객체를 freeze하므로 실수로 인한 mutation이 바로 드러납니다.
- unbounded 입력(임의 색상, 계산된 크기)에 쓰세요. 유한 집합은 `variants`가 맞습니다.

## Web과 SSR

- **react-native-web**에서 동작합니다. sheet는 react-native-web의 `StyleSheet.create`를 통과하고 객체 identity가 유지됩니다. web에 최적화되어 있지는 않습니다 — theme마다 클래스 집합이 따로 등록됩니다.
- **SSR**: request마다 `<ThemeProvider theme={handle}>`를 만들고, **서버에서는 `store.set`을 절대 호출하지 않습니다**. store는 프로세스 전역이라 전환하면 한 request의 theme이 다른 request로 새어 나갑니다.
- Metro 밖에서는 요구사항에 적힌 대로 `__DEV__`를 정의합니다.

## dev 메시지와 release 동작

dev 빌드에서 라이브러리는 `[stylo]` 접두 진단(카탈로그 W1~W26)을 출력합니다. 각 메시지는 무엇이 일어났고 무엇을 하면 되는지를 말하며, **키당 1회**(정의, handle, Provider 인스턴스 등)만 출력됩니다. 대부분은 렌더를 중단하지 않는 `console.error`/`console.warn`입니다. **throw**하는 것은 프로그래머 오류 7종뿐이고 전부 build·초기화 시점입니다: factory가 예외를 던짐, factory가 같은 객체를 두 번 반환, theme 간 sheet shape 불일치, `defineThemes` 전 `createTheme`, handle 자리에 plain 객체, theme 이름 중복, `defineThemes` 전에 themed sheet 해석.

**release 빌드에는 이 중 아무것도 없습니다.** dev Proxy·freeze·검사가 없고 dev 모듈이 번들에 들어가지 않습니다. dev가 보고하는 오용은 release에서 정의되지 않은 동작이므로, 출시 전에 dev가 보고하는 것을 전부 고치세요.

| 상황(메시지 발췌) | 조치 |
| --- | --- |
| `styles.card was read on a themed definition` | 컴포넌트에서 `useStyles(styles)`(React 밖에서는 `resolveStyles(styles, handle)`)를 호출하고 그 결과에서 `.card`를 읽습니다. |
| `useStyles() received a plain object that looks like a spread ThemedSheet` | 원본 정의를 넘깁니다. spread하면 brand가 사라집니다. |
| `A themed sheet was resolved before defineThemes() ran` (throw) | `defineThemes`를 module scope에서 1회 호출하고, 그 모듈이 첫 렌더 전에 import되게 합니다. |
| `the factory returned the same object twice` (throw) | 매 호출마다 새 리터럴을 반환합니다: `(t) => ({ ... })`. |
| `store.set() was called but no <ThemeProvider store={store}> is mounted` | root Provider에 `store={store}`를 넘깁니다. |
| `store.set("x"): no theme with that name` | 이름을 확인합니다. 메시지에 알려진 이름 목록이 있습니다. |
| `Theme "x" was released but is still selected` | 해제된 handle을 들고 있지 마세요(중첩 Provider, state). 살아 있는 handle을 선택합니다. |
| `s.button(): "x" is not a value of axis "tone"` | 값을 고치거나 untyped 데이터를 검증합니다. 기본값이 사용됐습니다. |
| `<ThemeProvider> received both "store" and "theme"` | 둘 중 하나만 넘깁니다. |

## 주의사항

- **dev 빌드에서 벤치마크하지 마세요.** dev는 themed sheet를 Proxy로 감싸고 객체를 freeze하지만 release는 둘 다 하지 않으므로, dev 수치는 release를 설명하지 못합니다.
- **한 렌더에서는 한 theme의 sheet를 쓰세요.** `useStyles`는 현재 theme의 sheet를 줍니다. 한 컴포넌트에서 두 theme의 sheet를 번갈아 읽는 것은 의도된 패턴이 아닙니다.
- **Reanimated worklet**: sheet 객체 전체가 아니라 primitive 값(`s.card.backgroundColor`)을 캡처하고, theme 변경이 worklet에 반영되도록 `s`를 dependency 목록에 넣으세요.
- **`useStyles`를 module scope에서 호출하지 마세요.** hook이므로 rules-of-hooks가 적용되며 런타임이 막아 주지 못합니다.
- **리스트 row**: `useStyles`를 row 컴포넌트 안에서 호출하거나, 선택된 sheet를 `renderItem`으로 내려보내고 `extraData`에 넣어 theme 변경 시 row가 재렌더되게 하세요.

## `StyleSheet.create`에서 마이그레이션

1. **static sheet** — import를 바꿉니다. `StyleSheet.create({...})`를 `createStyleSheet({...})`로; 컴포넌트 코드는 그대로입니다. `StyleSheet.flatten`, `StyleSheet.hairlineWidth`, `StyleSheet.absoluteFill`은 계속 `react-native`에서 씁니다.
2. **themed sheet** — 객체를 factory로 감싸고 theme 상수를 `t.…`로 바꾼 뒤, 그 sheet를 읽는 각 함수 컴포넌트 최상위에 `const s = useStyles(styles)`를 넣고 `styles.x`를 `s.x`로 바꿉니다. 빠뜨린 읽기는 전부 **컴파일 에러**입니다 — themed sheet에는 style 키가 없으므로 컴파일러가 체크리스트가 됩니다.
3. **class component** — 위의 `ThemeContext` + `resolveStyles`.
4. **컴포넌트가 아닌 콜백**(`renderItem`, `screenOptions` 등) — `useStyles`를 호출하는 컴포넌트로 추출하거나, 부모가 sheet를 선택해 prop으로 내려보냅니다(prop 타입은 `StylesOf<typeof styles>`).

## API 레퍼런스

### `stylo-native` (main entry)

함수와 컴포넌트:

- `createStyleSheet(sheet)` → 같은 객체 — static sheet; `StyleSheet.create` 의미론이며 variant 키는 함수가 됩니다.
- `createStyleSheet((t: StyloTheme) => sheet)` → `ThemedSheet<…>` — themed sheet; factory는 theme별로 lazy 실행되고 결과는 theme별로 캐시됩니다.
- `variants({ base?, axes, defaults? })` → `VariantDecl<A>` — sheet 안의 variant 키를 선언합니다.
- `defineThemes(themes, initialName)` → `{ handles, store }` — 앱의 theme을 정확히 1회 등록합니다. `handles[name]`은 `ThemeHandle`, `store`는 `ThemeStore`입니다.
- `createTheme(theme, name?)` → `ThemeHandle` — `defineThemes` 이후 동적 theme을 만듭니다.
- `releaseTheme(handle)` → `boolean` — 동적 theme을 해제합니다. initial·current theme이면 `false`입니다.
- `useStyles(sheet)` → themed sheet면 현재 theme의 sheet, static sheet면 그 자신.
- `useTheme()` → `StyloTheme` — 현재 theme 객체(Provider가 없으면 initial theme).
- `<ThemeProvider store={store}>` / `<ThemeProvider theme={handle}>` / `<ThemeProvider>` — root bridge, scoped theme, 상위 상속.
- `ThemeContext` — class component용 `Context<ThemeHandle | null>`.

타입:

- `StyloTheme` — 앱의 theme shape로 augment하는 interface.
- `Style` — `ViewStyle | TextStyle | ImageStyle`.
- `Args<A>` — 축에서 파생되는 variant 함수의 인자 객체.
- `VariantDecl<A>` — `variants()`의 반환 타입.
- `VariantFn<A>` — 해석 후 variant 키가 되는 호출 가능 타입.
- `VariantFnOf<D>` — 주어진 `VariantDecl`에 대한 `VariantFn`.
- `Resolve<S>` — variant 선언을 variant 함수로 바꾼 sheet 타입.
- `SheetInput` — static sheet가 받는 shape.
- `ValidSheet<S>` — 잘못 쓴 style 키를 컴파일 에러로 만드는 factory 반환 타입.
- `ThemedSheet<R>` — 불투명한 themed sheet. `R`이 `useStyles`의 반환 타입입니다.
- `StylesOf<D>` — prop용 해석 결과 타입: `ThemedSheet<R>`이면 `R`, static sheet면 그 자신.
- `ThemeHandle` — `{ readonly name: string | null; readonly theme: StyloTheme; readonly released: boolean }`.
- `ThemeStore<N>` — `{ readonly initial: ThemeHandle; get(): ThemeHandle; set(next: N | ThemeHandle): void; subscribe(listener: (h: ThemeHandle) => void): () => void }`. `get()`은 비-React 코드용이며 렌더 중에는 쓰지 않습니다.
- `ThemeProviderProps` — Provider 세 형태의 판별 유니언.

### `stylo-native/core` (React import 없음)

위에서 hook·컴포넌트가 아닌 것 전부 — `createStyleSheet`, `variants`, `defineThemes`, `createTheme`, `releaseTheme`와 모든 타입 — 에 더해:

- `resolveStyles(sheet, handle)` → 그 handle의 sheet — class component와 비-React 코드가 쓰는 non-hook 선택기. `useStyles`와 같은 캐시를 읽습니다.
- `prewarm(handle, sheets?)` → `void` — theme별 sheet를 미리 build해(`sheets` 생략 시 살아 있는 sheet 전부) 그 theme으로의 첫 전환이 캐시 hit이 되게 합니다. variant 조합은 미리 채우지 않습니다. 첫 paint 이후 idle에서 호출하세요. **`stylo-native/core`에서만 export됩니다.**

`__` 접두 함수(`__resetForTests`, `__setDedupe`)는 라이브러리 자체 테스트·벤치마크용이며 지원되는 API가 아닙니다.

## 라이선스

MIT

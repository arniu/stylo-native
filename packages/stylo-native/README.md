# stylo-native

`StyleSheet.create`와 같은 정적 sheet, theme 전용 hook(`useStyles`), 선언형 variants를 pure JS로 제공하는 React Native 스타일 라이브러리(prototype). 설계 문서는 `docs/design/README.md`.

```ts
import { createStyleSheet, defineThemes, ThemeProvider, useStyles, variants } from 'stylo-native';

export const { handles, store } = defineThemes({ light, dark }, 'light'); // 앱에서 1회, module scope

const styles = createStyleSheet((t) => ({
  card: { backgroundColor: t.colors.card },
  button: variants({ axes: { tone: { primary: { backgroundColor: t.colors.accent } } } }),
}));

function Card() {
  const s = useStyles(styles);
  return <View style={s.card} />;
}
```

## 요구사항

- `react`, `react-native >= 0.82`(peer). native 코드 없음 → `npx expo install stylo-native`로 그대로 설치된다.
- **`__DEV__` 전역이 정의돼 있어야 한다.** 라이브러리는 dev/release 분기를 `__DEV__` 리터럴로 직접 읽는다(Metro가 인라인·상수 접기하여 release 번들에서 dev 전용 코드를 제거하기 위함). Metro(RN CLI, Expo)·`@react-native/jest-preset`·`jest-expo`는 이를 정의한다. **Metro 밖에서 react-native-web으로 쓸 때(webpack, Next.js, Vite 등)는 번들러의 define 기능으로 `__DEV__`를 직접 정의해야 한다**(예: webpack `DefinePlugin({ __DEV__: JSON.stringify(process.env.NODE_ENV !== 'production') })`, Vite `define: { __DEV__: ... }`). 정의하지 않으면 모듈 로드 시 `ReferenceError: __DEV__ is not defined`가 난다.
- theme 타입은 module augmentation으로 선언한다(`declare module 'stylo-native' { interface StyloTheme extends AppTheme {} }`).

## 엔트리

- `stylo-native`: `createStyleSheet`, `variants`, `defineThemes`, `createTheme`, `releaseTheme`, `useStyles`, `useTheme`, `ThemeProvider`, `ThemeContext`, 타입.
- `stylo-native/core`: React import 없는 core(`resolveStyles`, `prewarm`, `__resetForTests` 포함).

## 제약(요약)

- `defineThemes`는 앱에서 정확히 1회, module scope. 그 전에 themed sheet를 해석하면 dev에서 throw(W25).
- SSR(react-native-web)에서는 request-scoped `<ThemeProvider theme={handle}>`만 쓰고 `store.set`을 호출하지 않는다.
- dev 메시지(W1~W25)·release 동작 차이는 `docs/design/phase4-public-api.md` §7.5와 `docs/design/phase6-report.md`를 본다.

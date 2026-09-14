// `stylo-native/core` — React import 없음. react-native는 ./rn.ts 한 모듈에서 StyleSheet만.
export { createStyleSheet, resolveStyles } from './sheet';
export { variants } from './variants';
export { defineThemes, createTheme, releaseTheme, prewarm } from './theme';
export { __resetForTests } from './global';
export { __setDedupe } from './dedupe';
export type { ThemedSheet, ThemeHandle } from './global';
export type {
  StyloTheme,
  Style,
  Args,
  VariantDecl,
  VariantFn,
  VariantFnOf,
  Resolve,
  SheetInput,
  ValidSheet,
  StylesOf,
  ThemeStore,
} from './types';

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

import { hasModuleHot } from './env';
import { G } from './global';
import { VERSION } from './version';
/** 진단용(버전·registry 버전·module.hot 감지·live definition 수). 공개 API 아님. @internal */
export function __devInfo(): { version: string; registryVersion: string; hasModuleHot: boolean; liveDefinitions: number } {
  return {
    version: VERSION,
    registryVersion: G.version,
    hasModuleHot: hasModuleHot(),
    liveDefinitions: G.definitions.length,
  };
}

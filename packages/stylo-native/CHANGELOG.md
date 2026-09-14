# Changelog

All notable changes to `stylo-native` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 1.0.0 - 2026-09-14

### Removed

- Structural dedupe of theme-independent style objects across themes (the `canonical` slot comparison in the build path and the `__setDedupe` benchmark switch on `stylo-native/core`). Re-judged on a physical iPhone release build (`ios-device-release`) with the static-90% sheet scenario (S9): dedupe on vs off stayed within noise, so the code is removed rather than kept behind a switch. Each theme now registers its own style objects via one `StyleSheet.create` per build; key order across themes is unchanged.

## 0.1.0 - 2026-09-14

Initial public release.

### Added

- Static sheets: `createStyleSheet(object)` keeps the `StyleSheet.create` mental model — declare at module scope, render plain `View`/`Text`.
- Themed sheets: `createStyleSheet((theme) => object)` resolved per theme through `useStyles(sheet)`, with per-theme caching owned by the sheet definition.
- Declarative variants: `variants({ base, axes, defaults })` inside a sheet, typed per axis, called as `styles.key({ axis: value })` with each combination built once; the `pressed` axis is opt-in for `Pressable` style callbacks.
- Theme store and Provider: `defineThemes({ ... })` returns `{ handles, store }`; `ThemeProvider` takes a `store` (root), a `theme` handle (scoped, no subscription), or no prop (nested, inherits the parent handle); `useTheme()` and `ThemeContext` expose the current handle; `store.set`/`store.subscribe` drive global switches from app code.
- Dynamic themes: `createTheme(theme, name?)` / `releaseTheme(handle)` for themes created at runtime.
- Dev diagnostics: dev-only warnings (`W1`–`W26`) and throws for misuse; removed from the release path by `__DEV__` branches.
- Dual CJS + ESM build with TypeScript declarations; `exports` for `.`, `./core` and `./package.json`; `sideEffects: false`; no runtime dependencies or install scripts.
- `stylo-native/core` entry with no React import: the non-hook API plus `resolveStyles(sheet, handle)` and `prewarm(handle, sheets?)`.
- Peer dependencies `react` (`*`) and `react-native` (`>=0.82`, New Architecture only).
- README in English and Korean.

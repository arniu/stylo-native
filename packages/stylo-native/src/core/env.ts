// dev/release 분기는 각 모듈에서 `__DEV__`를 직접 읽는다(Metro·RN Jest preset이 정의, 다른 번들러는 DefinePlugin 등으로 정의해야 함).
/** Metro dev(HMR)에서만 true. Jest/Node/ESM에서는 false (Phase 3 §4.3, V4). */
export function hasModuleHot(): boolean {
  try {
    return (
      typeof module !== 'undefined' &&
      module != null &&
      (module as unknown as { hot?: unknown }).hot != null
    );
  } catch {
    return false;
  }
}

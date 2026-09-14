// dev/release 분기는 각 모듈에서 `__DEV__`를 직접 읽는다(Metro·RN Jest preset이 정의, 다른 번들러는 DefinePlugin 등으로 정의해야 함).
/** Metro dev(HMR)에서만 true. Jest/Node/ESM에서는 false. defineThemes 재실행을 HMR과 실수(W8)로 구분하는 유일한 기준. */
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

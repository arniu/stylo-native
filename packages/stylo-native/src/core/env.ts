// dev/release 분기 플래그. Metro는 __DEV__와 process.env.NODE_ENV를 리터럴로 인라인하므로
// release 번들에서 `if (DEV)` 블록은 dead code로 제거된다(Phase 5 게이트에서 번들 grep으로 확인).
export const DEV: boolean =
  typeof __DEV__ === 'boolean' ? __DEV__ : process.env.NODE_ENV !== 'production';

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

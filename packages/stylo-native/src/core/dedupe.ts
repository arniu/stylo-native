// Phase 3 §4.1 구조적 dedupe: 깊이 ≤ 2, 함수 제외.
// Phase 6 H4 측정용 최소 스위치(cold path 전용: buildSheet·fillEntry의 canonical 비교만 건너뛴다. hot path 불변).
let dedupeEnabled = true;
/** @internal */
export function isDedupeEnabled(): boolean {
  return dedupeEnabled;
}
/** 벤치마크 전용(H4 dedupe on/off). 공개 API 아님. @internal */
export function __setDedupe(on: boolean): void {
  dedupeEnabled = on;
}
function isPlainOrArray(v: unknown): v is Record<string, unknown> | unknown[] {
  if (typeof v !== 'object' || v === null) return false;
  if (Array.isArray(v)) return true;
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
}

/** a === b면 true. 둘 다 객체·같은 own-key 수·각 키 ===. 값이 plain object/배열이면 한 단계만 더. 함수 값이 있으면 false. @internal */
export function shallowEq2(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false;
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const ka = Object.keys(ao);
  const kb = Object.keys(bo);
  if (ka.length !== kb.length) return false;
  for (let i = 0; i < ka.length; i++) {
    const k = ka[i];
    const va = ao[k];
    const vb = bo[k];
    if (typeof va === 'function' || typeof vb === 'function') return false;
    if (va === vb) continue;
    if (!isPlainOrArray(va) || !isPlainOrArray(vb)) return false;
    const aa = Array.isArray(va);
    if (aa !== Array.isArray(vb)) return false;
    if (aa) {
      const x = va as unknown[];
      const y = vb as unknown[];
      if (x.length !== y.length) return false;
      for (let j = 0; j < x.length; j++) if (x[j] !== y[j]) return false;
    } else {
      const x = va as Record<string, unknown>;
      const y = vb as Record<string, unknown>;
      const kx = Object.keys(x);
      const ky = Object.keys(y);
      if (kx.length !== ky.length) return false;
      for (let j = 0; j < kx.length; j++) {
        const k2 = kx[j];
        if (typeof x[k2] === 'function' || !(k2 in y) || x[k2] !== y[k2]) return false;
      }
    }
  }
  return true;
}

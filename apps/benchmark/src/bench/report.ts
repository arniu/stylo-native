// 결과 노출: console.log 한 줄(Metro/logcat/os_log) + 화면 버퍼 + (EXPO_PUBLIC_BENCH_HOST가 있으면) HTTP POST → scripts/collect.mjs serve
const HOST = process.env.EXPO_PUBLIC_BENCH_HOST; // 예: 192.168.0.10:8765 (번들 시점에 인라인)
const listeners = new Set<(lines: readonly string[]) => void>();
export const lines: string[] = [];

export function emit(line: string): void {
  console.log(line);
  lines.push(line);
  listeners.forEach((l) => l(lines));
  if (HOST) {
    fetch(`http://${HOST}/bench`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: line }).catch(() => {});
  }
}
export function subscribe(l: (lines: readonly string[]) => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
export const benchHost = HOST ?? null;

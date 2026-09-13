// Phase 3 §2.1~§2.3: 전역 슬롯 G, ThemedSheet(런타임 brand 클래스), ThemeHandle.
import { VERSION } from './version';
import type { StyloTheme } from './types';
import type { DefMeta, DevState, StyloGlobal, ThemeSlot } from './internal';

/**
 * createStyleSheet(factory)의 반환. style 키에 타입으로 도달 불가. useStyles / resolveStyles만 R을 꺼낸다.
 * (Phase 3의 ThemedDef 그 자체. 공개 선언 이름은 ThemedSheet — Phase 4 §8 #13)
 */
export class ThemedSheet<R> {
  // 타입 전용 brand. 초기화자 없는 타입 전용 필드는 Babel TS 플러그인(allowDeclareFields=false)이 제거 → 런타임 필드 없음(4필드 고정 shape)
  private readonly __stylo!: R;
  // 공개 phantom(Phase 4 §8 #8 대안): 선언 emit에서 private 멤버의 타입이 소거되어 R 분산이 사라지므로(V13(iii) 확인) 공변 R을 공개 optional 필드로 남긴다. 초기화자 없음 → 런타임 필드 없음.
  readonly __r?: R;
  /** @internal */ readonly factory: (t: StyloTheme) => object;
  /** @internal */ readonly slots: Array<ThemeSlot | undefined>;
  /** @internal */ canonical: ThemeSlot | undefined;
  /** @internal */ meta: DefMeta | undefined;
  private constructor(factory: (t: StyloTheme) => object) {
    this.factory = factory;
    this.slots = [];
    this.canonical = undefined;
    this.meta = undefined;
  }
}

/** 고정 필드 순서 → 모든 handle이 같은 hidden class. */
export class ThemeHandle {
  /** @internal */ readonly i: number;
  readonly name: string | null;
  /** 사용자 객체 그대로(복사·freeze 없음) */
  readonly theme: StyloTheme;
  /** releaseTheme 이후 true */
  readonly released: boolean;
  private constructor(i: number, name: string | null, theme: StyloTheme) {
    this.i = i;
    this.name = name;
    this.theme = theme;
    this.released = false;
  }
}

/** @internal */
export function newDevState(): DevState {
  return {
    providerMountedOnce: false,
    themedRenderedOnce: false,
    defConstructions: 0,
    liveCreated: 0,
    warned: new Set(),
    warnedObjects: new WeakMap(),
    lastRaw: new WeakMap(),
    createdHandles: new WeakSet(),
    defIds: new WeakMap(),
    staticSeq: 0,
  };
}

const KEY = Symbol.for('stylo-native/1');
const host = globalThis as unknown as Record<symbol, StyloGlobal | undefined>;

function createGlobal(): StyloGlobal {
  return {
    nextIndex: 0,
    freeIndices: [],
    definitions: [],
    pushesSinceSweep: 0,
    store: undefined,
    context: undefined,
    ThemedDef: ThemedSheet as unknown as StyloGlobal['ThemedDef'],
    ThemeHandle: ThemeHandle as unknown as StyloGlobal['ThemeHandle'],
    version: VERSION,
    dev: __DEV__ ? newDevState() : null,
  };
}

let existing = host[KEY];
if (existing === undefined) {
  existing = host[KEY] = createGlobal();
} else if (__DEV__ && existing.dev !== null && existing.version !== VERSION) {
  // W18
  const tag = 'W18:' + existing.version + ':' + VERSION;
  if (!existing.dev.warned.has(tag)) {
    existing.dev.warned.add(tag);
    console.warn(
      `[stylo] Two copies of stylo-native are loaded (${existing.version}, ${VERSION}). They share one registry; align the versions.`,
    );
  }
}

/** 로드 시 1회 캡처. hot path는 symbol 키를 읽지 않는다. @internal */
export const G: StyloGlobal = existing;

/** @internal */
export const allocIndex = (): number =>
  G.freeIndices.length !== 0 ? G.freeIndices.pop()! : G.nextIndex++;

/** 순회하면서 dead ref를 제자리에서 걷어낸다(cold path 전용). @internal */
export function forEachLiveDef(fn: (def: ThemedSheet<unknown>) => void): void {
  const defs = G.definitions;
  let w = 0;
  for (let r = 0; r < defs.length; r++) {
    const ref = defs[r];
    const def = ref.deref();
    if (def === undefined) continue;
    defs[w++] = ref;
    fn(def);
  }
  defs.length = w;
  G.pushesSinceSweep = 0;
}

const SWEEP_EVERY = 64; // 정책값

/** createStyleSheet(factory) 내부. raw 인스턴스(Proxy 아님)를 감싸 push. @internal */
export function registerDef(def: ThemedSheet<unknown>): void {
  G.definitions.push(new WeakRef(def));
  if (++G.pushesSinceSweep >= SWEEP_EVERY) forEachLiveDef(noop);
}
function noop(): void {}

/** Jest 전용. G의 카운터·free list·definitions·store 초기화(클래스·Context·version은 유지). */
export function __resetForTests(): void {
  G.nextIndex = 0;
  G.freeIndices = [];
  G.definitions = [];
  G.pushesSinceSweep = 0;
  G.store = undefined;
  G.dev = __DEV__ ? newDevState() : null;
}

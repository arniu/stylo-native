# Phase 3 — stylo-native 내부 자료구조 설계

작성일 2026-09-13. 입력: `research/phase1-facts.md`, `phase2-synthesis.md`, `phase2-architecture-A.json`, `phase2-architecture-D.json`, `phase2-review-notes.txt`, `phase2-attacks.json`, `phase3-brief.md`. 구현 코드 없음(TS 시그니처 + 짧은 의사코드만). 표기 규율: **[fact]** = Phase 1/2에서 소스로 검증된 것, **[H<n>]** = 측정 안 된 수치·성능 주장(측정 방법 부록), **[검증 필요]** = Phase 2에서 FLAGGED되었거나 이 설계가 새로 의존하는 미검증 가정.

## 핵심 요약

1. identity는 `ThemedDef` 인스턴스 자체. 캐시 경로는 `def.slots[h.i] → ThemeSlot{handle, sheet, tables}`. 전역 style ID registry 없음.
2. 동적 theme(v1 포함) 때문에 theme index는 프로세스 전역 단조 카운터 + LIFO free list로 **재사용**한다(확정). 재사용 때문에 hot path의 `slot.handle === h` 비교는 dev 단언이 아니라 정합성 조건이다(Phase 2 결론에서 바뀐 점).
3. `releaseTheme(h)`는 전역 `G.definitions`(`WeakRef` 원소 배열, 순회 시 dead ref sweep)의 live def를 돌며 해당 slot을 비운다. `initial`/`current` handle은 `false` 반환 + dev error(확정). 해제된 handle로 선택하면 캐시에 쓰지 않는 detached build + dev `console.error` 1회(확정).
4. release hot path(`useStyles` themed 경로): InstanceOf 1, `useContext` 호출 1, IC'd GetById 4, uint32 GetByVal 1, `===` 3, 라이브러리 할당 0. Proxy/getter/Symbol 키/Map/computed string 키 없음. 유일한 computed string 읽기는 variant 호출 내부의 `args[axis]`·`ord[value]`(H3, positional overload 확장 지점 확보).
5. variant table은 mixed-radix 정수 index, entry는 index별 lazy 생성, boolean axis는 `false` 브랜치 `{}` 합성·기본값 false. `StyleSheet.create`에는 plain style 객체만 넘긴다(함수·marker·배열은 절대 안 넘김).
6. dedupe: canonical = 레지스트리 initial theme의 slot(없으면 그것부터 build), 깊이 ≤ 2 구조 비교, 함수 제외, 기본 on(H4 게이트).
7. dev Proxy는 `createStyleSheet(factory)` 반환값만 감싼다. allowlist 밖 문자열 키 → `console.error` 1회 + `undefined`, symbol 키 통과, non-throwing, release에는 존재하지 않음.
8. `globalThis[Symbol.for('stylo-native/1')]` 슬롯 하나에 카운터·free list·definitions(WeakRef)·store·Context·`ThemedDef` 클래스를 공유(패키지 중복 설치·레지스트리 2개·HMR). HMR은 handle을 rebind하지 않고 새 handle을 발급하고 옛 handle을 release한다.
9. 타입: private 멤버 class brand, `S & SheetInput`(static)·`S & ValidSheet<S>`(factory)로 StyleSheet.create 수준의 오타 검출 복구, `VariantFnOf<D>` 단일 alias가 positional overload 확장 지점.
10. 수치는 전부 가설(H1~H12, 부록). 검증 필요 12항목(§7), 사용자 결정 4개 확정(§8).

---

## 1. 객체 소유 그래프

### 1.1 존재하는 객체와 소유자

| 객체 | 생성 시점 | 소유자(명시 없으면 strong ref) | 수명 | identity 안정성 |
|---|---|---|---|---|
| `StyloGlobal` (이하 `G`) | 첫 core 모듈 로드 | `globalThis[Symbol.for(...)]` | 프로세스 | 영구. 모듈 로드 시 1회 `const G`에 캡처 |
| static sheet | `createStyleSheet(obj)` | 사용자 모듈 | 모듈 | 사용자 객체 그대로 [fact C1]. variants는 marker만 in-place 교체 |
| `ThemedDef` | `createStyleSheet(factory)` | 사용자 모듈(strong) + `G.definitions`(**WeakRef**) | 사용자 모듈이 놓으면 GC 가능(HMR·S22 오용 포함, §4.3) | 영구. dev에서는 Proxy로 감싼 참조 |
| `ThemeStore` | `defineThemes` 1회 | `G.store` | 프로세스 | 영구. HMR 재정의는 내용만 갱신 |
| `ThemeHandle` | `defineThemes` / `createTheme` | `store._names` 또는 사용자 코드 | 생성 → `releaseTheme` | 불변(`released`만 예외). index는 release 후 재사용 |
| `ThemeSlot` | 첫 선택(`buildSlot`) | `def.slots[h.i]` | `releaseTheme`/HMR 재정의까지 | `sheet` identity 안정 |
| sheet 컨테이너·style 객체·variant closure | `buildSlot` | slot / `sheet[k]` | slot과 동일 | 동일. dedupe 키는 canonical 객체 공유 |
| `VariantTable` / entries | table은 `buildSlot`, entry는 첫 호출 | closure + `slot.tables` | slot | entry identity 안정 |
| `DefMeta` / `VariantShape` | 첫 `buildSlot` | `def.meta` | def | 불변, theme 독립 |
| React Context 객체 | adapter 첫 로드 | `G.context` | 프로세스 | 영구 |
| Provider state(handle) | Provider mount | React fiber | Provider | `store.set`/HMR 재정의 시만 교체 |

원칙: hot path가 읽는 것은 `def`(module const), `h`(Context 값), `def.slots`, slot 필드뿐이다. 가변 전역(`store._current`)은 렌더 중 절대 읽지 않는다.

### 1.2 시점별 참조 흐름

- **module init** — `defineThemes`가 `G.store`와 named handle을 만든다(index = `allocIndex()`). `createStyleSheet(factory)`는 `ThemedDef{factory, slots: [], canonical: undefined, meta: undefined}`를 만들고 `new WeakRef(def)`를 `G.definitions`에 push한다(정책값 64번째 push마다 dead ref sweep). factory는 호출되지 않으므로 theme 모듈과 sheet 모듈의 import 순서는 무관. static 형태는 `StyleSheet.create` 경로 그대로.
- **첫 선택** — `useStyles(def)`: `def.slots[h.i]`가 `undefined` → `buildSlot(def, h)`(§2.6)가 동기적으로 slot을 쓰고 `sheet`를 반환한다. 같은 렌더 패스의 두 번째 소비자는 hit. StrictMode 이중 호출도 hit(idempotent).
- **렌더 읽기** — `s.card`는 slot이 살아있는 동안 같은 객체 → Fabric `prevProp === nextProp` 1회 [fact]. `[s.card, cond && s.row, style]`은 payload가 null인 동안 요소별 bailout [fact C2].
- **theme 전환** — `store.set(next)` → 리스너 → root Provider `setState(handle)` → Context 값(handle) 교체 → 소비자만 재렌더(memo 통과) [fact]. 소비자는 `slots[next.i]`(없으면 lazy build)를 받는다. 이전 slot은 살아있어 즉시 되돌리기 가능.
- **variant 호출** — `s.button(args)`는 closure가 소유한 `table.entries[idx]`를 돌려준다. entry가 없으면 그 자리에서 1회 생성(`fillEntry`). 반환 identity는 (def, handle, idx)당 고정.
- **theme release** — `releaseTheme(h)`: `G.definitions`를 순회하며 `deref()`가 `undefined`인 ref는 그 자리에서 제거(sweep)하고, live def마다 `def.slots[h.i].handle === h`인 slot을 `undefined`로, `h.released = true`, `h.i`를 `G.freeIndices`에 push. sheet·table·closure는 아직 mount된 소비자의 `memoizedProps`가 놓아줄 때(재렌더/unmount) GC된다. 즉 release는 "새 선택을 막고 참조를 끊는다"이지 즉시 회수가 아니다.
- **HMR** — theme 모듈 재실행: `defineThemes`가 `G.store`를 발견하면 **재정의**(§4.3): 이름별 새 handle 발급, 옛 handle release, `_current`를 이름으로 이어붙임(`module.hot` 있을 때만). sheet 모듈 재실행: 새 `ThemedDef` push, 옛 것은 소비자 재렌더 후 unreferenced → GC → 다음 sweep에서 ref 제거(§4.3). 컴포넌트 모듈: 라이브러리 관여 없음.

---

## 2. core 자료구조 (TS interface)

### 2.1 전역 슬롯

```ts
// globalThis[Symbol.for('stylo-native/1')] — major 버전당 하나.
// core/adapter의 모든 모듈 인스턴스는 로드 시 1회 읽어 `const G`에 캡처한다. hot path는 symbol 키를 읽지 않는다.
interface StyloGlobal {
  nextIndex: number;                    // 단조 증가. 절대 감소하지 않음
  freeIndices: number[];                // releaseTheme가 push, allocIndex가 pop (LIFO → 낮은 index 재사용, slots 배열 밀집 유지)
  definitions: WeakRef<ThemedDef<unknown>>[]; // 확정. raw 인스턴스(Proxy 아님)를 감싸 push. WeakRef는 New Arch(RN ≥ 0.75)·Node 가용 [fact C9]; FinalizationRegistry 미사용
  pushesSinceSweep: number;             // 정책값 64에 도달하면 sweep 후 0
  store: ThemeStore | undefined;        // defineThemes가 1회 생성
  context: unknown;                     // React Context 객체. adapter가 lazy 생성; 중복 copy는 재사용
  ThemedDef: ThemedDefCtor;             // brand 클래스. 첫 로더가 등록, 이후 로더는 채택 → 중복 copy에서도 instanceof 성립
  version: string;                      // dev: 로더 간 버전 불일치 console.warn 1회
  dev: DevState | null;                 // release 빌드에서는 null
}
interface DevState {
  providerMountedOnce: boolean;         // zero-subscriber 경고 arming (S12)
  defConstructions: number;             // 정책값 500 초과 시 "render 안에서 createStyleSheet?" 경고 (S22)
  warned: Set<string>;                  // 1회 경고 키
}
const allocIndex = (): number => G.freeIndices.length !== 0 ? G.freeIndices.pop()! : G.nextIndex++;
function forEachLiveDef(fn: (def: ThemedDef<unknown>) => void): void;   // 순회 + in-place sweep(§2.7). cold path 전용
```

`G.definitions`가 WeakRef인 이유(확정): 사용자 모듈이 def를 놓으면(HMR 교체, render 안 `createStyleSheet` 오용 S22) def와 slot·table이 함께 GC된다. strong 배열이면 S22가 release 누수, HMR은 dev 세션 내내 잔류였다. sweep은 cold path(`releaseTheme`·`prewarm(h)`·64번째 push)에서만 돌고 "이미 수집된 ref 제거"만 하므로 GC 시점과 무관하게 정확하다.

### 2.2 ThemeHandle · ThemeStore · 레지스트리

```ts
class ThemeHandle {                     // 고정 필드 순서 → 모든 handle이 같은 hidden class (h.i / h.released 읽기가 단형 IC)
  readonly i: number;                   // slot index. 살아있는 handle 간 유일. release 후 재사용됨
  readonly name: string | null;         // defineThemes / createTheme(obj, name)의 이름, 익명이면 null
  readonly theme: StyloTheme;           // 사용자 객체 그대로(복사·freeze 안 함). factory 입력. dev: initial theme와 key-set 동일성 검사(1단계 재귀)
  released: boolean;                    // releaseTheme만 true로 씀. hot path에서는 읽지 않음(miss 경로·store.set에서만)
}

interface ThemeStore {
  readonly initial: ThemeHandle;        // no-Provider fallback과 dedupe canonical 기준. releaseTheme → false + dev error(확정). HMR 재정의 시 새 initial로 교체
  get(): ThemeHandle;                   // 라이브러리는 렌더 중 호출하지 않는다 (bridge의 useState 초기값·post-subscribe 재확인만)
  set(next: string | ThemeHandle): void;// released handle → dev console.error, 무시. 동일 handle → no-op. 리스너에 handle 전달
  subscribe(l: (h: ThemeHandle) => void): () => void;
  // 내부(cold path 전용 — Map/Set은 hot path에 없음)
  _current: ThemeHandle;
  _names: Map<string, ThemeHandle>;
  _listeners: Set<(h: ThemeHandle) => void>;
}

function defineThemes<T extends Record<string, StyloTheme>>(
  themes: T, initial: keyof T & string,
): { handles: { readonly [K in keyof T]: ThemeHandle }; store: ThemeStore };
function createTheme(theme: StyloTheme, name?: string): ThemeHandle;  // G.store 필수(없으면 dev throw). index = allocIndex(). 이름 중복 → dev throw
function releaseTheme(h: ThemeHandle): boolean;                       // §2.7
function prewarm(h: ThemeHandle, defs?: ReadonlyArray<ThemedSheet<unknown>>): void;  // defs 생략 시 G.definitions의 live def 전부(sweep 겸함)
```

**index 재사용 근거(확정: LIFO free list 재사용).** 두 대안을 비교했다. (a) 단조 발급만(재사용 없음): hot path에서 소유권 비교가 필요 없지만(Phase 2 attacker의 제안), 색상 슬라이더처럼 theme를 초당 수십 개 만들고 버리는 v1 요구 아래 `slots.length`가 역대 최대 index로 무한 성장한다 — 모든 def가 O(역대 theme 수) 메모리를 지불하고, Hermes가 홀이 많은 배열을 어느 시점에 sparse 저장으로 전환하는지도 미확인이다[검증 필요 V5]. (b) LIFO free list 재사용: `slots.length`가 **동시에 살아있는** theme 수의 최대값으로 유계. 대가는 index가 다른 handle에 재배정될 수 있으므로 hot path에서 `slot.handle === h`(IC'd 읽기 1 + 비교 1)가 정합성 조건이 된다는 것. 우선순위 2(allocation/memory)가 무계 성장을 허용하지 않으므로 (b)를 택한다. 추가 비용은 [H10]으로 측정.

**정합성 불변식.** (i) 한 index는 동시에 하나의 live handle에만 속한다. (ii) `releaseTheme`는 index를 free list에 넣기 전에 모든 live def(`deref()` 가능한 것)의 해당 slot을 비운다. def는 생성 시 항상 등록되고, 이미 수집된 def는 소비자가 없으므로 비울 slot도 없다. (iii) 해제된 handle `h`로 `slots[h.i]`를 읽으면 다른 theme의 slot일 수 있으므로 `slot.handle === h`를 검사하고, 실패 시 `h.released`를 보고 detached build로 간다(§2.6, 확정).

### 2.3 ThemedDef · DefMeta

```ts
class ThemedDef<R> {
  private declare readonly __stylo: R;          // 타입 전용 brand (declare → 런타임 필드 없음). private → nominal; spread 시 소실 (§5)
  readonly factory: (t: StyloTheme) => object;
  readonly slots: Array<ThemeSlot | undefined>; // index = handle.i. holey 허용. delete 금지(undefined 대입만)
  canonical: ThemeSlot | undefined;             // === slots[G.store.initial.i]. release/HMR 재정의 시 undefined
  meta: DefMeta | undefined;                    // 첫 build에서 확정, theme 독립
}
interface DefMeta {
  readonly keys: readonly string[];             // factory 결과의 own key 순서(모든 theme에서 동일해야 함 — dev 검사)
  readonly kind: readonly (0 | 1 | 2)[];        // keys와 평행. 0 plain style, 1 variant, 2 function(escape hatch)
  readonly shapes: readonly VariantShape[];     // variant 키만, keys 순서대로
}
```

`R`은 `Resolve<S>`이며 런타임에는 `slot.sheet`의 형태다. def 인스턴스는 필드 4개의 고정 shape → `def.slots` 읽기가 단형 IC.

### 2.4 ThemeSlot

```ts
interface ThemeSlot {
  readonly handle: ThemeHandle;                 // 소유 handle. hot path 정합성 비교 + releaseTheme 소유권 확인
  readonly sheet: object;                       // R. plain 키: create 통과 객체 또는 canonical 공유 객체; variant 키: closure; function 키: 그대로.
                                                //    컨테이너는 dev에서 Object.freeze (Reanimated freezeObjectInDev 회피, S18)
  readonly tables: readonly VariantTable[];     // meta.shapes와 평행. sheet 열거로 도달 불가(closure 내부)
}
```

theme 객체가 아니라 **handle**을 저장하는 이유: `createTheme(sameObj)`를 두 번 부르면 handle 2개가 같은 theme 객체를 가리킨다. 캐시 키는 handle이므로 theme 객체 identity로 비교하면 두 handle이 하나의 slot을 두고 ping-pong한다.

### 2.5 VariantShape · VariantTable

```ts
interface VariantDecl<A extends Axes> {         // variants() 반환 marker. factory 안에서 theme마다 새로 생성됨
  readonly __v: 1; readonly base?: Style; readonly axes: A; readonly defaults?: Args<A>;
}
interface VariantShape {                        // def당 variant 키당 1개. theme 독립 (canonical build에서 파생, 다른 theme의 decl은 dev에서 shape 동일성 검사)
  readonly axes: readonly string[];             // 선언 순서 = Object.keys(decl.axes) (문자열 키 삽입 순서 보장)
  readonly isBool: readonly boolean[];          // 선언 키 ⊆ {'true','false'}
  readonly values: readonly (readonly string[])[]; // string axis: 값 목록(ordinal = 위치). bool axis: ['false','true']
  readonly ord: readonly (Record<string, number> | null)[]; // string axis: Object.create(null) 기반 value→ordinal. bool: null
  readonly stride: readonly number[];           // stride[j] = Π_{k>j} card[k], stride[last] = 1
  readonly defaultOrd: readonly number[];       // defaults 반영. bool 기본 0(=false). string 기본: defaults 없으면 0(첫 선언값)
  readonly defaultIndex: number;                // Σ_j defaultOrd[j]·stride[j]
  readonly size: number;                        // Π card. dev: 정책값 256 초과 시 console.warn 1회
}
interface VariantTable {                        // (def, handle, variant 키)당 1개. closure가 소유
  readonly shape: VariantShape;
  readonly base: Style | undefined;             // 이 theme의 base
  readonly axisStyles: readonly (readonly Style[])[]; // [axis][ordinal] → 이 theme의 style. bool 누락 브랜치는 공유 상수 EMPTY({} frozen)
  readonly entries: Array<Style | undefined>;   // length = size, holey, lazy. 배열은 freeze하지 않음(채워야 하므로)
}
```

**index 계산식.** `idx = Σ_j ordinal_j × stride_j`. `ordinal_j`는 bool axis에서 `v === true ? 1 : v === undefined ? defaultOrd[j] : 0`, string axis에서 `v === undefined ? defaultOrd[j] : (ord[j][v] ?? defaultOrd[j])`. `args === undefined`면 즉시 `entries[defaultIndex]`. 모든 피연산자는 작은 정수라 HV32에서도 boxing 없음 [fact: SmallHermesValue].

**boolean 합성.** `deriveShape`에서 axis 키가 `{'true','false'}`의 부분집합이면 bool로 분류하고, 없는 브랜치를 `EMPTY`로 채운다. 기본값은 `defaults[axis] === true`가 아닌 한 false. 그래서 `true`만 선언한 축에 `{disabled: false}`·인자 생략 모두 ordinal 0 = 빈 style이 된다(DX attack "single-branch boolean" 해결). `Args<A>`는 그대로 boolean.

**lazy 채움.**

```
fillEntry(table, idx):
  o = decode(idx)                                  // stride로 축별 ordinal 복원 (cold)
  e = {}; assignAll(e, table.base); for j in axes: assignAll(e, table.axisStyles[j][o[j]])   // 선언 순서, 뒤가 덮어씀
  if table is not canonical's table:
     c = canonicalTable.entries[idx] ?? fillEntry(canonicalTable, idx)  // canonical 같은 index 먼저
     if shallowEq2(e, c): e = c                      // 공유 (이미 create·freeze됨)
  if e is fresh: e = StyleSheet.create({ e }).e     // RNW 등록·dev freeze. 값 하나짜리 객체 (배열은 create에 넘기지 않음)
  table.entries[idx] = e; return e
```

warm path는 `e = entries[idx]; if (e === undefined) e = fillEntry(...)` — 비교 1회 추가, 여전히 uint32 fast path. 렌더된 조합만 생성되므로 Cartesian 폭발(attacks Hermes S7)은 메모리·첫 전환 프레임 모두에서 사라진다.

### 2.6 buildSlot (첫 선택)

```
resolveStyles(def, h):                              // core export. useStyles는 같은 본문을 inline
  slot = def.slots[h.i]
  if (slot !== undefined && slot.handle === h) return slot.sheet
  return buildSlot(def, h)

buildSlot(def, h):
  if (h.released): dev error 1회("released handle rendered"); return buildSheet(def, h, /*store*/ false)   // detached (확정). 매 렌더 재빌드, 캐시 오염 없음
  if (def.canonical === undefined && h !== G.store.initial) buildSlot(def, G.store.initial)               // canonical 결정성 (DX attack "canonical")
  return buildSheet(def, h, true)

buildSheet(def, h, store):
  raw = def.factory(h.theme)                        // dev: try/catch → sheet·theme 이름을 붙여 rethrow (S11/S8b)
  dev: raw가 기존 slot.sheet 또는 이전 raw와 동일 객체면 throw ("factory must return a fresh literal", S23)
  meta = def.meta ?? (def.meta = deriveMeta(raw))   // keys/kind/shapes. dev: 다른 theme면 key·kind·shape 동일성 검사
  plain = {}; tables = []; canon = def.canonical
  for j, k in meta.keys:
    v = raw[k]
    kind 1 → tables.push(makeTable(meta.shapes[...], v))              // entries는 비움
    kind 2 → (그대로)                                                   // escape hatch. 호출 결과는 dev에서 freeze (closure wrapper는 dev 전용)
    kind 0 → if (canon && shallowEq2(v, canon.sheet[k])) v = canon.sheet[k]  else plain[k] = v
  StyleSheet.create(plain)                          // plain style 객체만. 1회. dedupe된 객체는 다시 넘기지 않음
  sheet = {}; for k in meta.keys: sheet[k] = plain/공유/closure/함수   // 라이브러리가 같은 key 순서로 조립 → 같은 def의 모든 theme이 같은 transition chain [H7]
  dev: Object.freeze(sheet)
  slot = { handle: h, sheet, tables }
  if (store): def.slots[h.i] = slot; if (h === G.store.initial) def.canonical = slot
  return sheet
```

`StyleSheet.create`가 보는 것은 plain style 객체뿐이다. Phase 2가 FLAGGED한 "배열/함수에 `StyleSheet.create`" 의존은 이 설계에 없다. 대신 entry 1개짜리 객체 `{e}`를 넘기는 경로가 남는다[검증 필요 V1].

### 2.7 prewarm · releaseTheme

```
forEachLiveDef(fn):                               // 순회하면서 dead ref를 제자리에서 걷어낸다 (cold path)
  w = 0
  for r in G.definitions: def = r.deref(); if (def === undefined) continue; G.definitions[w++] = r; fn(def)
  G.definitions.length = w; G.pushesSinceSweep = 0

registerDef(def):                                 // createStyleSheet(factory) 내부
  G.definitions.push(new WeakRef(def)); if (++G.pushesSinceSweep >= 64) forEachLiveDef(noop)

warm(def, h): s = def.slots[h.i]; if (s === undefined || s.handle !== h) buildSlot(def, h)
prewarm(h, defs):
  defs === undefined ? forEachLiveDef(def => warm(def, h)) : for d in defs: warm(unwrap(d), h)   // unwrap: dev Proxy → raw (§4.2)
  // variant entry는 채우지 않는다(조합을 알 수 없음). 첫 paint 이후 스케줄 권장(문서)

releaseTheme(h):
  if (h.released) return false
  if (h === G.store.initial || h === G.store._current) { dev error; return false }     // 확정: canonical/fallback 기준과 현재 표시 theme 보호
  forEachLiveDef(def => { s = def.slots[h.i]; if (s !== undefined && s.handle === h) def.slots[h.i] = undefined })
  h.released = true
  if (h.name !== null && G.store._names.get(h.name) === h) G.store._names.delete(h.name)
  G.freeIndices.push(h.i); return true
```

### 2.8 동적 theme가 Phase 2 "유한 theme" 가정을 바꾸는 지점

| Phase 2 가정 | 동적 theme 아래 | 자료구조 반영 |
|---|---|---|
| index dense, slots 길이 = theme 수 | 무한 생성·폐기 | free list(§2.1); `slots.length` ≤ 동시 live 최대 |
| 소유권 비교는 dev 단언으로 강등 | index 재배정 → 잘못된 sheet 위험 | `slot.handle === h`를 hot path에 유지(§2.6, H10) |
| eviction 없음, def 열거 불필요 | `releaseTheme`가 모든 def를 찾아야 함 | `G.definitions` WeakRef 배열 + sweep(§2.1, §2.7). 사용자가 놓은 def는 slot과 함께 GC되므로 S22는 누수가 아니라 성능 경고(dev 카운터)로 남는다 |
| canonical = 처음 build된 theme | 아무 theme나 먼저 올 수 있음 | canonical = `store.initial`(먼저 build), `initial` 해제는 `false` + dev error(확정) |
| handle 수명 = 모듈 | 생성/해제가 사용자 코드 | `released` 플래그, detached build(확정), `store.set` 거부. StrictMode 이중 `useMemo`는 미렌더 handle 1개(slot 없음, index 1개) 누수 — 문서화 |
| 메모리 = Σ theme × def | live = Σ_{live h} Σ_{렌더된 def}(sheet + 비공유 style + closure + 채워진 entry) | release 후 소비자 재렌더 시 GC. [H5] 재정의 |

---

## 3. hot path 명세

### 3.1 `useStyles(def)` / `resolveStyles(def, h)` — warm path 연산 전부

| # | 연산 | Hermes 경로 | 비고 |
|---|---|---|---|
| 1 | `def instanceof G.ThemedDef` | InstanceOf(프로토타입 1 hop) | static이면 여기서 `def` 반환, React 미접촉 (S16 DX) [H12] |
| 2 | `useContext(ThemeContext)` | 인터프리터 호출 1 | React 측 ContextDependency 1 + dependencies 1 할당, bailout 시 0 [fact C10] |
| 3 | `h === null` | 비교 | Provider 없음 → `G.store.initial` (가변 `_current`는 절대 아님) |
| 4 | `def.slots` | GetById IC hit | dev에서는 Proxy 트랩(§4.2) |
| 5 | `h.i` | GetById IC hit | handle 단형 |
| 6 | `slots[i]` | GetByVal **uint32 fast path** | 유일한 computed 접근 |
| 7 | `slot !== undefined` | 비교 | |
| 8 | `slot.handle` | GetById IC hit | |
| 9 | `=== h` | 비교 | index 재사용 정합성(§2.2) |
| 10 | `slot.sheet` | GetById IC hit | 반환. 라이브러리 할당 0 |

이후 `s.card`는 사용자 코드의 GetById IC hit(빈도: 같은 def의 모든 theme sheet가 같은 key 순서로 조립됨 → 64키 미만이면 transition chain 공유 [H7]; 64키 이상은 dictionary mode 각자 클래스 → dev 경고).

### 3.2 variant 호출 `s.button(args)` — warm path

`s.button` GetById(사용자) → 호출 1 → `args === undefined ? entries[defaultIndex]` : 축 j마다 `axes[j]`(uint32) → **`args[axes[j]]`(computed string GetByVal, IC 없음)** → bool 분기 또는 **`ord[j][v]`(computed string)** → `idx += o * stride[j]`(uint32 읽기, 정수 산술) → `entries[idx]`(uint32) → `=== undefined` 비교 → 반환. 할당 0(인자 리터럴은 사용자 측이며 React Compiler가 `s`+args로 memoize [fact]). 축당 computed string 읽기 2회가 H3의 구조적 부담이다. 축 ≤ 4 string 값에 대해 `values[j]`를 선형 `===` 스캔하는 대안은 build 시 선택 가능한 구현 세부이며 같은 가설(H3)로 함께 측정한다.

### 3.3 Hermes 느린 경로 배제 확인표 (release)

| 느린 경로 | selector 경로 | variant 호출 | 어디에 있나(cold) |
|---|---|---|---|
| getter/accessor | 없음(전부 data property, class 필드) | 없음 | 없음. dev의 Reanimated freeze가 sheet에 accessor를 심는 것을 컨테이너 freeze로 차단 |
| Proxy | 없음 | 없음 | dev의 def wrapper만 |
| Symbol 키 | 없음(`G`는 로드 시 1회 캡처) | 없음 | 모듈 로드 |
| computed string 키 | 없음 | **있음**: `args[axis]`, `ord[value]` (H3) | `_names.get` (`store.set`) |
| Map/Set | 없음 | 없음 | `_names`, `_listeners`, dev `warned` |
| dictionary mode(64키/delete) | slot/handle/def는 필드 ≤ 5, delete 없음. `slots`는 배열 | table 필드 4, `entries` 배열 | sheet ≥ 64키는 사용자 소관(dev 경고) |
| 할당 | 0 | 0 | build/fill/release |

---

## 4. dedupe · dev Proxy · HMR

### 4.1 dedupe 명세

- 대상: kind 0(plain) 키와 variant entry(fill 시 같은 index). kind 2(함수)는 절대 아님.
- 기준: `def.canonical` = `store.initial`의 slot. 다른 handle을 먼저 선택하면 initial slot을 먼저 build(1회 추가 build). initial은 해제 불가이므로 canonical은 HMR 재정의 외에는 사라지지 않는다.
- `shallowEq2(a, b)`: `a === b`면 true. 둘 다 non-null 객체·같은 own-key 수·각 키 `a[k] === b[k]`. `a[k]`가 plain object(프로토타입 `Object.prototype`/null) 또는 배열이면 **한 단계만 더**: own-key 수(배열은 length) 같고 각 원소 `===`. 그 아래는 비교하지 않는다. 함수 값이 하나라도 있으면 false.
- 결과: `shadowOffset: {width: 0, height: 1}`은 공유되고, `transform: [{scale: 1}]`은 원소가 theme마다 새 객체라 공유되지 않는다(예측 가능성을 위해 규칙을 고정; 문서에 목록 명시). 공유 객체는 이미 canonical 경로에서 `StyleSheet.create`·freeze되었으므로 다시 넘기지 않는다.
- 비용: build 시 O(keys × props) 1회. 전환 시 이득은 단일 객체 style과 배열 앞쪽 요소에 한정(payload가 null인 동안만 요소별 bailout [fact C2]) — 효과는 [H4], 기본 on.

### 4.2 dev Proxy 명세

- 적용: `createStyleSheet(factory)`의 반환값만. static sheet·handle·slot은 감싸지 않고, `G.definitions`(WeakRef 대상)·`prewarm`·`releaseTheme`는 raw target을 쓴다. release 빌드에는 Proxy 코드 자체가 없다.
- `get(target, key)`: symbol 키 → 통과(dev 전용 `RAW` symbol로 raw target을 얻어 `prewarm(h, defs)` 인자를 unwrap). allowlist(`slots`, `factory`, `canonical`, `meta`, `constructor`, `then`, `toJSON`, `$$typeof`, `asymmetricMatch`, `nodeType`, `toString`, `valueOf`, `hasOwnProperty`, `@@__IMMUTABLE_*`, `_reactFragment`, `length`) → 통과. 그 외 문자열 키 → `defId:key`당 1회 `console.error`("use useStyles(def)") 후 `undefined`. 절대 throw하지 않는다(Jest pretty-format·`await`·`console.log`·DevTools 프로브, S19).
- 나머지 트랩은 기본 전달 → `proxy instanceof ThemedDef`는 true(§3.1 #1). `{...proxy}`는 plain 객체가 되어 static passthrough로 떨어지고 dev에서 "spread된 ThemedDef" 경고(`slots` 키로 감지).
- hot path 영향: dev에서 `def.slots` 읽기 1회가 트랩을 지난다(Proxy는 IC를 타지 않음 [fact]) — selector 측 dev/release 차이의 유일한 항목, [H6]에 포함.
- HMR: sheet 모듈 재실행 시 새 def·새 Proxy·새 경고 키(같은 오용이 다시 1회 경고됨, 허용).

### 4.3 HMR 처리

- **theme 모듈**(`defineThemes` 재실행): `G.store`가 있으면 재정의. 이름별로 `allocIndex()`로 새 handle 발급 → 같은 이름의 옛 handle은 `_current`/`initial` 여부와 무관하게 내부 release(slot 비움, `released = true`, index free) → `_names` 갱신 → `initial` = 새 initial handle → `_current`: `module.hot`이 있으면 옛 `_current.name`의 새 handle(없으면 새 initial + console.warn), `module.hot`이 없으면(Jest `resetModules`) 새 initial로 **리셋**(테스트 간 누수 차단) → 리스너 통지 → Provider `setState` → 소비자 재빌드. React state에 남은 옛 handle(nested `<ThemeProvider theme={old}>`)은 `released` → detached build(느리지만 옳은 옛 theme; dev error 1회). 옛 index가 즉시 재사용되어도 slot 소유권 비교가 막는다. 핸들을 rebind하지 않으므로 Phase 2가 지적한 "불변 handle vs rebind" 모순은 없다.
- **sheet 모듈**(`createStyleSheet` 재실행): 새 def를 WeakRef로 push. 옛 def는 소비자가 새 def로 재렌더한 뒤 unreferenced → GC → 다음 sweep(`releaseTheme`/`prewarm`/64번째 push)에서 ref 제거. 사용자 모듈의 dispose를 알 필요가 없고 dev 잔류도 없다.
- **컴포넌트 모듈**: Fast Refresh가 상태를 보존하고 compiler memo cache를 리셋한다 [fact, attacks S15]. 라이브러리 관여 없음.
- **Jest**: `__resetForTests()`(core export)가 `G`의 카운터·free list·definitions·store를 초기화한다. `store.set`은 `act()` 안에서. GC 강제 없이도 sweep은 정확하다.

---

## 5. 타입 설계

```ts
type Style = ViewStyle | TextStyle | ImageStyle;
type StyleKeys = keyof ViewStyle | keyof TextStyle | keyof ImageStyle;
type Axes = Record<string, Record<string, Style>>;

// 인자: 모든 축 optional(weak type). bool 축은 boolean, string 축은 선언 키 union
type IsBoolAxis<V> = keyof V extends 'true' | 'false' ? true : false;
type Args<A extends Axes> = { readonly [K in keyof A]?: IsBoolAxis<A[K]> extends true ? boolean : keyof A[K] & string };

// 확장 지점: Resolve<S>는 VariantFnOf 하나만 참조한다. positional overload(H3 실패 시)는
// (1) 이 alias에 두 번째 call signature 추가, (2) 축 순서를 타입에 실을 `order` 튜플 필드 도입 — 두 곳만 바뀐다.
interface VariantFn<A extends Axes> { (args?: Args<A>): Style }
type VariantFnOf<D> = D extends VariantDecl<infer A> ? VariantFn<A> : never;
type Resolve<S> = { readonly [K in keyof S]: S[K] extends VariantDecl<any> ? VariantFnOf<S[K]> : S[K] };

// 오타 검출 복구
type SheetInput = Record<string, Style | VariantDecl<any> | ((...a: any[]) => Style)>;
type ValidStyle<T> = { [P in keyof T]: P extends StyleKeys ? T[P] : never };
type ValidSheet<S> = { [K in keyof S]: S[K] extends VariantDecl<any> | ((...a: any[]) => any) ? S[K] : ValidStyle<S[K]> };

function variants<A extends Axes>(decl: { base?: Style; axes: A; defaults?: Args<A> }): VariantDecl<A>;   // const 수식자 없음
function createStyleSheet<S extends SheetInput>(sheet: S & SheetInput): Resolve<S>;                        // static
function createStyleSheet<S extends SheetInput>(factory: (t: StyloTheme) => S & ValidSheet<S>): ThemedSheet<Resolve<S>>;
type ThemedSheet<R> = ThemedDef<R>;                 // private 멤버 class → nominal

// adapter
function useStyles<R>(def: ThemedSheet<R>): R;      // themed 우선
function useStyles<S extends object>(sheet: S): S;  // static passthrough
function useTheme(): StyloTheme;
function ThemeProvider(p: { store?: ThemeStore; theme?: ThemeHandle; children: ReactNode }): ReactElement;
// core만
function resolveStyles<R>(def: ThemedSheet<R>, h: ThemeHandle): R;  // JSDoc: h는 prop 또는 hook 결과여야 함
```

- **오타 검출.** static은 RN과 같은 `S & SheetInput`으로 fresh 리터럴의 excess-property check를 복구한다(Phase 2 lens 3 tsc 검증). factory는 반환 위치에서 freshness가 사라져 같은 트릭이 통하지 않으므로(동일 검증) 키 수준 매핑 `ValidSheet<S>`가 `paddin`을 `never`로 만든다. RN 0.87 실제 `.d.ts` 재검증은 V9.
- **literal 유지.** `s.row.flexDirection`이 `'row'`로 남음(Phase 2 probe A11). `variants`에 `const`를 두지 않는 이유: `keyof A[K]`가 이미 리터럴이고, `const`는 축 style을 readonly로 바꿔 RN 배열 prop의 `ReadonlyArray` 여부에 의존하게 만든다.
- **brand.** `private declare __stylo: R`은 런타임 필드 없는 nominal 타입. `{...styles}`는 private 멤버를 잃어 static overload로 떨어지고 `s2.card`가 에러(Phase 2 tsc 검증). `R`은 readonly 위치라 공변 → `ReadonlyArray<ThemedSheet<unknown>>`가 모든 def를 받는다.
- **StyleProp 호환.** plain 키는 `S[K]` 그대로라 `StyleProp`·배열 사용 무관. variant 반환 `Style` union은 `<Text>`에서 검증됨(A15); `ImageStyle`→`StyleProp<ViewStyle>`은 V10. 정밀 반환형은 `VariantFn` 한 곳만 바꾸면 되므로 후속 minor.
- **Pressable 오용 방지.** `Args<A>`는 전부 optional인 weak type이라 `pressed` 축이 없으면 `(state: {pressed: boolean}) => ...`에 할당 불가(TS2322, Phase 2 tsc 검증); `pressed` 축 선언이 곧 opt-in. JS 사용자용으로 closure가 dev에서 `pressed`만 있는 인자에 1회 경고.

---

## 6. Phase 2 공격 mitigation 반영표 (high/medium)

| 출처 | 공격 | 반영 위치 |
|---|---|---|
| React S13 / DX "two registries" / Hermes S1·S13 | `inlineRequires`로 Provider가 store를 못 찾음; 레지스트리 2개·패키지 중복의 index 충돌·Context 분리 | `ThemeProvider.store` 명시 prop(§5); `G` 단일 슬롯에 카운터·Context·store·`ThemedDef` 클래스 공유(§2.1) |
| React S10 / Hermes S4 | fallback·중첩 Provider가 `store.current`를 렌더 중 읽음 | fallback = `store.initial`(§3.1 #3); 중첩 no-prop Provider는 `useContext`로 상위 handle 상속, 구독 없음 |
| React S14 / Hermes S1 | HMR rebind·index 공유로 slot ping-pong | rebind 없음, 새 handle + 옛 handle release(§4.3); `slot.handle === h` + `released` + detached build(§2.6) |
| React S17 / Hermes S6 | 동적 theme 무한 성장, 해제 불가 | `createTheme`/`releaseTheme`/free list/`G.definitions`(WeakRef, §2.1, §2.7) |
| Hermes S7 | variant Cartesian 즉시 생성 | `entries` holey + `fillEntry` lazy(§2.5) |
| Hermes S8 | 첫 전환 lazy build, factory throw, prewarm이 import 강제 | dev key-set parity(§2.2 handle), dev try/catch(§2.6), `prewarm(h)` 기본 `G.definitions`(§2.7) |
| Hermes S5 | `args[axis]` computed 읽기 | H3 + `VariantFnOf` 확장 지점(§5) |
| Hermes S3 / React S2·S3 / DX "module-scope useStyles", "non-use wrapper" | `resolve(def, store.get())`·비-hook wrapper·모듈 스코프 호출 | `resolveStyles`는 `/core`만(§5); 나머지는 자료구조로 못 막음 → 문서 + eslint(범위 밖) |
| React S18 / Hermes S18 / DX "third-party" | Reanimated dev freeze가 공유 sheet에 accessor | sheet 컨테이너 dev freeze, table은 closure 내부(§2.4) |
| React S19 / Hermes S15 / DX "Proxy" | throwing Proxy가 Jest/console/thenable 파괴 | non-throwing allowlist Proxy(§4.2) |
| React S20 | root `theme=` prop이 store 무시 | dev zero-subscriber 경고(`providerMountedOnce` 이후, §2.1) |
| React S21 | 구독 전 `store.set` → 프레임 flash | `useLayoutEffect` 구독 + post-subscribe 재확인(확정 결정) |
| React S22 | render 안 `createStyleSheet` | dev 카운터(§2.1). 목록이 WeakRef라 def·slot은 GC됨(누수 아님, 매 렌더 재빌드 비용만) |
| React S23 | non-fresh factory 객체 | dev identity 검사(§2.6) |
| DX "boolean single-branch" | `true`만 선언 시 false가 true style | bool 합성 + 기본 false(§2.5) |
| DX "spread ThemedDef" | symbol brand가 spread 생존 | private 멤버 class brand(§5) |
| DX "Jest resetModules" | stash가 테스트 간 누수 | `module.hot` 없으면 `_current` 리셋, `__resetForTests`(§4.3) |
| DX "dedupe canonical" | 첫 build theme에 따라 공유 결과가 달라짐 | canonical = initial, 먼저 build(§4.1) |
| DX "static passthrough" | static도 Context 소비자 됨 | `instanceof` 분기가 `useContext` 앞(§3.1) |
| DX "packaging", "release mutation", "free-function 의미", "migration", "SSR" | 자료구조 밖 | dual build(확정 결정); escape hatch 결과 dev freeze(§2.6); `ThemeContext` export·`resolveStyles`(§5); 나머지는 문서 |

---

## 7. 검증 필요 항목

| # | 가정 | 확인 방법 |
|---|---|---|
| V1 | `StyleSheet.create({ e })`로 variant entry를 1개씩 등록하면 native(identity·dev freeze)와 RNW(WeakMap 등록)가 정상 동작하고, 이미 등록된 객체를 다시 넘겨도 무해하다 | RN 0.87 Jest preset + RNW 0.21 단위 테스트: 반환 identity, `Object.isFrozen`, RNW `getStyleElement` 출력 |
| V2 | eslint-plugin-react-hooks의 member-call hook 처리(Phase 2 FLAGGED). 이 설계는 `def.useStyles()`를 제공하지 않아 결정에 영향 없지만 문서의 근거로 쓰이면 안 됨 | 플러그인 소스 `isHook` 확인 |
| V3 | Reanimated `freezeObjectInDev`가 frozen 객체를 건너뛰고 non-frozen 컨테이너에 accessor를 설치한다(attacker가 worklets 소스에서 확인, 판정단 FLAGGED) | Reanimated 4.5.1(SDK 57 pin) 예제에서 `useAnimatedStyle`에 `s` 캡처 후 `Object.getOwnPropertyDescriptor(s,'card')` |
| V4 | `module.hot`이 Metro dev에서 node_modules 모듈에도 존재하고 Jest에는 없다 | 두 템플릿에서 `typeof module.hot` 로그 |
| V5 | Hermes V1이 holey 배열(`slots`, `entries`)을 어느 밀도까지 indexed storage로 유지하는지, 낮은 index의 hole 읽기가 uint32 fast path인지 | Hermes V1 CLI로 길이 8/64/1024·홀 비율별 microbench + `-dump-bytecode`로 GetByVal 확인 [H11] |
| V6 | 같은 key 순서로 조립한 sheet 객체가 theme 간 hidden class를 공유한다(transition chain, < 64키) | `hermesc -O -dump-bytecode`(250829098.0.17) + 두 theme sheet를 번갈아 읽는 microbench [H7] |
| V7 | React Compiler 1.0.0이 `const s = useStyles(def)` 정확한 샘플에서 JSX deps에 `s.card`·`cond && s.row`·variant 호출을 넣는다(Phase 2는 `styles.useSheet()` 유사형만 검증) | CI 컴파일 스냅샷 |
| V8 | Expo Router web SSR에서 렌더 중 삽입된 RNW 규칙이 수집 CSS에 포함된다 | `renderToString` 후 `getStyleElement()`에 themed class 존재 단언 |
| V9 | `S & SheetInput`·`S & ValidSheet<S>` 오타 검출이 RN 0.87 실제 생성 `.d.ts`에서도 성립한다(Phase 2는 stub으로 검증) | 실제 `react-native` 타입으로 tsc 5.9 probe 재실행 |
| V10 | `ImageStyle` 멤버가 `StyleProp<ViewStyle>`에 할당 가능하다(variant 반환형) | tsc probe |
| V11 | `Symbol.for` 전역 슬롯에 등록한 `ThemedDef` 클래스를 두 번째 패키지 copy가 채택해도 `instanceof`와 필드 shape가 호환된다 | pnpm 중복 설치 fixture + Jest |
| V12 | `Object.freeze`한 sheet 컨테이너를 RN `View`/`Text`/RNW `createDOMProps`가 변경하려 들지 않는다 | dev에서 예제 앱 전 화면 + RNW smoke |

---

## 8. 사용자 결정(확정)

1. **`G.definitions` 보관 방식.** `WeakRef` 원소 배열 + `releaseTheme`/`prewarm`/64번째 push마다 dead ref sweep(§2.1, §2.7). strong 배열은 폐기.
2. **index 재사용.** LIFO free list 재사용을 H10 측정 전에 확정. hot path의 `slot.handle === h`는 정합성 조건으로 유지(§2.2, §3.1).
3. **해제된 handle이 렌더될 때.** detached build(캐시에 쓰지 않음) + dev error 1회(§2.6).
4. **`releaseTheme(current)` / `releaseTheme(initial)`.** `false` 반환 + dev error. 자동 전환 없음(§2.7).

---

## 부록. 가설 목록과 측정 방법

Phase 2의 H1~H9는 그대로 유지한다(`phase2-synthesis.md` §5; 릴리스 빌드, 실기기 iPhone + 중급 Android, compiler on/off, Reassure + React Performance Tracks, 기준선 plain StyleSheet 및 StyleSheet + useContext + useMemo). 이 문서가 추가하는 가설:

- **H10** "hot path의 `slot.handle === h` 비교는 없을 때와 노이즈 이내다." 방법: 1000 themed View, compiler off, 비교 있는/없는 selector 두 빌드를 Reassure로 비교. 실패 시 §8 결정 2를 재검토.
- **H11** "동시 live theme ≤ 64에서 holey `slots`/`entries` 읽기는 dense와 노이즈 이내다." 방법: V5 microbench(Hermes V1 CLI) + 실기기 1000 View.
- **H12** "`useStyles` 진입의 `instanceof` 검사는 data-property tag 비교와 노이즈 이내다." 방법: 두 구현의 selector microbench, compiler off.
- H3 보강: `args[axis]`/`ord[value]` computed 읽기 vs 선형 `===` 스캔 vs positional — 세 구현을 같은 시나리오(1000 Pressable toggling)로.
- H5 재정의: live 메모리 = Σ_{live handle} Σ_{렌더된 def} (sheet + 비공유 style + closure + 채워진 entry). 방법: N theme prewarm → release → 소비자 재렌더 → GC 후 heap(HV32/HV64 각각; `HermesInternal.getInstrumentedStats` 가용성 먼저 확인).

PHASE3_DONE
PHASE3_AMENDED

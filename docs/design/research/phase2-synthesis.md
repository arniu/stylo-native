# Phase 2 synthesis (stylo-native, 2026-09-13)

PHASE 2 SYNTHESIS — stylo-native

1. FINAL RANKING
1. A — per-definition per-theme slots + useStyles selector + declared variants (WINNER, built with D's internals).
2. D/D' — same family; every lens calls it "A's layering"; grafted, not shipped alone (module-scope for() silently freezes).
3. B — StyleSheet-identical reads, but switching is a whole-tree remount with state loss and unenforceable wiring rules.
4. C — cannot meet the brief (Metro redirect + native), private APIs, per-minor pins, open crash class.
Judge sums (opinion, max 140): D' 116, A 114, B 87, C 48; three of four lenses rank A first; the gap is D's packaging, which the winner adopts.

Axis | A | D/D' | B | C
runtime | static sheet IS the StyleSheet.create object (C1); themed = one useContext + IC'd reads + uint32 slot read, zero library allocation | same hot path, one fewer call | reads = StyleSheet by construction; cost moved to the switch | wrapper fiber/closure/effect + JSI link per host mount; commit hook on every commit
memory | bounded per (def, theme, variant); nothing per render or instance | same; lazy variant fill; no dedupe | + transient old+new host tree per switch; WeakRef registry | duplicated C++ tables; per-node entries; HMR leaks (no FinalizationRegistry <=0.87)
switching | consumers re-render via Context through memo/StaticContainer; immutable identity swap (C3/C5); transitions kept | same via adapter; uSES bridge drops transitions; pure D delegates reactivity to apps | key remount (state loss) / next launch / iOS colours only | zero re-render for tracked host nodes only; commit hook required; non-host consumers silently stale
variants | integer index -> uint32 read; compiler-memoized call | same | same, 1-D per epoch | same + re-link effect per change
dx | static identical; one hook; brand makes unselected reads compile errors | for() at module scope type-checks; two transports | identical reads; long unenforceable rulebook | Metro wrapper, dev client, withStylo, silent staleness
complexity | pure TS + dev Proxy/HMR paths + dedupe spec | pure TS, Node-testable core | small core; flushSync remount adapter; platform matrix | C++ + ~20 wrappers + device/ASan CI
maintenance | public StyleSheet.create + React hooks; wide peers | zero runtime imports in core | public APIs but per-minor native colour re-verification | framework-tier headers, narrow peer pins, feature-flag drift

2. RESOLVED SUB-VARIANTS (winner)
Theme transport: store + ONE root Provider bridge; consumers on useContext (same cost path as use(), wider React peers). Bridge = useState + useLayoutEffect subscription with a post-subscribe re-read, so startTransition stays a transition (uSES forces sync). Reason: Context is consistent within a render pass; nothing on the hot path reads a mutable global. Attack-forced: the Provider takes the store explicitly (no hidden singleton, no inlineRequires ordering crash); a nested no-prop Provider inherits the ancestor handle; the no-Provider fallback uses the registry's initial handle, never store.current in render; the scoped prop accepts ThemeHandle only. Dissent: lens 4 leaned to uSES; overruled by transitions.
Argument shape: object literal only. Reason: order-independent, Args<A> inferred, compiler-memoized on s + args; positional cannot be typed soundly from record key order. Downgrade: per-axis reads are args[axisName] computed-string GetByVal (no IC), so the cost claim is now H3. Boolean axes declared with only a true branch get a synthesized false branch, default false.
Build timing: lazy at first selection, idempotent, slot written synchronously (StrictMode/transition safe). Variant entries filled lazily per index (one undefined branch per call). Core keeps a plain strong array of definitions (not an ID-keyed registry) so prewarmAll/releaseTheme are implementable; shipped only if H2 fails. Dissent: A's designer rejected any list; lens 4 deferred prewarm.
Selector: free function useStyles(def), the only form both the compiler (/^use[A-Z0-9]/) and eslint treat as a hook; resolve inlined, exported only from /core as resolveStyles (argument must be a prop or hook result). Static passthrough branches on instanceof ThemedDef BEFORE useContext so static components never become consumers. Brand = class with private member (a symbol brand survives spread). Dev-only Proxy kept, non-throwing, allowlisted, console.error once. Dissent: lens 4 and attacker 2 would drop the Proxy.
Static keys: structural dedupe at build; canonical = the registry's initial theme; compare = equal own-key count, === per value, one level into plain objects/arrays of plain objects, never functions; applied to plain keys and variant entries. Dissent: lens 4, B, D defer it; kept because switch cost is priority 1, gated by H4.
Escape hatch: function values passed through, uncached by the library, results dev-frozen; documented "must be pure; the React Compiler may memoize the call site". No single-slot memo.
Layering: stylo-native main entry exports the full surface; stylo-native/core exports the React-free core for non-React code and Node tests. Core imports only public StyleSheet (RNW identity keying, dev freeze), isolated in one module. Dual CJS+ESM build; exports order types, require (CJS), react-native (ESM), default (ESM) — both Jest presets skip node_modules transforms. Theme indices from one process-global monotonic counter on a Symbol.for slot shared with the Context and store (duplicate copies, design-system packages, HMR); HMR mints new handles at new indices, so the hot-path identity compare becomes a dev assertion. Dissent: lenses 1-3 preferred core-as-main with react optional; React is always present in RN apps.

3. ATTACK OUTCOMES (nothing graded fatal; the core survived all three attackers)
HIGH:
- Provider/defineThemes order under RN CLI inlineRequires (crash or dead switching): explicit store prop. REQUIREMENT.
- PureComponent CellRenderer + memoized renderItem, and manual memo deps omitting s (compiler skips, never repairs): rows call useStyles or pass extraData; lint. DOCS.
- Two registries or duplicate copies collide on dense indices (slot ping-pong every render): global counter + Symbol.for-shared context/store. REQUIREMENT.
- Non-use-named wrapper or resolve(def, store.get()) is sentinel-cached with NO "fewer hooks" throw (context reads are off the hook list): corrected text; resolveStyles only in /core; eslint rule. DOCS.
- Module-scope useStyles is silent on RN CLI (the inline require runs inside the parent's render) but crashes on Expo: rules-of-hooks; corrected docs. DOCS.
- ESM-only output fails Jest on both presets: dual build. REQUIREMENT.
- Single-branch boolean axis renders the true style for false/omitted: synthesized branch. REQUIREMENT.
MEDIUM mitigations promoted to Phase 3 REQUIREMENTS: fallback never reads store.current; nested Provider inherits; lazy per-entry fill; definition list; dev-freeze sheet containers and tables (else Reanimated's dev freeze installs accessors on the shared sheet); non-throwing Proxy; useLayoutEffect subscription; class brand; typo-check types (S & SheetInput, ValidSheet); deterministic canonical; ThemeContext exported; dev guards (theme key-set parity, per-render createStyleSheet counter, non-fresh factory object, zero-subscriber warning after first mount, HMR stash only under module.hot).
DOCS only: store leads the committed UI during a transition; portals ignore scoped themes; factories pure; finite theme model; worklets capture primitives with s in deps; release mutation corrupts both themes; SSR needs a per-request Provider.

4. GRAFTS
From D: /core subpath and Node-testable core; dev throw on unbranded theme objects; lazy variant fill; ESLint rule (module-scope selection, non-hook argument) on the roadmap.
From B: DynamicColorIOS/PlatformColor tokens in static sheets as the documented zero-JS colour path (iOS, colours only per C4/C10; Android and Text unverified); next-launch theming as a recipe; zero-subscriber dev assertion; "capture the sheet, not its properties".
From C: benchmark scenarios only. A future accelerator is a separate package (narrow peers, scoped Metro resolver redirect, commit hook). A keeps open only what it already has — immutable per-(def, theme, variant) objects and integer variant indices; direct-property reassignment is rejected (contradicts the brand and C5).

5. HYPOTHESES FOR PHASE 6 (release builds on physical iPhone + mid-range Android, compiler on/off, Reassure + React Performance Tracks; baselines: plain StyleSheet and StyleSheet + useContext + useMemo)
H1: "Themed per-render cost is within noise of the useContext+useMemo baseline." Pass: no significant Reassure difference at 1000 themed Views; delta vs plain StyleSheet reported, never asserted.
H2: "The second switch equals context-baseline switch time; the first exceeds it only by the lazy build." Pass: first-minus-second below one frame; else ship prewarm. Method: marks from store.set to commit.
H3: "Object-arg variant call with computed-string axis reads is within noise of a ternary." Pass: 1000 Pressables toggling, compiler off; else add a positional overload.
H4: "Dedupe reduces switch-to-commit time with 50% static keys." Pass: measurable reduction including arrays behind themed keys (C2 conditional bailout); else drop it.
H5: "Per-theme memory grows linearly in defs x keys." Method: heap after prewarming N themes per platform (HV32/HV64); confirm HermesInternal.getInstrumentedStats exists on V1 first.
H6: "Dev-mode delta (Proxy read, freeze) is the only dev/release difference." Method: same scenario in dev; documented.
H7: "Sheets of one factory share a hidden class below 64 keys on Hermes V1." Method: hermesc bytecode dump + alternating-theme read microbench.
H8: "Changed-prop-before-style and Text-with-array scenarios show no library-specific delta." Pass: equal to StyleSheet within noise.
H9: "Whole-sheet worklet capture cost scales with sheet size." Method: 100 animated cards, switch.

6. OPEN QUESTIONS (user decision before Phase 3)
1. Positional variant overload: allow as an H3 contingency, or lock object-only regardless?
2. Dev-only Proxy on definitions: keep (JS-project signal) or drop (dev benchmark parity)? Judges split 2-2.
3. Finite theme model: confirm dynamic per-user themes (accent pickers, tenants) are out of v1; eviction needs the definition list.
4. Structural dedupe: on by default gated by H4, or off until measured?
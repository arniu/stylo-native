# Step 2: dev-finalize

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-008.md](/docs/adr/ADR-008.md)
- [docs/adr/ADR-002.md](/docs/adr/ADR-002.md)
- [packages/stylo-native/src/core/dev.ts](/packages/stylo-native/src/core/dev.ts)
- [packages/stylo-native/src/react/ThemeProvider.ts](/packages/stylo-native/src/react/ThemeProvider.ts)
- [packages/stylo-native/src/core/index.ts](/packages/stylo-native/src/core/index.ts)
- [packages/stylo-native/src/__tests__/dev-messages.test.tsx](/packages/stylo-native/src/__tests__/dev-messages.test.tsx)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: dev 마무리 두 가지. (a) dev 메시지 W26 추가, (b) `__devInfo`를 공개 표면에서 제거.

(a) W26 — `ThemeProvider`에 `store`와 `theme`가 동시에 오면 dev 전용 `console.error` 1회(non-throwing, release 검사 없음).
- 타입은 이미 판별 유니언으로 동시 지정을 컴파일 에러로 막지만(ADR-002), JS 사용자·`as any` 경로를 위해 런타임 dev 경고를 추가한다. 런타임 우선순위는 현재 코드 그대로 둔다(`theme` prop이 있으면 그것을 쓴다) — 경고만 추가한다.
- `packages/stylo-native/src/core/dev.ts`에 카탈로그 함수 추가: `export function w26StoreAndTheme(instance: object): void` — 같은 Provider 인스턴스당 1회(`onceFor(instance, 'W26')` 패턴), 메시지 형식은 기존 W 메시지와 같이 `[stylo] W26: <무엇이 일어났다> → <무엇을 하라>` (예: `ThemeProvider received both \`store\` and \`theme\`; \`theme\` is used and the store is ignored → pass only one of them`). throw 금지(throw는 W10·W11·W12·W21·W23·W24·W25의 7종뿐).
- `packages/stylo-native/src/react/ThemeProvider.ts`: `if (__DEV__ && store !== undefined && theme !== undefined) dev.w26StoreAndTheme(instance.current)` 형태로 호출. `__DEV__` 직접 분기 유지(ADR-008), release 경로에 검사 없음.
- `packages/stylo-native/src/__tests__/dev-messages.test.tsx`에 테스트 추가: `// @ts-expect-error`로 `store`·`theme` 동시 지정 렌더 → `console.error`가 W26 문구로 정확히 1회 호출되고 throw 없음, 같은 인스턴스 재렌더에서 추가 호출 없음, 렌더 결과는 `theme` handle을 따른다.
- `dev.ts` 상단 카탈로그 주석과 루트 `AGENTS.md`의 `W1~W25` 표기를 `W1~W26`으로 갱신한다(패키지 README는 다음 step에서 전면 재작성하므로 여기서는 건드리지 않는다).

(b) `__devInfo` 제거.
- `packages/stylo-native/src/core/index.ts`에서 `__devInfo` export와 그 전용 import(`hasModuleHot`, `G`, `VERSION` 중 다른 곳에서 안 쓰는 것)를 제거한다. `__resetForTests`·`prewarm`·`__setDedupe` export는 유지.
- `apps/benchmark/src/scenarios/smoke/SmokeScreen.tsx`에서 `__devInfo` 의존 코드(`DevInfo` 타입, `core.__devInfo` 접근, 그 값을 보여주는 행/로그)를 삭제한다. smoke 화면의 다른 검사 항목(PASS/FAIL)은 유지.
- `grep -rn "__devInfo" packages/stylo-native/src apps/benchmark/src`가 0건이어야 한다.

마지막으로 `corepack yarn workspace stylo-native build` 후 `lib/typescript`에 `__devInfo`가 없는지 확인한다.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- 같은 Provider 인스턴스의 재렌더에서 W26이 두 번 나오지 않아야 한다(인스턴스별 once).
- `store`만·`theme`만·둘 다 없음(중첩 상속)의 기존 경로는 그대로 동작해야 하고 기존 W22·W23 테스트가 통과해야 한다.
- `dev.ts`는 `__DEV__ ? require('./dev') : null` 지연 로드로만 접근한다 — release 번들에서 dev 코드가 제거되는 구조를 깨지 않는다.
- `__devInfo` 제거로 `hasModuleHot`·`VERSION` import가 미사용이 되면 함께 제거한다(다른 모듈에서 쓰이면 유지).

## Acceptance Criteria

```bash
corepack yarn workspace stylo-native build && corepack yarn workspace stylo-native tsc --noEmit && corepack yarn workspace stylo-native test && corepack yarn workspace benchmark tsc --noEmit && ! grep -rn "__devInfo" packages/stylo-native/lib/typescript apps/benchmark/src
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 결과에 따라 `index.json`의 이 step status를 직접 갱신한다:
   - AC 통과 → `"status": "completed"`, `"summary"`에 다음 step이 이어받는 데 필요한 산출물 요약(생성·수정한 핵심 파일/모듈, 노출한 주요 인터페이스·시그니처, 다음 step이 따라야 할 설계 결정·제약). 과정 서술은 빼고 산출물 중심으로 간결하게
   - 3회 수정 시도 후에도 실패 → `"status": "error"`, `"error_message"`에 구체적 에러
   - 사용자 개입 필요 (API 키, 인증, 수동 설정 등) → `"status": "blocked"`, `"blocked_reason"` 기록 후 즉시 중단

주의: status/summary/error_message/blocked_reason은 작업 세션이 기록한다. 타임스탬프(started_at/completed_at/failed_at/blocked_at)는 runner가 기록하므로 직접 넣지 마라.

## 금지사항

- hot path(themed `useStyles` 진입·`resolveStyles`·variant 호출)에 연산·할당을 추가하지 마라. 이유: 우선순위 1 runtime perf·2 allocation과 ADR-007의 release hot path 연산 예산.
- 성능 수치(ms/ns/bytes/배수)를 문서·주석·README·커밋 메시지에 쓰지 마라. 이유: ADR-013의 수치 금지 규율. 수치는 regime 태그와 함께 `apps/benchmark/results/`의 JSON·summary.md에만 둔다.
- D1~D83·ADR-001~ADR-016의 결정을 재론하거나 바꾸지 마라. 이유: 변경 금지 결정. 새 결정이 필요하면 이 step의 status를 `blocked`로 두고 `blocked_reason`에 질문을 적어 사용자에게 넘긴다.
- W26을 throw로 만들거나 release 경로에 검사를 넣지 마라. 이유: throw는 7종으로 확정(ADR-008)이고 release는 dev 검사가 없어야 DCE·hot path 예산이 유지된다.
- `__resetForTests`·`prewarm`·`__setDedupe`를 `/core`에서 제거하지 마라. 이유: 테스트·벤치·실기기 dedupe 판정 step이 의존한다.
- 기존 테스트를 깨뜨리지 마라

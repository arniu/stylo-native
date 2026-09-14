# Step 1: h13-type-simplification

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-012.md](/docs/adr/ADR-012.md)
- [docs/adr/ADR-011.md](/docs/adr/ADR-011.md)
- [docs/adr/ADR-003.md](/docs/adr/ADR-003.md)
- [docs/adr/ADR-004.md](/docs/adr/ADR-004.md)
- [packages/stylo-native/src/__typetests__/api.test-d.tsx](/packages/stylo-native/src/__typetests__/api.test-d.tsx)
- [apps/benchmark/scripts/h13-tsc.mjs](/apps/benchmark/scripts/h13-tsc.mjs)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: type-only 변경으로 tsc check time을 `StyleSheet.create` 프로젝트 대비 1.5배 이내(정책 기준, ADR-012)로 낮춘다. 오타 검출 등 타입 테스트는 전부 유지가 우선이며, 1.5배에 못 미치면 도달 배수와 핫스팟을 기록하고 status를 `blocked`로 둔다. 런타임 JS·hot path 변경 없음.

변경 범위: `packages/stylo-native/src/core/types.ts`, `packages/stylo-native/src/core/sheet.ts`의 overload 시그니처(type-only), `apps/benchmark/scripts/h13-tsc.mjs`.

절차:
1. `corepack yarn workspace stylo-native build`로 `lib/`를 최신화하고, 변경 전 런타임 산출물 해시를 저장한다: `find packages/stylo-native/lib/module -name '*.js' -exec md5 -q {} + | sort > /tmp/h13-before.txt`(macOS `md5`; Linux는 `md5sum`).
2. `apps/benchmark/scripts/h13-tsc.mjs`에 `--max-ratio <n>` 옵션을 추가한다. 시그니처: `node scripts/h13-tsc.mjs [runs] [--max-ratio <n>]`. 동작: 기존처럼 두 합성 프로젝트(`a` = StyleSheet.create, `d` = stylo-native)를 `runs`회 `tsc --extendedDiagnostics`로 측정하고 결과 JSON을 stdout에 출력한다(기존 출력 형식 유지). `--max-ratio`가 있으면 `ratio = median(d.checkTime) / median(a.checkTime)`를 계산해 JSON에 `ratio`·`maxRatio` 필드를 추가하고, `ratio > n`이면 stderr에 한 줄 사유를 쓰고 exit 1 한다. 옵션이 없으면 기존 동작 그대로(exit 0).
3. 현재 상태를 먼저 측정해 기준을 잡는다: `cd apps/benchmark && node scripts/h13-tsc.mjs 5 --max-ratio 1.5; echo exit=$?`.
4. 핫스팟 확인: `.h13/d`에서 `node_modules/.bin/tsc -p apps/benchmark/.h13/d/tsconfig.json --generateTrace /tmp/h13-trace`를 실행하고 `@typescript/analyze-trace`(npx) 또는 trace JSON의 `checkTypes`·`instantiateType` 상위 항목으로 어느 타입이 비싼지 확인한다.
5. 단순화 순서(앞의 것으로 충분하면 멈춘다): (a) `FactorySheetInput`의 4원 유니온을 줄인다, (b) `ValidSheet`/`ValidStyle`를 factory overload에만 적용하고 static overload는 `S & SheetInput`로 유지한다, (c) `Resolve<S>`/`VariantFnOf<D>`의 매핑·조건부 타입을 단순화한다. 각 단계 후 `corepack yarn workspace stylo-native tsc --noEmit`로 `src/__typetests__/api.test-d.tsx`가 통과해야 한다(오타 검출 `@ts-expect-error`, spread 강등, `ThemedSheet<A>`↔`ThemedSheet<B>` 상호 할당 차단, `Args<A>` 추론, Pressable 오용 TS2322 — 하나라도 깨지면 그 단계는 되돌린다).
6. 재빌드 후 산출물 해시를 비교한다: `find packages/stylo-native/lib/module -name '*.js' -exec md5 -q {} + | sort > /tmp/h13-after.txt && diff /tmp/h13-before.txt /tmp/h13-after.txt`(차이 없어야 함). `lib/typescript/**/*.d.ts`에 `@internal` 표시 선언이 남지 않았는지 `grep -rn "@internal" packages/stylo-native/lib/typescript`로 확인한다(`stripInternal` 유지).
7. 재측정 5회(AC 명령). 1.5배 이내면 완료. 아니면 `blocked_reason`에 "도달 배수 X.XX, 핫스팟: …, 시도한 단계: …"를 적고 status `blocked`(오타 검출을 희생해서 통과시키지 않는다).

결과 JSON은 `apps/benchmark/results/h13-tsc-<yyyymmdd>.json`으로 저장한다(regime `host`). README·주석에 배수 수치를 쓰지 않는다.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- 변경 전후 `lib/module/**/*.js` 해시가 동일해야 한다(type-only 검증).
- 산출 `.d.ts`에서 `@internal` 선언이 계속 제거(stripInternal)되어야 한다.
- `ThemedSheet<A>`↔`ThemedSheet<B>` 상호 할당 차단(phantom `__r`)이 단순화 후에도 유지되어야 한다.
- 1.5배 미달 시 오타 검출을 희생하지 말고 status `blocked` + 도달 배수·핫스팟 기록.
- `h13-tsc.mjs`에 `--max-ratio`가 없을 때의 기존 동작(exit 0, 같은 JSON)을 유지한다.

## Acceptance Criteria

```bash
corepack yarn workspace stylo-native build && corepack yarn workspace stylo-native tsc --noEmit && corepack yarn workspace stylo-native test && cd apps/benchmark && node scripts/h13-tsc.mjs 5 --max-ratio 1.5 > results/h13-tsc-$(date +%Y%m%d).json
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
- `src/__typetests__/api.test-d.tsx`의 단언을 지우거나 완화하지 마라. 이유: 오타 검출 유지가 tsc 예산보다 우선(ADR-012). 예산 미달이면 blocked가 정답이다.
- 런타임 JS(`lib/module/**/*.js`)가 바뀌는 변경을 하지 마라. 이유: 이 step은 type-only이며, 런타임 변화는 벤치 baseline을 무효화한다.
- 기존 테스트를 깨뜨리지 마라

# Step 2: dedupe-verdict

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-009.md](/docs/adr/ADR-009.md)
- [docs/adr/ADR-007.md](/docs/adr/ADR-007.md)
- [docs/adr/ADR-013.md](/docs/adr/ADR-013.md)
- [packages/stylo-native/src/core/dedupe.ts](/packages/stylo-native/src/core/dedupe.ts)
- [packages/stylo-native/src/core/sheet.ts](/packages/stylo-native/src/core/sheet.ts)
- [apps/benchmark/src/scenarios/bench/s9-dedupe90.tsx](/apps/benchmark/src/scenarios/bench/s9-dedupe90.tsx)
- [apps/benchmark/results/summary.md](/apps/benchmark/results/summary.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: 실기기 S9(`d-on` vs `d-off`, `first`/`second`) 결과로 dedupe 유지/삭제를 판정하고 실행한다(ADR-009). 판정은 compare 규칙만: `d-on`이 `d-off`보다 `faster (outside noise)`이면 "효과 있음", 그 외(`within noise` 또는 `SLOWER`)는 "효과 없음".

판정 확인: `node packages/bench-harness/scripts/collect.mjs summary --dir apps/benchmark/results` 후 `summary.md`의 device 파일 S9 `H4/90`(second)·`H4/90 first` verdict를 읽는다. 두 metric 중 하나라도 `faster (outside noise)`면 효과 있음.

효과 없음 → 코드 삭제(cold path만, hot path 불변):
- `packages/stylo-native/src/core/dedupe.ts`의 canonical 비교·`shallowEq2`와 `__setDedupe` 스위치 제거(모듈 자체가 비면 삭제), `src/core/index.ts`의 `__setDedupe` export 제거.
- `ThemedSheet`의 `canonical` 슬롯 필드와 `buildSheet`/`fillEntry`에서 canonical을 참조하는 분기 제거(initial slot을 먼저 build하는 규칙도 canonical 전용이면 함께 제거). hot path(`useStyles`/variant 호출)는 `def.slots[h.i]`·`entries[idx]`만 읽으므로 변경 없음을 diff로 확인.
- 관련 Jest(`dedupe` 관련 테스트·`__setDedupe` 사용)와 `apps/benchmark`의 S5 `dn` impl·S9 `d-off` impl(및 그 compare 항목) 삭제. S9는 `d-on` 하나만 남기고 이름을 `d`로 바꿔도 된다.
- `packages/stylo-native/CHANGELOG.md`에 "dedupe 제거(실기기 static-90 재판정 결과 효과 없음)" 항목(수치 없음).

효과 있음 → 코드 유지, CHANGELOG에 "dedupe 유지(실기기 static-90 재판정)" 항목.

어느 쪽이든 `apps/benchmark/results/device-verdicts.md`를 만들고 첫 줄 블록에 `H4: <효과 있음|효과 없음> — regime ios-device-release, 파일 <이름>, second=<verdict>, first=<verdict>, 조치=<코드 삭제|유지>` 한 줄을 쓴다(수치 없음).

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- 삭제 후에도 initial theme sheet가 `StyleSheet.create` 1회로 조립되고 theme 간 key 순서가 같아야 한다(dedupe 외 규칙 유지).
- `__setDedupe`를 import하던 벤치 시나리오(S5 `dn`, S9 `d-off`)를 함께 정리해야 `benchmark tsc`가 통과한다.
- 삭제 diff에서 hot path 파일(`useStyles`·variant 호출 경로)이 바뀌지 않았음을 확인한다.
- device 파일에 S9가 없으면(이전 step 누락) 판정 불가 → blocked.

## Acceptance Criteria

```bash
corepack yarn workspace stylo-native build && corepack yarn workspace stylo-native tsc --noEmit && corepack yarn workspace stylo-native test && corepack yarn workspace benchmark tsc --noEmit && grep -q "^H4:" apps/benchmark/results/device-verdicts.md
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
- dedupe를 "기본 off" 스위치로 남기지 마라. 이유: 효과 없음이면 코드 삭제가 확정 결정(ADR-009).
- 시뮬레이터 S9 결과로 판정하지 마라. 이유: 판정 regime은 `ios-device-release`뿐.
- 기존 테스트를 깨뜨리지 마라

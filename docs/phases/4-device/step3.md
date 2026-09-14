# Step 3: device-verdicts

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/adr/ADR-013.md](/docs/adr/ADR-013.md)
- [docs/adr/ADR-004.md](/docs/adr/ADR-004.md)
- [docs/adr/ADR-010.md](/docs/adr/ADR-010.md)
- [apps/benchmark/results/device-verdicts.md](/apps/benchmark/results/device-verdicts.md)
- [apps/benchmark/results/summary.md](/apps/benchmark/results/summary.md)
- [packages/stylo-native/CHANGELOG.md](/packages/stylo-native/CHANGELOG.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: 실기기 결과로 남은 판정을 `apps/benchmark/results/device-verdicts.md`에 기록한다. 코드 변경 없음. 각 줄은 `<키>: <판정> — regime ios-device-release(-compiler-off), 파일 <이름>, 근거 <compare tag와 verdict>` 형식이며 수치는 쓰지 않는다(수치는 summary.md에 있음).

필수 줄(이전 step의 `H4:` 줄 아래에 추가):
1. `S3:` — compiler on 게이트1(S3 d vs b total) 재확인 verdict. 노이즈 밖으로 느리면 `blocked`(아키텍처 재검토는 사용자 결정).
2. `S4:` — compiler off 게이트2(S4 d vs a total) 재확인 verdict.
3. `H3:` — positional overload 필요 여부: compiler off S4 d vs a가 `SLOWER (outside noise)`면 "positional overload 검토 필요 → 사용자 결정"으로 적고 이 step을 `blocked`(사유에 H3); 노이즈 이내면 "불필요(객체 인자 유지)".
4. `H1:`, `H2:`, `H8:`, `H11:` — 각각 S3 d vs b(H1), S5 first/second(H2), S3p/S3t d vs b(H8), H11 micro(holey vs dense)의 실기기 verdict.
5. `H6:`, `H9:`, `H14:` — 시뮬레이터 phase에서 측정된 항목의 실기기 verdict(S10·S11이 device 파일에 있으면 그 verdict, 없으면 `미측정(실기기)`).
6. `1.0.0:` — 준비 상태: 위 게이트가 모두 노이즈 이내이고 dedupe 판정이 끝났으면 "준비됨 — 사용자가 수동으로 `version`을 1.0.0으로 올리고 `npm publish`(수동)"; 아니면 "보류 — 사유". 자동으로 버전을 올리거나 publish하지 않는다.

마지막으로 `node packages/bench-harness/scripts/collect.mjs summary --dir apps/benchmark/results`를 실행해 summary.md가 최신인지 확인하고, 루트 `AGENTS.md`의 규율 2(수치 금지)에 "실기기 결과 파일 존재"를 반영해 문구를 갱신한다(수치는 여전히 `results/`에만).

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- device 파일에 없는 시나리오는 `미측정(실기기)`로 적고 판정을 지어내지 않는다.
- H3가 노이즈 밖이면 기록 후 `blocked`로 사용자에게 넘긴다(구현 금지).
- `1.0.0:` 줄은 준비/보류 판단만 하고 실제 bump·publish는 하지 않는다.

## Acceptance Criteria

```bash
F=apps/benchmark/results/device-verdicts.md && grep -qE "^H3:" "$F" && grep -qE "^S3:" "$F" && grep -qE "^S4:" "$F" && grep -qE "^1\.0\.0:" "$F" && grep -qE "^H4:" "$F"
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
- positional overload를 구현하거나 `version`을 올리거나 `npm publish`를 실행하지 마라. 이유: 셋 다 사용자 수동 결정(ADR-004·ADR-010).
- 코드를 바꾸지 마라. 이유: 이 step은 판정 기록만 한다.
- 기존 테스트를 깨뜨리지 마라

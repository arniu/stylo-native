# Step 0: device-precheck

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/adr/ADR-013.md](/docs/adr/ADR-013.md)
- [apps/benchmark/results/README.md](/apps/benchmark/results/README.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: iPhone 실기기 측정(ADR-013)을 시작할 수 있는지 확인한다. 이 phase는 연결·신뢰된 iPhone이 있을 때만 진행한다.

절차:
1. `xcrun xctrace list devices`를 실행해 `== Devices ==` 절(Offline·Simulators 절 제외)에 iPhone이 있는지 확인한다.
2. 있으면 `xcrun devicectl list devices`로 페어링/신뢰 상태도 확인하고, 기기 이름·iOS 버전을 step summary에 적는다(수치 아님). 개발자 모드가 꺼져 있으면 사용자에게 켜 달라는 사유로 `blocked`.
3. 없으면 코드 변경 없이 이 step의 status를 `blocked`, `blocked_reason: "iPhone offline — 기기를 연결·신뢰한 뒤 이 phase를 재실행"`으로 기록하고 끝낸다(다음 step들은 실행되지 않는다).

코드·문서 변경 없음.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- 기기가 Offline 절에만 있으면 blocked(사유: iPhone offline).
- 기기는 있으나 신뢰되지 않았거나 개발자 모드가 꺼져 있으면 blocked(사유 명시).

## Acceptance Criteria

```bash
xcrun xctrace list devices | awk '/== Devices ==/{f=1} /== Devices Offline ==|== Simulators ==/{f=0} f' | grep -q iPhone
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
- 시뮬레이터를 실기기 대신 쓰지 마라. 이유: 이 phase의 regime은 `ios-device-release`뿐(ADR-013).
- 기존 테스트를 깨뜨리지 마라

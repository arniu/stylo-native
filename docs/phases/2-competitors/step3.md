# Step 3: competitor-summary

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-014.md](/docs/adr/ADR-014.md)
- [docs/adr/ADR-013.md](/docs/adr/ADR-013.md)
- [packages/bench-harness/scripts/collect.mjs](/packages/bench-harness/scripts/collect.mjs)
- [apps/benchmark/results/README.md](/apps/benchmark/results/README.md)
- [apps/bench-nativewind/results/README.md](/apps/bench-nativewind/results/README.md)
- [apps/bench-unistyles/results/README.md](/apps/bench-unistyles/results/README.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: 세 벤치 앱의 결과를 한 문서 `apps/benchmark/results/competitors.md`로 요약한다. 앱마다 "그 앱의 라이브러리 impl vs 그 앱의 baseline `a`" 상대 판정만 싣고, 앱 간 절대값 비교는 하지 않는다(ADR-014).

`packages/bench-harness/scripts/collect.mjs`에 `competitors` 명령 추가. 시그니처: `node packages/bench-harness/scripts/collect.mjs competitors --apps <dir1,dir2,...> [--out <file>]`(기본 `--out`은 첫 번째 앱 디렉터리의 `results/competitors.md`). 동작:
1. 각 앱 디렉터리의 `results/`에서 (platform, deviceKind, regime, compiler) 조합별 최신 파일을 고른다(compiler-off 파일 제외 가능; 포함하면 별도 표).
2. 앱별 라이브러리 impl id: `apps/benchmark` → `d`, `apps/bench-nativewind` → `nativewind`, `apps/bench-unistyles` → `unistyles`(파일의 `impls` 키에서 `a`·`b`·`c`가 아닌 것을 고르되 위 id를 우선).
3. S2/S3/S4/S5에 대해 기존 `compare(target, baseline)`로 "lib vs a"(primary metric)를 판정해 표를 만든다: 열 = 앱(라이브러리) / 시나리오 / metric / verdict(`within noise` | `faster (outside noise)` | `SLOWER (outside noise)`) / 부호 일관성(same/n). median·p95 수치는 이 문서가 `results/` 안에 있으므로 regime 태그와 함께 표에 넣어도 되지만 앱 간 같은 행에 나란히 두지 않는다(앱별 표 분리).
4. 문서 상단 고정 문구: 각 표의 regime(`ios-simulator-release`, `android-emulator-release`), 날짜·commit, 그리고 "각 행은 그 앱 안의 baseline a 대비 상대 판정이다. 앱마다 번들·Babel/Metro 변환이 다르므로 앱 간 절대값 비교는 무효이며 이 문서는 그런 비교를 싣지 않는다." 문구와 noise rule 정의(부호 일관성 ≥ 9/10 AND |Δ| > max(p95−median)).
5. 파일 누락(어느 앱에 어떤 regime 결과가 없음)은 표에 `missing`으로 표시하고 exit 0(문서는 생성).

실행: `node packages/bench-harness/scripts/collect.mjs competitors --apps apps/benchmark,apps/bench-nativewind,apps/bench-unistyles` → `apps/benchmark/results/competitors.md`. 루트 `AGENTS.md` 명령 표에 한 줄 추가.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- 같은 regime 파일이 여러 날짜면 최신 것만 쓰고 파일명을 표에 적는다.
- 라이브러리 impl id 탐지 실패 시 그 앱을 `missing`으로 표시하고 계속 진행한다.
- `compare`의 verdict 문자열을 그대로 쓴다(재정의 금지).

## Acceptance Criteria

```bash
node packages/bench-harness/scripts/collect.mjs competitors --apps apps/benchmark,apps/bench-nativewind,apps/bench-unistyles && test -s apps/benchmark/results/competitors.md && grep -q "baseline a" apps/benchmark/results/competitors.md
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
- 성능 수치(ms/ns/bytes/배수)를 문서·주석·README·커밋 메시지에 쓰지 마라. 이유: ADR-013의 수치 금지 규율. 수치는 regime 태그와 함께 `results/` 안의 JSON·summary.md·competitors.md에만 둔다.
- D1~D83·ADR-001~ADR-016의 결정을 재론하거나 바꾸지 마라. 이유: 변경 금지 결정. 새 결정이 필요하면 이 step의 status를 `blocked`로 두고 `blocked_reason`에 질문을 적어 사용자에게 넘긴다.
- 앱 간 절대값을 같은 표·같은 행에 나란히 놓거나 순위를 매기지 마라. 이유: 앱마다 변환이 달라 절대값 비교는 무효(ADR-014).
- `competitors.md`의 판정을 패키지 README나 루트 문서로 옮기지 마라. 이유: 수치·판정은 `results/`에만(ADR-013).
- 기존 테스트를 깨뜨리지 마라

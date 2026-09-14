# Step 1: h6-dev-regime

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-013.md](/docs/adr/ADR-013.md)
- [docs/adr/ADR-008.md](/docs/adr/ADR-008.md)
- [apps/benchmark/results/README.md](/apps/benchmark/results/README.md)
- [apps/benchmark/scripts/collect.mjs](/apps/benchmark/scripts/collect.mjs)
- [docs/conventions/expo.md](/docs/conventions/expo.md)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: 같은 벤치 앱을 dev(Metro dev 번들, dev Proxy·freeze·HMR stash 포함)로 iOS 시뮬레이터에서 실행해 S2/S3/S4/S5를 수집하고 `results/ios-simulator-dev-<yyyymmdd>.json`을 만든다(가설 H6의 dev regime). 판정은 "dev regime에서 d vs b" compare 결과(노이즈 이내/밖)만 기록하며 수치 주장은 하지 않는다. dev 수치는 release와 비교 금지.

절차:
```bash
corepack yarn workspace stylo-native build
cd apps/benchmark
node scripts/collect.mjs serve --platform ios --device-kind simulator --regime dev --exit-on-done &
EXPO_PUBLIC_BENCH_AUTORUN=1 EXPO_PUBLIC_BENCH_ONLY=S2,S3,S4,S5 EXPO_PUBLIC_BENCH_HOST=$(ipconfig getifaddr en0):8765 EXPO_PUBLIC_BENCH_COMMIT=$(git rev-parse --short HEAD) npx expo run:ios   # Debug 구성(기본) = dev 번들
```
(`expo run:ios`의 기본 구성이 Debug이며 Metro dev 서버가 붙는다. `EXPO_PUBLIC_BENCH_ONLY`는 쉼표 목록을 지원한다.) HTTP 수집이 안 되면 Metro 로그를 파일로 저장해 `node scripts/collect.mjs ingest --file <log> --platform ios --device-kind simulator --regime dev`로 대체한다.

수집 후:
1. `node scripts/collect.mjs summary`로 `summary.md` 갱신.
2. `results/README.md`에 dev regime 정의를 추가한다: `ios-simulator-dev` = Metro dev 번들(`__DEV__` true), dev Proxy·sheet freeze·HMR stash·dev 검사 포함, Hermes 비최적화 바이트코드; release 파일과 수치 비교 금지; 용도는 "dev에서 벤치마크하지 말 것"의 근거와 dev/release 차이가 dev Proxy·freeze로 설명되는지 확인(H6).
3. 같은 절에 판정 한 줄: `H6(ios-simulator-dev): S3 d vs b = <노이즈 이내|노이즈 밖>, S5 second d vs b = <…>`(summary.md의 verdict 문자열을 그대로 옮긴다, 수치 없음).

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- dev 번들에서는 dev Proxy가 themed sheet를 감싸므로 `check`가 통과하는지(값 읽기가 allowlist 밖이 아닌지) 확인한다.
- `env.dev`가 true, `compilerOn`이 app.json 설정과 일치하는지 결과 JSON에서 확인한다.
- HTTP 수집 실패 시 `ingest` 경로로 대체하되 파일명 규칙(`ios-simulator-dev-<date>.json`)은 유지한다.

## Acceptance Criteria

```bash
F=$(ls -t apps/benchmark/results/ios-simulator-dev-*.json | head -1) && test -s "$F" && node -e "const j=require(process.argv[1]);if(!(j.scenarios&&j.scenarios.S3&&j.scenarios.S5)){console.error('S3/S5 missing');process.exit(1)}if(j.regime!=='dev'){console.error('regime!=dev');process.exit(1)}console.log('dev regime ok')" "$PWD/$F" && cd apps/benchmark && node scripts/collect.mjs summary && grep -q "ios-simulator-dev" results/README.md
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
- dev regime 결과를 release 결과와 비교하거나 dev 수치로 라이브러리 성능을 주장하지 마라. 이유: regime이 다르면 비교 자체가 무효(ADR-013).
- 라이브러리·시나리오 코드를 바꾸지 마라. 이유: 이 step은 실행·수집만 한다(S9는 이전 step에서 추가됨).
- 기존 테스트를 깨뜨리지 마라

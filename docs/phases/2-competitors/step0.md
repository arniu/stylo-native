# Step 0: bench-harness-package

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-014.md](/docs/adr/ADR-014.md)
- [docs/adr/ADR-013.md](/docs/adr/ADR-013.md)
- [apps/benchmark/results/README.md](/apps/benchmark/results/README.md)
- [apps/benchmark/scripts/collect.mjs](/apps/benchmark/scripts/collect.mjs)
- [apps/benchmark/scripts/check-gates.mjs](/apps/benchmark/scripts/check-gates.mjs)
- [apps/benchmark/src/bench/harness.tsx](/apps/benchmark/src/bench/harness.tsx)
- [apps/benchmark/src/scenarios/bench/index.ts](/apps/benchmark/src/scenarios/bench/index.ts)
- [docs/conventions/expo.md](/docs/conventions/expo.md)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: 벤치 하네스를 private 워크스페이스 패키지 `packages/bench-harness`로 분리해 경쟁 라이브러리 앱들이 같은 하네스·수집기를 쓰게 한다(ADR-014). 라이브러리 소스 변경 없음.

1. `packages/bench-harness/package.json`: `{ "name": "bench-harness", "version": "0.0.0", "private": true, "main": "src/index.ts", "types": "src/index.ts", "peerDependencies": { "react": "*", "react-native": "*" } }`. 빌드 없음 — Metro가 TS 소스를 그대로 읽는다(Metro `sourceExts`에 ts/tsx 포함, yarn workspaces 심링크 해석). devDependencies에 `typescript`·`@types/react`(apps/benchmark와 같은 버전)만.
2. 이동: `apps/benchmark/src/bench/{env.ts,harness.tsx,report.ts,stats.ts,types.ts}` → `packages/bench-harness/src/`, `packages/bench-harness/src/index.ts`에서 전부 re-export. `apps/benchmark/scripts/collect.mjs`·`check-gates.mjs` → `packages/bench-harness/scripts/`. `h13-tsc.mjs`·`gen-s8.mjs`는 앱 전용이므로 `apps/benchmark/scripts`에 남긴다.
3. `apps/benchmark`: `package.json`에 `"bench-harness": "workspace:*"` 추가, 모든 `../../bench/...` import를 `bench-harness`로 교체, `bench:collect` 스크립트를 `node ../../packages/bench-harness/scripts/collect.mjs`로 갱신. `corepack yarn install`.
4. `collect.mjs` 옵션 추가: `--dir <results dir>`(serve/ingest/summary 공통; 기본값은 현재 작업 디렉터리의 `results/`) 와 `--lib <tag>`(serve/ingest). 파일명 규칙: `<platform>-<deviceKind>-<regime>[-compiler-off][-<lib>]-<yyyymmdd>.json` — 기본(stylo)은 태그 없음. `summary`는 `--dir`의 모든 결과 파일을 읽어 그 디렉터리의 `summary.md`를 쓴다. `check-gates.mjs <results.json>`는 그대로.
5. 이동 후 동일성 확인: iOS 시뮬레이터 release(compiler on)에서 `EXPO_PUBLIC_BENCH_ONLY=S3,S4,S5`로 재수집(`node ../../packages/bench-harness/scripts/collect.mjs serve --platform ios --device-kind simulator --regime release --dir results --exit-on-done`) → 시나리오 목록·impl 목록이 이동 전과 같고 check-gates 통과.
6. `apps/benchmark/results/README.md`의 실행 절차 경로를 새 위치로 갱신하고, 루트 `AGENTS.md` 레이아웃에 `packages/bench-harness/` 한 줄을 추가한다.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- Metro가 워크스페이스 심링크 패키지의 TS `main`을 해석하지 못하면 `metro.config.js`의 `watchFolders`/`resolver.nodeModulesPaths`를 모노레포 루트로 확장한다(Expo SDK 57 기본 설정이 워크스페이스를 지원하는지 먼저 확인).
- `react`/`react-native`가 두 벌 설치되지 않도록 `bench-harness`는 peer만 선언하고 실제 의존은 앱이 소유한다.
- `collect.mjs`의 기존 파일명(태그 없음)과 `--lib` 태그 파일명이 섞여도 `summary`가 둘 다 읽는다.
- 이동 후 `results/summary.md` 상단의 규칙 문구가 그대로 재생성되는지 확인한다.

## Acceptance Criteria

```bash
corepack yarn install && corepack yarn workspace benchmark tsc --noEmit && node packages/bench-harness/scripts/collect.mjs summary --dir apps/benchmark/results && node packages/bench-harness/scripts/check-gates.mjs "$(ls -t apps/benchmark/results/ios-simulator-release-[0-9]*.json | head -1)"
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
- 하네스의 측정 방식(t0·layout effect·라운드 회전·noise rule)을 바꾸지 마라. 이유: 기존 결과 파일이 회귀 baseline이며 이동은 위치 변경일 뿐이다.
- `bench-harness`를 npm에 배포 가능한 형태(private 해제·빌드)로 만들지 마라. 이유: 저장소 내부 도구다.
- 기존 테스트를 깨뜨리지 마라

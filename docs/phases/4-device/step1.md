# Step 1: device-release-measurement

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-013.md](/docs/adr/ADR-013.md)
- [docs/adr/ADR-007.md](/docs/adr/ADR-007.md)
- [apps/benchmark/results/README.md](/apps/benchmark/results/README.md)
- [packages/bench-harness/scripts/collect.mjs](/packages/bench-harness/scripts/collect.mjs)
- [packages/bench-harness/scripts/check-gates.mjs](/packages/bench-harness/scripts/check-gates.mjs)
- [apps/benchmark/app.json](/apps/benchmark/app.json)
- [docs/conventions/expo.md](/docs/conventions/expo.md)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: iPhone 실기기 release regime(`ios-device-release`)에서 전체 시나리오를 수집하고, compiler off로 S3/S4/S5/S9를 재수집한 뒤 check-gates로 게이트를 확인한다(ADR-013; S3 compiler on·S4 compiler off 우선 재확인). 게이트가 노이즈 밖으로 느리면 아키텍처 재검토가 필요하므로 status `blocked`.

사전: `corepack yarn workspace stylo-native build`, `apps/benchmark/app.json`의 `expo.experiments.reactCompiler`가 `true`인지 확인. 기기와 호스트는 같은 Wi-Fi(호스트 IP: `ipconfig getifaddr en0`); 앱 실행 시 로컬 네트워크 권한 허용.

1. compiler on 전체 수집:
```bash
cd apps/benchmark
node ../../packages/bench-harness/scripts/collect.mjs serve --platform ios --device-kind device --regime release --dir results --exit-on-done &
EXPO_PUBLIC_BENCH_AUTORUN=1 EXPO_PUBLIC_BENCH_HOST=$(ipconfig getifaddr en0):8765 EXPO_PUBLIC_BENCH_COMMIT=$(git rev-parse --short HEAD) npx expo run:ios --device --configuration Release
```
(`--device`가 여러 기기를 보이면 이름을 지정한다.) 전체 시나리오(S1, S8, S2, S3, S3p, S3t, S4, S5, S7, S9, S10, S11, H7, H10, H11, H12)가 `results/ios-device-release-<yyyymmdd>.json`에 들어가야 한다. 기기가 잠기거나 앱이 백그라운드로 가면 측정이 오염되므로 화면 켜짐 유지.
2. compiler off: `app.json`의 `expo.experiments.reactCompiler`를 `false`로 바꾸고 `EXPO_PUBLIC_BENCH_ONLY=S3,S4,S5,S9`로 재빌드·수집(`collect.mjs serve ... --compiler off`) → `results/ios-device-release-compiler-off-<yyyymmdd>.json`. 끝나면 `app.json`을 반드시 `true`로 복원(diff로 확인).
3. `node ../../packages/bench-harness/scripts/collect.mjs summary --dir results`.
4. 게이트: `node ../../packages/bench-harness/scripts/check-gates.mjs results/ios-device-release-<date>.json`(S3 on 우선)과 `... results/ios-device-release-compiler-off-<date>.json`(S4 off 우선). 어느 하나라도 `SLOWER (outside noise)`면 status `blocked`, `blocked_reason`에 어느 게이트·어느 파일인지(수치 없이) 적는다.
5. `results/README.md`에 device regime 정의 한 줄(실기기 이름·iOS 버전은 JSON `env`에 있음)을 추가한다.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- `app.json`의 compiler 설정 복원을 AC가 확인한다(`"reactCompiler": true`).
- 기기 잠금·백그라운드·저전력 모드는 측정을 오염시키므로 수집 중 화면을 켜 두고 저전력 모드를 끈다.
- HTTP 수집이 실패하면 Xcode 콘솔/`os_log`를 파일로 저장해 `ingest --platform ios --device-kind device --regime release`로 대체한다.
- compiler off 파일에도 S3/S4/S5가 있어야 check-gates가 `missing` 없이 판정한다.

## Acceptance Criteria

```bash
ON=$(ls -t apps/benchmark/results/ios-device-release-[0-9]*.json | head -1) && OFF=$(ls -t apps/benchmark/results/ios-device-release-compiler-off-*.json | head -1) && test -s "$ON" && test -s "$OFF" && node packages/bench-harness/scripts/check-gates.mjs "$ON" && node packages/bench-harness/scripts/check-gates.mjs "$OFF" && node -e "const j=require(process.argv[1]);if(j.deviceKind!=='device'||!(j.scenarios&&j.scenarios.S9)){console.error('device file must have deviceKind=device and S9');process.exit(1)}" "$PWD/$ON" && grep -q '"reactCompiler": true' apps/benchmark/app.json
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
- 라이브러리·시나리오 코드를 바꾸지 마라. 이유: 실기기 결과는 기존 시뮬레이터 결과와 같은 코드로 비교돼야 한다.
- 게이트가 노이즈 밖이면 재측정을 반복해 통과시키려 하지 마라. 이유: 한 번 재측정으로 재현되면 아키텍처 재검토 대상이며 사용자 결정(blocked).
- 기존 테스트를 깨뜨리지 마라

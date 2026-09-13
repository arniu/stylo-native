# Phase 6 brief — 벤치마크 (prototype vs StyleSheet.create vs inline)

당신은 React Native 성능 측정과 Hermes/Fabric 내부에 깊은 경험이 있는 Principal Engineer다. 이 문서는 오케스트레이터가 넘기는 Phase 6 작업 지시서다. 목적은 **Phase 5 prototype이 `StyleSheet.create` 대비 어느 위치인지 실측**하고, 초기 프롬프트의 게이트("StyleSheet 대비 성능 차이가 너무 크면 architecture를 다시 검토한다")를 판정하는 것이다. NativeWind/Unistyles 비교는 이 단계에 **포함하지 않는다**.

## 먼저 읽을 것
1. `docs/design/phase5-report.md` — 전부(§7 하네스 진입점, §3 게이트, §2 달라진 점).
2. `docs/design/README.md` — §5 가설 통합표 H1~H14, §6 실행 phase 범위, §8 규율.
3. `docs/design/research/benchmark-methodology.md` — 시나리오 S1~S8, 도구, 측정 절차(A/B/A/B interleave, warm-up, median/p95).
4. `docs/design/phase3-data-structures.md` 부록(H10~H12), `docs/design/phase4-public-api.md` 부록(H13) — 해당 가설 정의만.
5. 루트 `AGENTS.md`(명령·규율).

## 사전 작업(작음, 먼저 끝내고 커밋)
- `defineThemes` 전에 themed `useStyles`/`resolveStyles`가 호출되면 dev 전용 W25(throw, 문구는 Phase 4 §7.5 스타일로)를 추가하고 Jest 테스트 1개. dev 메시지 목록을 25개로 갱신(보고서·AGENTS.md).
- `packages/stylo-native/README.md`에 "Metro 밖(webpack/Next.js 등)에서 react-native-web으로 쓸 때는 `__DEV__`를 DefinePlugin 등으로 정의해야 한다"는 요구사항을 적는다. 공개 phantom `readonly __r?: R`은 확정(변경 없음).
- 라이브러리 소스를 바꿨으므로 `pack` → fixtures 재설치 → 두 preset Jest 재실행 → release DCE grep 0건 재확인.

## 확정된 측정 조건
- **기준선 둘 + inline**: (a) plain `StyleSheet.create`(테마 없음, 항상 작은 delta가 남는 절대 기준), (b) `StyleSheet.create` + `useContext(theme)` + `useMemo` merge(정직한 pure-JS 테마 기준선, parity 목표), (c) inline style 객체. 우리 구현은 (d) `stylo-native`. 같은 `apps/benchmark` 앱 안에 시나리오별로 a/b/c/d 구현을 나란히 둔다(변환 플러그인이 없으므로 한 앱에서 공정).
- **regime**: 본 측정은 **iPhone 실기기 release**(`npx expo run:ios --device --configuration Release`; Expo Go는 release 불가). 참고 측정은 iOS 시뮬레이터 release와 Android 에뮬레이터 release(`npx expo run:android --variant release`). React Compiler on/off는 iOS에서 정확성 게이트(결과 동일 여부)로만 확인하고 성능 매트릭스는 compiler on(Expo 기본)으로 고정한다.
- 실기기가 연결돼 있지 않거나 서명/신뢰 프롬프트로 막히면 **그 단계를 "차단됨"으로 보고서에 기록**하고 시뮬레이터/에뮬레이터 결과만으로 진행한다. 실기기 결과를 지어내지 않는다. 연결 확인: `xcrun xctrace list devices`.
- **절차**: 시나리오마다 2회 warm-up 후 10회 측정, a/b/c/d를 A/B/A/B로 interleave, median과 p95 보고. 시나리오 간 GC 유도(`global.gc` 없으면 대기). 앱 재시작 없이 같은 세션에서 돌리되 순서 편향을 줄이기 위해 라운드마다 순서를 회전한다.
- **측정 도구**: `React.Profiler`의 `actualDuration`(JS 렌더), `performance.now()`로 commit-to-last-`onLayout`(commit 포함 wall-clock), `HermesInternal.getInstrumentedStats()` 델타(할당 바이트, GC 횟수/시간; Hermes V1에서 존재 여부 먼저 확인 = V5·H5), 화면당 렌더 횟수. Reassure 1.6은 S3/S4용 CI 회귀 스위트로 가능하면 추가(선택).
- **결과 노출/수집**: 시나리오 결과는 `console.log('STYLO_BENCH ' + JSON.stringify(...))` 한 줄. 수집 스크립트(`apps/benchmark/scripts/collect.*`)가 Metro/기기 로그 또는 headless DOM에서 이 줄을 모아 `apps/benchmark/results/<platform>-<regime>-<yyyymmdd>.json`으로 저장하고, `results/summary.md`를 갱신한다. 이 JSON은 이후 회귀 테스트의 baseline이 되므로 스키마(기기·OS·RN·Hermes·Expo·compiler·commit hash 포함)를 문서화한다.

## 시나리오(methodology S1~S8을 이 매핑으로 구현)
- S1 creation: 500 sheets × 10 keys 모듈 평가 시간(static a vs d, themed d factory) → H(창설 비용).
- S2 mount: 2000 View+Text, 3요소 style 배열 → a/b/c/d.
- S3 re-render: 무관한 state 변경 ×50, 안정 참조 → a/b/d (H1). 변형 두 가지 필수: style 앞에 변경되는 prop이 있는 경우와 Text에 배열 style(H8).
- S4 variant flip: 1000개 항목의 variant 토글 → d `s.button({...})` vs c inline 객체 vs a 손으로 쓴 배열 `[s.base, on && s.on]` (H3). compiler off로도 1회(H3 조건).
- S5 theme switch ×20: b vs d. 첫 전환 vs 두 번째 전환 분리(H2, `stylo-native/core`의 `prewarm` 사용/미사용), dedupe on/off(H4; off는 내부 플래그나 빌드 옵션으로, 없으면 canonical 비교를 건너뛰는 최소 스위치를 추가).
- S6 allocation/GC: S3·S4·S5 실행 중 `getInstrumentedStats` 델타(H5·H6).
- S7 retention: N theme prewarm → release → GC 후 heap(H5 재정의, iOS HV64·Android HV32 각각).
- S8 startup: 200 sheets 모듈 import 마크(S1과 통합 가능).
- H7(hidden class 공유)·H11(holey 배열 fast path)은 `hermesc -dump-bytecode`나 microbench로 가능하면 확인, 불가하면 "미측정"으로 남긴다. H9(worklet 캡처)는 Reanimated 미설치이면 "미측정".

## 판정
- 가설 H1~H14 각각 pass/fail/미측정을 pass 기준(README §5)에 따라 판정한다. "노이즈 이내"의 기준을 먼저 정의해 적는다(예: median 차이가 두 분포의 p95 폭 안에 있고 부호가 라운드마다 뒤집히면 노이즈; 통계 검정을 쓰면 방법 명시).
- **재검토 게이트 판정**: (1) S3에서 d가 b보다 노이즈 밖으로 느리거나, (2) S4에서 d가 a(손 배열)보다 노이즈 밖으로 느리거나, (3) S5 두 번째 전환에서 d가 b보다 노이즈 밖으로 느리면 "아키텍처 재검토 필요"로 표시하고 원인 분석(프로파일)까지 첨부한다. a 대비 delta는 보고만 하고 게이트로 쓰지 않는다.
- H2 실패 시 `prewarm` main export 추가, H3 실패 시 positional overload 추가는 **결정만 기록**하고 구현하지 않는다.

## 산출물
- 코드(시나리오 a/b/c/d, 수집 스크립트, results JSON, summary.md) + `docs/design/phase6-report.md`: 환경표(기기·OS·RN 0.86.3·Hermes·Expo 57·compiler·commit), 시나리오별 결과표(median/p95, 실측이므로 수치 기재 가능, 단 어떤 regime인지 반드시 표기), H1~H14 판정표, 게이트 판정과 근거, 차단된 단계, 이후 회귀 테스트로 쓰는 방법, 질문 ≤ 4개. 마지막 줄 `PHASE6_DONE`.
- 단계마다 커밋. 작업이 길어지면 `docs/design/phase6-progress.md`에 진행 상태를 갱신해 두어 다른 에이전트가 이어받을 수 있게 한다(사전 작업 완료 / 시나리오 구현 완료 / 시뮬레이터 측정 완료 / 실기기 측정 완료 / 보고서).

# Finalize brief — 설계 문서 세트 마무리 갱신

당신은 기술 문서 편집자다. **새 설계 결정을 내리지 않고, 코드를 바꾸지 않는다.** 아래 확정 결정을 기존 문서에 반영해 `docs/design/README.md`가 다시 유일한 진입점이 되게 한다. 이 산출물은 context가 초기화된 새 세션이 `harness:brainstorming`을 실행할 때 읽는다.

## 읽을 것
- `docs/design/README.md`(전부), `docs/design/phase5-report.md`(전부), `docs/design/phase6-report.md`(§0~§10; 부록 A는 생략 가능), `docs/design/phase5-brief.md`·`phase6-brief.md`(범위 확인용).

## 반영할 확정 결정 (사용자 확정, 변경 금지)
Phase 5 후: (a) `__DEV__` 직접 분기 유지, Metro 밖 RNW는 `__DEV__` 정의를 README 요구사항으로. (b) `defineThemes` 전 themed `useStyles`/`resolveStyles`에 dev 전용 W25 throw(구현 완료, dev 메시지 25개). (c) 공개 phantom `readonly __r?: R` 확정. (d) Phase 6 regime: iPhone release 실기기 본 측정 + Android 에뮬레이터/iOS 시뮬레이터 release 참고, compiler on/off는 iOS 정확성 게이트만.
Phase 6 후: (e) H4 dedupe: 실기기 측정 시 static 키 90% 시나리오로 재측정, 효과 없으면 제거(기본 off → 코드 삭제). 그때까지 현재 코드 유지. (f) H13: 다음 단계(executing step)에서 `ValidSheet`를 factory overload에만 적용하고 `Resolve` 단순화, 수용 기준은 같은 `h13-tsc.mjs` 스크립트로 StyleSheet.create 프로젝트 대비 check time 1.5배 이내. (g) H10·H12 microbench fail은 "시나리오 규모에서 비가시(S3 1회당 합계 2.6 ms 미만)"로 문서화하고 종결, `instanceof` brand와 handle 비교 유지. (h) 재검토 게이트 판정(미발동)은 시뮬레이터/에뮬레이터 결과로 인정. iPhone 실기기 측정은 기기 연결 시 `phase6-report.md` §7 절차로 별도 실행하며 S3 iOS compiler on, S4 compiler off를 우선 재확인. (i) H2 pass → `prewarm` main export 불필요(`/core` 유지). H3 pass → positional overload 불필요(실기기 재확인 후 재검토). (j) peerDependencies 하한 `react-native >=0.82`의 근거를 결정 로그에 명시: New Architecture 전용(0.82부터 legacy 비활성 불가) + WeakRef가 New Arch에서만 동작(RN ≥ 0.75).

## 할 일
1. `docs/design/README.md` 갱신: §1 문서 지도에 phase5-brief/report, phase6-brief/report, `apps/benchmark/results/`, `packages/stylo-native/README.md`, 루트 `AGENTS.md` 추가. §2 결정 로그에 D74~ 로 위 (a)~(j)를 추가(근거 포인터 포함). §4 V 항목 표에 Phase 5/6에서 확인된 항목의 상태(확인됨/미확인)와 근거 절을 채움. §5 H 표에 Phase 6 판정(pass/fail/미측정)과 regime을 채움. §6에 "Phase 5·6 완료, 게이트 미발동" 상태와 남은 후속 작업 목록(실기기 측정, H4 90% 재측정, H13 타입 단순화 step, H6/H9/H14 미측정, apps/example·compound variants·런타임 차원·positional overload는 여전히 제외) 추가. §9 모순 목록에서 해소된 항목(예: prewarm 출하 조건, `/react` entry 언급, peer 범위 근거)을 "해소됨(D번호)"로 표시.
2. `docs/design/phase6-report.md` §10 제목을 "사용자 결정(확정)"으로 바꾸고 결정 결과만 남김. `docs/design/phase5-report.md` §8도 같은 방식(이미 반영됐다면 확인만).
3. 문서 간 불일치를 새로 발견하면 README §9에 추가(수정하지 않음).
4. `git add -A && git commit -m "docs: finalize design doc set after phase 5/6"`.
5. 답변 마지막 줄에 `FINALIZE_DONE`.

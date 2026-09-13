# Consolidate brief — 설계 문서 통합 인덱스 작성

당신은 React Native 라이브러리 설계 경험이 깊은 Principal Engineer이자 기술 문서 편집자다. 이 문서는 오케스트레이터가 넘기는 마지막 설계 단계 지시서다. **새 설계 결정을 내리지 않는다. 구현 코드를 쓰지 않는다.** 이미 확정된 내용을 빠짐없이, 압축해서, 포인터와 함께 정리한다. 이 산출물은 context가 초기화된 새 세션이 `harness:brainstorming`(PRD → ADR → ARCHITECTURE → phases)을 실행할 때 유일한 진입 자료가 되므로, **누락이 곧 정보 손실**이다.

## 읽을 것 (전부)
1. `docs/design/research/phase1-facts.md` — 상단 "Decisions confirmed by the user", "Discipline", 끝부분 "Adversarially corrected claims", "Completeness critic"은 정독. 중간의 주제별 facts는 summary/surprises 위주로 읽고 필요 시 참조(170KB, offset/limit).
2. `docs/design/research/phase2-synthesis.md` — 전부.
3. `docs/design/research/phase2-review-notes.txt` — FLAGGED 목록과 마지막 addendum(패키징·모노레포·벤치마크 방법론).
4. `docs/design/phase3-brief.md`, `docs/design/phase3-data-structures.md` — 전부(§8은 확정 결정).
5. `docs/design/phase4-brief.md`, `docs/design/phase4-public-api.md` — 전부(§9는 확정 결정).

## 산출물
`docs/design/README.md` 한 파일. 한국어, 코드 식별자는 영어. A4 6쪽 상당 이내. 포함할 것:

1. **문서 지도**: 각 파일의 역할, 읽는 순서, 크기, "확정" 여부.
2. **확정 결정 로그 D1~Dn**: Phase 1~4의 모든 사용자 결정과 설계 결정을 한 줄씩, 각 항목에 근거 파일과 절 포인터. "변경 금지"로 표시. 예: 전역 style ID registry 없음, definition 소유 캐시, store + root Provider bridge(`store` 명시 prop), `useStyles(def)` 자유 함수, 객체 인자(H3 실패 시 positional overload), lazy build + prewarm(H2 실패 시 export), class brand, dev Proxy, 구조적 dedupe 기본 on, 동적 theme(createTheme/releaseTheme, WeakRef definitions + sweep, index LIFO 재사용, detached build, current/initial 해제 거부), module augmentation 타입 전략, 패키지명 `stylo-native`, compound variants v1 제외, 런타임 차원 v1 제외, RNW/SSR "동작하되 최적화 안 됨", CJS+ESM dual, peerDependencies 범위, deep import 금지, 측정 안 된 수치 금지 등. 빠진 것이 없도록 원문을 대조하라.
3. **아키텍처 한 페이지 요약**: 객체 소유 그래프 요약, release hot path 연산 목록, public API 표면(main / core), 파일 layering.
4. **검증 필요 항목 통합표 V1~V17**(누락이 있으면 번호를 이어 추가): 가정, 확인 방법, 처리할 단계(Phase 5 prototype 또는 Phase 6 benchmark 또는 문서화).
5. **가설 통합표 H1~H13**: 주장, pass 기준, 측정 방법, 실패 시 조치.
6. **실행 phase 범위(초기 프롬프트 원문 준수)**: Phase 5 prototype은 static style / theme style / dynamic style / cache 4가지만 구현하고 production 품질을 목표하지 않음. Phase 6 benchmark는 prototype을 `StyleSheet.create`와 inline style과 먼저 비교(release 빌드, 실기기, compiler on/off, 기준선 둘: plain StyleSheet 대비 delta와 "StyleSheet + useContext + useMemo" 대비 parity), 차이가 너무 크면 아키텍처 재검토, NativeWind/Unistyles 비교는 그 다음. 모노레포 구조(`packages/stylo-native`, `apps/example`, `apps/benchmark` 또는 경쟁 라이브러리별 앱 분리 이유)와 벤치마크 시나리오·도구(phase2-review-notes addendum 기반)를 요약.
7. **v1 제외 / 추후 항목**과 그 조건.
8. **작업 규율**: fact/hypothesis 구분, 수치 금지, `CLAUDE.md`는 `AGENTS.md`를 참조하는 한 줄만, pure JS·`npx expo install` 호환, 우선순위 7개.
9. **문서 간 모순 목록**: 발견한 불일치를 고치지 말고 나열(파일·절·내용). 없으면 "없음".

마지막 줄에 `CONSOLIDATE_DONE`.

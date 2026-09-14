# Step 1: example-basic-screens

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-003.md](/docs/adr/ADR-003.md)
- [docs/adr/ADR-004.md](/docs/adr/ADR-004.md)
- [docs/adr/ADR-002.md](/docs/adr/ADR-002.md)
- [docs/adr/ADR-011.md](/docs/adr/ADR-011.md)
- [packages/stylo-native/README.md](/packages/stylo-native/README.md)
- [apps/example/src/theme.ts](/apps/example/src/theme.ts)
- [apps/example/app/_layout.tsx](/apps/example/app/_layout.tsx)
- [apps/benchmark/src/scenarios/smoke/SmokeScreen.tsx](/apps/benchmark/src/scenarios/smoke/SmokeScreen.tsx)
- [docs/conventions/expo.md](/docs/conventions/expo.md)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: 기본 관용구 화면 4개를 채우고 각 화면이 기대/실제를 스스로 검증해 `PASS`/`FAIL` 텍스트를 보이게 한다. Jest(jest-expo + testing-library)로 각 화면의 PASS를 단언한다.

화면(라우트는 이전 step의 placeholder 파일):
1. `static` — `createStyleSheet({...})` static sheet. 검증: `useStyles(styles)`가 같은 객체를 돌려주는지(identity)와 `View`에 적용된 배경색이 선언값과 같은지.
2. `themed` — `createStyleSheet((t) => ({...}))` + `const s = useStyles(styles)`. 검증: 렌더된 배경색이 현재 theme(`useTheme()`의 handle.theme)의 색과 같은지; 같은 theme에서 재렌더 시 `s`가 같은 객체인지(ref로 이전 값 보관).
3. `variants` — `variants({ base, axes: { tone: { primary, secondary }, size: { sm, md } , disabled: { true: {...} } }, defaults: { tone: 'primary' } })`를 가진 themed sheet. enum 축·boolean 축 각각 토글 가능한 상태(useState)와 `s.button({ tone, size, disabled })` 호출. 검증: 조합별 기대 스타일(배경색·padding·opacity)이 렌더 값과 일치; `s.button()`(인자 없음)이 defaults 조합과 같은 객체인지.
4. `theme-switch` — `store.set('dark')`/`store.set('light')` 전환과 시스템 스킴 추종 상태 표시(`Appearance.getColorScheme()`). 검증: 전환 후 `useTheme().name`과 렌더 배경색이 기대와 일치.

검증 표시 규칙: 각 화면은 `expected`/`actual`을 계산해 일치하면 `PASS`, 아니면 `FAIL: <항목>` 텍스트를 `testID="result"`로 렌더한다(smoke 화면 방식). 렌더된 스타일 값은 `onLayout`이나 `useLayoutEffect`에서 읽지 말고, 렌더에 쓴 스타일 객체(`s.card.backgroundColor`)와 theme 값을 비교한다(dev Proxy 아래에서도 sheet 값 읽기는 정상).

Jest: `apps/example/__tests__/<screen>.test.tsx` 4개 — 화면 컴포넌트를 `<ThemeProvider store={store}>` 안에서 렌더하고 `await screen.findByText('PASS')`. `theme-switch` 테스트는 `act(() => store.set('dark'))` 후 PASS 재확인. 테스트 간 store 상태가 새지 않도록 `afterEach`에서 `act(() => store.set('light'))`.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- variants 화면: 미선언 값(예: `tone: 'tertiary'`)을 넣지 않는다(dev 경고 W15 대상) — 선언된 값만 UI에 노출.
- themed 화면: dev에서 themed sheet 객체(`styles.card`)를 직접 읽으면 경고 후 undefined이므로 반드시 `useStyles` 결과로만 읽는다.
- theme-switch: `store.set`은 이벤트 핸들러/effect에서만; 테스트는 `act()` 안.
- Jest에서 화면 간 store 상태 격리(`afterEach`에서 light로 복귀).

## Acceptance Criteria

```bash
corepack yarn install && corepack yarn workspace example tsc --noEmit && corepack yarn workspace example test && cd apps/example && npx expo-doctor && npx expo export --platform ios --platform web && ! grep -rl "\[stylo\]" dist/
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
- 라이브러리(`packages/stylo-native/src`)를 바꾸지 마라. 이유: 예제는 공개 API만 사용한다.
- 한 화면에 여러 관용구를 섞지 마라. 이유: 화면당 관용구 1개가 학습용 예제의 요구사항(PRD example-app).
- 기존 테스트를 깨뜨리지 마라

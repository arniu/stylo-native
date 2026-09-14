# Step 2: example-advanced-screens

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-006.md](/docs/adr/ADR-006.md)
- [docs/adr/ADR-015.md](/docs/adr/ADR-015.md)
- [docs/adr/ADR-002.md](/docs/adr/ADR-002.md)
- [docs/adr/ADR-003.md](/docs/adr/ADR-003.md)
- [packages/stylo-native/README.md](/packages/stylo-native/README.md)
- [apps/example/src/theme.ts](/apps/example/src/theme.ts)
- [apps/example/app/_layout.tsx](/apps/example/app/_layout.tsx)
- [apps/example/__tests__](/apps/example/__tests__)
- [docs/conventions/expo.md](/docs/conventions/expo.md)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: 고급 관용구 화면 4개와 오버레이(모달) 확인 화면을 채우고 Jest로 PASS를 단언한다. 검증 표시 규칙(`testID="result"`에 `PASS`/`FAIL: ...`)은 이전 step과 같다.

1. `user-theme` — 사용자별 동적 테마: `createTheme({ ...handles.light.theme, colors: { ...handles.light.theme.colors, accent: <사용자 선택 색> } }, 'user-1')`을 이벤트 핸들러에서 호출해 handle을 state에 보관 → `store.set(handle)` → 화면 일부는 `<ThemeProvider theme={handle}>`로 scoped 적용도 보여준다 → `releaseTheme(handle)` 후 `store.set('light')`. 검증: 적용 중 배경/accent가 사용자 색과 일치; release 후 `handle.released === true`; `releaseTheme(handles.light)`(initial)는 `false`를 반환.
2. `dynamic-color` — static sheet에 `DynamicColorIOS({ light, dark })` 토큰(iOS)과 `PlatformColor`(Android) 색상을 넣는 관용구. 검증: iOS에서는 토큰이 sheet 값에 그대로 들어 있는지(객체 identity), Android에서는 `PlatformColor` 값이 들어 있는지; 시스템 스킴 전환에 따른 실제 색 변화는 화면 안내 문구로 수동 확인 대상이라고 표시(자동 검증 아님). 화면 하단에 "iOS 색상 한정, Android `PlatformColor`·`Text` 동작은 확인되지 않음" 문구.
3. `class-component` — class component에서 `static contextType = ThemeContext`, `stylo-native/core`의 `resolveStyles(styles, this.context)`로 sheet 선택. 검증: 렌더 배경색이 현재 theme 값과 일치하고 `store.set` 후 갱신됨(Provider가 Context를 내려보내므로 class component도 재렌더).
4. `migration` — before/after 병치: 왼쪽은 `StyleSheet.create` + `useContext(AppThemeContext)` + `useMemo` 패턴(앱이 직접 만든 Context), 오른쪽은 `createStyleSheet(factory)` + `useStyles`. 같은 입력으로 같은 스타일 값을 만드는지 검증(두 쪽 배경색 동일). 코드 텍스트를 화면에 짧게 보여준다.
5. `modal-check` — `Modal`(RN) 위에서 themed 소비자를 렌더하고, 모달이 열린 상태에서 `store.set` 전환 후 모달 내부 소비자가 갱신되는지 검증(수동 확인 항목 V21에 해당; 화면 안에서 PASS/FAIL 자동 판정도 시도: 모달 내부 소비자의 렌더 값을 state로 올려 비교).

Jest: 화면별 테스트 5개(`modal-check`는 `Modal`이 jest-expo에서 렌더되는 범위에서 PASS 단언; 불가하면 그 테스트는 모달 없이 소비자 갱신만 단언하고 summary에 이유 기록). `dynamic-color`는 `Platform.OS`별 분기 확인(jest-expo 기본 iOS).

루트 `AGENTS.md`에 예제 앱 화면 목록을 한 줄로 추가한다.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- 해제된 handle을 계속 렌더에 쓰면 detached build + dev 경고가 나므로, release 직후 `store.set('light')`로 전환하고 handle state를 null로 비운다.
- 같은 이름으로 `createTheme`를 두 번 호출하면 dev throw(W24)이므로 handle 생성 전 기존 handle을 release한다.
- `DynamicColorIOS`는 `StyleSheet.create`가 받아들이는 값이지만 web/Android에서는 `PlatformColor`/plain 색으로 분기한다(`Platform.select`).
- 모달 내부 소비자가 전환을 놓치는 경우 FAIL로 표시하고 summary에 기록한다(라이브러리 수정은 blocked로).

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
- `createTheme`를 렌더 중에 호출하지 마라. 이유: 허용 호출 컨텍스트는 handler/effect(ADR-006).
- 기존 테스트를 깨뜨리지 마라

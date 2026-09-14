# Step 0: example-app-scaffold

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-002.md](/docs/adr/ADR-002.md)
- [docs/adr/ADR-011.md](/docs/adr/ADR-011.md)
- [docs/adr/ADR-010.md](/docs/adr/ADR-010.md)
- [docs/adr/ADR-015.md](/docs/adr/ADR-015.md)
- [packages/stylo-native/README.md](/packages/stylo-native/README.md)
- [apps/benchmark/src/theme.ts](/apps/benchmark/src/theme.ts)
- [apps/benchmark/package.json](/apps/benchmark/package.json)
- [docs/conventions/expo.md](/docs/conventions/expo.md)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: Expo Router 기반 예제 앱 `apps/example`을 만들고 stylo-native 테마 골격(augmentation, `defineThemes`, root `ThemeProvider`, Appearance 추종)과 화면 셸, Jest 설정을 갖춘다. 화면 본문은 다음 step에서 채운다.

1. 생성: `npx create-expo-app@latest apps/example`(기본 템플릿 = Expo Router, SDK 57인지 `package.json`으로 확인). `package.json`: `name: "example"`, `private: true`, 의존성 `"stylo-native": "workspace:*"`, scripts `tsc: "tsc"`, `test: "jest"`. `corepack yarn install`. 라이브러리는 `lib/`를 읽으므로 먼저 `corepack yarn workspace stylo-native build`.
2. 테마: `apps/example/src/theme.ts` — `interface AppTheme { colors: { bg, card, text, accent, ... }; space: {...}; radius: {...} }`, `declare module 'stylo-native' { interface StyloTheme extends AppTheme {} }`, `export const light: AppTheme`, `export const dark: AppTheme`, `export const { handles, store } = defineThemes({ light, dark }, 'light')`(앱에서 1회, module scope).
3. root layout `app/_layout.tsx`: `<ThemeProvider store={store}>`로 전체를 감싸고, `useEffect`에서 `Appearance.addChangeListener(({ colorScheme }) => store.set(colorScheme === 'dark' ? 'dark' : 'light'))`(cleanup에서 remove). 초기값도 `Appearance.getColorScheme()`으로 한 번 `store.set`(effect 안에서, 렌더 중 금지).
4. 화면 셸: 탭 또는 목록 화면에 다음 8개 라우트를 링크로 나열한다(각 라우트 파일은 제목만 있는 placeholder): `static`, `themed`, `variants`, `theme-switch`, `user-theme`, `dynamic-color`, `class-component`, `migration`; 그리고 `modal-check`(오버레이 화면 위 테마 전환 확인용). 화면당 관용구 1개 원칙.
5. 테스트 설정: `jest-expo` preset + `@testing-library/react-native`(`npx expo install jest jest-expo @testing-library/react-native @types/jest --dev` 또는 yarn add -D), `jest.config.js`에 `preset: 'jest-expo'`, `transformIgnorePatterns`에 `stylo-native`가 변환 제외되도록(라이브러리 `lib/`는 이미 변환된 JS). 샘플 테스트 1개(root layout이 렌더되고 `store.initial`이 light인지).
6. 검증: `npx expo-doctor`, `npx expo export --platform ios --platform web`(release 번들) 후 `dist/`에 `[stylo]` 문자열이 없어야 한다(dev 메시지가 release 번들에서 제거됨). `dist/`는 `.gitignore`에 이미 있다.
7. 루트 `AGENTS.md` 레이아웃에 `apps/example/` 한 줄과 명령 표에 예제 앱 실행(`cd apps/example && npx expo start`) 한 줄 추가.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- Metro가 워크스페이스 `stylo-native`(심링크, `exports`의 `react-native` 조건 → `lib/module`)를 해석하는지 확인한다.
- `expo export`의 web 번들은 `__DEV__`가 정의된 Metro 경로이므로 define 설정이 필요 없다 — 하지만 dev 메시지가 남아 있으면 DCE 실패이므로 `dist/` grep으로 확인한다.
- Appearance 리스너는 effect에서 등록·해제하고, 첫 동기화도 effect 안에서 한다.
- jest-expo에서 `stylo-native`가 `lib/commonjs`(require 조건)로 해석되는지, `__DEV__`가 preset에 의해 정의되는지 확인한다.

## Acceptance Criteria

```bash
corepack yarn install && corepack yarn workspace example tsc --noEmit && cd apps/example && npx expo-doctor && npx expo export --platform ios --platform web && ! grep -rl "\[stylo\]" dist/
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
- 라이브러리(`packages/stylo-native/src`)를 바꾸지 마라. 이유: 예제 앱은 공개 API만 사용해야 사용자 관점이 유지된다; 필요한 변경은 blocked로 올린다.
- `store.set`을 렌더 중에 호출하거나 `useStyles`를 module scope에서 호출하지 마라. 이유: 허용 호출 컨텍스트 규칙(ADR-002·ADR-003).
- 기존 테스트를 깨뜨리지 마라

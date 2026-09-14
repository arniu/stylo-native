# Step 3: package-readme

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-016.md](/docs/adr/ADR-016.md)
- [docs/adr/ADR-010.md](/docs/adr/ADR-010.md)
- [docs/adr/ADR-011.md](/docs/adr/ADR-011.md)
- [docs/adr/ADR-008.md](/docs/adr/ADR-008.md)
- [docs/adr/ADR-015.md](/docs/adr/ADR-015.md)
- [docs/adr/ADR-005.md](/docs/adr/ADR-005.md)
- [docs/adr/ADR-006.md](/docs/adr/ADR-006.md)
- [docs/adr/ADR-004.md](/docs/adr/ADR-004.md)
- [packages/stylo-native/src/index.ts](/packages/stylo-native/src/index.ts)
- [packages/stylo-native/src/core/index.ts](/packages/stylo-native/src/core/index.ts)
- [packages/stylo-native/src/core/dev.ts](/packages/stylo-native/src/core/dev.ts)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: `packages/stylo-native/README.md`(영어)와 `packages/stylo-native/README.ko.md`(한국어)를 **사용 문서**로 전면 재작성한다(ADR-016). 두 파일은 같은 구성이며 서로를 상단에서 링크한다. 특정 코드 라인·파일 경로·설계 문서명·성능 수치는 쓰지 않는다.

구성(순서 고정):
1. 한 줄 소개: `StyleSheet.create`와 같은 mental model(module scope 선언, plain `View`/`Text`)로 theme + 선언형 variants + caching + TypeScript를 얹는 pure-JS React Native 스타일 라이브러리. Baseline은 `StyleSheet.create`.
2. 설치: `npx expo install stylo-native`, `npm i`, `yarn add`, `pnpm add`, `bun add`.
3. 요구사항: New Architecture 전용, `react-native >= 0.82`, `react`는 peer(`*`), pure JS(native 코드 없음, Expo Go 가능), Metro 밖(webpack/Vite/Next.js 등에서 react-native-web)에서는 번들러 define으로 `__DEV__`를 정의해야 함(정의하지 않으면 모듈 로드 시 `ReferenceError`).
4. Quick start: theme 타입 augmentation(`declare module 'stylo-native' { interface StyloTheme extends AppTheme {} }`) → `defineThemes({ light, dark }, 'light')`(앱에서 정확히 1회, module scope, `{ handles, store }` 반환) → root `<ThemeProvider store={store}>` → `createStyleSheet((t) => ({...}))` → 컴포넌트에서 `const s = useStyles(styles)`.
5. static sheet: `createStyleSheet({...})`는 `StyleSheet.create`와 동일한 객체(identity). `useStyles`에 넘겨도 되고 안 넘겨도 된다.
6. themed sheet: factory는 순수해야 하고 매번 새 객체를 반환해야 함. theme별 sheet는 첫 선택 시 lazy build 후 캐시(같은 theme에서는 항상 같은 객체). themed sheet에서 `styles.card`처럼 직접 읽으면 컴파일 에러(dev에서는 경고 후 `undefined`).
7. variants: `variants({ base?, axes, defaults? })` 선언, 호출은 객체 인자 `s.button({ tone: 'primary', disabled: true })`; 적용 순서 base → 축 선언 순서; boolean axis(키가 `true`/`false`뿐)는 `false` branch 자동 합성·기본 false; enum 기본값은 첫 선언값; 미선언 값은 기본값으로 대체(dev 경고); compound variants 없음(대체: 결합 축, 배열 합성, escape hatch).
8. 전역 테마 전환: `store.set('dark')` 또는 `store.set(handle)`; 시스템 스킴 추종은 앱 코드에서 `Appearance.addChangeListener` → `store.set`. `store.set`은 렌더 중 호출 금지(이벤트·effect에서). 테스트에서는 `act()` 안.
9. 사용자별 동적 테마: `createTheme({ ...handles.light.theme, colors: {...} }, name?)` → handle, `releaseTheme(handle)`; initial/current handle은 release 불가(`false` 반환); 해제된 handle로 렌더하면 캐시 없이 매번 빌드됨(dev 경고). `createTheme`는 `defineThemes` 이후, handler/effect에서.
10. `DynamicColorIOS`/`PlatformColor` 토큰: static sheet 색상 값으로 넣으면 iOS에서 시스템 스킴을 JS 없이 따른다(iOS 색상 한정; Android `PlatformColor`와 `Text`는 확인되지 않음이라고 명시).
11. class component: `ThemeContext`(contextType) + `stylo-native/core`의 `resolveStyles(def, handle)`.
12. escape hatch: sheet 값이 함수면 그대로 통과(라이브러리 캐시 없음, 매 렌더 실행, 순수해야 함, React Compiler가 호출 지점을 memo할 수 있음).
13. web·SSR: react-native-web에서 동작하되 최적화되지 않음. SSR은 request마다 `<ThemeProvider theme={handle}>`만 쓰고 `store.set`을 호출하지 않는다.
14. dev 메시지 개요와 release 차이: dev에서만 `[stylo]` 접두 진단(W1~W26)이 나오며 대부분 `console.error` 1회, 프로그래머 오류 7종만 throw; release에는 dev Proxy·freeze·검사가 없다. 대표 메시지 5~8개를 상황 → 조치로 표로 요약(전체 카탈로그 번호 나열은 불필요).
15. 주의사항: dev 빌드에서 벤치마크하지 말 것(dev Proxy·freeze 때문에 release와 다름); theme별 sheet를 교대로 읽는 패턴보다 한 theme sheet를 쓰는 것이 자연스러움; Reanimated worklet은 sheet 전체가 아니라 primitive 값을 캡처하고 `s`를 deps에 넣을 것; `useStyles`를 module scope에서 호출하지 말 것(rules-of-hooks); FlatList row는 `useStyles`를 row 컴포넌트 안에서 호출하거나 `extraData`로 전환 전달.
16. `StyleSheet.create`에서 마이그레이션: static은 import 교체 한 줄; themed는 factory로 감싸고 컴포넌트마다 `const s = useStyles(styles)` 추가(남는 `styles.x` 참조는 컴파일 에러가 체크리스트); class component는 위 11.
17. API 레퍼런스: main(`stylo-native`) — `createStyleSheet`, `variants`, `defineThemes`, `createTheme`, `releaseTheme`, `useStyles`, `useTheme`, `ThemeProvider`, `ThemeContext`, 타입 `StyloTheme`·`Style`·`Args`·`VariantDecl`·`VariantFn`·`VariantFnOf`·`Resolve`·`SheetInput`·`ValidSheet`·`ThemedSheet`·`StylesOf`·`ThemeHandle`·`ThemeStore`·`ThemeProviderProps`; `/core`(`stylo-native/core`, React import 없음) — 위 비-React 함수 + `resolveStyles`, `prewarm(handle, defs?)`(첫 paint 이후 idle에서 호출 권장, variant entry는 채우지 않음). `__` 접두 함수는 테스트 전용이라고 한 줄만. 각 항목은 시그니처 한 줄 + 한 문장 설명. 실제 export 목록은 `packages/stylo-native/src/index.ts`·`src/core/index.ts`에서 확인해 일치시킨다.
18. 라이선스: MIT.

금지: 특정 코드 라인 번호·파일 경로(`src/...`)·설계 문서명·`docs/`·Phase/§/D·H·V 번호·성능 수치(ms/ns/배수)·외부 vendor 벤치 수치. 예제 코드는 백틱 코드 펜스로.

마지막으로 `packages/stylo-native/package.json`의 `files`에 `README.ko.md`를 추가한다(`README.md`·`LICENSE`·`package.json`은 npm이 자동 포함). `npm pack --dry-run`으로 `README.ko.md`가 tarball에 포함되는지 확인한다.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- API 레퍼런스의 export 목록이 실제 `src/index.ts`·`src/core/index.ts`와 정확히 일치해야 한다(`__devInfo`는 이전 step에서 제거됨).
- `__DEV__` 미정의 시 `ReferenceError`가 난다는 요구사항과 define 예시(webpack DefinePlugin, Vite define)를 유지한다.
- `store`는 라이브러리 export가 아니라 `defineThemes` 반환값임을 명확히 한다.
- `prewarm`은 `/core`에서만 export됨을 명시한다.
- AC 정규식이 `[0-9]+ ?ms`를 잡으므로 `150ms` 같은 문구를 쓰지 않는다; 버전 표기 `0.82`는 허용된다.

## Acceptance Criteria

```bash
test -s packages/stylo-native/README.md && test -s packages/stylo-native/README.ko.md && ! grep -nE "docs/|\.tsx?:[0-9]|Phase [0-9]|§|\bD[0-9]{1,2}\b|\bH[0-9]{1,2}\b|\bV[0-9]{1,2}\b|[0-9]+(\.[0-9]+)? ?(ms|ns)\b" packages/stylo-native/README.md packages/stylo-native/README.ko.md && cd packages/stylo-native && npm pack --dry-run 2>&1 | grep -q README.ko.md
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
- README에 파일 경로·코드 라인·설계 문서명을 쓰지 마라. 이유: README는 사용 문서이며 내부 구조와 함께 낡는 참조를 남기지 않는다(ADR-016).
- 라이브러리 소스를 바꾸지 마라(`package.json`의 `files` 추가 제외). 이유: 이 step은 문서 step이다.
- 기존 테스트를 깨뜨리지 마라

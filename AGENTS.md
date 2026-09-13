# AGENTS.md — stylo-native 저장소 작업 규칙

이 파일이 프로젝트 규칙의 본문이다. `CLAUDE.md`는 이 파일을 참조하는 한 줄만 둔다.
설계 진입 자료는 `docs/design/README.md`(결정 로그 D1~D83은 변경 금지, 새 결정은 사용자 질문으로).

## 레이아웃

```
packages/stylo-native/      라이브러리(pure JS, react-native-builder-bob: CJS + ESM + .d.ts)
  src/core/                 React 없는 core(레지스트리·ThemedSheet·build/fill/dedupe·dev Proxy·HMR·타입). dev 메시지는 W1~W25(W1~W24 = Phase 4 §7.5, W25 = Phase 6 사전 작업: defineThemes 전 themed 해석 시 dev throw)
  src/react/                adapter(ThemeProvider bridge, useStyles, useTheme, ThemeContext)
  src/index.ts              main entry `stylo-native` = core 재export(resolveStyles·__resetForTests·prewarm 제외) + adapter
  src/core/index.ts         `stylo-native/core` entry(React import 없음; react-native의 StyleSheet만 src/core/rn.ts 한 모듈에 격리)
  src/__tests__/            Jest(native 프로젝트 = @react-native/jest-preset, web 프로젝트 = react-native-web + jsdom)
  src/__typetests__/        tsc 전용 타입 테스트(@ts-expect-error)
apps/benchmark/             Expo SDK 57 앱(Hermes, New Architecture). smoke 화면 + Phase 6 벤치 시나리오 등록 지점(src/scenarios/)
fixtures/jest-rn/           packed tarball 검증(@react-native/jest-preset, RN 최신) — npm으로 별도 설치
fixtures/jest-expo/         packed tarball 검증(jest-expo) — npm으로 별도 설치
docs/design/                설계 문서(README.md가 유일한 진입 자료)
```

## 명령(저장소 루트, yarn 4 workspaces)

이 저장소는 yarn 4(`.yarn/releases/yarn-4.18.0.cjs`)를 쓴다. 전역 `yarn`이 1.x면 `corepack enable` 후 `yarn`을 쓰거나 `corepack yarn`으로 실행한다.

| 목적 | 명령 |
|---|---|
| 설치 | `corepack yarn install` |
| 라이브러리 빌드(lib/) | `corepack yarn workspace stylo-native build` |
| 타입 검사(strict) | `corepack yarn workspace stylo-native tsc --noEmit` |
| Jest(native + web 프로젝트) | `corepack yarn workspace stylo-native test` |
| React Compiler 스냅샷만 | `corepack yarn workspace stylo-native test --selectProjects native -t compiler` |
| tarball 검증(두 Jest preset) | `corepack yarn workspace stylo-native pack --out ../../fixtures/stylo-native.tgz` 후 `fixtures/*`에서 `npm uninstall stylo-native && npm install ../stylo-native.tgz && npm test`(같은 버전의 tarball은 npm 캐시가 재사용하므로 uninstall이 필요) |
| 벤치 앱 | `cd apps/benchmark && npx expo-doctor && npx expo start` (iOS: `i`, web: `w`). 라이브러리 소스를 바꾸면 앱이 `lib/`를 읽으므로 먼저 `build` |
| React Compiler on/off | `apps/benchmark/app.json` → `expo.experiments.reactCompiler` |

## 규율(docs/design/README.md §8 요약, 변경 금지)

1. **fact / hypothesis 분리.** 소스로 검증된 것만 [fact]. 측정 안 된 수치·성능 주장은 전부 [H<n>] + 측정 방법.
2. **측정 안 된 수치 금지.** 실기기 release 측정(Phase 6) 전에는 어떤 성능 수치도 사실로 쓰지 않는다. 외부 vendor 수치는 출처와 함께 "vendor 측정"으로만. 문서·PR·코멘트·보고서 모두 해당.
3. **`CLAUDE.md`는 `AGENTS.md`를 참조하는 한 줄만.**
4. **pure JS · `npx expo install` 호환.** native 코드 없음, `peerDependencies: { react: '*', 'react-native': '>=0.82' }`, react-native deep import 금지(공개 `StyleSheet`만, `src/core/rn.ts` 한 모듈).
5. **우선순위 고정**: 1 runtime perf, 2 allocation, 3 RN 호환, 4 예측 가능성, 5 타입, 6 DX, 7 기능 수.
6. **변경 금지 결정(README §2 D1~D83)은 재논의하지 않는다.** 새 결정이 필요하면 사용자 질문으로 올린다. 문서 간 불일치는 README §9에 추가한다.
7. **compiler on·off 양쪽 정확성.** Expo(compiler on)와 RN CLI(off, inlineRequires) 두 regime에서 같은 동작.
8. **dev/release 분리 테스트.** dev Proxy·HMR stash·freeze는 release에 없으므로 두 경로를 따로 테스트한다(`__DEV__` 분기).
9. **정책값은 정책값으로 표기**(sweep 64, defConstructions 500, variant size 256, sheet keys 64, live themes 64).
10. **hot path에 지름길 금지.** `useStyles`/`resolveStyles`/variant 호출은 `docs/design/phase3-data-structures.md` §3 연산 목록 그대로(Proxy·getter·Map·Symbol 키·computed string(variant 축 제외)·할당 없음).

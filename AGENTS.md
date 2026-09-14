# AGENTS.md — stylo-native 저장소 작업 규칙

이 파일이 프로젝트 규칙의 본문이다. `CLAUDE.md`는 이 파일을 참조하는 한 줄만 둔다.
설계 정본은 `docs/PRD.md`(요구사항·데이터 모델·용어집), `docs/adr/ADR-001~016.md`(확정 결정, 변경 금지 — 새 결정은 사용자 질문으로), `docs/ARCHITECTURE.md`(디렉터리·레이어), `docs/phases/`(빌드 계획, `harness:executing`이 실행)다. 이전 설계 문서 세트는 삭제됐고 원문은 git 이력(커밋 18dc754)에 있다.

## 레이아웃

```
packages/stylo-native/      라이브러리(pure JS, react-native-builder-bob: CJS + ESM + .d.ts)
  src/core/                 React 없는 core(레지스트리·ThemedSheet·build/fill/dedupe·dev Proxy·HMR·타입). dev 메시지는 W1~W26(카탈로그 규칙은 ADR-008)
  src/react/                adapter(ThemeProvider bridge, useStyles, useTheme, ThemeContext)
  src/index.ts              main entry `stylo-native` = core 재export(resolveStyles·__resetForTests·prewarm 제외) + adapter
  src/core/index.ts         `stylo-native/core` entry(React import 없음; react-native의 StyleSheet만 src/core/rn.ts 한 모듈에 격리)
  src/__tests__/            Jest(native 프로젝트 = @react-native/jest-preset, web 프로젝트 = react-native-web SSR, node 환경)
  src/__typetests__/        tsc 전용 타입 테스트(@ts-expect-error)
packages/bench-harness/     private 벤치 하네스(빌드 없음, Metro가 TS 소스를 직접 읽음; peer react/react-native). src/ = BenchHost·runScenario·env·report·stats·types, scripts/ = collect.mjs(serve|ingest|summary|competitors, --dir·--lib·--apps)·check-gates.mjs
apps/benchmark/             Expo SDK 57 앱(Hermes, New Architecture). smoke 화면 + 벤치 시나리오 등록 지점(src/scenarios/), 결과(results/), 앱 전용 스크립트(scripts/ h13-tsc·gen-s8)
apps/bench-nativewind/      NativeWind 전용 벤치 앱(Expo SDK 57, NativeWind v4 babel/metro 변환). S2/S3/S4/S5를 impl a(StyleSheet.create)·nativewind로만 측정, 결과(results/, --lib nativewind 태그)는 이 앱의 a 대비 상대 비교만
apps/bench-unistyles/       Unistyles 3 전용 벤치 앱(Expo SDK 57, Nitro + 필수 babel plugin root src/). S2/S3/S4/S5를 impl a(baseline/, plugin root 밖의 StyleSheet.create)·unistyles(src/scenarios/)로만 측정, 결과(results/, --lib unistyles 태그)는 이 앱의 a 대비 상대 비교만
apps/example/               예제 앱(Expo SDK 57, Expo Router). app/ = root layout(ThemeProvider + Appearance 추종) + 관용구 화면 라우트 9개, src/theme.ts = augmentation·defineThemes 1회, __tests__/ = jest-expo(라이브러리는 lib/commonjs로 해석)
  app/*.tsx                 화면 9개(각각 testID="result"에 PASS/FAIL 자체 검증): static(createStyleSheet(object)) · themed(factory + useStyles) · variants(axes/defaults) · theme-switch(store.set + Appearance) · user-theme(createTheme/releaseTheme + scoped Provider) · dynamic-color(DynamicColorIOS/PlatformColor 토큰, Platform.OS 분기; Jest는 iOS·Android preset 양쪽) · class-component(ThemeContext + resolveStyles) · migration(StyleSheet.create+useContext+useMemo vs createStyleSheet+useStyles 병치) · modal-check(Modal 안 useStyles 소비자의 전환 추종)
fixtures/jest-rn/           packed tarball 검증(@react-native/jest-preset, RN 최신) — npm으로 별도 설치
fixtures/jest-expo/         packed tarball 검증(jest-expo) — npm으로 별도 설치
docs/PRD.md                 제품 요구사항(§7 데이터 모델·§7.4 용어집이 도메인 용어의 단일 소스)
docs/adr/                   ADR-001~016(append-only; 본문 편집 금지, 폐기는 supersede)
docs/ARCHITECTURE.md        디렉터리·레이어·관계 다이어그램(예정 패키지는 "(planned, phase N)" 표기)
docs/phases/                phase 원장(index.json)과 step 브리프(0-v1-hardening → 1-measurement → 2-competitors → 3-example → 4-device)
docs/conventions/           step 실행 세션이 읽는 프레임워크 행동 컨벤션(expo·react·typescript, 플러그인에서 vendor됨)
docs/.harness/              렌더러 입력(prd-input.json만 커밋, 나머지 *-input.json은 1회용)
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
| tarball PM 호환 검증(npm 필수, bun·pnpm은 있으면) | `node scripts/verify-install.mjs [--keep]` — yarn pack → 임시 프로젝트에 npm/bun/pnpm 설치 후 `stylo-native`·`stylo-native/core` 해석(require → CJS, `--conditions=react-native` → ESM) 확인 |
| 벤치 앱 | `cd apps/benchmark && npx expo-doctor && npx expo start` (iOS: `i`, web: `w`). 라이브러리 소스를 바꾸면 앱이 `lib/`를 읽으므로 먼저 `build` |
| 예제 앱 | `cd apps/example && npx expo start` (iOS: `i`, web: `w`). tsc: `corepack yarn workspace example tsc --noEmit`, Jest: `corepack yarn workspace example test`. 라이브러리 소스를 바꾸면 앱이 `lib/`를 읽으므로 먼저 `build` |
| 벤치 수집·요약 | `apps/benchmark/results/README.md`의 절차(앱 디렉터리에서 `node ../../packages/bench-harness/scripts/collect.mjs serve|ingest|summary --dir results`, regime 태그 필수) |
| 경쟁 벤치 요약 | `node packages/bench-harness/scripts/collect.mjs competitors --apps apps/benchmark,apps/bench-nativewind,apps/bench-unistyles` → `apps/benchmark/results/competitors.md`(앱마다 라이브러리 impl vs 그 앱의 baseline a 판정만, 앱 간 절대값 비교 없음; 파일 누락은 `missing`) |
| React Compiler on/off | `apps/benchmark/app.json` → `expo.experiments.reactCompiler` |
| 다음 phase 실행 | `harness:executing`(`docs/phases/index.json`의 첫 pending phase) |

## 규율(변경 금지; 근거는 ADR)

1. **fact / hypothesis 분리.** 소스로 검증된 것만 [fact]. 측정 안 된 수치·성능 주장은 전부 가설 + 측정 방법(ADR-013).
2. **측정 안 된 수치 금지.** 실기기 release 측정 파일은 있다(`apps/benchmark/results/ios-device-release-*.json`, 판정은 같은 디렉터리의 `device-verdicts.md`). 그래도 성능 수치는 여전히 `apps/benchmark/results/`의 JSON·summary.md에만 두고, 문서·PR·코멘트·보고서·README에는 판정(pass/fail/노이즈 이내)만 regime 태그와 함께 쓴다. 측정 안 된 수치·성능 주장은 사실로 쓰지 않는다. 외부 vendor 수치는 출처와 함께 "vendor 측정"으로만(ADR-013).
3. **`CLAUDE.md`는 `AGENTS.md`를 참조하는 한 줄만.**
4. **pure JS · `npx expo install` 호환.** native 코드 없음, `peerDependencies: { react: '*', 'react-native': '>=0.82' }`, react-native deep import 금지(공개 `StyleSheet`만, `src/core/rn.ts` 한 모듈)(ADR-010).
5. **우선순위 고정**: 1 runtime perf, 2 allocation, 3 RN 호환, 4 예측 가능성, 5 타입, 6 DX, 7 기능 수(PRD §1.4, ADR-007).
6. **변경 금지 결정(ADR-001~ADR-016, 통합 원문 D1~D83)은 재논의하지 않는다.** 새 결정이 필요하면 사용자 질문으로 올린다(step 실행 중이면 status `blocked`). ADR 본문은 편집하지 않고 새 ADR로 supersede한다.
7. **compiler on·off 양쪽 정확성.** Expo(compiler on)와 RN CLI(off, inlineRequires) 두 regime에서 같은 동작(ADR-013 정확성 게이트, ADR-008).
8. **dev/release 분리 테스트.** dev Proxy·HMR stash·freeze는 release에 없으므로 두 경로를 따로 테스트한다(`__DEV__` 직접 분기, ADR-008).
9. **정책값은 정책값으로 표기**(sweep 64, defConstructions 500, variant size 256, sheet keys 64, live themes 64)(ADR-007).
10. **hot path에 지름길 금지.** `useStyles`/`resolveStyles`/variant 호출은 ADR-007의 release hot path 연산 목록 그대로(Proxy·getter·Map·Symbol 키·computed string(variant 축 제외)·할당 없음).
11. **코드 주석은 문서를 참조하지 않는다.** 주석은 내용을 서술하고, 문서끼리만 서로 참조한다. dev 메시지 번호(W1~W26)는 코드 카탈로그이므로 유지(ADR-016).

# Step 2: bench-unistyles

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-014.md](/docs/adr/ADR-014.md)
- [docs/adr/ADR-013.md](/docs/adr/ADR-013.md)
- [apps/bench-nativewind/app.json](/apps/bench-nativewind/app.json)
- [apps/bench-nativewind/results/README.md](/apps/bench-nativewind/results/README.md)
- [packages/bench-harness/src/index.ts](/packages/bench-harness/src/index.ts)
- [packages/bench-harness/scripts/collect.mjs](/packages/bench-harness/scripts/collect.mjs)
- [apps/benchmark/src/scenarios/bench/s4-variant.tsx](/apps/benchmark/src/scenarios/bench/s4-variant.tsx)
- [apps/benchmark/src/scenarios/bench/s5-theme.tsx](/apps/benchmark/src/scenarios/bench/s5-theme.tsx)
- [docs/conventions/expo.md](/docs/conventions/expo.md)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: Unistyles 3 전용 벤치 앱 `apps/bench-unistyles`를 이전 step(`apps/bench-nativewind`)과 같은 방식으로 만들고 S2/S3/S4/S5를 Unistyles 관용구로 구현해 iOS 시뮬레이터 release·Android 에뮬레이터 release에서 수집한다(ADR-014).

1. 앱 생성: `apps/bench-nativewind`의 골격(app.json 설정, BenchScreen, `bench-harness` 의존, scripts)을 복사해 `apps/bench-unistyles`(name `bench-unistyles`, slug/bundleIdentifier/package 변경)로 만들고 NativeWind 관련 설정은 제거한다.
2. 설치: `cd apps/bench-unistyles && npx expo install react-native-unistyles react-native-nitro-modules react-native-edge-to-edge`(Unistyles 3의 요구 의존성; SDK 57 호환 버전을 expo가 고른다). `babel.config.js`에 `['react-native-unistyles/plugin', { root: 'src' }]` 추가. New Architecture 전용이며 Expo Go 불가 → `expo run:ios`/`run:android`(이미 그렇게 수집한다).
3. Unistyles 설정: `src/unistyles.ts`에서 `StyleSheet.configure({ themes: { light, dark }, settings: { initialTheme: 'light' } })`(react-native-unistyles의 `StyleSheet`)와 타입 augmentation(`UnistylesThemes`). 앱 entry에서 먼저 import.
4. 시나리오: impl `a`(StyleSheet.create, RN 것)와 `unistyles`(react-native-unistyles의 `StyleSheet.create((theme) => ({...}))`; 테마 전환은 `UnistylesRuntime.setTheme('dark')`; variants는 Unistyles variants API(`variants: { tone: {...}, disabled: { true: {...} } }` + `styles.useVariants({...})`)). 규모는 `apps/benchmark`와 동일. `check` 필수 true. `compare`: `[{ target: 'unistyles', baseline: 'a', metric: <primary>, tag: 'competitor' }]`.
5. 수집: 이전 step과 같은 명령에 `--lib unistyles --dir results`, 결과는 `apps/bench-unistyles/results/`. `summary --dir results` 실행. `results/README.md`에 규칙 문구(이 앱의 baseline a 대비만).

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- Unistyles babel plugin의 `root` 밖에 둔 컴포넌트는 자동 갱신되지 않는다 — 시나리오 파일은 `src` 아래에 둔다.
- Unistyles의 baseline `a`도 같은 앱(plugin 적용 상태)에서 측정되므로 plugin이 `a` 코드를 건드리는지 확인하고(plugin은 `react-native-unistyles` import가 있는 파일만 변환), `a` 파일에는 unistyles import를 두지 않는다.
- Nitro 모듈 때문에 pod 설치·Android 빌드 시간이 길다; 실패 시 `npx expo prebuild --clean` 후 재시도.
- `check`는 전환 후 실제 렌더된 색상으로 판정한다.

## Acceptance Criteria

```bash
corepack yarn workspace bench-unistyles tsc --noEmit && node -e "const fs=require('fs');const d='apps/bench-unistyles/results';const files=fs.readdirSync(d).filter(x=>/^(ios-simulator|android-emulator)-release-unistyles-[0-9]{8}\.json$/.test(x));const byKind={};for(const f of files.sort()){byKind[f.split('-release-')[0]]=f}const kinds=Object.keys(byKind);if(!kinds.includes('ios-simulator')||!kinds.includes('android-emulator')){console.error('need ios-simulator and android-emulator unistyles files');process.exit(1)}for(const f of Object.values(byKind)){const j=JSON.parse(fs.readFileSync(d+'/'+f,'utf8'));for(const id of ['S2','S3','S4','S5']){const s=j.scenarios&&j.scenarios[id];if(!s||!s.impls||!s.impls.a||!s.impls.unistyles){console.error(f+': '+id+' missing impls a/unistyles');process.exit(1)}for(const [k,im] of Object.entries(s.impls)){for(const smp of im.samples){if(smp.check!==true){console.error(f+': '+id+'/'+k+' round '+smp.round+' check!=true');process.exit(1)}}}}console.log('ok '+f)}"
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
- 성능 수치(ms/ns/bytes/배수)를 문서·주석·README·커밋 메시지에 쓰지 마라. 이유: ADR-013의 수치 금지 규율. 수치는 regime 태그와 함께 각 앱 `results/`의 JSON·summary.md에만 둔다.
- D1~D83·ADR-001~ADR-016의 결정을 재론하거나 바꾸지 마라. 이유: 변경 금지 결정. 새 결정이 필요하면 이 step의 status를 `blocked`로 두고 `blocked_reason`에 질문을 적어 사용자에게 넘긴다.
- Unistyles를 `apps/benchmark`나 `apps/bench-nativewind`에 설치하지 마라. 이유: 필수 babel plugin이 앱 전역 변환이라 다른 측정을 오염시킨다(ADR-014).
- 앱 간 절대값 비교 문구를 쓰지 마라. 이유: ADR-014.
- 기존 테스트를 깨뜨리지 마라

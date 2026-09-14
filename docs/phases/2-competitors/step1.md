# Step 1: bench-nativewind

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-014.md](/docs/adr/ADR-014.md)
- [docs/adr/ADR-013.md](/docs/adr/ADR-013.md)
- [apps/benchmark/app.json](/apps/benchmark/app.json)
- [apps/benchmark/results/README.md](/apps/benchmark/results/README.md)
- [packages/bench-harness/src/index.ts](/packages/bench-harness/src/index.ts)
- [packages/bench-harness/scripts/collect.mjs](/packages/bench-harness/scripts/collect.mjs)
- [apps/benchmark/src/scenarios/bench/s2-mount.tsx](/apps/benchmark/src/scenarios/bench/s2-mount.tsx)
- [apps/benchmark/src/scenarios/bench/s3-rerender.tsx](/apps/benchmark/src/scenarios/bench/s3-rerender.tsx)
- [apps/benchmark/src/scenarios/bench/s4-variant.tsx](/apps/benchmark/src/scenarios/bench/s4-variant.tsx)
- [apps/benchmark/src/scenarios/bench/s5-theme.tsx](/apps/benchmark/src/scenarios/bench/s5-theme.tsx)
- [apps/benchmark/src/scenarios/bench/BenchScreen.tsx](/apps/benchmark/src/scenarios/bench/BenchScreen.tsx)
- [docs/conventions/expo.md](/docs/conventions/expo.md)
- [docs/conventions/react.md](/docs/conventions/react.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: NativeWind 전용 벤치 앱 `apps/bench-nativewind`를 만들고 S2/S3/S4/S5를 NativeWind 관용구로 구현해 iOS 시뮬레이터 release·Android 에뮬레이터 release에서 수집한다. 비교는 이 앱 안의 baseline `a`(StyleSheet.create) 대비 상대 판정만(ADR-014).

1. 앱 생성: `npx create-expo-app@latest apps/bench-nativewind --template blank-typescript`(SDK 57인지 확인; 아니면 `npx expo install expo@^57`). `package.json` `name: "bench-nativewind"`, `private: true`, `scripts.tsc: "tsc"`, 의존성에 `"bench-harness": "workspace:*"`. `app.json`은 `apps/benchmark/app.json`의 설정을 복사(iOS `NSAppTransportSecurity`·`NSLocalNetworkUsageDescription`, Android `expo-build-properties`의 `usesCleartextTraffic`, `web.output`, `experiments.reactCompiler: true`)하고 slug/bundleIdentifier/package만 `bench-nativewind`로 바꾼다. `corepack yarn install`.
2. NativeWind 설치: `cd apps/bench-nativewind && npx expo install nativewind tailwindcss`(SDK 57 호환 최신을 expo가 고른다). 설치된 NativeWind major의 공식 설정 절차를 따른다(v4: `tailwind.config.js` content 경로, `global.css`, `babel.config.js`에 `nativewind/babel` preset, `metro.config.js`에 `withNativeWind`; v5는 그 버전의 문서대로). 이 앱 안에서만 적용된다(앱 전역 변환이므로 별도 앱인 이유).
3. 시나리오(`src/scenarios/{s2,s3,s4,s5}.tsx`): `bench-harness`의 `BenchScenario` 계약을 그대로 쓴다. 각 시나리오에 impl `a`(StyleSheet.create, `apps/benchmark`의 `a` 구현을 그대로 옮김)와 `nativewind`(NativeWind 관용구: `className`으로 스타일, 테마 전환은 `dark:` variant + `useColorScheme().setColorScheme('dark'|'light')`(NativeWind 제공 hook), variants는 조건부 className 조합). 규모(N=1000, K, 라운드)는 `apps/benchmark`의 같은 시나리오와 동일. `check`는 렌더된 값(배경색 등)이 기대와 일치하는지로 판정하고 반드시 `true`여야 한다. `compare`: `[{ target: 'nativewind', baseline: 'a', metric: <primary>, tag: 'competitor' }]`.
4. 화면: `apps/benchmark`의 `BenchScreen`처럼 `EXPO_PUBLIC_BENCH_AUTORUN`/`EXPO_PUBLIC_BENCH_ONLY`/`EXPO_PUBLIC_BENCH_HOST`를 읽어 자동 실행하고 `STYLO_BENCH` 줄을 내보낸다(하네스의 report 모듈 사용).
5. 수집: 결과 디렉터리 `apps/bench-nativewind/results/`.
```bash
cd apps/bench-nativewind
node ../../packages/bench-harness/scripts/collect.mjs serve --platform ios --device-kind simulator --regime release --lib nativewind --dir results --exit-on-done &
EXPO_PUBLIC_BENCH_AUTORUN=1 EXPO_PUBLIC_BENCH_HOST=$(ipconfig getifaddr en0):8765 EXPO_PUBLIC_BENCH_COMMIT=$(git rev-parse --short HEAD) npx expo run:ios --configuration Release
node ../../packages/bench-harness/scripts/collect.mjs serve --platform android --device-kind emulator --regime release --lib nativewind --dir results --exit-on-done &
EXPO_PUBLIC_BENCH_AUTORUN=1 EXPO_PUBLIC_BENCH_HOST=10.0.2.2:8765 EXPO_PUBLIC_BENCH_COMMIT=$(git rev-parse --short HEAD) npx expo run:android --variant release
```
수집 후 `node ../../packages/bench-harness/scripts/collect.mjs summary --dir results`. `apps/bench-nativewind/results/README.md`에 파일명 규칙·regime·"이 앱의 baseline a 대비만 비교" 문구를 적는다(수치 없음).

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- NativeWind의 다크 모드 전환이 `useColorScheme().setColorScheme`인지 그 버전의 API인지 설치된 버전의 문서로 확인하고, 전환이 실제로 commit됐는지 `check`로 판정한다.
- S4 variants: NativeWind에는 선언형 variants가 없으므로 조건부 className 조합으로 같은 시각 결과를 만들고, 정확성은 렌더된 값으로 판정한다.
- Android 에뮬레이터에서 호스트는 `10.0.2.2`(또는 `adb reverse tcp:8765 tcp:8765`)로 접근한다.
- `stylo-native`는 이 앱에 설치하지 않는다 — baseline `a`와 `nativewind`만.
- React Compiler on 상태에서 NativeWind babel preset과 충돌하면 plugin 순서를 조정하되, `experiments.reactCompiler`는 benchmark 앱과 같게 유지한다.

## Acceptance Criteria

```bash
corepack yarn workspace bench-nativewind tsc --noEmit && node -e "const fs=require('fs');const d='apps/bench-nativewind/results';const files=fs.readdirSync(d).filter(x=>/^(ios-simulator|android-emulator)-release-nativewind-[0-9]{8}\.json$/.test(x));const byKind={};for(const f of files.sort()){byKind[f.split('-release-')[0]]=f}const kinds=Object.keys(byKind);if(!kinds.includes('ios-simulator')||!kinds.includes('android-emulator')){console.error('need ios-simulator and android-emulator nativewind files');process.exit(1)}for(const f of Object.values(byKind)){const j=JSON.parse(fs.readFileSync(d+'/'+f,'utf8'));for(const id of ['S2','S3','S4','S5']){const s=j.scenarios&&j.scenarios[id];if(!s||!s.impls||!s.impls.a||!s.impls.nativewind){console.error(f+': '+id+' missing impls a/nativewind');process.exit(1)}for(const [k,im] of Object.entries(s.impls)){for(const smp of im.samples){if(smp.check!==true){console.error(f+': '+id+'/'+k+' round '+smp.round+' check!=true');process.exit(1)}}}}console.log('ok '+f)}"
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
- NativeWind를 `apps/benchmark`에 설치하지 마라. 이유: 앱 전역 Babel/Metro 변환이 baseline과 stylo 측정을 오염시킨다(ADR-014).
- 앱 간(예: bench-nativewind의 `nativewind` vs benchmark의 `d`) 절대값을 비교하는 문구를 쓰지 마라. 이유: 앱마다 번들·변환이 달라 절대값 비교는 무효(ADR-014).
- 기존 테스트를 깨뜨리지 마라

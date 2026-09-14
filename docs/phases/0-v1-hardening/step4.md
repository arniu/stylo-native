# Step 4: publish-prep

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- [docs/PRD.md](/docs/PRD.md)
- [docs/ARCHITECTURE.md](/docs/ARCHITECTURE.md)
- [docs/adr/ADR-010.md](/docs/adr/ADR-010.md)
- [docs/adr/ADR-016.md](/docs/adr/ADR-016.md)
- [packages/stylo-native/package.json](/packages/stylo-native/package.json)
- [packages/stylo-native/README.md](/packages/stylo-native/README.md)
- [packages/stylo-native/README.ko.md](/packages/stylo-native/README.ko.md)
- [docs/conventions/typescript.md](/docs/conventions/typescript.md)

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 작업

목표: npm 배포 준비를 마친다(publish 자체는 하지 않는다 — 수동, ADR-010).

1. LICENSE: `packages/stylo-native/LICENSE`에 MIT 전문(`Copyright (c) 2026 TaekyungHa`)을 쓰고 같은 내용을 저장소 루트 `LICENSE`로 복사한다.
2. `packages/stylo-native/package.json`: `git remote get-url origin`(예: `https://github.com/<owner>/<repo>.git`)에서 도출해 `repository: { type: 'git', url: 'git+https://github.com/<owner>/<repo>.git', directory: 'packages/stylo-native' }`, `homepage: 'https://github.com/<owner>/<repo>#readme'`, `bugs: { url: 'https://github.com/<owner>/<repo>/issues' }`, `keywords`(react-native, expo, stylesheet, styles, theme, theming, variants, typescript, hermes, new-architecture 등)를 추가한다. `version`은 `0.1.0` 유지. `files`는 `src`·`lib`(테스트 제외 패턴 유지)·`README.ko.md`만 명시하고, tarball에 `src`·`lib`·`README.md`·`README.ko.md`·`LICENSE`·`package.json` 외 파일이 없어야 한다.
3. `packages/stylo-native/CHANGELOG.md`: Keep a Changelog 형식, `## 0.1.0 - <오늘 날짜>` 항목에 최초 공개 범위(static/themed sheet, variants, theme store·Provider, 동적 theme, dev 진단, CJS+ESM dual, `/core` entry)를 성능 수치 없이 적는다. `files`에는 넣지 않는다(저장소용).
4. 루트 `scripts/verify-install.mjs`(Node ESM) 작성. 동작: (a) `corepack yarn workspace stylo-native pack --out <tmp>/stylo-native.tgz`로 tarball 생성 → (b) 임시 디렉터리 3개를 만들어 각각 `npm`, `bun`, `npx pnpm`으로 tarball을 설치(peer 자동 설치 off: npm `--legacy-peer-deps`, bun `--omit=peer` 또는 동등 옵션, pnpm `--config.auto-install-peers=false`; 각 PM에 `package.json`은 `{ "name": "probe", "private": true }`) → (c) 각 디렉터리에서 `node -e` 로 `require.resolve('stylo-native')`가 `lib/commonjs/index.js`로, `require.resolve('stylo-native/core')`가 `lib/commonjs/core/index.js`로, `node --conditions=react-native -e "..."`에서는 둘 다 `lib/module/...`로 해석되는지 확인(peer가 없으므로 `require.resolve`만 하고 import는 하지 않는다) → (d) 하나라도 실패하면 exit 1, 전부 통과하면 PM별 결과를 한 줄씩 출력하고 exit 0. bun이나 pnpm이 호스트에 없으면 그 PM은 `skipped`로 표시하되 npm은 필수. 시그니처: `node scripts/verify-install.mjs [--keep]`(`--keep`이면 임시 디렉터리 유지).
5. 선택 확인(AC 아님): `fixtures/jest-expo`에서 `npm uninstall stylo-native && npx expo install ../stylo-native.tgz && npm test`가 통과하는지 확인하고 결과를 step summary에 적는다.
6. AC 실행: `npm publish --dry-run` 출력에 `docs/`, `.claude`, `apps/`, `fixtures/`, `__tests__`, `__typetests__`가 없고 `LICENSE`·`README.ko.md`가 있어야 한다.

루트 `AGENTS.md`의 명령 표에 `node scripts/verify-install.mjs`(tarball PM 호환 검증) 한 줄을 추가한다.

## 반드시 처리할 엣지

아래 엣지/실패 모드를 구현에서 반드시 다루고, Acceptance Criteria가 이를 검증하도록 작성하라:

- `prepack: bob build`가 pack 때 실행되므로 `lib/`가 최신이어야 하고, `npm publish --dry-run`에서도 prepack이 돌 수 있다.
- peer(`react`, `react-native`)가 설치되지 않은 상태에서 검증하므로 모듈을 import하지 말고 `require.resolve`만 사용한다.
- `--conditions=react-native`에서 `exports`가 `lib/module`(ESM)로 해석되는지, 조건 없이는 `require` 조건이 CJS로 해석되는지 둘 다 확인한다.
- bun/pnpm이 없거나 네트워크가 막힌 환경에서는 해당 PM을 skipped로 보고하고 npm만으로 실패시키지 않는다(npm 실패는 exit 1).
- 임시 디렉터리는 시스템 temp 아래에 만들고 끝나면 삭제한다(`--keep` 제외).

## Acceptance Criteria

```bash
cd packages/stylo-native && OUT=$(mktemp) && npm publish --dry-run >"$OUT" 2>&1; ! grep -E "docs/|\.claude|apps/|fixtures/|__tests__|__typetests__" "$OUT" && grep -q LICENSE "$OUT" && grep -q README.ko.md "$OUT" && cd ../.. && node scripts/verify-install.mjs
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
- `npm publish`(dry-run 아닌 것)를 실행하지 마라. 이유: publish는 수동 결정(ADR-010)이고 npm 로그인도 없다.
- `version`을 올리거나 `peerDependencies`·`exports`를 바꾸지 마라. 이유: 0.1.0 유지·1.0.0은 실기기 판정 후 사용자 수동(ADR-010), exports 순서는 확정 결정.
- 기존 테스트를 깨뜨리지 마라

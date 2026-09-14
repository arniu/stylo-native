import type { BenchScenario } from '../../bench/harness';
import { H10, H11, H12, H7 } from './micro';
import { S1 } from './s1-creation';
import { S2 } from './s2-mount';
import { S3, S3p, S3t } from './s3-rerender';
import { S4 } from './s4-variant';
import { S5 } from './s5-theme';
import { S7 } from './s7-retention';
import { S8 } from './s8-startup';
import { S9 } from './s9-dedupe90';
import { S10 } from './s10-reanimated';
import { S11 } from './s11-nav-stack';

// S9는 맨 뒤: run마다 __resetForTests()로 레지스트리(definitions·store)를 비우므로, 그 뒤에 도는 시나리오의 module-scope def는 레지스트리 밖이 되어
// releaseTheme의 슬롯 정리(레지스트리 순회)가 닿지 않는다. 렌더 정확성은 slot.handle 비교로 유지되지만(S9→S5 check 확인) S7 retention 측정은 왜곡된다.
export const benchScenarios: readonly BenchScenario[] = [S1, S8, S2, S3, S3p, S3t, S4, S5, S7, H7, H10, H11, H12, S10, S11, S9];

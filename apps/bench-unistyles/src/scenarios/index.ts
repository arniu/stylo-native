import type { BenchScenario } from 'bench-harness';
import { S2 } from './s2';
import { S3 } from './s3';
import { S4 } from './s4';
import { S5 } from './s5';

export const benchScenarios: readonly BenchScenario[] = [S2, S3, S4, S5];

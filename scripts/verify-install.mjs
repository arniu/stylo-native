#!/usr/bin/env node
// Packs the library with yarn and installs the tarball with npm, bun and pnpm in
// throwaway projects under the system temp dir, then checks how `stylo-native`
// and `stylo-native/core` resolve from each install:
//   - plain CJS `require.resolve`         → lib/commonjs (the `require` condition)
//   - ESM resolve with `--conditions=react-native` → lib/module (Metro-style import)
// The peers (react, react-native) are deliberately not installed, so nothing is
// imported — only resolution is exercised.
//
// Why the react-native check uses the ESM resolver: `exports` lists `require`
// before `react-native`, and Node's CJS resolution always carries the `require`
// condition, so `require.resolve` under `--conditions=react-native` still lands on
// lib/commonjs. `import.meta.resolve` carries `import` + user conditions, which is
// how Metro resolves an `import` statement on a react-native platform.
//
// npm is required. bun and pnpm are optional: if the binary is missing or the
// install fails (both contact the registry to resolve peer manifests even when
// peers are omitted, so a blocked network fails the install), that manager is
// reported as `skipped`. A wrong resolution from any manager fails the run.
//
// Usage: node scripts/verify-install.mjs [--keep]   (--keep leaves the temp dir)

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const keep = process.argv.includes('--keep');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'stylo-native-verify-'));
const tgz = join(tmp, 'stylo-native.tgz');

const EXPECT = {
  cjs: ['/node_modules/stylo-native/lib/commonjs/index.js', '/node_modules/stylo-native/lib/commonjs/core/index.js'],
  esm: ['/node_modules/stylo-native/lib/module/index.js', '/node_modules/stylo-native/lib/module/core/index.js'],
};

// Runs a command to completion; `err` is the spawn error or the last meaningful output line.
function run(cmd, args, cwd, timeout = 300_000) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout, shell: false });
  const ok = r.status === 0 && r.error === undefined;
  let err = '';
  if (r.error) err = r.error.message;
  else {
    const lines = (r.stderr || r.stdout || '')
      .trim()
      .split('\n')
      .filter((l) => l && !l.startsWith('npm warn') && !l.startsWith('npm error A complete log'));
    err = lines.at(-1) ?? '';
  }
  return { ok, stdout: r.stdout ?? '', err };
}

// Each manager: how to prove it exists, how to install the tarball without peers,
// and any file the probe project needs before installing.
const managers = [
  {
    name: 'npm',
    required: true,
    probe: ['npm', ['--version']],
    install: ['npm', ['install', '--legacy-peer-deps', '--no-audit', '--no-fund', tgz]],
  },
  {
    name: 'bun',
    required: false,
    probe: ['bun', ['--version']],
    install: ['bun', ['add', '--omit=peer', tgz]],
  },
  {
    name: 'pnpm',
    required: false,
    probe: ['npx', ['--yes', 'pnpm', '--version']],
    install: ['npx', ['--yes', 'pnpm', 'add', tgz]],
    // pnpm reads settings from pnpm-workspace.yaml; with autoInstallPeers off it
    // installs a local tarball without touching the registry.
    files: { 'pnpm-workspace.yaml': 'autoInstallPeers: false\n' },
  },
];

function checkResolution(dir) {
  const cjs = run(process.execPath, ['-e', "console.log(JSON.stringify([require.resolve('stylo-native'), require.resolve('stylo-native/core')]))"], dir, 60_000);
  if (!cjs.ok) return `require.resolve failed: ${cjs.err}`;
  const cjsPaths = JSON.parse(cjs.stdout);
  for (let i = 0; i < 2; i++) {
    if (!cjsPaths[i].endsWith(EXPECT.cjs[i])) return `require.resolve → ${cjsPaths[i]} (expected …${EXPECT.cjs[i]})`;
  }
  const esm = run(process.execPath, ['--conditions=react-native', '--input-type=module', '-e', "console.log(JSON.stringify([import.meta.resolve('stylo-native'), import.meta.resolve('stylo-native/core')]))"], dir, 60_000);
  if (!esm.ok) return `--conditions=react-native resolve failed: ${esm.err}`;
  const esmPaths = JSON.parse(esm.stdout).map((u) => fileURLToPath(u));
  for (let i = 0; i < 2; i++) {
    if (!esmPaths[i].endsWith(EXPECT.esm[i])) return `--conditions=react-native → ${esmPaths[i]} (expected …${EXPECT.esm[i]})`;
  }
  return null;
}

function verify(m) {
  const probe = run(m.probe[0], m.probe[1], tmp, 120_000);
  if (!probe.ok) {
    const detail = `not available (${m.probe[0]} ${m.probe[1].join(' ')} failed: ${probe.err})`;
    return m.required ? { status: 'failed', detail } : { status: 'skipped', detail };
  }
  const version = probe.stdout.trim().split('\n').at(-1);

  const dir = join(tmp, m.name);
  mkdirSync(dir);
  writeFileSync(join(dir, 'package.json'), '{ "name": "probe", "private": true }\n');
  for (const [file, body] of Object.entries(m.files ?? {})) writeFileSync(join(dir, file), body);

  const install = run(m.install[0], m.install[1], dir);
  if (!install.ok) {
    const detail = `${version}: install failed: ${install.err}`;
    return m.required ? { status: 'failed', detail } : { status: 'skipped', detail };
  }

  const problem = checkResolution(dir);
  if (problem !== null) return { status: 'failed', detail: `${version}: ${problem}` };
  return { status: 'ok', detail: `${version}: require → lib/commonjs, --conditions=react-native → lib/module (main + /core)` };
}

let failed = false;
try {
  const pack = run('corepack', ['yarn', 'workspace', 'stylo-native', 'pack', '--out', tgz], root);
  if (!pack.ok || !existsSync(tgz)) {
    console.error(`pack failed: ${pack.err}`);
    process.exitCode = 1;
  } else {
    for (const m of managers) {
      const r = verify(m);
      if (r.status === 'failed') failed = true;
      console.log(`${m.name.padEnd(5)} ${r.status.padEnd(8)} ${r.detail}`);
    }
    if (failed) process.exitCode = 1;
  }
} finally {
  if (keep) console.log(`kept ${tmp}`);
  else rmSync(tmp, { recursive: true, force: true });
}

// Exports awkward models and reads them back with independent programs: node tests/roundtrip/run.mjs [outDir]
// Needs Python with trimesh, numpy, lxml and manifold3d. Blender and Bambu Studio are used too when installed.
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || join(tmpdir(), 'omniviewer-roundtrip');
const js = join(here, '..', '..', 'node_modules', '.omniviewer-tests-roundtrip.mjs');
await build({ entryPoints: [join(here, 'cases.ts')], outfile: js, bundle: true, platform: 'node', format: 'esm', target: 'node20', logLevel: 'warning',
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" } });
for (const [cmd, ...args] of [[process.execPath, js, out], ['python', join(here, 'check.py'), out]]) {
  const r = spawnSync(cmd, args, { stdio: 'inherit' });
  if (r.status) process.exit(r.status ?? 1);
}

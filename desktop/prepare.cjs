const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');

const root = path.resolve(__dirname, '..');
const server = path.join(root, '.next', 'standalone');
fs.cpSync(path.join(root, '.next', 'static'), path.join(server, '.next', 'static'), { recursive: true });
if (fs.existsSync(path.join(root, 'public'))) fs.cpSync(path.join(root, 'public'), path.join(server, 'public'), { recursive: true });
// Never ship development/user data accidentally captured by Next's tracer.
fs.rmSync(path.join(server, 'data'), { recursive: true, force: true });
// Include WASM and data files even if Next's output tracer misses them.
fs.cpSync(path.join(root, 'node_modules', '@electric-sql', 'pglite'), path.join(server, 'node_modules', '@electric-sql', 'pglite'), { recursive: true });
buildSync({ entryPoints: [path.join(root, 'src/db/seed.ts')], outfile: path.join(__dirname, 'init.cjs'), bundle: true, platform: 'node', format: 'cjs', external: ['@electric-sql/pglite'] });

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
// Next creates symlinks for external packages. Windows packaging tools may
// preserve broken junctions instead of their contents, so materialize them.
function materializeLinks(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const target = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      const real = fs.realpathSync(target);
      fs.unlinkSync(target);
      fs.cpSync(real, target, { recursive: true, dereference: true });
    } else if (entry.isDirectory()) materializeLinks(target);
  }
}
materializeLinks(path.join(server, '.next', 'node_modules'));

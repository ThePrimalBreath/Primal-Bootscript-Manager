// Runs every UI/engine test file in this folder against dist/stage (run tools/build.sh first).
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
let failed = 0;
for (const f of fs.readdirSync(__dirname).filter((n) => /^ui-.*\.js$/.test(n)).sort()) {
  console.log('==', f);
  const r = spawnSync('node', [path.join(__dirname, f)], { encoding: 'utf8', timeout: 600000 });
  const out = (r.stdout || '') + (r.stderr || '');
  process.stdout.write(out.split('\n').filter((l) => !/getprop: not found/.test(l)).join('\n'));
  if (r.status !== 0 || /FAIL|CRASH/.test(out)) failed++;
}
console.log(failed ? `${failed} test file(s) failed` : 'ALL TEST FILES PASSED');
process.exit(failed ? 1 : 0);

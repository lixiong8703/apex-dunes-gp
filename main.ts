// Apex Dunes — 沙丘大奖赛：打包入口（Node 22，标准库 only）。
// 把 game/ 与 screenshots/ 复制到 /output（本地用 MAKEFUN_OUTPUT_DIR），
// 用 vendored 的 make.fun 库写 /output/dossier.json（评委读的摘要）。
// 跑两次输出必须字节一致：这里不写时间戳、不写随机数。
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---- 本作自己的前置校验（buildDossier 之前先拦下明显问题） ----
function jpegSize(buf) {
  // 找 SOF0/SOF2 段读宽高
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
    }
    const len = buf.readUInt16BE(i + 2);
    i += 2 + len;
  }
  return null;
}

function pngSize(buf) {
  if (buf.length < 24) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function apexChecks() {
  const problems = [];
  const shotsDir = join(here, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((f) => statSync(join(shotsDir, f)).isFile() && !f.startsWith('.')).sort()
    : [];
  if (shots.length < 3 || shots.length > 4) {
    problems.push(`screenshots: want 3 or 4 shots, found ${shots.length}`);
  }
  for (const name of shots) {
    const p = join(shotsDir, name);
    const buf = readFileSync(p);
    if (buf.length > 262144) problems.push(`screenshots/${name}: ${buf.length} bytes (max 262144)`);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`screenshots/${name}: bad file name`);
    const isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50;
    const isJpeg = buf.length > 2 && buf[0] === 0xff && buf[1] === 0xd8;
    if (!isPng && !isJpeg) { problems.push(`screenshots/${name}: neither PNG nor JPEG`); continue; }
    const size = isPng ? pngSize(buf) : jpegSize(buf);
    if (!size) { problems.push(`screenshots/${name}: cannot read dimensions`); continue; }
    const longEdge = Math.max(size.width, size.height);
    const shortEdge = Math.min(size.width, size.height);
    if (longEdge > 1280) problems.push(`screenshots/${name}: long edge ${longEdge} (max 1280)`);
    if (shortEdge < 480) problems.push(`screenshots/${name}: short edge ${shortEdge} (min 480)`);
  }
  const indexPath = join(here, 'game', 'index.html');
  if (!existsSync(indexPath)) problems.push('game/index.html is missing');
  else if (statSync(indexPath).size > 1048576) problems.push('game/index.html is over 1 MiB');
  // game/ 体量上限：993 个条目、48 MiB
  let entries = 0, bytes = 0;
  const stack = [join(here, 'game')];
  while (stack.length > 0) {
    const dir = stack.pop();
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      entries++;
      const p = join(dir, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) bytes += statSync(p).size;
      else problems.push(`game/${p.slice(join(here, 'game').length + 1)}: not a plain file`);
    }
  }
  if (entries > 993) problems.push(`game/: ${entries} entries (max 993)`);
  if (bytes > 50331648) problems.push(`game/: ${bytes} bytes (max 50331648)`);
  return problems;
}

const found = apexChecks();
if (found.length > 0) {
  console.error(`main.ts: apex pre-checks failed (${found.length}):`);
  for (const line of found) console.error(`  ${line}`);
  process.exitCode = 1;
  process.exit(1);
}

// ---- 复制与写 dossier ----
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const bytes = Buffer.byteLength(dossier);
  if (bytes > 1572864) {
    console.error(`main.ts: dossier.json is ${bytes} bytes (max 1572864)`);
    process.exitCode = 1;
  } else {
    console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${bytes} bytes)`);
  }
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error('main.ts: re-run the apex pre-checks above; buildDossier stopped at its first refusal.');
  process.exitCode = 1;
}

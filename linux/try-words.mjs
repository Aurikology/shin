#!/usr/bin/env node
/**
 * Tries the word answers of THIS working copy on the server, privately, before a push (Jamin's yes, 2026-12-26).
 *
 * Claude's instructions could only be tried once live, about 25 minutes a try. This sends the code as it stands here, uncommitted
 * changes included, runs it beside the live server in a sandbox with empty data, and prints every miss. Shoppers never meet it.
 * It asks Claude at most 200 times a round, outside the 10,000 a month the app is allowed, and says how many it used.
 *
 *   node linux/try-words.mjs                       every list
 *   node linux/try-words.mjs --only "lego|quaker"  the things whose name matches
 *   node linux/try-words.mjs --list famous --all   one list (repeatable), right answers printed too
 *
 * Not the same as live in one way: it holds no catalogue and no store prices, so a grocery shows Claude's own range.
 * PEXI_SSH and PEXI_SSH_KEY name the server and the key when they are not the usual ones.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2);
const opts = { lists: [], only: '' };
let all = false;
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--only' && args[i + 1]) opts.only = args[++i];
  else if (args[i] === '--list' && args[i + 1]) opts.lists.push(args[++i]);
  else if (args[i] === '--all') all = true;
  else { console.error(`try-words: what is ${args[i]}? (--only <pattern>, --list <name>, --all)`); process.exit(2); }
}

const git = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'app', 'identify', 'price', 'catalogue', 'spine', 'settings', 'linux/try-words'], { cwd: REPO, maxBuffer: 64e6 });
if (git.status !== 0) { console.error(`try-words: ${git.stderr}`); process.exit(1); }
const files = [...new Set(String(git.stdout).split('\0'))].filter((f) => f && existsSync(join(REPO, f)) && !/(^|\/)\.env/.test(f) && (!/\/(test|eval)\//.test(f) || f === 'app/test/setup/data-paths.mjs'));
const tar = spawnSync('tar', ['-czf', '-', '-T', '-'], { cwd: REPO, input: files.join('\n'), maxBuffer: 256e6 });
if (tar.status !== 0) { console.error(`try-words: ${tar.stderr}`); process.exit(1); }

// Git Bash and Windows can have different home folders; the key is in whichever holds it.
const key = process.env.PEXI_SSH_KEY ?? [process.env.HOME, homedir(), process.env.APPDATA && join(process.env.APPDATA, 'SPB_Data')].filter(Boolean).map((h) => join(h, '.ssh', 'pexi_ovh')).find((k) => existsSync(k));
if (!key) { console.error('try-words: no server key found; name it in PEXI_SSH_KEY'); process.exit(1); }
const dir = `/opt/pexi-try/round-${Date.now()}`;
const packed = Buffer.from(JSON.stringify(opts)).toString('base64');
const remote = `set -e; sudo install -d -m 755 /opt/pexi-try; sudo install -d -o "$(id -un)" -m 755 ${dir}; tar -xzf - -C ${dir}; sudo bash ${dir}/linux/try-words/remote.sh ${dir} ${packed} </dev/null`;
const ssh = spawn('ssh', ['-i', key, '-o', 'BatchMode=yes', '-o', 'ServerAliveInterval=20', process.env.PEXI_SSH ?? 'ubuntu@147.224.210.176', remote], { stdio: ['pipe', 'pipe', 'inherit'] });
console.log(`trying ${files.length} files as they stand here (${(tar.stdout.length / 1e6).toFixed(1)} MB)`);
ssh.stdin.on('error', () => {});
ssh.stdin.end(tar.stdout);
let rest = '';
ssh.stdout.setEncoding('utf8');
ssh.stdout.on('data', (d) => { const lines = (rest + d).split('\n'); rest = lines.pop(); for (const l of lines) if (all || !l.startsWith('ok  ')) console.log(l); });
ssh.on('close', (code) => { if (rest) console.log(rest); process.exit(code ?? 1); });

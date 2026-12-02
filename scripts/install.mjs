#!/usr/bin/env node
// Installe le plugin vido dans les outils présents (Antigravity, Codex, Gemini CLI, Cursor).
// Usage : node scripts/install.mjs [--dry-run] [--only=agy,codex,gemini,cursor]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AD = path.join(ROOT, 'adapters');
const HOME = os.homedir();
const DRY = process.argv.includes('--dry-run');
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
const START = '<!-- vido:start -->', END = '<!-- vido:end -->';
const rootPath = ROOT.replace(/\\/g, '/');
const log = (m) => console.log((DRY ? '[dry-run] ' : '') + m);

// Régénère les adapters pour qu'ils soient à jour.
spawnSync(process.execPath, [path.join(ROOT, 'scripts/build-adapters.mjs')], { stdio: 'ignore' });
if (!fs.existsSync(AD)) { console.error('adapters/ introuvable : lancer scripts/build-adapters.mjs'); process.exit(1); }

const inPath = (cmd) => spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { stdio: 'ignore' }).status === 0;
const has = (...p) => fs.existsSync(path.join(HOME, ...p));
const tools = {
  claude: inPath('claude'),
  agy: inPath('agy') || has('.gemini', 'antigravity-cli'),
  codex: inPath('codex') || has('.codex'),
  gemini: inPath('gemini'),
  cursor: inPath('cursor') || has('.cursor'),
};

const subst = (s) => s.replace(/\{\{VIDO_ROOT\}\}/g, rootPath);
function put(dest, content) {
  const cur = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : null;
  if (cur === content) return;
  if (cur !== null) log(`sauvegarde ${dest}.bak-${stamp}`);
  log(`${cur === null ? 'création' : 'mise à jour'} ${dest}`);
  if (DRY) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (cur !== null) fs.copyFileSync(dest, `${dest}.bak-${stamp}`);
  fs.writeFileSync(dest, content);
}
function mergeBlock(dest, src) {
  const block = `${START}\n${subst(fs.readFileSync(src, 'utf8')).trim()}\n${END}`;
  const cur = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : '';
  const re = new RegExp(`${START}[\\s\\S]*?${END}`);
  const next = re.test(cur) ? cur.replace(re, () => block) : (cur.trim() ? cur.replace(/\s*$/, '\n\n') : '') + block + '\n';
  put(dest, next);
}
function copyTree(from, to) {
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const f = path.join(from, e.name), t = path.join(to, e.name);
    if (e.isDirectory()) copyTree(f, t);
    else if (/\.(md|mdc|toml|json|txt|ya?ml|js|sh)$/i.test(e.name)) put(t, subst(fs.readFileSync(f, 'utf8')));
    else if (!DRY) { fs.mkdirSync(to, { recursive: true }); fs.copyFileSync(f, t); }
  }
}

const installers = {
  agy() {
    mergeBlock(path.join(HOME, '.gemini/GEMINI.md'), path.join(AD, 'antigravity/GEMINI.md'));
    copyTree(path.join(AD, 'antigravity/workflows'), path.join(HOME, '.gemini/antigravity/global_workflows'));
    copyTree(path.join(AD, 'antigravity/skills'), path.join(HOME, '.gemini/antigravity-cli/skills'));
    copyTree(path.join(AD, 'antigravity/skills'), path.join(HOME, '.gemini/antigravity/skills'));
  },
  codex() {
    mergeBlock(path.join(HOME, '.codex/AGENTS.md'), path.join(AD, 'codex/AGENTS.md'));
    copyTree(path.join(AD, 'codex/prompts'), path.join(HOME, '.codex/prompts'));
    copyTree(path.join(AD, 'codex/skills'), path.join(HOME, '.codex/skills'));
  },
  gemini() {
    copyTree(path.join(AD, 'gemini'), path.join(HOME, '.gemini/extensions/vido'));
  },
  cursor() {
    copyTree(path.join(AD, 'cursor/commands'), path.join(HOME, '.cursor/commands'));
    log('Cursor : règles par projet seulement, copier adapters/cursor/rules/vido.mdc dans <projet>/.cursor/rules/ si voulu.');
  },
};

if (tools.claude) log('claude : plugin natif (/plugin marketplace add … puis /plugin install vido@vido-skills), rien à copier.');
for (const [name, fn] of Object.entries(installers)) {
  if (only.length && !only.includes(name)) continue;
  if (!tools[name] && !only.includes(name)) { log(`${name} : non détecté, ignoré.`); continue; }
  log(`== ${name} ==`);
  fn();
}
log(DRY ? 'Aucune écriture effectuée.' : 'Installation terminée.');

#!/usr/bin/env node
// Génère adapters/ (Antigravity, Codex, Gemini CLI, Cursor) depuis RULES.md et skills/. Source unique, sans dépendance.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'adapters');
const ROOT_TOKEN = '{{VIDO_ROOT}}'; // remplacé par l'installeur
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const write = (p, s) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const portable = (s) => s.replace(/\$\{CLAUDE_PLUGIN_ROOT\}/g, ROOT_TOKEN);

function parseSkill(file) {
  const raw = read(file);
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`frontmatter manquant : ${file}`);
  const fm = {};
  for (const l of m[1].split('\n')) { const k = l.match(/^([\w-]+):\s*(.*)$/); if (k) fm[k[1]] = k[2].trim(); }
  return { name: fm.name, description: fm.description || '', body: portable(m[2].trim()) };
}

const skillsDir = path.join(ROOT, 'skills');
const skills = fs.readdirSync(skillsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(skillsDir, d.name, 'SKILL.md')))
  .map((d) => ({ dir: d.name, ...parseSkill(path.join(skillsDir, d.name, 'SKILL.md')) }));

const GUARD = `## Garde-fous (équivalent des hooks Claude Code)
Hors Claude Code, rien ne bloque ces actions : les respecter soi-même, sans exception.
- Jamais de commit, push, création de branche, merge ou PR sans demande explicite du propriétaire pour CETTE action ; proposer en une ligne.
- Jamais de force-push ni de \`git reset --hard\` : demander d'abord, en une ligne, ce qui serait perdu.
- Ne jamais lire ni écrire un fichier \`.env\` (sauf .env.example) sans autorisation dans le dernier message du propriétaire.
- Backend Django toujours via Docker (\`docker compose exec web python manage.py …\`), jamais Python directement sur la machine.
- Projet NestJS : ne lancer que db/redis/pgadmin (\`docker compose up -d db redis\`), jamais le conteneur backend.
- Ne jamais tuer chrome.exe en global (\`taskkill\`, \`Stop-Process -Name chrome\`) : fermer le navigateur de test par PID ou par l'API.
- Pas de mention de l'IA ni de Co-Authored-By dans les commits et PR.
- Début de session : relire la fin de \`.projetmemory/state.md\` ; fin de tâche : mise à jour groupée de \`.projetmemory/\`.`;

const rules = portable(read(path.join(ROOT, 'RULES.md')).trim());
const rulesBlock = `${rules}\n\n${GUARD}\n\n## Commandes vido\nLes skills vido-<nom> (workflows, prompts ou commandes /vido:<nom> selon l'outil) sont disponibles : ${skills.map((s) => s.name).join(', ')}.`;
const header = '<!-- Généré par scripts/build-adapters.mjs — ne pas modifier à la main. -->\n';

const tomlStr = (s) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
const tomlMulti = (s) => '"""\n' + s.replace(/\\/g, '\\\\').replace(/"""/g, '\\"\\"\\"') + '\n"""';
const yamlDesc = (s) => JSON.stringify(s);

fs.rmSync(OUT, { recursive: true, force: true });

const copySkillDir = (s, dest, newName) => {
  const src = path.join(skillsDir, s.dir);
  (function walk(from, to) {
    for (const e of fs.readdirSync(from, { withFileTypes: true })) {
      const f = path.join(from, e.name), t = path.join(to, e.name);
      if (e.isDirectory()) walk(f, t);
      else if (e.name === 'SKILL.md' && from === src) {
        write(t, `---\nname: ${newName}\ndescription: ${yamlDesc(s.description)}\n---\n${s.body}\n`);
      } else if (/\.(md|txt|json|toml|ya?ml|js|sh)$/i.test(e.name)) write(t, portable(read(f)));
      else { fs.mkdirSync(to, { recursive: true }); fs.copyFileSync(f, t); }
    }
  })(src, dest);
};

// Antigravity
write(path.join(OUT, 'antigravity/GEMINI.md'), header + rulesBlock + '\n');
for (const s of skills) {
  write(path.join(OUT, `antigravity/workflows/vido-${s.name}.md`), `---\ndescription: ${yamlDesc(s.description)}\n---\n${s.body}\n`);
  copySkillDir(s, path.join(OUT, `antigravity/skills/vido-${s.name}`), `vido-${s.name}`);
}

// Codex
write(path.join(OUT, 'codex/AGENTS.md'), header + rulesBlock + '\n');
for (const s of skills) {
  write(path.join(OUT, `codex/prompts/vido-${s.name}.md`), `---\ndescription: ${yamlDesc(s.description)}\nargument-hint: "[arguments]"\n---\n${s.body}\n\nArguments : $ARGUMENTS\n`);
  copySkillDir(s, path.join(OUT, `codex/skills/vido-${s.name}`), `vido-${s.name}`);
}

// Gemini CLI (extension)
const pkg = JSON.parse(read(path.join(ROOT, '.claude-plugin/plugin.json')));
write(path.join(OUT, 'gemini/gemini-extension.json'), JSON.stringify({ name: 'vido', version: pkg.version, description: pkg.description, contextFileName: 'GEMINI.md' }, null, 2) + '\n');
write(path.join(OUT, 'gemini/GEMINI.md'), header + rulesBlock + '\n');
for (const s of skills) {
  write(path.join(OUT, `gemini/commands/vido/${s.name}.toml`), `description = ${tomlStr(s.description)}\nprompt = ${tomlMulti(s.body + '\n\nArguments : {{args}}')}\n`);
}

// Cursor
write(path.join(OUT, 'cursor/rules/vido.mdc'), `---\ndescription: Règles Vido\nalwaysApply: true\n---\n${header}${rulesBlock}\n`);
for (const s of skills) write(path.join(OUT, `cursor/commands/vido-${s.name}.md`), `${s.body}\n`);

console.log(`adapters/ généré : ${skills.length} skills, version ${pkg.version}`);

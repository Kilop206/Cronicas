import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const source = new URL('../api/Chronicles.Api/modules/Chronicles.Domain/Rules/Paranormal/ritual-catalogue.json', import.meta.url);
const target = new URL('../docs/RITUAL_TRACEABILITY.md', import.meta.url);
const catalogue = JSON.parse(await readFile(source, 'utf8'));
const books = { 'ordem-1.3': 'OP', 'sobrevivendo-1.3': 'SH', 'estudos-outro-lado': 'EO' };
const ids = new Set();
const rows = [];
const describe = (form, kind) => {
  if (!form) return '—';
  const primary = form.formula ? kind + ' ' + form.formula : 'Sem fórmula';
  return primary + (form.secondary ? ' / ' + form.secondary.kind + ' ' + form.secondary.formula : '');
};
for (const ritual of catalogue) {
  assert(books[ritual.material] && ritual.page > 0 && !ids.has(ritual.id), ritual.id);
  ids.add(ritual.id);
  const reference = books[ritual.material] + ' p. ' + ritual.page;
  const cells = [ritual, ritual.discente, ritual.verdadeiro].map(v => describe(v, ritual.formulaKind));
  rows.push('| ' + [ritual.name, reference, ...cells, 'Parcialmente implementada'].join(' | ') + ' |');
}
const output = [
  '# Rastreabilidade dos rituais',
  '',
  'Edições e referências seguem a [matriz geral](RULES_TRACEABILITY.md). As páginas de EO remetem à edição local. A revisão de 27/12/2026 foi usada para conferir as novas fórmulas.',
  '',
  'Cada linha usa `ritual-catalogue.json`, `ParanormalRitualCatalogue`, `ParanormalRituals` e `paranormal-ritual-panel.component`. O motor verifica fonte, acesso, aprendizado e formas. A existência de uma fórmula indica uma rolagem independente. Os efeitos condicionais, gatilhos e consequências ainda precisam de conferência individual. O traço identifica uma forma ausente do cadastro.',
  '',
  'O teste `VerifyRituals` confere o catálogo, o aprendizado e casos de rolagem, incluindo as 23 entradas ampliadas de EO. O teste `paranormal-ritual-smoke.mjs` percorre casos representativos com API e navegador. Esses testes não validam todas as consequências de cada entrada.',
  '',
  '| Ritual | Fonte | Normal | Discente | Verdadeira | Estado |',
  '| --- | --- | --- | --- | --- | --- |',
  ...rows, ''
].join('\n');
if (process.argv.includes('--write')) await writeFile(target, output);
else assert.equal((await readFile(target, 'utf8')).replaceAll('\r\n', '\n'), output, 'Execute node scripts/paranormal-ritual-trace.mjs --write');
console.log(catalogue.length, 'rituais com referência individual.');

import { load } from './load-sheet-module.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The Angular preset is the authoring source. The API embeds this immutable, edition-specific snapshot.
const t = load('system-templates.ts').SHEET_TEMPLATES.find(t=>t.id==='ordem_paranormal');
const file = new URL('../api/Chronicles.Api/modules/Chronicles.Domain/RpgSystems/ordem-1.3-v8.json',import.meta.url);
assert.deepEqual([t.id,t.version,t.rulesetVersion],['ordem_paranormal',8,'1.3']);
const edition = JSON.stringify({ name:t.name,description:t.summary,definition:{fields:t.fields,layout:t.layout,
  templateId:t.id,templateVersion:t.version,rulesetVersion:t.rulesetVersion,rendererMode:'specialized',npcTemplates:[]} },null,2)+'\n';
if(process.argv.includes('--write')) fs.writeFileSync(file,edition);
assert.ok(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n')===edition,'Divergência na base de Ordem. Preserve o arquivo da edição publicada ao criar uma nova versão.');
console.log('Ordem 1.3 v8 · definição e renderizador conferidos.');

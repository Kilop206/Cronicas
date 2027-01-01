import { load } from './load-sheet-module.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Other published editions share the same immutable snapshot contract.
const catalogFile = new URL('../api/Chronicles.Api/modules/Chronicles.Domain/RpgSystems/catalog-v1.json',import.meta.url);
// Stable edition ids, independent of the importing account and array order.
const ids = {
  feiticeiros_maldicoes: '5f354cea-ece4-4019-b1bb-76c4d3e2ef5b',
  dnd_5e: 'aeb867e1-21d1-4044-9267-9dfdf51a3b07',
  tormenta20: 'f6b1b963-831d-4ab8-a896-480e7af9387a',
  call_of_cthulhu_7e: '51563583-3d9b-448d-beb7-0f68cb958aa2'
};

// The Angular preset is the authoring source. The API embeds this immutable, edition-specific snapshot.
const templates = load('system-templates.ts').SHEET_TEMPLATES;
const t = templates.find(t=>t.id==='ordem_paranormal');
const catalog = JSON.stringify(templates.filter(t=>Object.hasOwn(ids,t.id)).map(t=>({
  id:ids[t.id], name:t.name,description:t.summary,definition:{fields:t.fields,layout:t.layout,
    templateId:t.id,templateVersion:t.version,rulesetVersion:t.rulesetVersion,rendererMode:'specialized',npcTemplates:[],
    cthulhuOccupations:t.cthulhuOccupations ?? null}
})),null,2)+'\n';
if(process.argv.includes('--write') && !fs.existsSync(catalogFile)) fs.writeFileSync(catalogFile,catalog);
assert.ok(fs.readFileSync(catalogFile,'utf8').replaceAll('\r\n','\n')===catalog,'Crie outra edição para publicar novos modelos.');
const file = new URL('../api/Chronicles.Api/modules/Chronicles.Domain/RpgSystems/ordem-1.3-v8.json',import.meta.url);
assert.deepEqual([t.id,t.version,t.rulesetVersion],['ordem_paranormal',8,'1.3']);
const edition = JSON.stringify({ name:t.name,description:t.summary,definition:{fields:t.fields,layout:t.layout,
  templateId:t.id,templateVersion:t.version,rulesetVersion:t.rulesetVersion,rendererMode:'specialized',npcTemplates:[]} },null,2)+'\n';
if(process.argv.includes('--write') && !fs.existsSync(file)) fs.writeFileSync(file,edition);
assert.ok(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n')===edition,'Divergência na base de Ordem. Preserve o arquivo da edição publicada ao criar uma nova versão.');
console.log('Ordem 1.3 v8 · definição e renderizador conferidos.');

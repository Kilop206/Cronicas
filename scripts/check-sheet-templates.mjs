import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('../web/node_modules/typescript');
const root = path.resolve(import.meta.dirname, '../web/src/app');

function load(file) {
  if (file.endsWith('.json')) return { default: JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')) };
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, structuredClone, require: name => {
    assert.ok(name.startsWith('.'));
    const target = path.normalize(path.join(path.dirname(file), name));
    assert.ok(path.resolve(root, target).startsWith(root + path.sep));
    return load(target.endsWith('.json') ? target : target + '.ts');
  } }, { filename: file });
  return exports;
}

const { SHEET_TEMPLATES: templates } = load('system-templates.ts');
const { calculateSheet, fieldRoll, paranormalFieldRoll, paranormalV13BaseResources, dnd2014NextLevelXp, coc7eDamageProfile, coc7eSuccessDegree, coc7eTestOutcome, resourceMaximum } = load('features/sheets/rules/sheet-rules.ts');
const { resolveSheetRenderer, sheetResources, sheetIndicators } = load('features/sheets/rendering/sheet-renderer-registry.ts');
const { d20Defense, d20Speed } = load('features/sheets/rules/d20-condition-display.ts');
const conditionValues = { defesa: 15, deslocamento: 9, estado_regras: [{chave: 'cond_desprevenido', valor: -1}, {chave: 'cond_caido', valor: 1}] };
assert.equal(d20Defense(conditionValues, false), 5, 'T20 stacks prone defense with flat-footed');
assert.equal(d20Defense(conditionValues, true), 10, 'OP uses the worst defense penalty');
assert.equal(d20Defense(conditionValues, false, true), 15, 'Prone ranged defense bonus applies');
assert.equal(d20Speed({health: 20, fields: conditionValues}), 1.5);
assert.equal(d20Speed({health: 0, fields: conditionValues}), 0);
assert.equal(d20Defense({...conditionValues, estado_regras: [{chave: 'cond_petrificado', valor: -1}]}, false), 5, 'Implied helplessness is projected recursively');
assert.equal(templates.length, 5);
assert.ok(templates.every(template=>template.layout.skin), 'Every template declares a visual style');
assert.equal(new Set(templates.map(template => template.layout.headerLabel)).size, templates.length, 'Each template should have its own heading');
assert.equal(new Set(templates.map(template => template.layout.pages.map(page => page.id).join(','))).size, templates.length, 'Each template should have its own page composition');

for (const template of templates) {
  const fields = template.fields;
  const pages = template.layout.pages;
  assert.ok(fields.length <= 100, `${template.id}: too many fields`);
  assert.ok(pages.length <= 8, `${template.id}: too many pages`);
  assert.ok(pages.every(page => page.blocks.length <= 40), `${template.id}: page exceeds block limit`);
  assert.ok(pages.reduce((total, page) => total + page.blocks.length, 0) <= 100, `${template.id}: too many blocks`);
  assert.equal(new Set(fields.map(field => field.key)).size, fields.length, `${template.id}: duplicate field key`);
  assert.equal(new Set(pages.flatMap(page => page.blocks.map(block => block.id))).size, pages.flatMap(page => page.blocks).length, `${template.id}: duplicate block id`);
  assert.ok(pages.every(page => page.blocks.length > 0), `${template.id}: empty page`);
  assert.ok(pages.flatMap(page => page.blocks).every(block => /^[a-z][a-z0-9_]{1,39}$/.test(block.id)), `${template.id}: invalid block id`);
  assert.ok(pages.flatMap(page => page.blocks).some(block => block.style === 'score'), `${template.id}: no prominent score blocks`);
  assert.ok(pages.flatMap(page => page.blocks).some(block => block.style === 'compact'), `${template.id}: no compact skill rows`);
  const placed = pages.flatMap(page => page.blocks.filter(block => block.kind === 'field').map(block => block.key));
  assert.deepEqual(new Set(placed), new Set(fields.map(field => field.key)), `${template.id}: missing or extra field block`);
  const values = {};
  assert.equal(calculateSheet(fields, values), null, `${template.id}: formula failed`);
  for (const field of fields.filter(field => field.rollExpression))
    assert.ok(fieldRoll(field.rollExpression, values), `${template.id}: roll failed for ${field.key}`);
}

const dnd = templates.find(template => template.id === 'dnd_5e');
assert.equal(dnd.version, 5);
assert.equal(dnd.fields.find(f=>f.key==='ataques_regras').columns.length,8);
assert.ok(dnd.fields.some(f=>f.key==='defesas_dano'));
assert.equal(dnd.rulesetVersion, '2014', 'The supplied Player Handbook covers the 2014 rules');
assert.equal(dnd2014NextLevelXp(4), 6500);
assert.equal(dnd2014NextLevelXp(19), 355000);
assert.equal(dnd2014NextLevelXp(20), null);
const dndSystem = { id: 'system-guid', name: 'Nome alterado pela mesa', templateId: dnd.id, templateVersion: dnd.version,
  rendererMode: 'specialized', fields: dnd.fields, layout: dnd.layout };
assert.equal(resolveSheetRenderer(dndSystem)?.id, 'dnd_5e', 'Renderer follows stable ID even when the system is renamed');
assert.equal(resolveSheetRenderer({ ...dndSystem, templateVersion: 99 }), null, 'Unknown template version uses custom layout');
assert.equal(resolveSheetRenderer({ ...dndSystem, templateVersion: 1 })?.id, 'dnd_5e', 'Existing 2024 sheets remain available');
assert.equal(resolveSheetRenderer({ ...dndSystem, rendererMode: 'layout' }), null, 'Owner can select custom layout');
assert.equal(sheetResources(dndSystem).map(item => item.key).join(','), 'health', 'D&D does not display sanity or mana');
assert.equal(sheetIndicators(dndSystem, { nivel: 3, classe_armadura: 15 })[1].value, '15');
const dndValues = { forca: 9, treino_per_atletismo: 1, treino_res_forca: 1 };
assert.equal(calculateSheet(dnd.fields, dndValues), null);
assert.equal(dndValues.mod_forca, -1);
assert.equal(dndValues.proficiencia, 2);
assert.equal(dndValues.per_atletismo, 1);
assert.equal(dndValues.res_forca, 1);
assert.equal(fieldRoll('1d20+{mod_forca}', dndValues), '1d20-1');

const coc = templates.find(template => template.id === 'call_of_cthulhu_7e');
const cocValues = { inteligencia: 65 };
assert.equal(calculateSheet(coc.fields, cocValues), null);
assert.equal(cocValues.inteligencia_metade, 32);
assert.equal(cocValues.inteligencia_quinto, 13);
assert.equal(coc.version, 6);
assert.equal(coc.cthulhuOccupations.skills.length, 30);
assert.equal(coc.cthulhuOccupations.occupations.length, 5);
for (const profile of coc.cthulhuOccupations.occupations) assert.equal(profile.slots.length, 8);
assert.equal(resolveSheetRenderer({ ...dndSystem, templateId: coc.id, templateVersion: 6, fields: coc.fields })?.id, coc.id);
for (const [total, bonus, build] of [[64, '−2', -2], [65, '−1', -1], [84, '−1', -1], [85, '0', 0], [124, '0', 0], [125, '+1d4', 1], [164, '+1d4', 1], [165, '+1d6', 2], [204, '+1d6', 2], [205, '+2d6', 3], [284, '+2d6', 3], [285, '+3d6', 4], [445, '+5d6', 6]]) {
  const profile = coc7eDamageProfile(total, 0);
  assert.equal(profile?.bonus, bonus);
  assert.equal(profile?.build, build);
}
assert.equal(coc7eDamageProfile(-1, 80), null);
assert.equal(coc7eDamageProfile(75, 60)?.rollExpression, '1d4');
const cocVitals = { constituicao: 60, tamanho: 50, poder: 65 };
assert.equal(calculateSheet(coc.fields, cocVitals), null);
assert.equal(cocVitals.pv_inicial, 11);
assert.equal(cocVitals.pm_inicial, 13);
assert.equal(cocVitals.san_inicial, 65);
assert.equal(resolveSheetRenderer({ ...dndSystem, templateId: coc.id, templateVersion: 1, fields: coc.fields })?.id, coc.id, 'Existing CoC 7e sheets remain available');

const t20 = templates.find(template => template.id === 'tormenta20');
assert.equal(t20.version, 4);
assert.equal(t20.rulesetVersion, 'jogo-do-ano-2024-v1.3');
for (const [level, training] of [[1, 2], [6, 2], [7, 4], [14, 4], [15, 6], [20, 6]]) {
  const values = { nivel: level, forca: 4, destreza: 2, treino_per_atletismo: 1 };
  assert.equal(calculateSheet(t20.fields, values), null);
  assert.equal(values.bonus_treinamento, training);
  assert.equal(values.per_atletismo, Math.floor(level / 2) + 4 + training);
  assert.equal(values.defesa, 12);
}
assert.equal(resolveSheetRenderer({ ...dndSystem, templateId: t20.id, templateVersion: 1, fields: t20.fields })?.id, t20.id, 'Existing Tormenta20 sheets remain available');

const order = templates.find(template => template.id === 'ordem_paranormal');
assert.equal(order.version, 8, 'New Order templates include the versioned languages ledger');
assert.equal(order.fields.find(field => field.key === 'idiomas_regras')?.type, 'table');
assert.equal(order.rulesetVersion, '1.3');
assert.equal(order.fields.find(field => field.key === 'classe_regra')?.type, 'select');
assert.equal(JSON.stringify(paranormalV13BaseResources('especialista', 35, 2, 2)), JSON.stringify({ pv: 48, pe: 35, san: 40 }));
assert.equal(JSON.stringify(paranormalV13BaseResources('combatente', 5, 2, 3)), JSON.stringify({ pv: 22, pe: 5, san: 12 }));
assert.equal(JSON.stringify(paranormalV13BaseResources('ocultista', 99, 2, 3)), JSON.stringify({ pv: 90, pe: 140, san: 115 }));
assert.equal(paranormalV13BaseResources('especialista', 37, 2, 2), null);
assert.equal(paranormalV13BaseResources('classe digitada', 35, 2, 2), null);
assert.equal(resolveSheetRenderer({ ...dndSystem, templateId: order.id, templateVersion: 1, fields: order.fields, layout: order.layout })?.id, order.id, 'Existing Order v1 still resolves');
assert.equal(resolveSheetRenderer({ ...dndSystem, templateId: order.id, templateVersion: 2, fields: order.fields, layout: order.layout })?.id, order.id, 'Existing Order v2 still resolves');
assert.equal(resolveSheetRenderer({ ...dndSystem, templateId: order.id, templateVersion: 3, fields: order.fields, layout: order.layout })?.id, order.id, 'New Order v3 resolves');
assert.equal(resolveSheetRenderer({ ...dndSystem, templateId: order.id, templateVersion: 4, fields: order.fields, layout: order.layout })?.id, order.id, 'Order v4 resolves');
assert.equal(resolveSheetRenderer({ ...dndSystem, templateId: order.id, templateVersion: 5, fields: order.fields, layout: order.layout })?.id, order.id, 'Order v5 resolves');
const orderValues = {};
assert.equal(calculateSheet(order.fields, orderValues), null);
assert.equal(orderValues.defesa, 11);
assert.equal(fieldRoll('{agilidade}d20kh1+{per_luta}', orderValues), '1d20');
assert.equal(paranormalFieldRoll('{agilidade}d20kh1+{per_luta}', { agilidade: 0, per_luta: 5 }), '2d20kl1+5', 'Order attribute zero keeps the lower die');
console.log(`Validated ${templates.length} sheet templates and representative formulas/rolls.`);

const fm = templates.find(template => template.id === 'feiticeiros_maldicoes');
const fmSystem = { ...dndSystem, templateId: fm.id, templateVersion: 1, rulesetVersion: '2.5.2', fields: fm.fields, layout: fm.layout };
assert.equal(resolveSheetRenderer(fmSystem)?.id, fm.id);
assert.equal(resolveSheetRenderer({...fmSystem,rulesetVersion:'2.6'}),null);
assert.equal(resolveSheetRenderer({...fmSystem,templateVersion:2}),null);
assert.equal(sheetResources(fmSystem).map(v=>v.key).join(','),'health,mana');
const { fmSkillBonus, fmSoulStage, fmDefense } = load('features/sheets/renderers/feiticeiros/fm-projection.ts');
const fmValues={nivel:5,forca:16,destreza:14,origem:'inato',especializacao:'combate',pericias:[{chave:'atletismo',treino:2,outros:1}]};
const fmCharacter={name:'Ensaio',health:30,maxHealth:40,mana:20,maxMana:20,sanity:0,maxSanity:0,fields:fmValues};
assert.equal(fmSkillBonus(fmCharacter,'atletismo','forca'),10);
assert.equal(fmDefense({...fmCharacter,fields:{...fmValues,nivel:8,defesa:16,aptidoes:['estilo_defensivo']}}),20);
assert.equal(fmDefense({...fmCharacter,fields:{...fmValues,nivel:16,especializacao:'lutador',defesa:16,aptidoes:['adepto_combate','adepto_estilo_defensivo']}}),22);
assert.equal(fmSoulStage({...fmCharacter,fields:{...fmValues,estado_regras:[{chave:'alma_max',valor:40},{chave:'alma_dano',valor:11}]}}),1);
if(process.argv.includes('--export-fm')) {
  const directory=path.resolve(import.meta.dirname,'../.quality-local/fm');fs.mkdirSync(directory,{recursive:true});
  fs.writeFileSync(path.join(directory,'template.json'),JSON.stringify({fields:fm.fields,layout:fm.layout,templateId:fm.id,templateVersion:fm.version,rulesetVersion:fm.rulesetVersion,rendererMode:'specialized'}));
}

for (const [roll, target, expected] of [[1, 0, 'cr\u00edtico'], [10, 50, 'extremo'], [25, 50, 'dif\u00edcil'], [50, 50, 'regular'], [51, 50, 'falha'], [95, 49, 'falha'], [96, 49, 'falha cr\u00edtica'], [96, 50, 'falha'], [99, 50, 'falha'], [100, 100, 'falha cr\u00edtica']]) assert.equal(coc7eSuccessDegree(roll, target), expected);
assert.equal(coc7eSuccessDegree(0, 50), null);
assert.equal(coc7eSuccessDegree(50, NaN), null);
assert.equal(coc7eSuccessDegree(52, 105), 'difícil', 'Skills over 100 retain correct half thresholds');
assert.equal(coc7eSuccessDegree(100, 105), 'falha crítica', 'A high skill does not suppress 100 fumbles');
assert.equal(coc7eTestOutcome(20, 60, 5), 'falha', 'Hard success is insufficient for an extreme test');
assert.equal(coc7eTestOutcome(10, 60, 5), 'extremo', 'Degree is evaluated against the skill, not divided twice');
assert.equal(coc7eTestOutcome(1, 0, 5), 'crítico');
assert.equal(coc7eTestOutcome(96, 80, 2), 'falha crítica');

assert.equal(resourceMaximum(null), null);
assert.equal(resourceMaximum(''), null);
assert.equal(resourceMaximum(0), 0);
assert.equal(resourceMaximum(12000), 9999);

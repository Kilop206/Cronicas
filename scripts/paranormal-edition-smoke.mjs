import assert from 'node:assert/strict';
import { load } from './load-sheet-module.mjs';
const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5660');
assert.ok(['localhost','127.0.0.1'].includes(base.hostname));

async function call(path, cookie, data, status = 200, method = data ? 'POST' : 'GET') {
  const result = await fetch(new URL('/api/' + path, base), {
    method, headers: { 'Content-Type': 'application/json', ...(cookie && {cookie}) },
    body: JSON.stringify(data), signal: AbortSignal.timeout(15000)
  });
  const raw = await result.text();
  assert.equal(result.status, status, path + ' ' + raw.slice(0,700));
  return cookie ? raw && JSON.parse(raw) : result.headers.get('set-cookie').split(';')[0];
}
const account = displayName => call('auth/register', null, {
  displayName, email: crypto.randomUUID() + '@example.test', password:'guide-test-local-123'
},201);
const owner = await account('Mestre'), player = await account('Jogador');
const t = load('system-templates.ts').SHEET_TEMPLATES.find(t => t.id === 'ordem_paranormal');
const original = {name:t.name,description:t.summary,fields:t.fields,layout:t.layout,templateId:t.id,
  templateVersion:t.version,rulesetVersion:t.rulesetVersion,rendererMode:'specialized',npcTemplates:[]};
const materialize = () => call('systems/ordem/base',owner,{});
const legacy = await call('systems',owner,original,201);
const clone = await call('systems',owner,original,201);
const custom = await call('systems',owner,{...original,fields:[...t.fields,{key:'extra',label:'Adicional',type:'text',section:'Dados'}],
  managedEdition:'ordem_paranormal@1.3/v8'},201);
const [canonical, concurrent] = await Promise.all([materialize(),materialize()]);
assert.equal(canonical.id,concurrent.id);
assert.equal(canonical.managedEdition,'ordem_paranormal@1.3/v8');
assert.notEqual(canonical.id,legacy.id);
assert.deepEqual(canonical.fields,legacy.fields);
assert.deepEqual(canonical.layout,legacy.layout);
const list = await call('systems',owner);
assert.equal(list.length,3);
assert.equal(list.filter(s=>s.managedEdition).length,0);
assert.equal(canonical.ownerId,null);
assert.equal(list.find(s=>s.id===legacy.id).equivalent,true);
assert.equal(list.find(s=>s.id===clone.id).duplicateOf,legacy.id);
assert.equal(list.find(s=>s.id===custom.id).equivalent,false);
assert.ok(!list.find(s=>s.id===custom.id).managedEdition);
await call('systems/'+custom.id,player,undefined,404);
assert.deepEqual((await call('systems/'+canonical.id,player)).fields,canonical.fields);
await call('systems/'+canonical.id,owner,{...original,revision:1},404,'PUT');
await call('systems/'+canonical.id+'/revisions/1/restore',owner,{expectedRevision:1},404);
await call('systems/'+canonical.id,owner,undefined,404,'DELETE');
const other = await call('systems/ordem/base',player,{});
assert.equal(other.id,canonical.id);
const changed = await call('systems/'+legacy.id,owner,{...original,name:'Outra mesa',revision:1},200,'PUT');
assert.equal(changed.revision,2);
assert.equal((await materialize()).revision,1);
console.log('Edição fixa, concorrência, preservação das cópias e isolamento entre contas passaram.');
const reviewUrl='systems/'+clone.id+'/consolidation';
await call(reviewUrl,player,undefined,404);
assert.equal((await call('systems/'+custom.id+'/consolidation',owner)).classification,'variant');
const legacyCampaign=await call('campaigns',owner,{name:'Campanha anterior',description:'',accentColor:'#b9828d',systemId:clone.id},201);
const stalePlan=await call(reviewUrl,owner);
assert.equal(stalePlan.classification,'equivalent');
assert.equal(stalePlan.campaigns,1);
const oldCharacter=await call('characters',owner,{systemId:clone.id,character:{
  name:'Ficha anterior',health:8,maxHealth:10,sanity:10,maxSanity:10,mana:10,maxMana:10,fields:{deslocamento:0},version:1}},201);
await call(reviewUrl,owner,{digest:stalePlan.digest},409);
assert.equal((await call('campaigns/'+legacyCampaign.id,owner)).systemId,clone.id);
const oldUrl='characters/'+oldCharacter.id;
const beforeTransfer=await call(oldUrl,owner);
const plan=await call(reviewUrl,owner);
assert.equal(plan.personalSheets,1);
assert.equal(plan.destination,canonical.id);
assert.ok(plan.digest);
await call(reviewUrl,player,{digest:plan.digest},404);
assert.equal((await call(reviewUrl,owner,{digest:plan.digest})).applied,true);
await call(reviewUrl,owner,{digest:plan.digest},409);
assert.equal((await call(reviewUrl,owner)).digest,null);
assert.equal((await call('campaigns/'+legacyCampaign.id,owner)).systemId,canonical.id);
const transferred=await call(oldUrl,owner);
assert.equal((await call(oldUrl+'/system',owner)).id,canonical.id);
assert.notEqual(transferred.systemVersionId,beforeTransfer.systemVersionId);
assert.equal(transferred.version,beforeTransfer.version+1);
for(const k of ['fields','health','maxHealth','mana','maxMana','sanity','maxSanity','name'])assert.deepEqual(transferred[k],beforeTransfer[k]);
assert.equal((await call(oldUrl+'/revisions',owner)).length,1);
assert.equal((await call('systems/'+clone.id,owner)).id,clone.id);
console.log('Consolidação de uma cópia, uma campanha e uma ficha. Variante preservada e prévia obsoleta rejeitada.');
const personal = { options:['sobrevivendo-1.3','nex-experiencia','estudos-todas','municao','determinacao'],level:14,rank:'oficial-de-operacoes' };
const context = {systemId:canonical.id,revision:1,rulesRevision:0};
const basic = await call('characters/ordem/options?systemId='+canonical.id+'&personal=',owner);
assert.ok(!basic.classes.some(c=>c.value==='sobrevivente'));
const personalOptions = await call('characters/ordem/options?systemId='+canonical.id+'&personal='+personal.options.join(','),owner);
assert.ok(personalOptions.classes.some(c=>c.value==='sobrevivente'));
assert.ok(personalOptions.choices.studies.length>0);
const draft = {name:'Investigadora pessoal',nex:65,classId:'ocultista',attributes:{agilidade:2,forca:1,intelecto:2,presenca:2,vigor:2},
  training:{originId:'paramedico',origin:['per_medicina','per_reflexos'],class:['per_ocultismo','per_vontade'],
    choices:['per_acrobacia','per_atletismo','per_enganacao','per_intuicao','per_tecnologia']},
  path:'eo-cirurgiao',powers:[{id:'eo-bagagem-de-mao',stage:3}],equipment:['pistola'],personal};
const create = (draft,status)=>call('characters/ordem',owner,{...context,draft},status);
await create({...draft,personal:{...personal,options:['nex-experiencia']}},400);
await create({...draft,personal:{...personal,level:21}},400);
const created = await create(draft,201);
const issued = await create({...draft,requisitioned:true},201);
assert.deepEqual((await call('characters/'+issued.id+'/rules',owner)).rules.progression.inventory.requisitioned,[1,0,0,0]);
// The equipped item itself is the attack source. Changes invalidate the old action.
const linked = await create({...draft,equipWeapons:true,equipment:['faca']},201);
const linkedUrl = 'characters/'+linked.id;
const equipped = async () => (await call(linkedUrl+'/rules',owner)).rules.progression.inventory.equipped ?? [];
const rollItem = (option,action,status=200) => call(linkedUrl+'/rules',owner,
  {expectedVersion:linked.version,command:{option,action,visibility:'private'}},status);
const knife = (await equipped())[0];
assert.match(knife.label,/Faca/);
assert.equal(linked.fields.ataques_regras?.length ?? 0,0);
const beforeRoll = await call(linkedUrl,owner);
const originalKnife = (await call(linkedUrl+'/inventory',owner))[0];
for (const action of ['attack','attack-damage','attack-critical']) {
  const result = await rollItem(knife.value,action);
  assert.ok(result.rolls.length>0);
  if (action==='attack-critical') assert.match(result.rolls[0].expression,/2d4/);
}
assert.deepEqual(await call(linkedUrl,owner),beforeRoll);
assert.deepEqual((await call(linkedUrl+'/inventory',owner))[0],originalKnife);
const upgraded = await call(linkedUrl+'/inventory/'+originalKnife.id,owner,
  {...originalKnife,paranormal:{...originalKnife.paranormal,tier:1,modifications:['cruel']}},200,'PUT');
await rollItem(knife.value,'attack',400);
const currentKnife = (await equipped())[0];
assert.match(currentKnife.label,/Cruel/);
const damage = await rollItem(currentKnife.value,'attack-damage');
assert.equal(damage.rolls[0].expression,'1d4+1d4+2'); // Estudos · FOR 1 fornece um dado adicional.
await call(linkedUrl+'/inventory/'+upgraded.id,owner,
  {...upgraded,paranormal:{...upgraded.paranormal,carried:false,equipped:false}},200,'PUT');
assert.equal((await equipped()).length,0);
await rollItem(currentKnife.value,'attack',400);
console.log('Arma equipada, modificação, crítico, retirada e versões obsoletas conferidos.');
const route = 'characters/'+created.id;
const progression = (await call(route+'/rules',owner)).rules.progression;
assert.deepEqual([progression.level,progression.nex,progression.countAmmo,progression.inventory.rank.id,progression.benefits.path.id],
  [14,65,true,personal.rank,draft.path]);
assert.ok(progression.determination>0);
const tampered = structuredClone(created);
tampered.fields.estado_regras = tampered.fields.estado_regras.filter(s=>s.chave!=='op_perfil_pessoal');
await call(route,owner,tampered,400,'PUT');
const campaign = await call('campaigns',owner,{name:'Vínculo com regras próprias',description:'',accentColor:'#a45460'},201);
const path='campaigns/'+campaign.id;
await call(path+'/system',owner,{systemId:canonical.id},204,'PATCH');
await call('characters/ordem',owner,{...context,campaignId:campaign.id,draft},400);
// SH 1.3 pp. 30–32. Verify preview, persisted maxima and current balances independently.
const civilian = {...draft, name:'Sobrevivente',personal:{options:['sobrevivendo-1.3'],level:1,rank:'recruta'},
  classId:'sobrevivente',attributes:{...draft.attributes,agilidade:1},
  training:{originId:'academico',origin:['per_ciencias','per_investigacao'],class:[],choices:['per_acrobacia','per_atletismo','per_enganacao']},
  path:'',powers:[],equipment:['faca'],nex:0};
const act = async (c,action,amount,option=null,status=200) => (await call('characters/'+c.id+'/rules',owner,
  {expectedVersion:c.version,command:{action,amount,option,rulesRevision:0}},status)).character;
const limits = c => [c.maxHealth,c.maxMana,c.maxSanity];
const readProgression = async c => (await call('characters/'+c.id+'/rules',owner)).rules.progression;
for(const [choice,expected] of [['combatente:per_luta:per_reflexos',[18,4,8]],['especialista',[14,5,12]],['ocultista',[10,6,16]]]){
  const recruit = await create(civilian,201);
  const url = 'characters/'+recruit.id;
  const plan = await call(url+'/advancement?target=5&special='+encodeURIComponent(choice),owner);
  assert.deepEqual(limits(plan),expected);
  assert.equal((await call(url,owner)).version,recruit.version);
  const trained = await act(recruit,'survivor-training',5,choice);
  assert.deepEqual(limits(await call(url,owner)),expected);
  assert.deepEqual([trained.health,trained.mana,trained.sanity],[10,4,8]);
  assert.equal(trained.fields.classe_regra,choice.split(':')[0]);
  assert.equal((await readProgression(trained)).nex,5);
  await act(trained,'survivor-training',5,choice,400);
  if(choice.startsWith('combatente')){
    const second = await act(trained,'nex-advance',10);
    assert.deepEqual(limits(second),[24,8,11]);
    await act(second,'path-select',0,'op-guerreiro');
  }
}
let initiated = await act(await create(civilian,201),'survivor-stage',2);
initiated = await act(initiated,'path-select',0,'sh-esoterico');
initiated = await act(initiated,'survivor-stage',3);
initiated = await act(initiated,'attribute-increase',3,'vigor');
initiated = await act(initiated,'survivor-stage',4);
const learned = await call('characters/'+initiated.id+'/rules',owner,{expectedVersion:initiated.version,
  command:{action:'ritual-register',option:'cicatrizacao',ritual:{stage:4,source:'class'}}});
const occult = await act(learned.character,'survivor-training',5,'ocultista');
assert.deepEqual(limits(occult),[17,9,22]);
assert.equal((await readProgression(occult)).rituals.classSlots[0].remaining,3);
const manual = await create(civilian,201);
const changedLimits = await call('characters/'+manual.id,owner,{...manual,maxHealth:99},200,'PUT');
assert.deepEqual(limits(await act(changedLimits,'survivor-stage',2)),[99,5,10]);
console.log('Treinamento especial, rituais de Esotérico, saldos e limites manuais conferidos.');
console.log('Perfil pessoal conservado após leitura, tentativa de adulteração e sobreposição de regras de campanha rejeitadas.');
if (process.env.ORDEM_SMOKE_WEB_URL) {
  const url = new URL(process.env.ORDEM_SMOKE_WEB_URL);
  assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
  const {chromium} = await import('../web/node_modules/playwright/index.mjs');
  const browser = await chromium.launch({headless:true,executablePath:process.env.ORDEM_CHROMIUM});
  try {
    const context = await browser.newContext({viewport:{width:390,height:844}});
    const separator = owner.indexOf('=');
    await context.addCookies([{url:url.href,name:owner.slice(0,separator),value:owner.slice(separator+1)}]);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    const extra=await call('campaigns',owner,{name:'Revisão no celular',description:'',accentColor:'#b9828d',systemId:clone.id},201);
    await page.goto(new URL('/systems',url).href);
    const otherEdition=(await call('systems/catalog',owner)).find(s=>s.ownerId===null && s.templateId==='dnd_5e');
    const libraryCard=page.getByRole('article').filter({has:page.locator('a[href="/systems/'+otherEdition.id+'"]')});
    await libraryCard.locator('summary').click();
    await libraryCard.getByRole('link',{name:'Compêndio'}).click();
    const selector=page.getByLabel('Sistema e versão');
    await selector.locator('option[value="'+otherEdition.id+'"]').waitFor({state:'attached'});
    assert.equal(await selector.inputValue(),otherEdition.id);
    await page.locator('article.catalogue summary').first().click();
    await page.getByRole('link',{name:'Criar ficha nesta versão'}).waitFor();
    await selector.selectOption(canonical.id);
    await page.locator('article.catalogue summary').first().click();
    await page.getByRole('button',{name:'Consultar em uma ficha'}).waitFor();
    await page.goto(new URL('/systems',url).href);
    const reviewPanel=page.locator('details').filter({has:page.locator('summary',{hasText:'Revisar vínculos com o catálogo'})});
    await reviewPanel.locator('summary').click();
    await reviewPanel.locator('select').selectOption(clone.id);
    await reviewPanel.getByRole('button',{name:'Cancelar'}).click();
    assert.equal((await call('campaigns/'+extra.id,owner)).systemId,clone.id);
    await reviewPanel.locator('select').selectOption(clone.id);
    page.once('dialog', dialog=>dialog.accept());
    await reviewPanel.getByRole('button',{name:'Transferir vínculos'}).click();
    await reviewPanel.getByText(/Vínculos transferidos/).waitFor();
    assert.equal((await call('campaigns/'+extra.id,owner)).systemId,canonical.id);
    const card=page.getByRole('article').filter({hasText:'Ordem Paranormal RPG'});
    await card.getByRole('button',{name:/Favoritar/}).click();
    await page.reload();
    const filter = page.getByRole('button',{name:'Só favoritos'});
    await card.getByRole('button',{name:/Favoritar/}).waitFor();
    assert.equal(await card.count(),1);
    assert.ok(await page.getByRole('article').count() >= 5);
    await filter.click();
    await page.getByRole('button',{name:'Ver todos',pressed:true}).waitFor();
    assert.equal(await card.getByRole('button',{name:/Favoritar/}).getAttribute('aria-pressed'),'true');
    assert.equal(await page.getByRole('article').count(),1);
    await card.getByRole('link',{name:'Criar campanha'}).click();
    await page.locator('select[name=system] option[value="'+canonical.id+'"]').waitFor({state:'attached'});
    assert.equal(await page.locator('select[name=system]').inputValue(),canonical.id);
    await page.locator('input[name=name]').fill('Campanha pelo catálogo');
    await page.locator('button[type=submit]').filter({hasText:'Criar campanha'}).click();
    await page.waitForURL(/\/campaigns\/[0-9a-f-]{36}$/);
    assert.equal((await call('campaigns/'+new URL(page.url()).pathname.split('/').at(-1),owner)).systemId,canonical.id);
    await page.goto(new URL('/systems',url).href);
    await page.getByRole('article').filter({hasText:'Ordem Paranormal RPG'}).getByRole('link',{name:'Criar ficha',exact:true}).click();
    await page.getByRole('button',{name:'Criação guiada de Ordem'}).click();
    await page.locator('app-agent-guide').getByLabel('Nome do agente').waitFor();
    const guide=page.locator('app-agent-guide');
    await guide.locator('summary').filter({hasText:'suplementos e regras'}).click();
    await guide.getByRole('checkbox',{name:'NEX e Experiência'}).check();
    await guide.getByLabel('Nível inicial').fill('14');
    await guide.getByLabel('Patente').selectOption(personal.rank);
    await guide.getByRole('button',{name:'Voltar à lista'}).click();
    await page.getByRole('button',{name:'Criação guiada de Ordem'}).click();
    await guide.getByLabel('Nível inicial').waitFor();
    assert.equal(await guide.getByLabel('Nível inicial').inputValue(),'14');
    assert.equal(await guide.getByLabel('Patente').inputValue(),personal.rank);
    assert.equal(new URL(page.url()).searchParams.get('system'),canonical.id);
    assert.equal((await call('systems',owner)).length,3);
    assert.equal((await call('systems/catalog',owner)).filter(item=>item.id===canonical.id && !item.ownerId).length,1);
    const recruit = await create({...civilian,equipWeapons:true},201);
    const recruitPath = 'characters/'+recruit.id;
    await page.goto(new URL('/'+recruitPath,url).href);
    await page.getByRole('tab',{name:'Combate',exact:true}).click();
    const row = page.locator('app-sheet-weapon-list .weapon-row').filter({hasText:'Equipada'});
    const response = () => page.waitForResponse(r => r.request().method()==='POST' && r.url().endsWith(recruitPath+'/rules'));
    const rolled = response();
    await row.getByRole('button',{name:'Rolar dano crítico'}).click();
    const critical = await (await rolled).json();
    assert.match(critical.rolls[0].expression,/2d4/);
    assert.equal(critical.character.version,recruit.version);
    await page.getByRole('tab',{name:'Progressão',exact:true}).click();
    await page.locator('summary').filter({hasText:'Prévia de evolução'}).click();
    await page.getByRole('combobox',{name:/Destino/}).selectOption('especialista');
    await page.getByRole('button',{name:'Revisar evolução'}).click();
    await page.getByText(/Máximos a salvar · PV 10 → 14/).waitFor();
    const confirmed = response();
    await page.getByRole('button',{name:'Confirmar evolução'}).click();
    assert.equal((await confirmed).status(),200);
    assert.deepEqual(limits(await call(recruitPath,owner)),[14,5,12]);
    assert.deepEqual(errors,[]);
    console.log('Chromium · base reutilizada na criação guiada.');
  } finally {await browser.close();}
}

import assert from 'node:assert/strict';

const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5660');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use um ambiente local descartável.');
const suffix = crypto.randomUUID();
async function request(path, method = 'GET', cookie, body, expected = 200) {
  const response = await fetch(new URL(path, base), {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000)
  });
  const raw = await response.text();
  assert.equal(response.status, expected, `${method} ${path} ${raw}`);
  return { body: raw ? JSON.parse(raw) : null, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

async function register(role) {
  return (await request('/api/auth/register', 'POST', undefined, {
    displayName: role, email: `${role}-${suffix}@example.test`, password: 'ordem-smoke-local-only-123'
  }, 201)).cookie;
}
const gm = await register('mestre-ordem');
const player = await register('jogador-ordem');
const campaign = (await request('/api/campaigns', 'POST', gm, {
  name: 'Mesa local de Ordem', description: '', accentColor: '#9d4545'
}, 201)).body;
const path = `/api/campaigns/${campaign.id}`;
const invite = (await request(`${path}/invites`, 'POST', gm, {role: 'player'}, 201)).body;
await request(`/api/invites/${invite.token}/accept`, 'POST', player, {});
const numeric = (key, expression = null) => ({ key, label: key, section: 'Teste', type: 'number', min: null, max: null, rollExpression: expression });
const table = (key, columns) => ({key, label: key, section: 'Teste', type: 'table', columns: columns.map(([name,type]) => ({key:name,label:name,type}))});
const system = (await request('/api/systems', 'POST', gm, {
  name: 'Ordem para verificação local', description: '', templateId: 'ordem_paranormal', templateVersion: 7, rulesetVersion: '1.3',
  fields: [
    numeric('nex'), numeric('forca', '{forca}d20kh1'), numeric('per_luta', '{forca}d20kh1+{per_luta}'),
    numeric('agilidade', '{agilidade}d20kh1'), numeric('per_pontaria', '{agilidade}d20kh1+{per_pontaria}'),
    numeric('intelecto'), numeric('presenca'), numeric('vigor'), numeric('defesa'),
    { key: 'classe_regra', label: 'Classe', section: 'Teste', type: 'select', options: ['combatente', 'especialista', 'ocultista'] },
    table('estado_regras', [['chave','text'],['valor','number']]),
    table('ataques_regras', [['nome','text'],['base','text'],['dano','text'],['dano_extra','text'],['municao','number'],['margem','number'],['multiplicador','number']])
  ]
}, 201)).body;
await request(`${path}/system`, 'PATCH', gm, {systemId: system.id}, 204);
const rulesPath = `${path}/paranormal-rules`;
const settings = (await request(rulesPath, 'GET', gm)).body.settings;
await request(`${rulesPath}/threat-guide?vd=10`, 'GET', gm, undefined, 404);
const configured = {...settings, initialLevel:14, initialNex:0, creationNexLimit:65, initialRank:'oficial-de-operacoes',
  options:['nex-experiencia','guia-ameacas','estudos-todas','combate-narrativo'], extraParanormalPowers:2, approvalRequired:['arquivos-secretos']};
await request(rulesPath, 'PUT', player, {expectedRevision:0, settings:configured}, 403);
await request(rulesPath, 'PUT', gm, {expectedRevision:0, settings:configured});
await request(rulesPath, 'PUT', gm, {expectedRevision:0, settings:configured}, 409);
const clocksPath = `${path}/paranormal-clocks`;
const clockInput = {name:'Chegada no corredor',segments:4,reversible:true,visibility:'partial',hint:'Ruído distante',trigger:'Abertura confirmada'};
await request(clocksPath,'POST',player,clockInput,403);
const clock = (await request(clocksPath,'POST',gm,clockInput,201)).body;
await request(clocksPath,'POST',gm,{...clockInput, name:'Ameaça oculta',visibility:'gm'},201);
const visibleClocks = (await request(clocksPath,'GET',player)).body;
assert.deepEqual(visibleClocks.map(item => [item.id,item.filled,item.trigger,item.hint]), [[clock.id,null,null,clockInput.hint]]);
const moved = (await request(`${clocksPath}/${clock.id}`,'PATCH',gm,{expectedRevision:1,operation:'advance',amount:2})).body;
assert.equal(moved.filled,2);
await request(`${clocksPath}/${clock.id}`,'PATCH',gm,{expectedRevision:1,operation:'complete'},409);
const recommendation = (await request(`${rulesPath}/threat-guide?vd=1000`, 'GET', gm)).body;
const durabilityPath = rulesPath + '/threat-guide/durability?health=400&healing=0&percent=70&damagePerRound=100&category=boss';
await request(durabilityPath, 'GET', player, undefined, 403);
await request(durabilityPath.replace('percent=70','percent=0'), 'GET', gm, undefined, 400);
const duration = (await request(durabilityPath, 'GET', gm)).body;
assert.equal(Math.round(duration.effectiveHealth),571);
assert.equal(duration.comparison,'dentro');
assert.deepEqual(duration.expected,{minimum:5,maximum:7});
assert.deepEqual([recommendation.reference.health, recommendation.reference.defense, recommendation.reference.damagePerRound], [7000,70,1000]);
await request(`${rulesPath}/threat-guide?vd=1001`, 'GET', gm, undefined, 400);
await request(`${rulesPath}/threat-guide?vd=10`, 'GET', player, undefined, 403);
const horde = (await request(`${rulesPath}/threat-guide/horde?individualHealth=25&individualVd=10&count=16&remainingHealth=100&additionalPresence=4`, 'GET', gm)).body;
assert.deepEqual(horde, {health:400,vd:160,active:4,damageMultiplier:3,presenceDice:3});
const agent = {name:'Agente para teste', portraitUrl:null, backgroundUrl:null, health:20, maxHealth:30, sanity:30, maxSanity:40, mana:12, maxMana:15,
  fields:{nex:65, forca:3, per_luta:10, ataques_regras:[{nome:'Arma de teste', base:'per_luta', dano:'1d6+3', municao:6}]}};
await request(`${path}/characters`, 'POST', gm, {...agent,fields:{...agent.fields,nex:66}}, 400);
const character = (await request(`${path}/characters`, 'POST', gm, agent, 201)).body;
const characterPath = `/api/characters/${character.id}`;
const before = (await request(characterPath, 'GET', gm)).body;
const progression = (await request(`${characterPath}/rules`, 'GET', gm)).body.rules.progression;
assert.deepEqual([progression.level, progression.nex, progression.independentNex], [14, 65, true]);
for (const command of [
  {action:'attack', option:'0', amount:999},
  {action:'attack-damage', option:'0'},
  {action:'attack-critical', option:'0'},
  {action:'ritual-roll', expression:'2d6+3'},
  {action:'ritual-roll', expression:'1d4+2', visibility:'gm'}
]) {
  const result = (await request(`${characterPath}/rules`, 'POST', gm, {expectedVersion:before.version, command})).body;
  assert.equal(result.rolls.length, 1);
  assert.equal(result.character.version, before.version);
}
await request(`${characterPath}/rules`, 'POST', gm, {expectedVersion:before.version,command:{action:'ritual',amount:3,option:'other'}}, 400);
assert.deepEqual((await request(characterPath, 'GET', gm)).body, before);
const gmHistory = (await request(`${path}/rolls?subject=${character.id}`, 'GET', gm)).body;
assert.equal(gmHistory.length, 5);
assert.ok(gmHistory.every(roll => roll.subjectId === character.id && roll.subjectName === agent.name));
const playerHistory = (await request(`${path}/rolls?subject=${character.id}`, 'GET', player)).body;
assert.equal(playerHistory.length, 4);
assert.ok(playerHistory.every(roll => roll.visibility === 'campaign'));

const managementPath = `${characterPath}/management`;
await request(managementPath, 'PATCH', gm, { action: 'visibility', mode: 'private', version: before.version }, 204);
const privateCharacter = (await request(characterPath, 'GET', gm)).body;
await request(`${characterPath}/rules`, 'POST', gm, {
  expectedVersion: privateCharacter.version, command: { action: 'ritual-roll', expression: '1d6', visibility: 'campaign' }
});
assert.deepEqual((await request(`${path}/rolls?subject=${character.id}`, 'GET', player)).body, []);
const privateHistory = (await request(`${path}/rolls?subject=${character.id}`, 'GET', gm)).body;
assert.equal(privateHistory.length, 6);
assert.equal(privateHistory.at(-1).visibility, 'private');
await request(managementPath, 'PATCH', gm, { action: 'visibility', mode: 'campaign', version: privateCharacter.version }, 204);
assert.deepEqual((await request(`${path}/rolls?subject=${character.id}`, 'GET', player)).body, playerHistory);
const currentCharacter = (await request(characterPath, 'GET', gm)).body;
const catalog = (await request(`${characterPath}/rules`, 'GET', gm)).body.rules.progression.inventory.catalogue;
assert.equal(catalog.filter(item => item.weapon).length, 34);
const modern = { action: 'weapon-catalogue-add', option: 'sh-picareta' };
await request(`${characterPath}/rules`, 'POST', gm, { expectedVersion: currentCharacter.version, command: modern }, 400);
const addAttack = { action: 'weapon-catalogue-add', option: 'espada', expression: 'two-handed' };
await request(`${characterPath}/rules`, 'POST', player, { expectedVersion: currentCharacter.version, command: addAttack }, 403);
const filledWeapon = (await request(`${characterPath}/rules`, 'POST', gm, { expectedVersion: currentCharacter.version, command: addAttack })).body;
assert.deepEqual(filledWeapon.character.fields.ataques_regras[1], {
  nome: 'Espada (duas mãos)', base: 'per_luta', dano: '1d10+{forca}', margem: 19, multiplicador: 2, municao: -1
});
await request(`${characterPath}/rules`, 'POST', gm, { expectedVersion: currentCharacter.version, command: addAttack }, 409);
const modifiedAttack = { action: 'weapon-catalogue-add', option: 'revolver',
  weaponModifications: { weapon: ['calibre-grosso', 'mira-laser'], ammunition: ['dum-dum', 'explosiva'] } };
const altered = (await request(`${characterPath}/rules`, 'POST', gm, { expectedVersion: filledWeapon.character.version, command: modifiedAttack })).body;
const changed = altered.character.fields.ataques_regras[2];
assert.deepEqual([changed.dano, changed.dano_extra, changed.margem, changed.multiplicador], ['3d6', '2d6', 17, 4]);
const modifiedRoll = (await request(`${characterPath}/rules`, 'POST', gm, {
  expectedVersion: altered.character.version, command: { action: 'attack-critical', option: '2', visibility: 'private' }
})).body;
assert.equal(modifiedRoll.rolls[0].rolls.length, 14);
assert.equal(modifiedRoll.character.version, altered.character.version);
const preparedCharacter = (await request(characterPath, 'GET', gm)).body;
const strengthRoll = (await request(characterPath+'/rules', 'POST', gm, {
  expectedVersion: preparedCharacter.version, command: {action:'attack-critical',option:'1',damageSteps:1}
})).body;
assert.equal(strengthRoll.rolls[0].expression,'2d12+1d8');
assert.deepEqual((await request(characterPath,'GET',gm)).body,preparedCharacter);
const machineInput = {name:'Máquina de teste',portraitUrl:null,appearance:'',personality:'',motivation:'',
  relationships:'',location:'',secrets:'',status:'active',visibility:'gm',health:20,maxHealth:20,
  sheet:{kind:'machine',challenge:100,speed:9,
    attacks:[{id:'garra',name:'Garra',damage:'1d6+{forca}'}],
    abilities:[{id:'pulso',name:'Pulso',range:'Curto',target:'Área',duration:'Uma rodada',
      resistance:'Reflexos',frequency:'Uma vez',countermeasure:'Desarmar o emissor'}]}};
const machine = (await request(path+'/npcs','POST',gm,machineInput,201)).body;
const machineUrl = '/api/npcs/'+machine.id;
const storedMachine = (await request(machineUrl,'GET',gm)).body;
assert.equal(storedMachine.sheet.kind,'machine');
assert.equal(storedMachine.sheet.abilities[0].countermeasure,'Desarmar o emissor');
const machineRoll = (await request(machineUrl+'/rules','POST',gm,{
  expectedVersion:machine.version,command:{action:'attack-damage',option:'garra'}
})).body;
assert.equal(machineRoll.rolls[0].expression,'1d6+1d4');
assert.deepEqual((await request(machineUrl,'GET',gm)).body,storedMachine);
// Guia 0.2 pp. 2–4. Create separate, private NPC records from exact anchors.
for (const [challenge,health,defense,damage] of [[0,5,10,2],[100,220,27,55],[500,1900,60,310],[1000,7000,70,1000]]) {
  const guide = (await request(rulesPath+'/threat-guide?vd='+challenge,'GET',gm)).body.reference;
  assert.deepEqual([guide.health,guide.defense,guide.damagePerRound],[health,defense,damage]);
  const created = (await request(path+'/npcs','POST',gm,{...machineInput,name:'VD '+challenge,
    health:guide.health,maxHealth:guide.health,secrets:'Nota exclusiva do mestre',
    sheet:{challenge,defense:guide.defense}},201)).body;
  const url = '/api/npcs/'+created.id;
  const stored = (await request(url,'GET',gm)).body;
  assert.deepEqual([stored.sheet.challenge,stored.maxHealth,stored.sheet.defense],[challenge,health,defense]);
  await request(url,'GET',player,undefined,404);
}
const npc = (await request(`${path}/npcs`, 'POST', gm, {name:'Ameaça para teste', portraitUrl:null, appearance:'', personality:'',
  motivation:'', relationships:'', location:'', secrets:'Informação privada', status:'active', visibility:'gm', health:25, maxHealth:25,
  sheet:{challenge:250, speed:9, adaptiveCapacity:2, presence:{enabled:true,difficulty:15,damage:'2d6',immuneNex:25},
    skills:[{id:'iniciativa',name:'Iniciativa',attribute:'agilidade',bonus:5}],
    attacks:[{id:'garras',name:'Garras',bonus:5,ammunition:2,damage:'1d6+2'}], effort:3,maxEffort:5}
}, 201)).body;
const npcPath = `/api/npcs/${npc.id}`;
await request(`${npcPath}/maneuvers`, 'POST', gm, {targetId:character.id}, 404);
const presence = (await request(`${npcPath}/rules`, 'POST', gm, {expectedVersion:npc.version,
  command:{action:'presence',targetId:character.id,targetVersion:preparedCharacter.version}})).body;
assert.equal(presence.rolls.length, 1);
assert.equal(presence.npc.version, npc.version);
const narrativeNpc = (await request(`${npcPath}/rules`, 'POST', gm, {expectedVersion:npc.version,
  command:{action:'attack-damage',option:'garras',narrative:true}})).body;
assert.match(narrativeNpc.message, /dano narrativo: 5/);
assert.deepEqual(narrativeNpc.rolls, []);
assert.equal(narrativeNpc.npc.version, npc.version);
assert.deepEqual((await request(characterPath,'GET',gm)).body,preparedCharacter);
const encounter = (await request(`${path}/encounters`, 'POST', gm,{title:'Encontro de teste'},201)).body;
const participants = `/api/encounters/${encounter.id}/participants`;
const first = (await request(participants,'POST',gm,{npcId:npc.id,initiative:12},201)).body;
const second = (await request(participants,'POST',gm,{npcId:npc.id,initiative:10},201)).body;
assert.notEqual(first.id, second.id);
assert.ok(first.threatInstance && second.threatInstance);
const instance = id => `/api/encounter-participants/${id}/threat`;
await request(instance(first.id),'GET',player,undefined,403);
const original = (await request(instance(first.id),'GET',gm)).body;
const firstRoll = (await request(`${instance(first.id)}/rolls`,'POST',gm,{expectedVersion:original.version,command:{action:'attack',option:'garras'}})).body;
assert.equal(firstRoll.npc.version, original.version);
const initiative = (await request(`${instance(first.id)}/rolls`,'POST',gm,{expectedVersion:original.version,command:{action:'initiative-narrative'}})).body;
assert.match(initiative.message, /Iniciativa narrativa: \d+/);
assert.deepEqual(initiative.rolls, []);
assert.equal(initiative.npc.version, original.version);
const adjusted = (await request(`${instance(first.id)}/rolls`,'POST',gm,{expectedVersion:original.version,command:{action:'health',amount:7}})).body;
const effort = (await request(`${instance(first.id)}/rolls`,'POST',gm,{expectedVersion:adjusted.npc.version,command:{action:'effort',amount:2}})).body;
const condition = (await request(`${instance(first.id)}/rolls`,'POST',gm,{expectedVersion:effort.npc.version,command:{action:'condition',option:'caido',source:'manual'}})).body;
assert.deepEqual([condition.npc.health, condition.npc.sheet.effort, condition.npc.sheet.state.cond_caido], [7, 2, 1]);
const startBoss = { action: 'boss-start', boss: { turns: 2, reactions: 2 } };
await request(`${npcPath}/rules`, 'POST', gm, { expectedVersion: npc.version, command: startBoss }, 400);
await request(`${instance(first.id)}/rolls`, 'POST', player, { expectedVersion: condition.npc.version, command: startBoss }, 403);
const solo = (await request(`${instance(first.id)}/rolls`, 'POST', gm, {
  expectedVersion: condition.npc.version, command: startBoss
})).body;
assert.deepEqual(solo.npc.sheet.soloBoss, { round: 1, turns: 2, points: 3, reactions: 2, completedTurns: 0, spentPoints: 0, usedReactions: 0 });
const spent = (await request(`${instance(first.id)}/rolls`, 'POST', gm, {
  expectedVersion: solo.npc.version, command: { action: 'boss-spend', option: 'special' }
})).body;
assert.deepEqual([spent.npc.sheet.soloBoss.spentPoints, spent.npc.health, spent.npc.sheet.effort, spent.rolls.length], [3, 7, 2, 0]);
await request(`${instance(first.id)}/rolls`, 'POST', gm, {
  expectedVersion: spent.npc.version, command: { action: 'boss-spend', option: 'move' }
}, 400);
await request(`${instance(first.id)}/rolls`,'POST',gm,{expectedVersion:original.version,command:{action:'health',amount:2}},409);
const unaffected = (await request(instance(second.id),'GET',gm)).body;
assert.deepEqual([unaffected.health, unaffected.sheet.effort, unaffected.sheet.state.cond_caido], [25, 5, undefined]);
assert.equal(unaffected.sheet.soloBoss, undefined);
assert.equal((await request(npcPath,'GET',gm)).body.health, 25);
const phase = { action: 'phase-set', amount: 3, phaseNote: 'Proteção lateral' };
await request(`${npcPath}/rules`, 'POST', gm, { expectedVersion: npc.version, command: phase }, 400);
await request(`${instance(first.id)}/rolls`, 'POST', player, { expectedVersion: spent.npc.version, command: phase }, 403);
const development = async (version, command, expected = 200) => (await request(`${instance(first.id)}/rolls`, 'POST', gm, {
  expectedVersion: version, command
}, expected)).body;
await development(condition.npc.version, phase, 409);
const phaseSet = await development(spent.npc.version, phase);
assert.deepEqual([phaseSet.npc.health, phaseSet.npc.threatDevelopment.suggestedPhase, phaseSet.npc.threatDevelopment.confirmedPhase,
  phaseSet.npc.threatDevelopment.phaseNote, phaseSet.rolls.length], [7, 3, 3, 'Proteção lateral', 0]);
const resistance = { action: 'adaptation-add', adaptation: { kind: 'resistance', damageType: 'corte', survived: true, betweenScenes: true } };
await development(phaseSet.npc.version, { ...resistance, adaptation: { ...resistance.adaptation, betweenScenes: false } }, 400);
const resistanceSet = await development(phaseSet.npc.version, resistance);
await development(resistanceSet.npc.version, resistance, 400);
const preview = await development(resistanceSet.npc.version, { action: 'damage-preview', option: 'corte', amount: 12 });
assert.deepEqual([preview.damage.applied, preview.damage.reduction, preview.npc.health, preview.npc.version], [7, 5, 7, resistanceSet.npc.version]);
const mobile = await development(resistanceSet.npc.version, {
  action: 'adaptation-add', adaptation: { kind: 'mobility', survived: true, betweenScenes: true }
});
assert.equal(mobile.npc.threatDevelopment.movementBonus, 3);
await development(mobile.npc.version, { ...resistance, adaptation: { ...resistance.adaptation, damageType: 'fogo' } }, 400);
assert.equal((await request(instance(second.id), 'GET', gm)).body.threatDevelopment.adaptations.length, 0);
assert.equal((await request(npcPath, 'GET', gm)).body.threatDevelopment, undefined);
await request(participants, 'POST', gm, { npcId: npc.id, initiative: 8, hordeCount: 1 }, 400);
await request(participants, 'POST', player, { npcId: npc.id, initiative: 8, hordeCount: 16 }, 403);
const hordeParticipant = (await request(participants, 'POST', gm, { npcId: npc.id, initiative: 8, hordeCount: 16 }, 201)).body;
const hordePath = instance(hordeParticipant.id);
let hordeInstance = (await request(hordePath, 'GET', gm)).body;
assert.deepEqual([hordeInstance.health, hordeInstance.maxHealth, hordeInstance.sheet.challenge], [400, 400, npc.sheet.challenge * 16]);
await request(hordePath, 'GET', player, undefined, 403);
const hordeAction = async (command, expected = 200) => {
  const response = (await request(`${hordePath}/rolls`, 'POST', gm, { expectedVersion: hordeInstance.version, command }, expected)).body;
  if (expected === 200) hordeInstance = response.npc;
  return response;
};
await hordeAction({ action: 'health', amount: 100 });
assert.deepEqual(hordeInstance.horde, { initialCount: 16, active: 4, capableAttackers: 4, damageMultiplier: 3, additionalPresenceDice: 2 });
const groupDamage = await hordeAction({ action: 'attack-damage', option: 'garras' });
assert.match(groupDamage.rolls[0].expression, /×3$/);
assert.equal(groupDamage.rolls[0].total % 3, 0);
await hordeAction({ action: 'horde-capable', amount: 0 });
await hordeAction({ action: 'attack-damage', option: 'garras' }, 400);
await hordeAction({ action: 'horde-reset' });
await hordeAction(startBoss, 400);
assert.equal((await request(hordePath, 'GET', gm)).body.health, 100);
assert.equal((await request(npcPath, 'GET', gm)).body.horde, undefined);
console.log('Ordem: configuração, permissões, rolagens sem efeitos, histórico e estados independentes validados.');

if (process.env.ORDEM_SMOKE_WEB_URL) {
  const uiUrl = new URL(process.env.ORDEM_SMOKE_WEB_URL);
  assert.ok(['127.0.0.1', 'localhost'].includes(uiUrl.hostname), 'Use um frontend local descartável.');
  const { createRequire } = await import('node:module');
  const require = createRequire(new URL('../web/package.json',import.meta.url));
  const { chromium } = require('playwright');
  await request(`/api/encounters/${encounter.id}/status`,'PATCH',gm,{status:'active'},204);
  const browser = await chromium.launch({ executablePath:process.env.ORDEM_CHROMIUM, headless:true });
  try {
    const uiOrigin = uiUrl.origin;
    const context = await browser.newContext();
    const separator = gm.indexOf('=');
    await context.addCookies([{name:gm.slice(0,separator),value:gm.slice(separator+1),url:uiOrigin}]);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error' && message.text().startsWith('ERROR ')) errors.push(message.text()); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${uiOrigin}/characters/${character.id}`);
    const visibleSheet = page.locator('app-paranormal-sheet:visible');
    await visibleSheet.getByRole('tab', { name: 'Combate', exact: true }).click();
    const weapons = visibleSheet.locator('app-sheet-weapon-list');
    await weapons.getByLabel('Passos de dano (saldo)').fill('1');
    await weapons.getByRole('button', { name: 'Fixar ataque Arma de teste', exact: true }).click();
    await visibleSheet.getByRole('tab', { name: 'Geral', exact: true }).click();
    const favorites = visibleSheet.getByRole('region', { name: 'Favoritos da sessão' });
    const beforeDamage = (await request(characterPath, 'GET', gm)).body;
    const rollResponse = page.waitForResponse(item => item.url().endsWith(characterPath + '/rules') && item.request().method() === 'POST');
    await favorites.getByRole('button', { name: 'Rolar dano', exact: true }).click();
    const rolledDamage = await (await rollResponse).json();
    assert.equal(rolledDamage.rolls[0].expression, '1d8+3');
    assert.deepEqual((await request(characterPath, 'GET', gm)).body, beforeDamage);
    await favorites.getByRole('button', { name: 'Desafixar ataque Arma de teste' }).click();
    await visibleSheet.getByRole('tab', { name: 'Combate', exact: true }).click();
    await weapons.getByText('Catálogo de armas', { exact: true }).click();
    await weapons.getByLabel('Buscar arma').fill('gadanho');
    await weapons.getByLabel('Arma do catálogo').selectOption('gadanho');
    await weapons.getByText(/crítico 20\/×4/).waitFor();
    await weapons.getByLabel('Perigosa', { exact: true }).check();
    await weapons.getByRole('button', { name: 'Adicionar ataque à ficha' }).click();
    await weapons.getByText('Ataque registrado: Gadanho · Perigosa.', { exact: true }).waitFor();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${uiOrigin}/campaigns/${campaign.id}/npcs?npc=${npc.id}`);
    const threatSheet = page.locator('app-paranormal-threat-sheet');
    await threatSheet.getByRole('button',{name:'Rolar ataque',exact:true}).waitFor({timeout:12000});
    assert.equal(await threatSheet.getByRole('button',{name:'Rolar dano crítico',exact:true}).count(),1);
    assert.equal(await threatSheet.getByLabel('Defesa do alvo da ameaça').count(),0);
    const response = page.waitForResponse(item => item.url().endsWith(`/api/npcs/${npc.id}/rules`) && item.request().method() === 'POST');
    await threatSheet.getByRole('button',{name:'Rolar ataque',exact:true}).click();
    const attack = await (await response).json();
    assert.equal(attack.npc.health,25);
    assert.equal(attack.rolls.length,1);
    await page.goto(`${uiOrigin}/campaigns/${campaign.id}/screen`);
    await page.getByRole('heading',{name:'Relógios narrativos',exact:true}).waitFor({timeout:12000});
    await page.getByRole('button',{name:'Ficha da instância',exact:true}).first().click();
    const instanceView = page.getByRole('region', { name: 'Instância de ameaça' });
    await instanceView.getByRole('button',{name:'Rolar ataque',exact:true}).waitFor({timeout:12000});
    await instanceView.getByText('Chefe solitário', { exact: true }).click();
    await instanceView.getByText(/Rodada 1.*0\/3 pontos restantes/).waitFor();
    await instanceView.getByRole('button', { name: 'Confirmar próxima rodada do chefe', exact: true }).click();
    await instanceView.getByText(/Rodada 2.*3\/3 pontos restantes/).waitFor();
    const phases = instanceView.getByRole('region', { name: 'Fases da ameaça' });
    await phases.getByText(/Fase confirmada 3/).waitFor();
    await phases.getByLabel('Estratégia, ambiente ou fraqueza').fill('Fase preparada no escudo');
    await phases.getByRole('button', { name: 'Confirmar fase' }).click();
    await phases.getByText(/Fase confirmada 3.*Fase preparada no escudo/).waitFor();
    const adaptations = instanceView.getByRole('region', { name: 'Adaptações da ameaça' });
    await adaptations.getByRole('button', { name: 'Remover Mobilidade adaptativa (+3 m)' }).click();
    await adaptations.getByText('1/2 adaptações simultâneas', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Ficha da instância', exact: true }).nth(2).click();
    await instanceView.getByText(/4\/16 integrantes ativos.*dano ×3/).waitFor();
    await instanceView.getByLabel('Integrantes capazes de atacar').fill('2');
    await instanceView.getByRole('button', { name: 'Confirmar atacantes' }).click();
    await instanceView.getByText(/2 podem atacar.*dano ×2/).waitFor();
    const addForm = page.locator('.encounter-add');
    await addForm.locator('select[name="actor"]').selectOption(`npc:${npc.id}`);
    await addForm.getByLabel('Integrantes da horda').fill('2');
    const added = page.waitForResponse(item => item.url().endsWith(participants) && item.request().method() === 'POST');
    await addForm.getByRole('button', { name: 'Adicionar', exact: true }).click();
    const newHorde = await added;
    assert.equal(newHorde.status(), 201, await newHorde.text());
    assert.equal((await newHorde.json()).maxHealth, 50);
    assert.deepEqual(errors,[]);
    console.log('Chromium: rolagem sem alvo, ficha de instância e relógios verificados na interface.');
  } finally { await browser.close(); }
}

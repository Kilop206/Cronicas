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
    table('estado_regras', [['chave','text'],['valor','number']]),
    table('ataques_regras', [['nome','text'],['base','text'],['dano','text'],['municao','number']])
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
const npc = (await request(`${path}/npcs`, 'POST', gm, {name:'Ameaça para teste', portraitUrl:null, appearance:'', personality:'',
  motivation:'', relationships:'', location:'', secrets:'Informação privada', status:'active', visibility:'gm', health:25, maxHealth:25,
  sheet:{challenge:250, presence:{enabled:true,difficulty:15,damage:'2d6',immuneNex:25},
    skills:[{id:'iniciativa',name:'Iniciativa',attribute:'agilidade',bonus:5}],
    attacks:[{id:'garras',name:'Garras',bonus:5,ammunition:2,damage:'1d6+2'}], effort:3,maxEffort:5}
}, 201)).body;
const npcPath = `/api/npcs/${npc.id}`;
await request(`${npcPath}/maneuvers`, 'POST', gm, {targetId:character.id}, 404);
const presence = (await request(`${npcPath}/rules`, 'POST', gm, {expectedVersion:npc.version,
  command:{action:'presence',targetId:character.id,targetVersion:currentCharacter.version}})).body;
assert.equal(presence.rolls.length, 1);
assert.equal(presence.npc.version, npc.version);
const narrativeNpc = (await request(`${npcPath}/rules`, 'POST', gm, {expectedVersion:npc.version,
  command:{action:'attack-damage',option:'garras',narrative:true}})).body;
assert.match(narrativeNpc.message, /dano narrativo: 5/);
assert.deepEqual(narrativeNpc.rolls, []);
assert.equal(narrativeNpc.npc.version, npc.version);
assert.deepEqual((await request(characterPath,'GET',gm)).body,currentCharacter);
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

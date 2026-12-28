import assert from 'node:assert/strict';

const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5670');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use uma API local e banco descartável.');

async function call(path, cookie, method = 'GET', data, status = 200) {
  const response = await fetch(new URL(path, base), {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'content-type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(15000)
  });
  const raw = await response.text();
  assert.equal(response.status, status, `${method} ${path} ${raw}`);
  return { value: raw ? JSON.parse(raw) : null, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
async function account(name) {
  return (await call('/api/auth/register', null, 'POST', {
    email: `system-update-${crypto.randomUUID()}@example.test`, displayName: name, password: 'system-update-local-test-123'
  }, 201)).cookie;
}
const owner = await account('Mestre'), player = await account('Jogador');
const campaign = (await call('/api/campaigns', owner, 'POST', { name: 'Mesa para sincronização', description: '', accentColor: '#a54d52' }, 201)).value;
const campaignPath = `/api/campaigns/${campaign.id}`;
const invite = (await call(`${campaignPath}/invites`, owner, 'POST', { role: 'player' }, 201)).value;
await call(`/api/invites/${invite.token}/accept`, player, 'POST', {});

const score = { key: 'score', label: 'Atributo', type: 'number', section: 'Dados', min: 0, max: 30 };
const derived = { ...score, key: 'derived', label: 'Resultado', max: 100, formula: 'score * 2' };
const threat = {
  defense: 12, effort: 4, maxEffort: 4,
  attacks: [{ id: 'golpe', name: 'Golpe', ammunition: 10 }],
  abilities: [{ id: 'eco', name: 'Eco', maximumUses: 3, remainingUses: 3 }]
};
const template = { id: 'guardiao', name: 'Guardião', appearance: 'Máscara', motivation: 'Vigia', health: 20, maxHealth: 20, sheet: threat };
let system = (await call('/api/systems', owner, 'POST', {
  name: 'Sistema para sincronização', description: '', templateId: 'ordem_paranormal', templateVersion: 7, rulesetVersion: '1.3',
  fields: [score, derived], npcTemplates: [template]
}, 201)).value;
const systemPath = `/api/systems/${system.id}`;
await call(`${campaignPath}/system`, owner, 'PATCH', { systemId: system.id }, 204);

const characterData = { name: 'Agente', health: 7, maxHealth: 10, sanity: 5, maxSanity: 10, mana: 4, maxMana: 10, fields: { score: 4 }, version: 1 };
const personal = (await call('/api/characters', owner, 'POST', { character: characterData, systemId: system.id }, 201)).value;
const agent = (await call(`${campaignPath}/characters`, player, 'POST', characterData, 201)).value;
const independent = (await call('/api/characters', owner, 'POST', { character: characterData }, 201)).value;

const npcData = {
  name: 'Guardião da estação', appearance: template.appearance, personality: '', relationships: '', location: '',
  motivation: 'Investiga por conta própria', secrets: 'Anotação privada', health: 8, maxHealth: 20, status: 'active', visibility: 'gm',
  sheet: { ...threat, effort: 2, state: { cura_impedida: 1 }, attacks: [{ ...threat.attacks[0], ammunition: 5 }],
    abilities: [{ ...threat.abilities[0], remainingUses: 1 }] }
};
const link = { templateId: template.id, templateSystemId: system.id, templateRevision: system.revision };
const npcPath = `${campaignPath}/npcs`;
await call(npcPath, owner, 'POST', { ...npcData, ...link, templateRevision: 0 }, 409);
const npc = (await call(npcPath, owner, 'POST', { ...npcData, ...link }, 201)).value;
const unlinked = (await call(npcPath, owner, 'POST', { ...npcData, name: 'NPC avulso' }, 201)).value;
const encounter = (await call(`${campaignPath}/encounters`, owner, 'POST', { title: 'Cena de teste' }, 201)).value;
const encounterPath = `/api/encounters/${encounter.id}`;
const instance = (await call(`${encounterPath}/participants`, owner, 'POST', { npcId: npc.id, initiative: 10 }, 201)).value;
const instancePath = `/api/encounter-participants/${instance.id}/threat`;
async function instanceState() {
  const { sheet, version, health, maxHealth } = (await call(instancePath, owner)).value;
  return { sheet, version, health, maxHealth };
}
const beforeInstance = await instanceState();

const updatedThreat = {
  ...threat, defense: 19, effort: 6, maxEffort: 6,
  attacks: [{ ...threat.attacks[0], bonus: 7 }],
  abilities: [{ ...threat.abilities[0], maximumUses: 4, remainingUses: 4 }]
};
const revision = { ...system,
  fields: [{ ...score, key: 'atributo' }, { ...derived, formula: 'atributo * 3' }],
  fieldRenames: { score: 'atributo' },
  npcTemplates: [{ ...template, appearance: 'Máscara e capa', motivation: 'Novo padrão', health: 30, maxHealth: 30, visibility: 'campaign', sheet: updatedThreat }]
};
await call(systemPath, player, 'PUT', revision, 404);
await call(systemPath, owner, 'PUT', { ...revision, fields: [{ ...revision.fields[0], max: 1 }, revision.fields[1]] }, 400);
assert.equal((await call(systemPath, owner)).value.revision, 1);
assert.equal((await call(`/api/npcs/${npc.id}`, owner)).value.version, npc.version);
system = (await call(systemPath, owner, 'PUT', revision)).value;

for (const [before, actor] of [[personal, owner], [agent, player]]) {
  const path = `/api/characters/${before.id}`;
  const sheet = (await call(path, actor)).value;
  assert.equal(sheet.version, before.version + 1);
  assert.equal(sheet.systemRevision, system.revision);
  assert.equal(sheet.fields.atributo, 4);
  assert.equal(sheet.fields.derived, 12);
  assert.equal(sheet.fields.score, undefined);
  assert.equal(sheet.health, characterData.health);
  await call(path, actor, 'PUT', before, 409);
  assert.ok((await call(`${path}/revisions`, actor)).value.length);
}
assert.equal((await call(`/api/characters/${independent.id}`, owner)).value.version, independent.version);
const npcDetail = `/api/npcs/${npc.id}`;
const updated = (await call(npcDetail, owner)).value;
assert.equal(updated.templateId, template.id);
assert.equal(updated.appearance, 'Máscara e capa');
assert.equal(updated.motivation, npcData.motivation);
assert.equal(updated.visibility, 'gm');
assert.equal(updated.secrets, npcData.secrets);
assert.deepEqual([updated.health, updated.maxHealth, updated.sheet.effort, updated.sheet.maxEffort], [8, 30, 2, 6]);
assert.equal(updated.sheet.defense, 19);
assert.deepEqual([updated.sheet.attacks[0].bonus, updated.sheet.attacks[0].ammunition], [7, 5]);
assert.deepEqual([updated.sheet.abilities[0].maximumUses, updated.sheet.abilities[0].remainingUses], [4, 1]);
assert.equal(updated.sheet.state.cura_impedida, 1);
assert.equal((await call(`${npcDetail}/revisions`, owner)).value[0].version, npc.version);
assert.equal((await call(`/api/npcs/${unlinked.id}`, owner)).value.version, unlinked.version);
assert.deepEqual(await instanceState(), beforeInstance);

system = (await call(`${systemPath}/revisions/1/restore`, owner, 'POST', { expectedRevision: system.revision })).value;
const restored = (await call(`/api/characters/${personal.id}`, owner)).value;
assert.equal(restored.systemRevision, system.revision);
assert.equal(restored.fields.score, 4);
assert.equal(restored.fields.derived, 8);
assert.equal(restored.fields.atributo, undefined);
const restoredNpc = (await call(npcDetail, owner)).value;
assert.equal(restoredNpc.appearance, npcData.appearance);
assert.equal(restoredNpc.sheet.defense, threat.defense);
assert.equal(restoredNpc.sheet.attacks[0].ammunition, 5);
assert.equal(restoredNpc.health, 8);
assert.deepEqual(await instanceState(), beforeInstance);

const linkedLater = await call(`/api/npcs/${unlinked.id}`, owner, 'PUT', { ...unlinked, ...link, templateRevision: system.revision });
assert.equal(linkedLater.value.templateId, template.id);
assert.equal(linkedLater.value.appearance, npcData.appearance);
system = (await call(systemPath, owner, 'PUT', { ...system, npcTemplates: [{ ...template, appearance: 'Máscara final' }] })).value;
assert.equal((await call(`/api/npcs/${unlinked.id}`, owner)).value.appearance, 'Máscara final');

await call(systemPath, owner, 'PUT', { ...system, npcTemplates: [] });
const detached = (await call(npcDetail, owner)).value;
assert.equal(detached.templateId, null);
assert.deepEqual(detached.sheet, restoredNpc.sheet);
console.log('Propagação validada em fichas pessoais, personagens da campanha e NPCs vinculados, com restauração, revisão concorrente e instâncias independentes.');

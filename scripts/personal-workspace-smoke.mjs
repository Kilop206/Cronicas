import assert from 'node:assert/strict';

const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5099');
assert.ok(['localhost', '127.0.0.1'].includes(base.hostname), 'Use a disposable local database.');

async function request(path, cookie, method = 'GET', body) {
  const response = await fetch(new URL(path, base), { method, headers: {
    ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
  }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null,
    cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

function expect(result, status) {
  assert.equal(result.status, status, JSON.stringify(result.body));
  return result.body;
}

async function account(displayName) {
  const result = await request('/api/auth/register', null, 'POST', {
    email: `workspace-${crypto.randomUUID()}@example.test`, password: 'workspace-local-only-123', displayName
  });
  expect(result, 201);
  assert.ok(result.cookie);
  return result.cookie;
}

const owner = await account('Mestre de teste');
const player = await account('Jogadora de teste');
const definition = { name: 'Modelo pessoal', description: '', fields: [
  { key: 'score', label: 'Nível', type: 'number', section: 'Recursos', min: 0, max: 20 },
  { key: 'derived', label: 'Capacidade', type: 'number', section: 'Recursos', formula: 'score * 2' }
] };
const system = expect(await request('/api/systems', owner, 'POST', definition), 201);
const input = { name: 'Rascunho independente', health: 8, maxHealth: 10, sanity: 10, maxSanity: 10,
  mana: 10, maxMana: 10, fields: { score: 3 }, version: 1 };
expect(await request('/api/characters', player, 'POST', { character: input, systemId: system.id }), 404);
const sheet = expect(await request('/api/characters', owner, 'POST', { character: input, systemId: system.id }), 201);
assert.equal(sheet.campaignId, null);
assert.ok(sheet.systemVersionId);
assert.equal(sheet.fields.derived, 6);
const sheetPath = `/api/characters/${sheet.id}`;
expect(await request(sheetPath, player), 404);
assert.deepEqual(expect(await request('/api/characters', player), 200), []);
assert.equal(expect(await request('/api/characters', owner), 200)[0].id, sheet.id);
expect(await request(`${sheetPath}/secret`, owner, 'PUT', { notes: 'Somente minha ficha', revision: 1 }), 200);
expect(await request(`${sheetPath}/secret`, player), 404);
assert.equal(expect(await request('/api/profile/export', owner), 200).privateNotes.find(note => note.characterId === sheet.id).notes, 'Somente minha ficha');
assert.deepEqual(expect(await request('/api/profile/export', player), 200).privateNotes, []);
const saves = await Promise.all([7, 6].map(health => request(sheetPath, owner, 'PUT', { ...sheet, health })));
assert.deepEqual(saves.map(result => result.status).sort(), [200, 409]);
assert.equal(expect(await request(`${sheetPath}/revisions`, owner), 200).length, 1);
const copy = expect(await request(`${sheetPath}/duplicate`, owner, 'POST', {}), 201);
assert.equal(copy.systemVersionId, sheet.systemVersionId);
assert.equal(expect(await request(`/api/characters/${copy.id}/secret`, owner), 200).notes, '');
expect(await request(`${sheetPath}/inventory`, owner, 'POST', { name: 'Caderno particular', category: 'item', quantity: 1, weight: 0, notes: '', version: 1 }), 201);
assert.equal(expect(await request('/api/search?q=Caderno', owner), 200).items[0].characterId, sheet.id);
assert.deepEqual(expect(await request('/api/search?q=Caderno', player), 200).items, []);
assert.equal(expect(await request('/api/search?q=Modelo', owner), 200).systems[0].id, system.id);

const requestId = crypto.randomUUID();
const rolls = await Promise.all([1, 2].map(() => request('/api/rolls', owner, 'POST', {
  requestId, expression: '4d6kh3+d4-1', visibility: 'campaign'
})));
assert.deepEqual(rolls.map(result => result.status).sort(), [200, 201]);
assert.equal(rolls[0].body.id, rolls[1].body.id);
assert.equal(rolls[0].body.visibility, 'private');
assert.equal(rolls[0].body.keptIndexes.length, 4);
assert.deepEqual(expect(await request('/api/rolls', player), 200), []);

const campaignInput = { name: 'Campanha de teste', description: '', accentColor: '#b39a69' };
const campaign = expect(await request('/api/campaigns', owner, 'POST', campaignInput), 201);
const otherCampaign = expect(await request('/api/campaigns', owner, 'POST', campaignInput), 201);
const path = `/api/campaigns/${campaign.id}`;
const invite = expect(await request(`${path}/invites`, owner, 'POST', { role: 'player' }), 201);
expect(await request(`/api/invites/${invite.token}/accept`, player, 'POST', {}), 200);
const world = expect(await request('/api/worlds', owner, 'POST', { name: 'Universo do teste', description: '' }), 201);
expect(await request(`${path}/world`, owner, 'PATCH', { worldId: world.id }), 204);
const article = expect(await request(`/api/worlds/${world.id}/articles`, player, 'POST', {
  title: 'Registro pessoal do universo', body: 'Notas da autora', category: 'notes', visibility: 'private', revision: 1
}), 201);
expect(await request(`/api/world-articles/${article.id}`, owner), 404);
assert.deepEqual(expect(await request('/api/search?q=Registro%20pessoal', owner), 200).articles, []);
const entry = (title, visibility, category = 'pista') => ({ title, visibility, category, body: 'Apontamentos de sessão', revision: 1 });
const clue = expect(await request(`${path}/entries/documents`, owner, 'POST', entry('Pista reservada', 'gm')), 201);
const quest = expect(await request(`${path}/entries/quests`, owner, 'POST', entry('Missão no porto', 'campaign', 'main')), 201);
const diary = expect(await request(`${path}/entries/journal`, player, 'POST', entry('Caderno secreto', 'private', 'diario')), 201);
const outside = expect(await request(`/api/campaigns/${otherCampaign.id}/entries/documents`, owner, 'POST', entry('Outro arquivo', 'campaign')), 201);
const questPath = `/api/entries/${quest.id}`;
const cluePath = `/api/entries/${clue.id}`;
expect(await request(`/api/entries/${diary.id}`, owner), 404);
assert.deepEqual(expect(await request(`${path}/entries/journal`, owner), 200).items, []);
assert.deepEqual(expect(await request('/api/search?q=Caderno%20secreto', owner), 200).entries, []);
expect(await request(`${questPath}/links/${outside.id}`, owner, 'PUT', {}), 404);
expect(await request(`${questPath}/links/${clue.id}`, owner, 'PUT', {}), 204);
assert.deepEqual(expect(await request(`${questPath}/links`, player), 200), []);
assert.equal(expect(await request(`${cluePath}/links`, owner), 200)[0].id, quest.id);
expect(await request(`${cluePath}/reveal?revision=99`, owner, 'POST', {}), 409);
expect(await request(`${cluePath}/reveal?revision=1`, owner, 'POST', {}), 200);
assert.equal(expect(await request(`${questPath}/links`, player), 200)[0].id, clue.id);
const updates = await Promise.all(['A', 'B'].map(body => request(cluePath, owner, 'PUT', { ...clue, revision: 2, visibility: 'campaign', body })));
assert.deepEqual(updates.map(result => result.status).sort(), [200, 409]);
const versions = expect(await request(cluePath+'/versions', owner), 200);
assert.deepEqual(versions.map(item => item.value.revision), [2,1], 'one history entry for each successful write');
assert.equal(expect(await request(cluePath, owner), 200).body, updates.find(x => x.status === 200).body.body);
expect(await request(`${cluePath}?revision=2`, owner, 'DELETE'), 409);
expect(await request(`${questPath}/links/${clue.id}`, owner, 'DELETE'), 204);
assert.deepEqual(expect(await request(`${cluePath}/links`, owner), 200), []);
const battleA = expect(await request(`${path}/encounters`, owner, 'POST', { title: 'Encontro A' }), 201);
const battleB = expect(await request(`${path}/encounters`, owner, 'POST', { title: 'Encontro B' }), 201);
const starts = await Promise.all([battleA, battleB].map(battle =>
  request(`/api/encounters/${battle.id}/status`, owner, 'PATCH', { status: 'active' })));
assert.deepEqual(starts.map(result => result.status).sort(), [204, 409]);
const active = [battleA, battleB][starts.findIndex(result => result.status === 204)];
const battlePath = `/api/encounters/${active.id}`;
expect(await request(`${battlePath}/participants`, owner, 'POST', { characterId: sheet.id, initiative: 5 }), 400);
const actor = expect(await request(`${path}/characters`, player, 'POST', { ...input, fields: {} }), 201);
expect(await request(`${battlePath}/participants`, owner, 'POST', { characterId: actor.id, initiative: 5 }), 201);
expect(await request(`${battlePath}/advance?round=1&turn=0`, owner, 'POST', {}), 200);
expect(await request(`${battlePath}/advance?round=1&turn=0`, owner, 'POST', {}), 409);
console.log('Fichas pessoais, isolamento, histórico, biblioteca, dados, missões, referências e concorrência verificados.');

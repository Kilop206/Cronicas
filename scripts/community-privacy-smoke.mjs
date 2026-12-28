import assert from 'node:assert/strict';
import { crc32, deflateSync } from 'node:zlib';
import signalR from '../web/node_modules/@microsoft/signalr/dist/cjs/index.js';

const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5099');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use a disposable local database.');
const password = 'only-a-local-smoke-password-2026';

async function call(path, cookie, method = 'GET', body, type = 'application/json') {
  const result = await fetch(new URL(path, base), { method, headers: {
    ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined ? {} : { 'content-type': type })
  }, body: body === undefined ? undefined : type === 'application/json' ? JSON.stringify(body) : body });
  const content = result.headers.get('content-type') ?? '';
  const data = content.includes('json') ? await result.json() : content.startsWith('image/') ? Buffer.from(await result.arrayBuffer()) : await result.text();
  return { status: result.status, data, headers: result.headers, cookie: result.headers.get('set-cookie')?.split(';')[0] };
}
function expect(result, status) { assert.equal(result.status, status, JSON.stringify(result.data)); return result.data; }
async function account(displayName) {
  const email = `continuity-${crypto.randomUUID()}@example.test`;
  const result = await call('/api/auth/register', null, 'POST', { email, password, displayName });
  return { ...expect(result, 201), cookie: result.cookie };
}

function pngChunk(type, data) {
  const name = Buffer.from(type), size = Buffer.alloc(4), footer = Buffer.alloc(4);
  size.writeUInt32BE(data.length); footer.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([size, name, data, footer]);
}
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const ihdr = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
const png = Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('tEXt', Buffer.from('example\0private image metadata')),
  pngChunk('IDAT', deflateSync(Buffer.from([0, 200, 120, 60, 255]))), pngChunk('IEND', Buffer.alloc(0))]);

const owner = await account('Bibliotecária');
const player = await account('Jogador');
const editor = await account('Editor de teste');
const names = { portraitUrl: null, backgroundUrl: null, health: 8, maxHealth: 10, sanity: 10, maxSanity: 10, mana: 6, maxMana: 10, fields: {}, version: 1 };
const effect = { id: 'foguelho', label: 'Usar energia', resource: 'mana', delta: -2, when: { field: 'mana', comparison: 'atLeast', value: 2 } };
const model = name => ({ name, description: 'Projeto de teste', fields: [{ key: 'secret_info', label: 'Dado do mestre', section: 'Pessoal', type: 'text', editRole: 'gm' }], customEffects: [effect] });
const first = expect(await call('/api/systems', owner.cookie, 'POST', model('Projeto A')), 201);
const second = expect(await call('/api/systems', owner.cookie, 'POST', model('Projeto B')), 201);
expect(await call('/api/systems', owner.cookie, 'POST', { ...model('Projeto inválido'), customEffects: [{ ...effect, when: { field: 'secret_info', comparison: 'equal', value: 1 } }] }), 400);
const shared = expect(await call('/api/characters', owner.cookie, 'POST', { character: { ...names, name: 'Ficha reservada', fields: { secret_info: 'Segredo sem acesso' } }, systemId: first.id }), 201);
const sheet = `/api/characters/${shared.id}`;
const manage = `${sheet}/management`;
async function change(actor, action, data = {}, status = 204) {
  const row = expect(await call(sheet, actor.cookie), 200);
  return expect(await call(manage, actor.cookie, 'PATCH', { action, version: row.version, ...data }), status);
}
assert.equal(expect(await call(manage, owner.cookie), 200).visibility, 'private');
await change(owner, 'visibility', { mode: 'campaign' }, 400);
expect(await call(sheet, player.cookie), 404);
expect(await call(`${sheet}/secret`, owner.cookie, 'PUT', { notes: 'Anotação do dono', revision: 1 }), 200);
await change(owner, 'grant', { email: player.email, mode: 'reader' });
assert.equal(expect(await call(sheet, player.cookie), 200).fields.secret_info, undefined);
expect(await call(sheet, player.cookie, 'PUT', { ...shared, health: 2 }), 403);
await change(owner, 'grant', { email: editor.email, mode: 'editor' });
const draft = expect(await call(sheet, editor.cookie), 200);
assert.equal(draft.canManage, false);
expect(await call(sheet, editor.cookie, 'PUT', { ...draft, health: 7, fields: {} }), 200);
assert.equal(expect(await call(sheet, owner.cookie), 200).fields.secret_info, 'Segredo sem acesso');
expect(await call(`${sheet}?version=${draft.version}`, editor.cookie, 'DELETE'), 403);
expect(await call(`${sheet}/secret`, editor.cookie), 404);
expect(await call(`${sheet}/revisions`, editor.cookie), 404);
expect(await call(`${sheet}/images/portrait`, owner.cookie, 'PUT', Buffer.from('not png'), 'image/png'), 400);
expect(await call(`${sheet}/images/portrait`, owner.cookie, 'PUT', Buffer.from('<svg/>'), 'image/svg+xml'), 415);
expect(await call(`${sheet}/images/portrait`, owner.cookie, 'PUT', png, 'image/png'), 204);
expect(await call(`${sheet}/images/token`, owner.cookie, 'PUT', png, 'image/png'), 204);
const uploaded = expect(await call(`${sheet}/images/portrait`, player.cookie), 200);
assert.ok(uploaded.subarray(0, 8).equals(signature));
assert.equal(uploaded.includes(Buffer.from('private image metadata')), false);
const open = `/api/public/sheets/${shared.id}`;
expect(await call(open), 404);
await change(owner, 'visibility', { mode: 'public', biography: 'Descrição autorizada' });
const publication = expect(await call(open), 200);
assert.equal(publication.biography, 'Descrição autorizada');
assert.equal(publication.hasPortrait, true);
assert.ok(!JSON.stringify(publication).includes('Segredo sem acesso'));
assert.ok(!('ownerId' in publication) && !('fields' in publication));
expect(await call(`${open}/images/token`), 200);
await change(owner, 'archive');
expect(await call(open), 404);
expect(await call(`${open}/images/token`), 404);
await change(owner, 'unarchive');
await change(owner, 'revoke', { target: player.id });
expect(await call(sheet, player.cookie), 404);
expect(await call(`${sheet}/images/token`, player.cookie), 404);

const current = expect(await call(sheet, owner.cookie), 200);
const applied = expect(await call(`${sheet}/rules`, owner.cookie, 'POST', { expectedVersion: current.version,
  command: { action: 'declarative-effect', option: 'foguelho', visibility: 'private' } }), 200);
assert.equal(applied.character.mana, 4);
const slices = await Promise.all([6, 4].map(health => call(sheet, owner.cookie, 'PUT', { ...applied.character, health })));
assert.deepEqual(slices.map(x => x.status).sort(), [200, 409]);

const releaseInput = { version: '1.0.0', notes: 'Versão inicial', visibility: 'public', declaredRights: true, allowCopy: true, compatibility: 'ficcao@1', dependencies: [] };
const relA = expect(await call(`/api/systems/${first.id}/releases`, owner.cookie, 'POST', releaseInput), 201);
expect(await call(`/api/systems/${second.id}/releases`, owner.cookie, 'POST', { ...releaseInput, dependencies: [crypto.randomUUID()] }), 400);
expect(await call(`/api/systems/${second.id}/releases`, owner.cookie, 'POST', { ...releaseInput, compatibility: 'outro@1', dependencies: [relA.id] }), 400);
const relB = expect(await call(`/api/systems/${second.id}/releases`, owner.cookie, 'POST', { ...releaseInput, dependencies: [relA.id] }), 201);
expect(await call(`/api/systems/${first.id}/releases`, owner.cookie, 'POST', { ...releaseInput, version: '2.0.0', dependencies: [relB.id] }), 400);
const exported = expect(await call(`/api/homebrews/${relB.id}/export`, player.cookie), 200);
assert.equal(exported.format, 'cronicas.sheet-template');
assert.deepEqual(exported.homebrew.dependencies, [relA.id]);
const clone = expect(await call(`/api/homebrews/${relB.id}/copy`, player.cookie, 'POST', {}), 201);
assert.equal(expect(await call(`/api/systems/${clone.id}`, player.cookie), 200).customEffects[0].id, 'foguelho');
expect(await call(`/api/homebrews/${relB.id}/reports`, player.cookie, 'POST', { reason: 'Denúncia local de teste' }), 204);
expect(await call('/api/homebrews/moderation', player.cookie), 404);
expect(await call(`/api/homebrews/${relA.id}/visibility`, owner.cookie, 'PATCH', { visibility: 'withdrawn' }), 204);
expect(await call(`/api/homebrews/${relB.id}/copy`, player.cookie, 'POST', {}), 400);
expect(await call(`/api/systems/${clone.id}`, player.cookie), 200);

await change(owner, 'offer-transfer', { email: player.email });
const offer = expect(await call('/api/characters/transfers', player.cookie), 200)[0];
assert.equal(offer.id, shared.id);
expect(await call(manage, player.cookie, 'PATCH', { action: 'accept-transfer', version: offer.version, confirmation: 'Nome incorreto' }), 400);
expect(await call(manage, player.cookie, 'PATCH', { action: 'accept-transfer', version: offer.version, confirmation: offer.name }), 204);
expect(await call(sheet, owner.cookie), 404);
expect(await call(sheet, editor.cookie), 404);
assert.equal(expect(await call(`${sheet}/secret`, player.cookie), 200).notes, '');
assert.ok(expect(await call('/api/profile/export', owner.cookie), 200).detachedNotes.some(note => note.notes === 'Anotação do dono'));

const world = expect(await call('/api/worlds', owner.cookie, 'POST', { name: 'Arquipélago', description: '' }), 201);
const campaign = expect(await call('/api/campaigns', owner.cookie, 'POST', { name: 'A campanha', description: '', accentColor: '#876655' }), 201);
const campaignPath = `/api/campaigns/${campaign.id}`;
expect(await call(`${campaignPath}/world`, owner.cookie, 'PATCH', { worldId: world.id }), 204);
expect(await call(`/api/worlds/${world.id}/campaign-eras/${campaign.id}`, owner.cookie, 'PATCH', { era: 'Inverno de 1924' }), 204);
assert.equal(expect(await call(`/api/worlds/${world.id}`, owner.cookie), 200).campaigns[0].era, 'Inverno de 1924');
const article = title => ({ title, body: 'Corpo do artigo', category: 'location', visibility: 'campaign' });
const left = expect(await call(`/api/worlds/${world.id}/articles`, owner.cookie, 'POST', article('Costa')), 201);
const right = expect(await call(`/api/worlds/${world.id}/articles`, owner.cookie, 'POST', article('Porto')), 201);
expect(await call(`/api/world-articles/${left.id}/links`, owner.cookie, 'POST', { targetId: right.id, label: 'Na costa', kind: 'located' }), 201);
assert.equal(expect(await call(`/api/world-articles/${right.id}/links`, owner.cookie), 200)[0].kind, 'located');
assert.equal(expect(await call(`/api/worlds/${world.id}/articles?category=location`, owner.cookie), 200).total, 2);

const free = expect(await call('/api/characters', owner.cookie, 'POST', { character: { ...names, name: 'Vinculada' } }), 201);
expect(await call(`/api/characters/${free.id}/management`, owner.cookie, 'PATCH', { action: 'link', version: free.version, target: campaign.id, confirmation: free.name }), 204);
assert.equal(expect(await call(`/api/characters/${free.id}`, owner.cookie), 200).campaignId, campaign.id);
assert.equal(expect(await call(`/api/characters/${free.id}/management`, owner.cookie), 200).visibility, 'campaign');
const ice = await call(`${campaignPath}/ice`, owner.cookie);
const iceConfiguration = expect(ice, 200);
assert.ok(Array.isArray(iceConfiguration.iceServers));
if (process.env.SMOKE_EXPECT_TURN === '1') {
  const relay = iceConfiguration.iceServers.find(server => server.urls.some(url => url.startsWith('turn:')));
  assert.ok(relay);
  assert.ok(relay.username.endsWith(owner.id.replaceAll('-', '')));
  assert.equal(Buffer.from(relay.credential, 'base64').length, 20);
  assert.ok(Date.parse(iceConfiguration.expiresAt) > Date.now());
}
assert.ok(ice.headers.get('cache-control').includes('no-store'));
expect(await call(`${campaignPath}/ice`, player.cookie), 404);

const hub = new signalR.HubConnectionBuilder().withUrl(new URL('/api/hubs/sheets', base).href, { headers: { Cookie: owner.cookie }, withCredentials: true }).build();
async function screenChange(type, action) {
  let timer;
  let observed;
  const invalidated = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`ScreenInvalidated timeout: ${type}`)), 12000);
    observed = event => { if (event.type === type) resolve(event); };
    hub.on('ScreenInvalidated', observed);
  });
  try {
    const [event, result] = await Promise.all([invalidated, action()]);
    expect(result, 201);
    assert.deepEqual(Object.keys(event).sort(), ['eventId', 'type']);
  } finally { clearTimeout(timer); hub.off('ScreenInvalidated', observed); }
}
try {
  await hub.start(); await hub.invoke('SubscribeScreen', campaign.id);
  await screenChange('EncounterChanged', () => call(`${campaignPath}/encounters`, owner.cookie, 'POST', { title: 'Cena de teste' }));
  await screenChange('NarrativeChanged', () => call(`${campaignPath}/entries/documents`, owner.cookie, 'POST',
    { title: 'Documento da sessão', body: 'Segredo do mestre', category: 'general', visibility: 'gm' }));
} finally { await hub.stop(); }

const invite = expect(await call(`${campaignPath}/invites`, owner.cookie, 'POST', { role: 'player' }), 201);
expect(await call(`/api/invites/${invite.token}/accept`, player.cookie, 'POST', {}), 200);
const roster = `${campaignPath}/characters`;
const linked = expect(await call(roster, player.cookie, 'POST', { ...names, name: `SessaoPrivada${crypto.randomUUID()}` }), 201);
const linkedPath = `/api/characters/${linked.id}`;
const linkedManagement = `${linkedPath}/management`;
const linkedPublic = `/api/public/sheets/${linked.id}`;
const encounter = expect(await call(`${campaignPath}/encounters`, owner.cookie, 'POST', { title: 'Teste de elenco' }), 201);
const encounterPath = `/api/encounters/${encounter.id}`;
const addParticipant = characterId => call(`${encounterPath}/participants`, owner.cookie, 'POST', { characterId, initiative: 12 });
const participant = expect(await addParticipant(linked.id), 201);
const visibleParticipant = expect(await addParticipant(free.id), 201);
expect(await call(`${encounterPath}/status`, owner.cookie, 'PATCH', { status: 'active' }), 204);
expect(await call(`${linkedPath}/images/portrait`, player.cookie, 'PUT', png, 'image/png'), 204);
assert.equal(expect(await call(linkedManagement, owner.cookie), 200).canChangeVisibility, false);
expect(await call(linkedPublic), 404);
expect(await call(linkedPath, editor.cookie), 404);

const setVisibility = async (mode, actor = player, status = 204) => {
  const { version } = expect(await call(linkedPath, actor.cookie), 200);
  expect(await call(linkedManagement, actor.cookie, 'PATCH', { action: 'visibility', mode, version }), status);
  return version;
};
await setVisibility('public', owner, 403);
const previousVersion = await setVisibility('public');
assert.equal(expect(await call(linkedPublic), 200).name, linked.name);
const publicPortrait = await call(`${linkedPublic}/images/portrait`);
expect(publicPortrait, 200);
assert.equal(publicPortrait.headers.get('cache-control'), 'no-store');
expect(await call(linkedManagement, player.cookie, 'PATCH', { action: 'visibility', mode: 'private', version: previousVersion }), 409);

const viewer = new signalR.HubConnectionBuilder().withUrl(new URL('/api/hubs/sheets', base).href, { headers: { Cookie: owner.cookie }, withCredentials: true }).build();
let revocationTimeout;
try {
  await viewer.start();
  await viewer.invoke('Subscribe', linked.id);
  const revoked = new Promise((resolve, reject) => {
    viewer.on('SheetAccessRevoked', resolve);
    revocationTimeout = setTimeout(() => reject(new Error('SheetAccessRevoked timeout')), 12000);
  });
  await Promise.all([revoked, setVisibility('private')]);
  await assert.rejects(viewer.invoke('Subscribe', linked.id));
} finally {
  clearTimeout(revocationTimeout);
  await viewer.stop();
}
assert.equal(expect(await call(linkedPath, player.cookie), 200).visibility, 'private');
expect(await call(linkedPath, owner.cookie), 404);
expect(await call(`${linkedPath}/images/portrait`, owner.cookie), 404);
expect(await call(linkedPublic), 404);
expect(await call(`${linkedPublic}/images/portrait`), 404);
assert.ok(expect(await call(roster, owner.cookie), 200).every(item => item.id !== linked.id));
assert.ok(expect(await call(roster, player.cookie), 200).some(item => item.id === linked.id));
const search = `/api/search?q=${encodeURIComponent(linked.name)}`;
assert.ok(expect(await call(search, owner.cookie), 200).characters.every(item => item.id !== linked.id));
assert.ok(expect(await call(search, player.cookie), 200).characters.some(item => item.id === linked.id));
assert.deepEqual(expect(await call(encounterPath, owner.cookie), 200).participants.map(item => item.id), [visibleParticipant.id]);
assert.deepEqual(expect(await call(encounterPath, player.cookie), 200).participants.map(item => item.id), [visibleParticipant.id]);
expect(await addParticipant(linked.id), 400);
expect(await call(`/api/encounter-participants/${participant.id}`, owner.cookie, 'PATCH', { initiative: 10, health: 5, maxHealth: 10, conditions: '' }), 404);
expect(await call(`/api/encounter-participants/${participant.id}`, owner.cookie, 'DELETE'), 404);
assert.equal(expect(await call(`${encounterPath}/advance?round=1&turn=0`, owner.cookie, 'POST', {}), 200).round, 2);
await setVisibility('campaign');
expect(await call(linkedPath, owner.cookie), 200);
expect(await call(linkedPublic), 404);
assert.ok(expect(await call(encounterPath, owner.cookie), 200).participants.some(item => item.id === participant.id));

const policy = expect(await call('/api/profile/closure', editor.cookie), 200);
if (process.env.SMOKE_EXPECT_CLOSURE !== undefined) assert.equal(policy.available, process.env.SMOKE_EXPECT_CLOSURE === '1');
if (policy.available) {
  const pending = expect(await call('/api/profile/closure', editor.cookie, 'POST', {}), 200);
  const path = `/api/profile/closure/${pending.id}/confirm`;
  expect(await call(path, player.cookie, 'POST', { password, confirmation: 'EXCLUIR' }), 404);
  expect(await call(path, editor.cookie, 'POST', { password: 'invalid', confirmation: 'EXCLUIR' }), 403);
  expect(await call(path, editor.cookie, 'POST', { password, confirmation: 'EXCLUIR' }), 204);
  expect(await call('/api/auth/me', editor.cookie), 401);
  expect(await call('/api/auth/login', null, 'POST', { email: editor.email, password }), 401);
} else expect(await call('/api/profile/closure', editor.cookie, 'POST', {}), 503);

console.log(`ACL, PNG, publicação, transferência, regras, catálogo, referências, ICE, SignalR e privacidade (política ${policy.available ? 'habilitada' : 'bloqueada'}) verificados.`);

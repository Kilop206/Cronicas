import assert from 'node:assert/strict';

const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5690');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use um banco descartável.');
async function request(path, method = 'GET', cookie, data, status = 200) {
  const response = await fetch(new URL(path, base), { method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined });
  const body = await response.text();
  assert.equal(response.status, status, `${method} ${path} ${body}`);
  return { body: body ? JSON.parse(body) : null, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
async function account(name) {
  return (await request('/api/auth/register', 'POST', undefined, {
    displayName: name, email: `campaign-delete-${crypto.randomUUID()}@example.test`, password: 'delete-local-fixture-password-123'
  }, 201)).cookie;
}
const owner = await account('Dona da campanha'), player = await account('Jogador');
let campaign = (await request('/api/campaigns', 'POST', owner, { name:'Campanha descartável', description:'', accentColor:'#845057' }, 201)).body;
const path = `/api/campaigns/${campaign.id}`;
const system = (await request('/api/systems', 'POST', owner, { name:'Modelo preservado', description:'', fields: [] }, 201)).body;
await request(`${path}/system`, 'PATCH', owner, { systemId: system.id }, 204);
const invite = (await request(`${path}/invites`, 'POST', owner, { role:'player' }, 201)).body;
await request(`/api/invites/${invite.token}/accept`, 'POST', player, {});
const actor = (await request(`${path}/characters`, 'POST', player, {
  name:'Personagem preservado', health:7, maxHealth:10, sanity:6, maxSanity:10, mana:5, maxMana:10, fields:{}
}, 201)).body;
const sheet = `/api/characters/${actor.id}`;
await request(`${sheet}/secret`, 'PUT', owner, { notes:'Nota privada do mestre', revision:1 });
const npc = (await request(`${path}/npcs`, 'POST', owner, {
  name:'NPC descartável', appearance:'', personality:'', relationships:'', motivation:'', location:'', secrets:'',
  health:5, maxHealth:5, status:'active', visibility:'campaign'
}, 201)).body;
const encounter = (await request(`${path}/encounters`, 'POST', owner, { title:'Confronto descartável' }, 201)).body;
await request(`/api/encounters/${encounter.id}/participants`, 'POST', owner, { npcId:npc.id, initiative:3 }, 201);
await request(`/api/encounters/${encounter.id}/participants`, 'POST', owner, { characterId:actor.id, initiative:5 }, 201);
campaign = (await request(path, 'GET', owner)).body;
const confirm = { name:campaign.name, updatedAt:campaign.updatedAt };
await request(path, 'DELETE', player, confirm, 403);
await request(path, 'DELETE', owner, { ...confirm, name:'Nome errado' }, 400);
await request(path, 'DELETE', owner, { ...confirm, updatedAt:'2000-01-01T00:00:00Z' }, 409);

if (process.env.CAMPAIGN_DELETE_WEB_URL) {
  const site = new URL(process.env.CAMPAIGN_DELETE_WEB_URL);
  assert.ok(['127.0.0.1', 'localhost'].includes(site.hostname));
  const { chromium } = await import('../web/node_modules/playwright/index.mjs');
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    const equal = owner.indexOf('=');
    await context.addCookies([{ url:site.href, name:owner.slice(0,equal), value:owner.slice(equal + 1) }]);
    const page = await context.newPage();
    await page.goto(new URL(`/campaigns/${campaign.id}`, site).href);
    const trigger = page.getByRole('button', { name:'Excluir campanha', exact:true });
    await trigger.click();
    const input = page.getByLabel('Digite o nome exato da campanha');
    await input.press('Escape');
    await input.waitFor({ state:'detached' });
    await trigger.click();
    const remove = page.getByRole('button', { name:'Confirmar exclusão', exact:true });
    assert.equal(await remove.isDisabled(), true);
    await input.fill(campaign.name);
    const deleted = page.waitForResponse(response => response.url().endsWith(path) && response.request().method() === 'DELETE');
    await remove.click();
    assert.equal((await deleted).status(), 204);
    await page.waitForURL('**/campaigns');
  } finally { await browser.close(); }
} else await request(path, 'DELETE', owner, confirm, 204);

await request(path, 'GET', owner, undefined, 404);
await request(path, 'GET', player, undefined, 404);
await request(`/api/npcs/${npc.id}`, 'GET', owner, undefined, 404);
await request(`/api/encounters/${encounter.id}`, 'GET', owner, undefined, 404);
await request(`/api/invites/${invite.token}`, 'GET', player, undefined, 404);
await request(sheet, 'GET', owner, undefined, 404);
const personal = (await request(sheet, 'GET', player)).body;
assert.deepEqual([personal.campaignId, personal.visibility, personal.health, personal.systemRevision], [null, 'private', 7, 1]);
assert.equal((await request(`${sheet}/secret`, 'GET', player)).body.notes, '');
assert.equal((await request(`${sheet}/system`, 'GET', player)).body.name, system.name);
console.log('Exclusão validada com revisão e permissão, cascatas, notas do mestre e ficha pessoal preservada.');

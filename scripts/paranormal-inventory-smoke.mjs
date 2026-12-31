import assert from 'node:assert/strict';

const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5711');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use um banco de teste local.');
async function request(path, method, cookie, body, expected = 200) {
  const response = await fetch(new URL(path, base), {
    method, headers: { ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000)
  });
  const content = await response.text();
  assert.equal(response.status, expected, `${method} ${path} ${content}`);
  return { body: content ? JSON.parse(content) : null, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
async function account(displayName) {
  return (await request('/api/auth/register', 'POST', null, {
    displayName, email: `ordem-inventario-${crypto.randomUUID()}@example.test`, password: 'inventory-local-1234'
  }, 201)).cookie;
}

const gm = await account('Mestre de equipamento'), player = await account('Operador de equipamento');
const campaign = (await request('/api/campaigns', 'POST', gm, { name: 'Campanha de inventário', description: '', accentColor: '#a45460' }, 201)).body;
const path = `/api/campaigns/${campaign.id}`;
const invite = (await request(`${path}/invites`, 'POST', gm, { role: 'player' }, 201)).body;
await request(`/api/invites/${invite.token}/accept`, 'POST', player, {});
const field = (key, label, section, rollExpression) => ({ key, label, section, type: 'number', rollExpression });
const system = (await request('/api/systems', 'POST', gm, {
  name: 'Ordem com inventário', description: '', templateId: 'ordem_paranormal', templateVersion: 8, rulesetVersion: '1.3',
  fields: [
    field('nex', 'NEX', 'Progressão'), field('forca', 'Força', 'Atributos', '{forca}d20kh1'),
    field('agilidade', 'Agilidade', 'Atributos', '{agilidade}d20kh1'),
    field('intelecto', 'Intelecto', 'Atributos', '{intelecto}d20kh1'), field('presenca', 'Presença', 'Atributos', '{presenca}d20kh1'),
    field('vigor', 'Vigor', 'Atributos', '{vigor}d20kh1'),
    field('per_acrobacia', 'Acrobacia', 'Perícias', '{agilidade}d20kh1+{per_acrobacia}'),
    field('defesa', 'Defesa', 'Combate'), field('deslocamento', 'Deslocamento', 'Combate'),
    { key: 'classe_regra', label: 'Classe', section: 'Identidade', type: 'select', options: ['combatente', 'especialista', 'ocultista'] },
    { key: 'estado_regras', label: 'Estado', section: 'Progressão', type: 'table',
      columns: [{ key: 'chave', label: 'Chave', type: 'text' }, { key: 'valor', label: 'Valor', type: 'number' }] }
  ]
}, 201)).body;
await request(`${path}/system`, 'PATCH', gm, { systemId: system.id }, 204);
const rulesPath = `${path}/paranormal-rules`;
const { settings } = (await request(rulesPath, 'GET', gm)).body;
await request(rulesPath, 'PUT', gm, { expectedRevision: 0, settings: {
  ...settings, initialRank: 'operador', allowedMaterials: ['ordem-1.3', 'sobrevivendo-1.3']
} });
const character = (await request(`${path}/characters`, 'POST', player, {
  name: 'Operador de teste', health: 12, maxHealth: 12, mana: 4, maxMana: 4, sanity: 8, maxSanity: 8,
  fields: { nex: 5, forca: 1, agilidade: 2, per_acrobacia: 0, defesa: 12, deslocamento: 9 }
}, 201)).body;
const sheet = `/api/characters/${character.id}`;
const inventory = `${sheet}/inventory`;
const item = (name, paranormal, quantity = 1) => ({
  name, category: 'equipment', quantity, weight: 0, notes: '', version: 1, paranormal
});
const add = (data, status = 201) => request(inventory, 'POST', player, data, status);
const readRules = async () => (await request(`${sheet}/rules`, 'GET', player)).body.rules;

await add({ ...item('Item antigo'), weight: 1.25 });
await add(item('Mochila militar', { spaces: 0, tier: 1, carried: true, reference: 'mochila-militar' }));
await add(item('Medicamento', { spaces: 0.5, tier: 2, carried: true, requisitioned: true }, 3));
const equipment = (await add(item('Caixa de equipamento', { spaces: 6, tier: 0, carried: true }))).body;
const initial = await readRules();
assert.deepEqual([initial.progression.inventory.spaces, initial.progression.inventory.capacity, initial.progression.inventory.maximum,
  initial.progression.inventory.unclassified], [7.5, 7, 14, 1]);
assert.equal(initial.progression.inventory.rank.id, 'operador');
assert.deepEqual(initial.progression.inventory.requisitioned, [0, 3, 0, 0]);
assert.equal(initial.checks.per_acrobacia.expression, '2d20kh1-5');
assert.ok(initial.stats.some(stat => stat.label === 'Deslocamento após condições' && stat.value === '6'));
assert.ok(initial.stats.some(stat => stat.label === 'Defesa corpo a corpo / distância' && stat.value === '7 / 7'));
await add(item('Excesso', { spaces: 10, tier: 0, carried: true }), 400);
const rank = { expectedVersion: character.version, command: { action: 'inventory-rank', option: 'oficial-de-operacoes' } };
await request(`${sheet}/rules`, 'POST', player, rank, 403);
const changed = (await request(`${sheet}/rules`, 'POST', gm, rank)).body;
assert.equal((await readRules()).progression.inventory.rank.id, 'oficial-de-operacoes');
assert.equal(changed.character.health, 12);
const racing = await Promise.all(['A', 'B'].map(name => fetch(new URL(inventory, base), {
  method: 'POST', headers: { Cookie: player, 'Content-Type': 'application/json' },
  body: JSON.stringify(item('Lote ' + name, { spaces: 4, tier: 0, carried: true }))
})));
assert.deepEqual(racing.map(response => response.status).sort(), [201, 400]);
const contender = (await racing.find(response => response.status === 201).json());
await request(`${inventory}/${contender.id}?version=${contender.version}`, 'DELETE', player, null, 204);
const stored = (await request(`${inventory}/${equipment.id}`, 'PUT', player, {
  ...equipment, paranormal: { ...equipment.paranormal, carried: false }
})).body;
assert.equal((await readRules()).checks.per_acrobacia.expression, '2d20kh1+0');
await request(`${inventory}/${equipment.id}`, 'PUT', player, equipment, 409);
const compatible = (await request(`${inventory}/${equipment.id}`, 'PUT', player, {
  ...stored, notes: 'Inventário atualizado com um cliente anterior', paranormal: undefined
})).body;
assert.equal(compatible.paranormal.carried, false);
assert.equal(compatible.paranormal.spaces, 6);
const modified = (await add({ ...item('Katana com melhorias'), category: 'weapon',
  paranormal: { spaces: 1, tier: 3, carried: false, reference: 'katana', modifications: ['discreta', 'perigosa'] }
})).body;
await add({ ...modified, paranormal: { ...modified.paranormal, tier: 1 } }, 400);
const { modifications: _legacyMissing, ...legacyProfile } = modified.paranormal;
const legacyEdit = (await request(`${inventory}/${modified.id}`, 'PUT', player, {
  ...modified, notes: 'Perfil preservado', paranormal: legacyProfile
})).body;
assert.deepEqual(legacyEdit.paranormal.modifications, ['discreta', 'perigosa']);

// Condições de aprovação independem do peso e da posição no inventário.
const strict = { ...settings, initialRank:'operador', allowedMaterials:['ordem-1.3','sobrevivendo-1.3'],
  requireRequisitionApproval:true, allowMasterOverload:true };
await request(rulesPath,'PUT',gm,{expectedRevision:1,settings:strict});
const extra = item('Requisição excedente',{spaces:0,tier:2,carried:false,requisitioned:true});
await add(extra,400);
await request(inventory,'POST',gm,extra,201);
const supply = (await add(item('Estoque',{spaces:0,tier:1,carried:false}))).body;
await request(inventory+'/'+supply.id,'PUT',player,{...supply,paranormal:extra.paranormal},400);
const over = item('Carga autorizada',{spaces:14,tier:0,carried:true});
await add(over,400);
const authorized = (await request(inventory,'POST',gm,over,201)).body;
assert.equal((await readRules()).progression.inventory.overMaximum,true);
await request(inventory+'/'+authorized.id+'?version='+authorized.version,'DELETE',gm,null,204);
const concurrent = await Promise.all([1,2].map(n=> fetch(new URL(inventory,base),{method:'POST',
  headers:{Cookie:player,'Content-Type':'application/json'},body: JSON.stringify(item('Categoria IV '+n,{...extra.paranormal,tier:4}))})));
assert.deepEqual(concurrent.map(response=>response.status).sort(),[201,400]);
assert.deepEqual((await readRules()).progression.inventory.requisitioned,[0,4,0,1]);
if (process.env.ORDEM_SMOKE_WEB_URL) {
  const origin = new URL(process.env.ORDEM_SMOKE_WEB_URL);
  assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname));
  const { chromium } = await import('../web/node_modules/playwright/index.mjs');
  const browser = await chromium.launch({ headless: true, executablePath: process.env.ORDEM_CHROMIUM });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const equal = player.indexOf('=');
    await context.addCookies([{ url: origin.href, name: player.slice(0, equal), value: player.slice(equal + 1) }]);
    const page = await context.newPage();
    await page.goto(new URL(`/characters/${character.id}`, origin).href);
    const nativeSheet = page.locator('app-paranormal-sheet:visible');
    await nativeSheet.getByRole('tab', { name: 'Inventário', exact: true }).click();
    const panel = nativeSheet.locator('app-character-inventory');
    await panel.getByText(/espaços carregados/).waitFor();
    const moveResult = page.waitForResponse(response => response.request().method() === 'PUT' && response.url().endsWith(`${inventory}/${equipment.id}`));
    const freshRules = page.waitForResponse(response => response.request().method() === 'GET' && response.url().endsWith(`${sheet}/rules`) &&
      response.ok());
    await panel.getByRole('button', { name: 'Carregar Caixa de equipamento', exact: true }).click();
    const moved = await moveResult;
    assert.equal(moved.status(), 200, await moved.text());
    assert.equal((await moved.json()).paranormal.carried, true);
    assert.equal((await (await freshRules).json()).rules.progression.inventory.overloaded, true);
    await panel.getByText(/Sobrecarregado. −5/).waitFor();
    await panel.getByRole('button', { name: 'Armazenar Caixa de equipamento', exact: true }).click();
    await panel.getByText(/Sobrecarregado. −5/).waitFor({ state: 'hidden' });
    await panel.getByLabel('Referência de equipamento').selectOption('sh-isqueiro');
    assert.equal(await panel.getByLabel('Espaços por unidade').inputValue(), '0.5');
    await panel.getByRole('button', { name: 'Adicionar ao inventário', exact: true }).click();
    await panel.getByText('Isqueiro', { exact: true }).waitFor();
    await panel.getByLabel('Referência de equipamento').selectOption('balas-curtas');
    await panel.getByLabel('Explosiva', { exact: true }).check();
    const ammunition = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith(inventory));
    await panel.getByRole('button', { name: 'Adicionar ao inventário', exact: true }).click();
    const ammo = await ammunition;
    assert.equal(ammo.status(), 201, await ammo.text());
    const profile = (await ammo.json()).paranormal;
    assert.deepEqual([profile.tier, profile.spaces, profile.modifications], [1, 1, ['explosiva']]);
    await panel.getByLabel('Nome', { exact: true }).fill('Rascunho preservado');
    const book = nativeSheet.locator('app-paranormal-compendium');
    await book.getByText('Compêndio da ficha').click();
    await book.getByLabel('Fonte').selectOption('sobrevivendo-1.3');
    await book.getByLabel('Buscar no compêndio').fill('isqueiro');
    await book.locator('.results summary').filter({ hasText: 'Isqueiro' }).click();
    const addition = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith(inventory));
    await book.getByRole('button', { name: 'Adicionar ao inventário' }).click();
    const added = await addition;
    assert.equal(added.status(), 201, await added.text());
    assert.equal((await added.json()).paranormal.reference, 'sh-isqueiro');
    await book.getByText(/Isqueiro no inventário/).waitFor();
    assert.equal(await panel.getByLabel('Nome', { exact: true }).inputValue(), 'Rascunho preservado');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  } finally { await browser.close(); }
}
console.log('Inventário de Ordem: catálogo, carga, patente, permissões, armazenamento, revisão e concorrência validados.');

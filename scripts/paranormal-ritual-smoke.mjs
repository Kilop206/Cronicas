import assert from 'node:assert/strict';

const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5721');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use uma API local descartável.');
async function request(path, method, cookie, body, expected = 200) {
  const result = await fetch(new URL(path, base), {
    method, headers: { ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000)
  });
  const text = await result.text();
  assert.equal(result.status, expected, `${method} ${path} ${text}`);
  return { body: text ? JSON.parse(text) : null, cookie: result.headers.get('set-cookie')?.split(';')[0] };
}
async function account(displayName) {
  return (await request('/api/auth/register', 'POST', undefined, {
    displayName, email: `op-rituais-${crypto.randomUUID()}@example.test`, password: 'ritual-local-only-123'
  }, 201)).cookie;
}
const master = await account('Mestre dos rituais');
const player = await account('Ocultista de teste');
const outsider = await account('Visitante');
const campaign = (await request('/api/campaigns', 'POST', master, { name: 'Rituais da Ordem', description: '', accentColor: '#a45460' }, 201)).body;
const path = `/api/campaigns/${campaign.id}`;
const invite = (await request(`${path}/invites`, 'POST', master, { role: 'player' }, 201)).body;
await request(`/api/invites/${invite.token}/accept`, 'POST', player, {});
const number = key => ({ key, type: 'number', label: key, section: 'Atributos' });
const system = (await request('/api/systems', 'POST', master, {
  name: 'Ordem com rituais', description: '', templateId: 'ordem_paranormal', templateVersion: 8, rulesetVersion: '1.3',
  fields: [
    ...['nex', 'agilidade', 'forca', 'intelecto', 'presenca', 'vigor', 'defesa', 'per_ocultismo'].map(number),
    { key: 'classe_regra', label: 'Classe', section: 'Identidade', type: 'select', options: ['ocultista'] },
    { key: 'estado_regras', label: 'Regras', section: 'Progressão', type: 'table', columns: ['chave', 'valor'].map((key, i) => ({
      key, label: key, type: i ? 'number' : 'text'
    })) },
    { key: 'pericias_detalhes', label: 'Treinamento', section: 'Perícias', type: 'table', columns: ['chave', 'treino', 'outros'].map((key, i) => ({
      key, label: key, type: i ? 'number' : 'text'
    })) }
  ]
}, 201)).body;
await request(`${path}/system`, 'PATCH', master, { systemId: system.id }, 204);
const campaignRules = `${path}/paranormal-rules`;
const { settings } = (await request(campaignRules, 'GET', master)).body;
const options = ['nex-experiencia', 'rituais-desconhecidos', 'aprendizado-em-campo', 'estudos-rituais'];
const configured = { ...settings, options, initialLevel: 5, allowedMaterials: ['ordem-1.3', 'sobrevivendo-1.3', 'estudos-outro-lado'] };
await request(campaignRules, 'PUT', master, { expectedRevision: 0, settings: { ...configured, options: [...options, 'aprendizado-lento'] } }, 400);
await request(campaignRules, 'PUT', master, { expectedRevision: 0, settings: configured });
let actor = (await request(`${path}/characters`, 'POST', player, {
  name: 'Pesquisadora', health: 7, maxHealth: 12, mana: 4, maxMana: 10, sanity: 8, maxSanity: 10,
  fields: { nex: 29, classe_regra: 'ocultista', intelecto: 2, per_ocultismo: 0,
    pericias_detalhes: [{ chave: 'per_ocultismo', treino: 5, outros: 0 }] }
}, 201)).body;
const sheet = `/api/characters/${actor.id}`;
const ally = (await request(`${path}/characters`, 'POST', player, {
  name: 'Aliada da pesquisadora', health: 3, maxHealth: 8, mana: 1, maxMana: 4, sanity: 5, maxSanity: 6,
  fields: { nex: 5, classe_regra: 'ocultista' }
}, 201)).body;
await request(`${sheet}/ritual-catalogue`, 'GET', outsider, undefined, 404);
const catalogue = (await request(`${sheet}/ritual-catalogue`, 'GET', player)).body;
assert.equal(catalogue.length, 163);
assert.equal(catalogue.find(item => item.id === 'descarga-de-contato').page, 152);
const command = async (action, option, ritual, cookie = player, expected = 200, version = actor.version) => {
  const { body } = await request(`${sheet}/rules`, 'POST', cookie, {
    expectedVersion: version, command: { action, option, ritual, visibility: 'private' }
  }, expected);
  if (expected === 200) actor = body.character;
  return body;
};
const oldVersion = actor.version;
await command('ritual-register', 'cicatrizacao', { source: 'class', stage: 1 });
await command('ritual-register', 'amaldicoar-arma-sangue', { source: 'class', stage: 1 }, player, 409, oldVersion);
assert.equal(actor.fields.nex, 30);
assert.equal((await request(`${sheet}/rules`, 'GET', player)).body.rules.progression.level, 5);
await command('ritual-register', 'esfolar', { source: 'study', confirmed: true }, player, 403);
const before = [actor.version, actor.health, actor.mana, actor.sanity];
assert.equal((await command('ritual-known-effect', 'cicatrizacao', { variant: 'discente' })).rolls[0].rolls.length, 5);
await command('ritual-known-effect', 'cicatrizacao', { variant: 'verdadeiro' }, player, 400);
assert.match((await command('ritual-unknown-check', 'esfolar', { confirmed: true })).message, /DT 26/);
assert.equal((await command('ritual-disaster', 'esfolar', { confirmed: true })).rolls[0].expression, '1d8');
assert.match((await command('ritual-study-check', 'descarga-de-contato', { confirmed: true })).message, /DT 20/);
assert.deepEqual([actor.version, actor.health, actor.mana, actor.sanity], before);
const unchangedAlly = (await request(`/api/characters/${ally.id}`, 'GET', player)).body;
assert.deepEqual([unchangedAlly.version, unchangedAlly.health, unchangedAlly.mana, unchangedAlly.sanity],
  [ally.version, ally.health, ally.mana, ally.sanity]);
await command('ritual-register', 'descarga-de-contato', { source: 'study', confirmed: true }, master);
await command('ritual-register', 'roleta-de-cores', { source: 'study', confirmed: true }, master);
const snapshot = (await request(sheet, 'GET', player)).body;
assert.equal((await command('ritual-known-effect', 'roleta-de-cores', { secondary: true })).rolls[0].expression, '1d4');
assert.equal((await command('ritual-known-effect', 'roleta-de-cores', { secondary: false })).rolls[0].expression, '2d6');
await command('ritual-known-effect', 'descarga-de-contato', { secondary: true }, player, 400);
assert.deepEqual((await request(sheet, 'GET', player)).body, snapshot);
assert.deepEqual((await request(`/api/characters/${ally.id}`, 'GET', player)).body, unchangedAlly);
await request(campaignRules, 'PUT', master, { expectedRevision: 1, settings: { ...configured, options: options.filter(option => option !== 'estudos-rituais') } });
const reduced = (await request(`${sheet}/ritual-catalogue`, 'GET', player)).body;
assert.equal(reduced.length, 103);
assert.ok(reduced.some(item => item.id === 'descarga-de-contato'));
assert.equal((await command('ritual-known-effect', 'descarga-de-contato', { variant: 'base' })).rolls[0].rolls.length, 3);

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
    await page.goto(new URL(`/characters/${actor.id}`, origin).href);
    const renderer = page.locator('app-paranormal-sheet:visible');
    const book = renderer.locator('app-paranormal-compendium');
    await book.getByText('Compêndio da ficha').click();
    await book.getByLabel('Categoria').selectOption('Ritual');
    await book.getByLabel('Buscar no compêndio').fill('cicatrizacao');
    await book.locator('.results summary').filter({ hasText: 'Cicatrização' }).click();
    await book.getByRole('button', { name: 'Abrir em Rituais' }).click();
    await renderer.getByRole('tab', { name: 'Rituais', selected: true }).waitFor();
    const panel = renderer.locator('app-paranormal-ritual-panel');
    assert.equal(await panel.getByLabel('Ritual do catálogo').inputValue(), 'cicatrizacao');
    await panel.getByRole('button', { name: 'Fixar ritual Cicatrização', exact: true }).click();
    await page.reload();
    const favorites = renderer.getByRole('region', { name: 'Favoritos da sessão' });
    await favorites.getByRole('button', { name: 'Cicatrização', exact: true }).click();
    await renderer.getByRole('tab', { name: 'Rituais', selected: true }).waitFor();
    await panel.getByRole('button', { name: 'Fixar ritual Cicatrização', pressed: true }).click();
    await panel.getByLabel('Forma do ritual').selectOption('discente');
    await panel.getByRole('button', { name: 'Rolar efeito do catálogo' }).click();
    await panel.getByText(/Cicatrização: cura/).waitFor();
    await panel.getByRole('button', { name: 'Roleta de Cores', exact: true }).click();
    await panel.getByText('Custo da forma · 3 PE').waitFor();
    await panel.getByRole('button', { name: 'Rolar cor · 1d4' }).click();
    await panel.getByText(/Roleta de Cores: cor/).waitFor();
    assert.deepEqual((await request(sheet, 'GET', player)).body, snapshot);
    await panel.getByLabel('Círculo do ritual').selectOption({label:'2º círculo'});
    const filtered = await panel.getByLabel('Ritual do catálogo').locator('option').allTextContents();
    assert.ok(filtered.length > 1 && filtered.slice(1).every(title => title.includes('2º círculo')));
    await panel.getByLabel('Círculo do ritual').selectOption({label:'Todos'});
    await panel.getByLabel('Buscar ritual').fill('decadencia');
    await panel.getByLabel('Ritual do catálogo').selectOption('decadencia');
    await panel.getByLabel('Mesa confirmou a referência e as etapas da conjuração').check();
    await panel.getByRole('button', { name: 'Rolar conjuração desconhecida' }).click();
    await panel.getByText(/DT 26/).waitFor();
    await panel.getByLabel('Marco de aprendizado').selectOption({ label: '1 · 2 vaga(s)' });
    await panel.getByRole('button', { name: 'Registrar aprendizado' }).click();
    await panel.getByText(/Decadência registrado/).waitFor();
    await panel.getByRole('button', { name: 'Consultar custo e DT' }).waitFor();
  } finally { await browser.close(); }
}
console.log('Ordem: catálogo, aprendizado, aprovação, exposição e rolagens de rituais validados.');

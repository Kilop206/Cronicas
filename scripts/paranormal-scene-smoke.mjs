import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5735');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use um banco local descartável.');

async function request(path, method, cookie, body, status = 200) {
  const response = await fetch(new URL(path, base), { method,
    headers: { ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const text = await response.text();
  assert.equal(response.status, status, `${method} ${path} ${text}`);
  return { body: text ? JSON.parse(text) : null, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

const account = async name => (await request('/api/auth/register', 'POST', null, {
  displayName: name, email: `op-cenas-${crypto.randomUUID()}@example.test`, password: 'scenes-local-12345'
}, 201)).cookie;
const gm = await account('Mestre de cenas');
const player = await account('Jogadora de cenas');
const campaign = (await request('/api/campaigns', 'POST', gm, { name: 'Cenas de teste', description: '', accentColor: '#a45460' }, 201)).body;
const path = `/api/campaigns/${campaign.id}`;
const invite = (await request(`${path}/invites`, 'POST', gm, { role: 'player' }, 201)).body;
await request(`/api/invites/${invite.token}/accept`, 'POST', player, {});
const numeric = (key, rollExpression = null) => ({ key, label: key, type: 'number', section: 'Ficha', rollExpression });
const table = (key, columns) => ({ key, label: key, type: 'table', section: 'Ficha',
  columns: columns.map(([key, type]) => ({ key, type, label: key })) });
const system = (await request('/api/systems', 'POST', gm, {
  name: 'Ordem com cenas', description: '', templateId: 'ordem_paranormal', templateVersion: 8, rulesetVersion: '1.3',
  fields: [
    ...['agilidade', 'forca', 'intelecto', 'presenca', 'vigor', 'nex', 'defesa'].map(key => numeric(key)),
    numeric('per_atletismo', '{forca}d20kh1+{per_atletismo}'), numeric('per_furtividade', '{agilidade}d20kh1+{per_furtividade}'),
    numeric('per_luta', '{forca}d20kh1+{per_luta}'), numeric('per_medicina', '{intelecto}d20kh1+{per_medicina}'),
    numeric('per_fortitude', '{vigor}d20kh1+{per_fortitude}'), numeric('per_vontade', '{presenca}d20kh1+{per_vontade}'),
    numeric('per_tecnologia', '{intelecto}d20kh1+{per_tecnologia}'), numeric('per_pilotagem', '{agilidade}d20kh1+{per_pilotagem}'),
    { key: 'classe_regra', label: 'Classe', type: 'select', section: 'Ficha', options: ['especialista'] },
    table('estado_regras', [['chave', 'text'], ['valor', 'number']]),
    table('pericias_detalhes', [['chave', 'text'], ['treino', 'number'], ['outros', 'number']])
  ]
}, 201)).body;
await request(`${path}/system`, 'PATCH', gm, { systemId: system.id }, 204);
const rulesPath = `${path}/paranormal-rules`;
const { settings } = (await request(rulesPath, 'GET', gm)).body;
await request(rulesPath, 'PUT', gm, { expectedRevision: 0, settings: {
  ...settings, options: ['perseguicoes', 'estudos-engenharia', 'estudos-passos-dano','estudos-toxicologia'], allowedMaterials: ['ordem-1.3', 'sobrevivendo-1.3', 'estudos-outro-lado']
} });
let sheet = (await request(`${path}/characters`, 'POST', player, {
  name: 'Operadora de testes', health: 7, maxHealth: 10, sanity: 8, maxSanity: 12, mana: 4, maxMana: 5,
  fields: { nex: 5, forca: 3, agilidade: 2, intelecto: 2, vigor: 2, presenca: 1, classe_regra: 'especialista',
    per_atletismo: 0, per_furtividade: 0, per_tecnologia: 0, per_pilotagem: 0,
    pericias_detalhes: [{ chave: 'per_tecnologia', treino: 5, outros: 0 }] }
}, 201)).body;
const sheetPath = `/api/characters/${sheet.id}`;
const readView = async () => (await request(`${sheetPath}/rules`, 'GET', player)).body.rules.progression;
async function command(input, status = 200, version = sheet.version) {
  const result = (await request(`${sheetPath}/rules`, 'POST', player, {
    expectedVersion: version, command: { visibility: 'campaign', ...input }
  }, status)).body;
  if (status === 200) sheet = result.character;
  return result;
}

for (const action of ['damage', 'heal', 'mental-damage', 'sanity-heal']) await command({ action, amount: 3 }, 400);
const toxView = async () => (await readView()).toxicology;
await command({ action:'tox-add',substance:{name:'Teste de dose',toxicity:5,tolerance:true,dependency:'physical',potential:1} });
await command({ action:'tox-processor' },400);
for (let i=0;i<3;i++){
  await command({ action:'tox-dose' });
  if(i < 2) await command({action:'scene'});
}
const toxicity = await toxView();
assert.deepEqual([toxicity.total,toxicity.limit,toxicity.critical,toxicity.entries[0].record.grade],[15,5,true,1]);
const poisoned = (await request(sheetPath,'GET',player)).body;
assert.match((await command({action:'tox-check',option:'critical'})).message,/DT 25/);
assert.match((await command({action:'tox-identify',option:'per_medicina',amount:21})).message,/III/);
assert.deepEqual((await request(sheetPath,'GET',player)).body,poisoned);
const clone = structuredClone(poisoned);
delete clone.fields.__ordem_toxicologia_v1;
await request(sheetPath,'PUT',player,clone,400);
await command({action:'tox-dependent'});
await command({action:'tox-success'});
await command({action:'tox-check',option:'withdrawal'});
assert.equal((await toxView()).entries[0].record.successes,1);
await command({action:'tox-success'});
assert.equal((await toxView()).entries[0].record.dependent,false);
await command({action:'tox-hour',amount:5});
assert.equal((await toxView()).total,5);
await command({action:'tox-sleep'});
assert.equal((await toxView()).total,0);
const start = { action: 'pursuit-start', pursuit: { role: 'prey', transport: 'foot', length: 'standard', difficulty: 15 } };
const previousVersion = sheet.version;
await command(start);
await command(start, 409, previousVersion);
const registered = (await request(sheetPath, 'GET', player)).body;
assert.match((await command({ action:'pursuit-support',option:'obstacle',expression:'forca' })).message,/DT 15/);
assert.equal((await command({action:'pursuit-roll',option:'obstacle'})).rolls[0].rolls.length,2);
assert.match((await command({action:'pursuit-support',option:'hinder'})).message,/Reflexos/);
await command({action:'pursuit-confirm',option:'sacrifice',amount:1},400);
const help = await command({action:'pursuit-roll',option:'regular',pursuitContext:{sacrifice:true,obstacle:true}});
assert.equal(help.rolls[0].rolls.length,4);
assert.match(help.message,/DT 10/);
const shortcut = await command({ action: 'pursuit-roll', option: 'shortcut' });
assert.equal(shortcut.rolls[0].rolls.length, 1);
assert.deepEqual((await request(sheetPath, 'GET', player)).body, registered);
await command({ action: 'pursuit-confirm', option: 'shortcut', amount: 1 });
assert.equal((await readView()).pursuit.successes, 2);
await command({ action: 'pursuit-confirm', option: 'hide', amount: 0 });
assert.equal((await readView()).pursuit.failures, 2);
const extra = await command({ action: 'pursuit-roll', option: 'effort' });
assert.equal(extra.rolls[0].rolls.length, 4);
assert.match(extra.message, /1d4 PV/);
assert.deepEqual([sheet.health, sheet.mana, sheet.sanity], [7, 4, 8]);
await command({ action: 'pursuit-close' });
const tier = (await readView()).engineering.find(item => item.level === 3);
assert.deepEqual([tier.difficulty, tier.successes, tier.components, tier.componentSpaces], [25, 6, 8, 2]);
const project = { action: 'engineering-roll', engineering: { level: 3, facility: 2, stage: 'plan', viable: true } };
await command({ ...project, engineering: { ...project.engineering, viable: false } }, 400);
const beforeProject = (await request(sheetPath, 'GET', player)).body;
assert.match((await command(project)).message, /DT 25.*infraestrutura −5/);
const defect = await command({ action: 'engineering-defect', engineering: {
  level: 3, facility: 3, stage: 'build', failures: 3, planConfirmed: true
} });
assert.equal(defect.rolls[0].expression, '1d8');
assert.deepEqual((await request(sheetPath, 'GET', player)).body, beforeProject);
const custom = await command({ action: 'custom-roll', visibility: 'private', expression: '2d20kl1+1d6+3' });
assert.equal(custom.rolls[0].rolls.length, 3);
assert.equal(custom.rolls[0].keptIndexes.length, 2);
const historyPath = `${path}/rolls?subject=${sheet.id}`;
const readRolls = async accountCookie => (await request(historyPath, 'GET', accountCookie)).body;
assert.ok((await readRolls(player)).some(roll => roll.expression === '2d20kl1+1d6+3' && roll.subjectId === sheet.id && roll.visibility === 'private'));
assert.ok(!(await readRolls(gm)).some(roll => roll.expression === '2d20kl1+1d6+3'));
assert.deepEqual((await request(sheetPath, 'GET', player)).body, beforeProject);

if (process.env.ORDEM_SMOKE_WEB_URL) {
  const origin = new URL(process.env.ORDEM_SMOKE_WEB_URL);
  assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname));
  const { chromium } = await import('../web/node_modules/playwright/index.mjs');
  const browser = await chromium.launch({ headless: true, executablePath: process.env.ORDEM_CHROMIUM });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const equals = player.indexOf('=');
    await context.addCookies([{ url: origin.href, name: player.slice(0, equals), value: player.slice(equals + 1) }]);
    const page = await context.newPage();
    await page.goto(new URL(`/characters/${sheet.id}`, origin).href);
    const renderer = page.locator('app-paranormal-sheet:visible');
    const ledger = renderer.locator('app-paranormal-toxicology:visible');
    await ledger.locator('summary').first().click();
    await ledger.getByText(/Teste de dose/).click();
    await ledger.getByRole('button',{name:/Registrar dose/}).click();
    await ledger.getByText(/Toxicologia · 5\/5 · Enjoado/).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await renderer.getByRole('tab', { name: 'Combate', exact: true }).click();
    const panel = renderer.locator('app-paranormal-scene-tools:visible');
    await panel.getByRole('button', { name: 'Registrar perseguição', exact: true }).click();
    await panel.getByLabel('Ação de perseguição').selectOption('obstacle');
    await panel.getByRole('button',{name:/Rolar obstáculo/}).click();
    await panel.getByText(/Criar obstáculo · .*contra DT 15/).waitFor();
    await panel.getByLabel('Ação de perseguição').selectOption('regular');
    await panel.getByRole('button', { name: 'Rolar perseguição', exact: true }).click();
    await panel.getByText(/0\/3 sucessos/).waitFor();
    await panel.getByRole('button', { name: 'Confirmar sucesso', exact: true }).click();
    await panel.getByText(/1\/3 sucessos/).waitFor();
    await renderer.getByRole('tab', { name: 'Inventário', exact: true }).click();
    await panel.getByText('Projetos de engenharia', { exact: true }).click();
    await panel.getByRole('button', { name: 'Rolar etapa do projeto', exact: true }).click();
    await panel.getByText(/Planejamento: per_tecnologia/).waitFor();
    const afterBrowser = (await request(sheetPath, 'GET', player)).body;
    assert.deepEqual([afterBrowser.health, afterBrowser.mana, afterBrowser.sanity], [7, 4, 8]);
    await renderer.getByRole('tab', { name: 'Perícias', exact: true }).click();
    await renderer.getByLabel('Buscar perícia').fill('atletismo');
    await renderer.getByLabel('Ajuste circunstancial de per_atletismo').fill('4');
    const checkRequest = page.waitForResponse(response => response.request().method() === 'POST' &&
      response.url().endsWith(`${sheetPath}/rules`) && response.request().postDataJSON().command.action === 'test');
    await renderer.getByRole('button', { name: 'Rolar per_atletismo', exact: true }).click();
    assert.equal((await (await checkRequest).json()).rolls[0].modifier, 4);
    await renderer.getByRole('tab', { name: 'Inventário', exact: true }).click();
    await renderer.getByRole('tab', { name: 'Perícias', exact: true }).click();
    assert.equal(await renderer.getByLabel('Buscar perícia').inputValue(), 'atletismo');
    await renderer.getByLabel('Quantidade para ajustar Vida').fill('2');
    const save = page.waitForResponse(response => response.request().method() === 'PUT' && response.url().endsWith(sheetPath));
    await renderer.getByRole('button', { name: 'Diminuir Vida', exact: true }).click();
    assert.equal((await (await save).json()).health, 5);
    assert.equal(await renderer.getByRole('tab', { name: 'Perícias' }).getAttribute('aria-selected'), 'true');
    await renderer.getByRole('button', { name: /^Rolagens/ }).click();
    const dice = renderer.locator('app-dice-panel');
    await dice.getByLabel('Expressão').fill('1d4+2');
    await dice.getByRole('button', { name: 'Rolar dados' }).click();
    await dice.getByText('1d4+2', { exact: true }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const captures = process.env.ORDEM_SMOKE_CAPTURES;
    if (captures) {
      await mkdir(captures, { recursive: true });
      await page.screenshot({ path: join(captures, 'ficha-pericias-mobile.png') });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await renderer.getByRole('button', { name: /^Rolagens/ }).click();
    await renderer.getByRole('tab', { name: 'Perícias' }).press('ArrowRight');
    await renderer.getByRole('tab', { name: 'Combate', selected: true }).waitFor();
    await renderer.getByLabel('Valor atual de Sanidade').fill('6');
    const updated = page.waitForResponse(response => response.request().method() === 'PUT' && response.url().endsWith(sheetPath));
    await renderer.getByLabel('Valor atual de Sanidade').press('Tab');
    const saved = await (await updated).json();
    assert.deepEqual([saved.health, saved.mana, saved.sanity], [5, 4, 6]);
    const temporary = renderer.locator('app-paranormal-resource').filter({ has: page.getByRole('button', { name: 'Editar PV temporários' }) });
    await temporary.getByRole('button', { name: 'Editar PV temporários' }).click();
    await temporary.getByLabel('PV temporários', { exact:true }).fill('7');
    const pointRequest = page.waitForResponse(r => r.url().endsWith('/rules') && r.request().method() === 'POST', {timeout: 6000});
    await temporary.getByRole('button', {name:'Aplicar', exact:true}).click();
    const pointResult = await pointRequest;
    assert.equal(pointResult.status(), 200, await pointResult.text());
    assert.equal(pointResult.request().postDataJSON().command.amount, 7);
    assert.equal((await pointResult.json()).character.fields.estado_regras.find(x => x.chave === 'op_temp_health')?.valor, 7);
    await temporary.getByText(/PV temporários.*\+7.*Total 12/).waitFor();
    await temporary.getByLabel('Quantidade para ajustar Vida').fill('3');
    await temporary.getByRole('button', { name: 'Diminuir Vida', exact: true }).click();
    await temporary.getByText(/PV temporários.*\+4.*Total 9/).waitFor();
    const afterTemporary = (await request(sheetPath, 'GET', player)).body;
    assert.equal(afterTemporary.health,5);
    assert.equal(afterTemporary.fields.estado_regras.find(x => x.chave === 'op_temp_health').valor,4);
    await temporary.getByRole('button', { name: 'Editar PV temporários' }).click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    if (captures) {
      await renderer.getByRole('tab', { name: 'Perícias' }).click();
      await renderer.getByLabel('Buscar perícia').fill('');
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: join(captures, 'ficha-pericias-desktop.png') });
    }
    await renderer.locator('.agent-tools summary').click();
    await renderer.getByRole('button', { name: 'Consultar histórico', exact: true }).click();
    await renderer.getByRole('tab', { name: 'Anotações', selected: true }).waitFor();
    await renderer.locator('app-character-history').waitFor();
    assert.equal(await renderer.getByLabel('Valor atual de Sanidade').inputValue(), '6');

    // Exercise the actual versioned template in addition to the smaller campaign schema above.
    await page.goto(new URL('/characters', origin).href);
    await page.getByRole('button',{name:'Nova ficha',exact:true}).click();
    const creation = page.locator('.character-create');
    await creation.getByPlaceholder('Nome do personagem').fill('Iara Mendes');
    await creation.locator('select[name="system"]').selectOption(await creation.locator('option[data-template="ordem_paranormal"]').getAttribute('value'));
    await creation.getByRole('button', { name: 'Criar personagem' }).click();
    await renderer.getByRole('heading', { name: 'Iara Mendes' }).waitFor();
    const personalPath = '/api' + new URL(page.url()).pathname;
    const initial = (await request(personalPath, 'GET', player)).body;
    assert.equal(initial.campaignId, null);
    const testPersonal = async label => {
      const pending = page.waitForResponse(r => r.url().endsWith(personalPath + '/rules') && r.request().method() === 'POST');
      await renderer.getByRole('button', { name: label, exact: true }).click();
      const response = await pending;
      assert.equal(response.status(), 200, await response.text());
      const data = await response.json();
      assert.equal(data.rolls.length, 1);
      assert.equal(data.character.version, initial.version);
    };
    await testPersonal('Rolar Agilidade');
    await renderer.getByRole('tab', { name: 'Perícias', exact: true }).click();
    await testPersonal('Rolar Medicina');
    assert.deepEqual((await request(personalPath, 'GET', player)).body, initial);
    for (const width of [390, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const name of ['Geral','Combate','Rituais','Inventário','Habilidades','Anotações','Paranormal','Progressão','Perícias']) {
        await renderer.getByRole('tab', { name, exact: true }).click();
        await renderer.getByRole('tabpanel', { name, exact: true }).waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), name + ' com ' + width + 'px');
      }
      if (captures) {
        await renderer.locator('.agent-header').evaluate(item => item.scrollIntoView({behavior:'instant'}));
        await page.screenshot({ path: join(captures, 'ficha-pessoal-' + width + '.png') });
      }
      if (width === 390) {
        await renderer.getByRole('button', { name: 'Ir aos recursos' }).click();
        assert.ok(await renderer.getByRole('group', { name: 'Ajustes de recursos' }).evaluate(item => item === document.activeElement));
      }
    }
  } finally { await browser.close(); }
}

console.log('Perseguições e Engenharia: resultados, permissões, conflitos e preservação dos recursos verificados.');

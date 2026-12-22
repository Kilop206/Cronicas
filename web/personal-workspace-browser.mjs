import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = new URL(process.env.QUALITY_BASE_URL || 'http://127.0.0.1:8082');
assert.ok(['localhost', '127.0.0.1'].includes(base.hostname), 'Use the local API and a disposable database.');
const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL('/register', base).href);
  await page.getByRole('heading', { name: 'Criar conta', exact: true }).waitFor();
  await page.getByLabel('Nome de exibição').fill('Mestre de navegador');
  await page.getByLabel('Email', { exact: true }).fill(`workspace-browser-${crypto.randomUUID()}@example.test`);
  await page.getByLabel('Senha', { exact: true }).fill('workspace-browser-local-123');
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
  await page.waitForURL('**/dashboard');

  await page.goto(new URL('/characters', base).href);
  await page.getByRole('heading', { name: 'Minhas fichas', exact: true }).waitFor();
  await page.getByLabel('Nome', { exact: true }).fill('Investigadora particular');
  await page.getByRole('button', { name: 'Criar personagem', exact: true }).click();
  await page.waitForURL(/\/characters\/[a-f0-9-]+$/);
  const sheetUrl = page.url();
  await page.getByRole('heading', { name: 'Investigadora particular', level: 1 }).waitFor();
  await page.getByLabel('Nome', { exact: true }).fill('Investigadora revisada');
  await page.getByText('Ficha salva automaticamente.', { exact: true }).waitFor();
  await page.reload();
  await page.getByRole('heading', { name: 'Investigadora revisada', level: 1 }).waitFor();
  await page.getByText('Dados estruturados', { exact: true }).click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar JSON' }).click();
  const exported = JSON.parse(await readFile(await (await downloaded).path(), 'utf8'));
  assert.equal(exported.format, 'cronicas-character');
  assert.equal(exported.systemId, null);
  assert.equal(exported.character.name, 'Investigadora revisada');
  exported.character.name = 'Investigadora importada';
  await page.locator('input[type="file"][accept="application/json,.json"]').setInputFiles({
    name: 'ficha.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(exported))
  });
  await page.getByRole('heading', { name: 'Investigadora importada', level: 1 }).waitFor();

  const managementLoaded = page.waitForResponse(response => response.url().endsWith('/management') && response.request().method() === 'GET');
  await page.getByText('Acesso e arquivamento', { exact: true }).click();
  assert.equal((await managementLoaded).status(), 200);
  await page.getByRole('combobox', { name: /Visibilidade/ }).selectOption('public');
  await page.getByLabel('Descrição pública').fill('Biografia visível no arquivo público.');
  await page.getByRole('button', { name: 'Salvar visibilidade' }).click();
  const publicLink = page.getByRole('link', { name: 'Abrir ficha pública' });
  await publicLink.waitFor();
  const guest = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const publicPage = await guest.newPage();
  const publicUrl = new URL(await publicLink.getAttribute('href'), base).href;
  assert.equal((await publicPage.goto(publicUrl)).status(), 200);
  await publicPage.getByRole('heading', { name: 'Investigadora importada' }).waitFor();
  await publicPage.getByText('Biografia visível no arquivo público.').waitFor();
  assert.equal(await publicPage.getByRole('button', { name: 'Salvar ficha' }).count(), 0);
  await guest.close();

  const campaignResponse = await context.request.post(new URL('/api/campaigns', base).href, { data: {
    name: 'Campanha de navegador', description: '', accentColor: '#b39a69'
  } });
  assert.equal(campaignResponse.status(), 201, await campaignResponse.text());
  const campaign = await campaignResponse.json();
  await page.goto(new URL(`/campaigns/${campaign.id}/screen`, base).href);
  await page.getByRole('heading', { name: 'Escudo do mestre', exact: true }).waitFor();
  const notes = page.getByRole('region', { name: 'Notas e documentos da sessão' });
  await notes.getByLabel('Título').fill('Chegada à estação');
  await notes.getByLabel('Acontecimento').fill('O grupo encontrou a primeira pista.');
  await notes.getByRole('button', { name: 'Registrar para mestres' }).click();
  await notes.getByText('Acontecimento salvo no diário.').waitFor();
  await page.goto(new URL(`/campaigns/${campaign.id}/journal`, base).href);
  await page.getByRole('button', { name: /Chegada à estação/ }).click();
  await page.getByText('O grupo encontrou a primeira pista.').waitFor();

  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    for (const path of ['/', '/dashboard', sheetUrl, publicUrl, '/homebrews', '/settings/privacidade', `/campaigns/${campaign.id}/screen`]) {
      await page.goto(new URL(path, base).href);
      await page.locator('app-root main').first().waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `Overflow em ${path} a ${viewport.width}px`);
    }
  }
  const missing = await page.goto(new URL('/pagina-inexistente', base).href);
  assert.equal(missing.status(), 404);
  await page.getByRole('heading', { name: 'Página não encontrada', exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log('Cadastro, ficha pessoal, autosave, JSON, publicação anônima, diário, escudo e layout móvel/desktop verificados com API real.');
} finally {
  await browser.close();
}

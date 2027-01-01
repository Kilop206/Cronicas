import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../web/node_modules/playwright/index.mjs';

const root = new URL(process.env.ORDEM_SMOKE_WEB_URL);
assert.ok(['127.0.0.1', 'localhost'].includes(root.hostname));
const browser = await chromium.launch();
const captures = process.env.ORDEM_SMOKE_CAPTURES;
if (captures) await mkdir(captures, { recursive: true });
const errors = [],
  overflows = [];
const account = async (displayName) => {
  const ctx = await browser.newContext({ baseURL: root.origin });
  const res = await ctx.request.post('/api/auth/register', {
    data: { email: crypto.randomUUID() + '@example.test', displayName, password: 'local-Test-Cronicas-7524' },
  });
  assert.equal(res.status(), 201, await res.text());
  return { ctx, id: (await res.json()).id };
};
async function send(user, path, method = 'GET', data = undefined, status = 200) {
  const response = await user.ctx.request.fetch('/api' + path, { method, data });
  const body = await response.text();
  assert.equal(response.status(), status, path + ' ' + body.slice(0, 300));
  return body && JSON.parse(body);
}
try {
  const gm = await account('Aline Machado'),
    player = await account('Lia Vieira');
  const p = await gm.ctx.newPage();
  p.setDefaultTimeout(14000);
  p.on('pageerror', (err) => errors.push(err.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource'))
      errors.push(m.text().slice(0, 220));
  });
  const visit = async (path, wait = 'main h1') => {
    const response = await p.goto(path);
    assert.equal(response.status(), 200, path);
    await p.locator(wait).first().waitFor();
    await p.locator('main .loading').first().waitFor({ state: 'hidden' });
  };
  await visit('/campaigns/new');
  await p.locator('[name=name]').fill('O farol das sombras');
  await p.locator('textarea[name=description]').fill('Uma luz volta a brilhar na ilha depois de vinte anos.');
  await p.locator('main button[type=submit]').click();
  await p.waitForURL(/campaigns\/[\da-f-]{36}$/);
  const path = new URL(p.url()).pathname,
    id = path.split('/').pop();
  await send(
    gm,
    '/campaigns',
    'POST',
    { name: 'Os arquivos de Lisboa', description: 'O enigma da biblioteca.', accentColor: '#789bbb' },
    201,
  );
  const token = (await send(gm, path + '/invites', 'POST', { role: 'player' }, 201)).token;
  await send(player, '/invites/' + token + '/accept', 'POST', {});
  const group = await send(gm, path + '/groups', 'POST', {
    name: 'Expedição',
    members: [player.id],
    revision: 0,
  });
  await send(player, path + '/groups', 'GET', undefined, 404);
  const privateClue = {
    title: 'Pista reservada',
    body: 'Registro secreto',
    category: 'pista',
    visibility: 'private',
    revision: 1,
  };
  const entry = await send(gm, path + '/entries/documents', 'POST', privateClue, 201);
  const url = '/entries/' + entry.id;
  await send(player, url, 'GET', undefined, 404);
  const shared = await send(gm, url, 'PUT', {
    ...privateClue,
    visibility: 'group',
    groupId: group.id,
    body: 'A lanterna apagou.',
    details: { folder: 'O farol', tags: 'parafuso', status: 'Guardado' },
  });
  assert.equal((await send(player, url)).body, shared.body);
  assert.equal(
    (await send(player, path + '/entries/documents?folder=O%20farol&status=Descoberto&search=parafuso')).total,
    1,
  );
  assert.equal((await send(player, path + '/entries/documents?folder=Cartas')).total, 0);
  const preview = path + '/preview/' + player.id;
  assert.ok((await send(gm, preview)).some((x) => x.id === entry.id));
  await send(player, preview, 'GET', undefined, 404);
  await send(player, preview + '?page=2', 'GET', undefined, 404);
  await send(gm, preview + '?page=0', 'GET', undefined, 400);
  assert.ok((await send(gm,preview+'?page=1')).items.some(x => x.id === entry.id));
  await send(player, url + '/comments', 'POST', { text: 'A quem pertence?', revision: shared.revision }, 204);
  const upload = (user, name, type) =>
    user.ctx.request.post('/api' + url + '/attachments?name=' + name + '&revision=' + shared.revision, {
      data: Buffer.from('Vestígio'),
      headers: { 'Content-Type': type },
    });
  assert.equal((await upload(gm, 'luz.png', 'image/png')).status(), 400);
  assert.equal((await upload(player, 'pista.txt', 'text/plain')).status(), 404);
  const file = await upload(gm, 'pista.txt', 'text/plain');
  assert.equal(file.status(), 200, await file.text());
  const fileUrl = '/api' + url + '/attachments/' + (await file.json()).id;
  assert.equal(await (await player.ctx.request.get(fileUrl)).text(), 'Vestígio');
  const discussion = await send(player, url + '/discussion');
  assert.equal(discussion.files[0].name, 'pista.txt');
  assert.equal(discussion.comments[0].body, 'A quem pertence?');
  await send(player, url + '/versions', 'GET', undefined, 404);
  assert.equal((await send(gm, url + '/versions'))[0].value.body, privateClue.body);
  await send(gm, url, 'PUT', privateClue, 409);
  const revised = await send(gm, path + '/groups', 'POST', { ...group, members: [] });
  await send(gm, path + '/groups', 'POST', group, 409);
  await send(player, url, 'GET', undefined, 404);
  assert.equal((await player.ctx.request.get(fileUrl)).status(), 404);
  await send(player, url + '/discussion', 'GET', undefined, 404);
  assert.equal((await send(player, '/profile/export')).comments.length, 0);
  assert.ok(!(await send(gm, preview)).some((x) => x.id === entry.id));
  assert.equal((await send(player, '/search?q=reservada')).entries.length, 0);
  assert.ok(!(await send(player, '/workspace')).activity.some((x) => x.id === entry.id));
  assert.equal((await send(player, path + '/entries/documents')).total, 0);
  await send(gm, path + '/groups', 'POST', { ...revised, members: [player.id] });
  await send(gm, url + '/reveal?revision=' + shared.revision, 'POST', {});
  assert.equal((await send(player, url)).visibility, 'campaign');
  const details = { status: 'Em andamento', objectives: '[x] Encontrar o barco\nAbrir o portão' };
  for (const [kind, title] of [
    ['quests', 'O último barco'],
    ['sessions', 'O retorno à ilha'],
    ['timeline', 'A descoberta'],
    ['journal', 'A primeira viagem'],
  ]) {
    const record = await send(
      gm,
      path + '/entries/' + kind,
      'POST',
      {
        ...privateClue,
        title,
        category: kind === 'quests' ? 'main' : 'geral',
        visibility: 'campaign',
        details,
        eventAt: new Date(Date.now() + 86400000).toISOString(),
      },
      201,
    );
    assert.equal((await send(player, '/entries/' + record.id)).details.status, details.status);
  }
  const catalogue = await send(gm, '/compendium?q=amalgamado');
  assert.ok(catalogue.total > 0);
  await visit(path + '/characters');
  await p.getByRole('button', { name: 'Nova ficha', exact: true }).click();
  await p.getByPlaceholder('Nome do personagem').fill('Iara Mendes');
  await p.getByRole('button', { name: 'Criar personagem', exact: true }).click();
  await p.waitForURL(/\/characters\/[\da-f-]{36}$/);
  await p.locator('main h1').waitFor();
  assert.ok((await send(gm, '/workspace/sheets')).some((x) => x.name === 'Iara Mendes'));
  const character = new URL(p.url()).pathname.split('/').pop();
  const plan = await send(gm, path + '/encounters', 'POST', { title: 'A invasão' }, 201);
  await send(
    gm,
    '/encounters/' + plan.id + '/participants',
    'POST',
    { characterId: character, initiative: 14 },
    201,
  );
  const copyUrl = '/encounters/' + plan.id + '/copies';
  await send(player, copyUrl, 'POST', {}, 404);
  const copy = await send(gm, copyUrl, 'POST', {}, 201);
  assert.notEqual(copy.id, plan.id);
  assert.equal(copy.status, 'planning');
  assert.equal((await send(gm, '/encounters/' + copy.id)).participants[0].initiative, 14);
  await send(player, '/encounters/' + copy.id, 'GET', undefined, 404);
  const first = (await send(gm, path + '/groups'))[0];
  await send(gm, path + '/groups', 'POST', { ...first, characters: [character] });
  assert.deepEqual((await send(gm, path + '/groups'))[0].characters, [character]);
  await visit(path + '/documents?entry=' + entry.id);
  await p.locator('cr-discussion summary').first().click();
  await p.getByText('A quem pertence?', { exact: true }).waitFor();
  await p.getByText('pista.txt', { exact: true }).click();
  await p.getByText('Ler texto', { exact: true }).click();
  await p.getByText('Vestígio', { exact: true }).waitFor();
  await visit(path + '/journal');
  await p.getByRole('button', { name: 'Nova anotação' }).click();
  await p.locator('input[name=title]').fill('Diário do mestre');
  await p.locator('textarea[name=body]').fill('<img src=x onerror=alert(1)>');
  await p.getByRole('button', { name: 'Salvar registro' }).click();
  await p.locator('cr-prose').getByText('<img src=x onerror=alert(1)>').waitFor();
  assert.equal(await p.locator('cr-prose img').count(), 0);
  await p.getByRole('button', { name: 'Editar', exact: true }).click();
  await p.locator('textarea[name=body]').fill('Somente para o mestre');
  await p.getByText('Salvo', { exact: true }).waitFor();
  const notes = (await send(gm, path + '/entries/journal')).items;
  assert.ok(notes.some((note) => note.body === 'Somente para o mestre'));
  assert.ok(!(await send(gm, preview)).some((note) => note.title === 'Diário do mestre'));
  const journal = notes.find((note) => note.title === 'Diário do mestre');
  await visit(path + '/journal?entry=' + journal.id);
  await p.getByText('Histórico de versões', { exact: true }).click();
  await p.getByRole('button', { name: /Revisar versão 1/ }).click();
  assert.equal(await p.locator('textarea[name=body]').inputValue(), '<img src=x onerror=alert(1)>');
  await p.getByRole('button', { name: 'Salvar registro' }).click();
  await p.locator('cr-prose').getByText('<img src=x onerror=alert(1)>').waitFor();
  assert.equal((await send(gm, '/entries/' + journal.id)).revision, journal.revision + 1);
  await send(player, '/entries/' + journal.id, 'GET', undefined, 404);

  for (const [section, action, title] of [
    ['sessions', 'Nova sessão', 'Na estrada do porto'],
    ['quests', 'Nova missão', 'Recuperar o diário'],
    ['documents', 'Novo documento', 'A nota fiscal'],
  ]) {
    await visit(path + '/' + section);
    await p.getByRole('button', { name: action, exact: true }).click();
    await p.locator('input[name=title]').fill(title);
    await p.locator('textarea[name=body]').fill('Recado entregue na manhã de sexta.');
    if (section === 'sessions') await p.locator('input[name=duration]').fill('150');
    if (section === 'quests')
      await p.locator('textarea[name=objectives]').fill('[x] Chegar ao porto\nInvestigar o galpão');
    if (section === 'documents') await p.locator('input[name=folder]').fill('Papelada');
    const pending = p.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().endsWith('/entries/' + section),
    );
    await p.getByRole('button', { name: 'Salvar registro' }).click();
    const saved = await (await pending).json();
    await p.locator('.narrative-detail h2').filter({ hasText: title }).waitFor();
    assert.equal((await send(gm, '/entries/' + saved.id)).title, title);
    await send(player, '/entries/' + saved.id, 'GET', undefined, 404);
    if (section === 'documents') {
      p.once('dialog', (dialog) => dialog.accept());
      const revealed = p.waitForResponse((r) => r.url().includes('/entries/' + saved.id + '/reveal'));
      await p.getByRole('button', { name: 'Revelar à campanha' }).click();
      assert.equal((await revealed).status(), 200);
      const reader = await player.ctx.newPage();
      await reader.goto(path + '/documents?entry=' + saved.id);
      await reader.locator('cr-prose').getByText('Recado entregue na manhã de sexta.').waitFor();
      assert.equal(
        await reader.locator('.narrative-detail').getByRole('button', { name: 'Editar', exact: true }).count(),
        0,
      );
      await reader.close();
    }
  }
  await visit('/dashboard', '.chronicle');
  await p.keyboard.press('Control+k');
  await p.getByRole('dialog').getByRole('searchbox').waitFor();
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Rolador de dados' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Rolar dados' }).click();
  await p.locator('dialog .roll-result').first().waitFor();
  await p.keyboard.press('Escape');
  await visit('/settings');
  await p.getByRole('combobox', { name: /Tema/ }).selectOption('light');
  await p.reload();
  await p.waitForSelector('html[data-theme=light]');
  await p.getByRole('combobox', { name: /Tema/ }).selectOption('dark');
  const routes = [
    '/dashboard',
    '/campaigns',
    '/characters',
    '/compendium',
    '/homebrews',
    '/systems',
    '/worlds',
    '/notifications',
    '/settings',
    '/profile',
    '/help',
    '/search',
    path,
    ...[
      'characters',
      'settings',
      'members',
      'sessions',
      'quests',
      'documents',
      'journal',
      'wiki',
      'timeline',
      'screen',
      'encounters',
      'npcs',
    ].map((t) => path + '/' + t),
  ];
  for (const url of routes) {
    await visit(url);
    const name =
      url === path ? 'overview' : (url.startsWith(path + '/') ? 'campaign-' : '') + url.split('/').pop();
    for (const width of [320, 360, 390, 480, 768, 1024, 1280, 1440, 1920, 2560]) {
      await p.setViewportSize({ width, height: 850 });
      await p.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
      );
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) overflows.push([name, width, overflow]);
      if (captures && [320, 1440].includes(width))
        await p.screenshot({ path: captures + '/' + name + '-' + width + '.jpg', type: 'jpeg', quality: 78 });
    }
    console.log(name);
  }
  const secret = await send(gm,path+'/entries/documents','POST',privateClue,201);
  const expected = [];
  for (let i = 0; i < 101; i++) {
    const doc = await send(gm,path+'/entries/documents','POST',{...privateClue, title:'Documento ' + i, visibility:'group',groupId:group.id},201);
    expected.push(doc.id);
  }
  const pages = [];
  for (let page = 1; page <= 3; page++) {
    const result = await send(gm,preview+'?page='+page);
    if (page < 3) assert.equal(result.more,true);
    pages.push(...result.items.map(row => row.id));
  }
  assert.equal(new Set(pages).size,pages.length);
  assert.ok(expected.every(key => pages.includes(key)));
  assert.ok(!pages.includes(secret.id));
  const other = await player.ctx.newPage();
  await other.goto(path);
  await other.locator('main h1').waitFor();
  assert.equal(await other.locator('a[href$="/screen"],a[href$="/' + id + '/settings"]').count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(overflows, []);
  console.log('Workspace, permissions, history and responsive layouts passed.');
} finally {
  await browser.close();
}

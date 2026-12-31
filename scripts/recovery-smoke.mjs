import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';
import { chromium } from '../web/node_modules/playwright/index.mjs';

const api = new URL(process.env.SMOKE_BASE_URL);
const site = new URL(process.env.ORDEM_SMOKE_WEB_URL);
for (const url of [api,site]) assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const email = crypto.randomUUID()+'@example.test';
const password = crypto.randomUUID();
const change = crypto.randomUUID();
async function call(path, data, status, cookie) {
  const response = await fetch(new URL('/api/auth/'+path, api), {
    method: data ? 'POST':'GET', headers:{'Content-Type':'application/json',...(cookie && {cookie})},
    body:JSON.stringify(data), signal:AbortSignal.timeout(30000)
  });
  assert.equal(response.status,status,path+' HTTP '+response.status);
  return response;
}

// Receive only local test traffic and keep the message in memory until the test ends.
const messages = [];
const smtp = net.createServer(socket => {
  let buffer = '', body = null;
  socket.on('error', error => { if (error.code !== 'ECONNRESET' || !messages.length) throw error; });
  socket.setEncoding('utf8');
  socket.write('220 localhost ESMTP\r\n');
  socket.on('data', chunk => {
    buffer += chunk;
    while(buffer.includes('\r\n')) {
      const line = buffer.slice(0,buffer.indexOf('\r\n'));
      buffer = buffer.slice(line.length+2);
      if (body !== null) {
        if (line !== '.') { body.push(line); continue; }
        messages.push(body.join('\n'));
        body = null;
      } else if (line === 'DATA') {
        body = []; socket.write('354 ready\r\n'); continue;
      } else if (line === 'QUIT') { socket.end('221 bye\r\n'); return; }
      socket.write('250 OK\r\n');
    }
  });
});
const localMail = process.env.RECOVERY_NO_EMAIL !== '1';
if (localMail) {
  smtp.listen(56587,'127.0.0.1');
  await once(smtp,'listening');
}
const browser = await chromium.launch({headless:true});
try {
  const registration = await call('register',{email,password,displayName:'Recuperação local'},201);
  const cookie = registration.headers.get('set-cookie').split(';')[0];
  await call('password-reset/backup',{password},401);
  await call('password-reset/backup',{password:change},400,cookie);
  const previous = await call('password-reset/backup',{password},200,cookie);
  assert.equal(previous.headers.get('cache-control'),'no-store');
  const context = await browser.newContext({viewport:{width:390,height:844}});
  const split = cookie.indexOf('=');
  await context.addCookies([{url:site.href,name:cookie.slice(0,split),value:cookie.slice(split+1)}]);
  const prefs = await context.newPage();
  prefs.setDefaultTimeout(30000);
  await prefs.goto(new URL('/settings',site).href);
  await prefs.getByLabel('Senha atual').fill(password);
  await prefs.getByRole('button',{name:'Gerar código reserva'}).click();
  const code = await prefs.locator('section[aria-labelledby=reserve-heading] code').textContent();
  assert.match(code,/^[A-F0-9]{32}$/);
  const complete = 'password-reset/complete';
  await call(complete,{email,code:(await previous.json()).code,password:change},400);
  await call(complete,{email:'unknown@example.test',code,password:change},400);
  const page = await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(30000);
  const enter = async (value, pwd) => {
    await page.locator('[name=code]').fill(value.toLowerCase());
    await page.locator('[name=password]').fill(pwd);
    await page.getByRole('button',{name:'Alterar senha'}).click();
    await page.getByText(/Senha alterada/).waitFor();
  };
  await page.goto(new URL('/reset-password',site).href);
  await page.locator('[name=email]').fill(email);
  await enter(code,change);
  await call('me',undefined,401,cookie);
  await call(complete,{email,code,password},400);
  await call('login',{email,password},401);
  const login = await call('login',{email,password:change},200);
  const session = login.headers.get('set-cookie').split(';')[0];
  console.log('Reserva · reautenticação, substituição, navegador, revogação e uso único passaram.');
  await page.goto(new URL('/login',site).href);
  await page.getByRole('link',{name:'Esqueceu a senha?'}).click();
  await page.locator('[name=email]').fill(email);
  await page.getByRole('button',{name:'Enviar código'}).click();
  if (!localMail) {
    await page.getByText(/envio de e-mail está indisponível/).waitFor();
    await page.getByRole('link',{name:'Usar código recebido ou reserva'}).click();
    await page.locator('[name=code]').waitFor();
    console.log('Sem remetente · aviso e acesso ao código reserva passaram.');
  } else {
    await page.waitForURL('**/reset-password');
    assert.equal(await page.locator('[name=email]').inputValue(), email);
    await call('password-reset/request',{email},202);
    await call('password-reset/request',{email:'unknown@example.test'},202);
    for(let i=0; i<100 && !messages.length; i++) await new Promise(r=>setTimeout(r,100));
    assert.equal(messages.length,1);
    assert.ok(messages[0].includes(email));
    const parts = [...messages[0].matchAll(/Content-Transfer-Encoding: base64\n\n([A-Za-z0-9+/=\n]+)/gi)]
      .map(match=>Buffer.from(match[1],'base64').toString());
    assert.equal(parts.length,2);
    const token = parts[0].match(/\b[A-F0-9]{20}\b/)?.[0];
    assert.ok(token && parts[1].includes(token));
    await enter(token,password);
    await call('me',undefined,401,session);
    await call(complete,{email,code:token,password:change},400);
    await call('login',{email,password:change},401);
    await call('login',{email,password},200);
    assert.equal(messages.length,1);
    console.log('SMTP local · código entregue em texto e HTML, período de reenvio, troca e login passaram.');
  }
} finally {
  await browser.close();
  if (localMail) smtp.close();
}

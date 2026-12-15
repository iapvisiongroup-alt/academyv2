import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { onRequest } from '../functions/api/services/assistant.js';

const env = {
  FIREBASE_PROJECT_ID: 'test',
  FIREBASE_CLIENT_EMAIL: 'test@example.com',
  FIREBASE_PRIVATE_KEY: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }),
};
const ask = (body, extra = {}, waitUntil) => onRequest({
  env: { ...env, ...extra }, waitUntil,
  request: new Request('https://example.com/api/services/assistant', {
    method: 'POST', body: JSON.stringify({ privacyConsent: true, ...body }),
  }),
});

test('KIRA requires privacy consent and uses Workers AI when Gemini has no balance', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({}, { status: 402 }));
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'warn', () => {});
  assert.equal((await ask({ privacyConsent: false, action: 'availability' })).status, 400);
  const messages = [{ role: 'user', content: '¿Qué cursos ofrecéis?' }];
  const res = await ask({ messages }, { GEMINI_API_KEY: 'test', AI: { run: async () => ({ choices: [{ message: { content: 'Cursos de IA' } }] }) } });
  assert.equal((await res.json()).source, 'workers-ai');
  assert.match((await (await ask({ messages })).json()).reply, /890/);
});

test('KIRA respects blocks, requires confirmation, and commits a released slot only if still available', async t => {
  let commits = 0;
  let notifications = 0;
  let occupied = false;
  let blocked = true;
  let conflict = false;
  const mail = [];
  let dispatch;
  let mailStatus;
  const waitUntil = task => { notifications++; dispatch = task; };
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    if (url.endsWith('/token')) return Response.json({ access_token: 'test' });
    const data = JSON.parse(opts.body);
    if (url.endsWith('/messages/send')) {
      const [headers, body] = Buffer.from(data.raw, 'base64url').toString().split('\r\n\r\n');
      mail.push({ headers, html: Buffer.from(body, 'base64').toString() });
      return Response.json({ id: 'sent' });
    }
    if (url.endsWith(':batchGet')) {
      const rows = data.documents.map(name => {
        if (name.includes('academy_slots/')) {
          return { found: { name, updateTime: 't1', fields: { status: { stringValue: occupied ? 'booked' : 'cancelled' } } } };
        }
        if (blocked && name.endsWith('_1000')) return { found: { name, fields: { status: { stringValue: 'blocked' } } } };
        return { missing: name };
      });
      if (data.newTransaction) rows.unshift({ transaction: 'tx' });
      return Response.json(rows);
    }
    if (url.endsWith(':rollback')) return Response.json({});
    assert.ok(url.endsWith(':commit'));
    if (data.writes.length === 1) {
      assert.deepEqual(data.writes[0].updateMask.fieldPaths, ['teamMail', 'clientMail']);
      mailStatus = data.writes[0].update.fields;
      return Response.json({});
    }
    assert.equal(data.transaction, 'tx');
    assert.equal(data.writes.length, 3);
    assert.deepEqual(data.writes[0].currentDocument, { updateTime: 't1' });
    assert.match(data.writes[1].update.name, /private_academy_bookings\/service_/);
    assert.equal(data.writes[1].update.fields.assistantReferral.stringValue, 'ChatGPT');
    assert.match(data.writes[2].update.name, /service_booking_limits/);
    if (conflict) return Response.json({ error: { status: 'ABORTED' } }, { status: 409 });
    commits++;
    return Response.json({});
  });

  const { action } = await (await ask({ action: 'availability' })).json();
  assert.ok(action.days.length);
  for (const day of action.days) {
    assert.ok([1, 2, 3, 4].includes(new Date(day.date).getUTCDay()));
    assert.ok(!day.slots.some(slot => slot.time === '10:00'));
  }
  const booking = { date: action.days[1].date, time: '10:00', name: 'Test', email: 'test@example.com', phone: '600000000', topic: 'Consulta' };
  const submit = (confirmed = true) => ask({
    assistantReferral: 'ChatGPT',
    action: 'book', booking, confirmed, messages: [{ role: 'user', content: 'Consulta de prueba privada' }],
  }, { GMAIL_SENDER: 'empresas@kreateia.com' }, waitUntil);
  assert.equal((await submit(false)).status, 400);
  assert.equal((await submit()).status, 409);
  blocked = false;
  occupied = true;
  assert.equal((await submit()).status, 409);
  occupied = false;
  conflict = true;
  assert.equal((await submit()).status, 409);
  assert.equal(notifications, 0);
  conflict = false;
  const result = await (await submit()).json();
  assert.equal(result.action.type, 'booking');
  assert.equal(commits, 1);
  assert.equal(notifications, 1);
  await dispatch;
  assert.equal(mail.length, 2);
  const internal = mail.find(m => m.headers.startsWith('To: empresas@kreateia.com\r\n'));
  const customer = mail.find(m => m.headers.startsWith('To: test@example.com\r\n'));
  assert.match(internal.html, /Consulta de prueba privada/);
  assert.match(internal.html, /ChatGPT/);
  assert.doesNotMatch(customer.html, /ChatGPT/);
  assert.match(internal.html, /usuariospriv\/#agenda/);
  assert.doesNotMatch(customer.html, /Consulta de prueba privada|usuariospriv/);
  assert.match(customer.html, /kreateia-email.png/);
  assert.match(customer.html, /calendar.google.com/);
  assert.match(customer.html, /10:00 h/);
  assert.match(customer.headers, /Reply-To: empresas@kreateia.com/);
  assert.equal(mailStatus.teamMail.stringValue, 'sent');
  assert.equal(mailStatus.clientMail.stringValue, 'sent');
  assert.ok(!JSON.stringify(result).includes(booking.phone));
  assert.ok(!JSON.stringify(result).includes('accessToken'));
});

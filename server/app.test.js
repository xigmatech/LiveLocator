process.env.DB_FILE = ':memory:';
const test = require('node:test');
const assert = require('node:assert');
const app = require('./src/app');

let base;
let server;
test.before(() => new Promise((r) => { server = app.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); }); }));
test.after(() => server.close());
const call = async (method, path, body, token) => {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

test('permission flow', async () => {
  const a = (await call('POST', '/auth/register', { email: 'a@x.com', password: 'secret1', name: 'Dad' })).body.token;
  const b = (await call('POST', '/auth/register', { email: 'b@x.com', password: 'secret1', name: 'Kid' })).body.token;
  await call('POST', '/location', { lat: 10, lng: 20 }, b);
  // A requests B, not yet approved => can't see
  const req = await call('POST', '/connections', { email: 'b@x.com' }, a);
  assert.equal(req.status, 201);
  assert.equal((await call('GET', '/locations', null, a)).body.people.length, 0);
  // B accepts
  const inc = (await call('GET', '/connections', null, b)).body.incoming;
  assert.equal(inc.length, 1);
  await call('POST', `/connections/${inc[0].id}/respond`, { accept: true }, b);
  const ppl = (await call('GET', '/locations', null, a)).body.people;
  assert.equal(ppl[0].lat, 10);
  // Direction: B can't see A
  assert.equal((await call('GET', '/locations', null, b)).body.people.length, 0);
  // B pauses sharing => coordinates hidden
  await call('PATCH', '/me', { sharingEnabled: false }, b);
  assert.equal((await call('GET', '/locations', null, a)).body.people[0].lat, null);
  // B revokes
  await call('DELETE', `/connections/${inc[0].id}`, null, b);
  assert.equal((await call('GET', '/locations', null, a)).body.people.length, 0);
});

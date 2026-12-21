import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {neonConfig} from '@neondatabase/serverless';
import {content, updateContent} from '../lib/db.js';
import {validateEntry} from '../lib/validation.js';
import session from '../api/session.js';
import contentHandler from '../api/content.js';
import mediaHandler from '../api/media.js';
import fileHandler, {createFileHandler} from '../api/file.js';
const db = new PGlite();
const token = 'test-only-admin-key-with-more-than-32-characters';
function response() {
  return {headers: {}, statusCode: 200, setHeader(k, v) {this.headers[k] = v;},
    status(n) {this.statusCode = n; return this;}, json(v) {this.body = v; return this;},
    redirect(n, url) {this.statusCode = n; this.url = url; return this;}};
}
function request(overrides = {}) {return {method: 'POST', headers: {}, ...overrides};}
const entry = (id, section = 'projects') => ({id, section, title: "Test ' title", body: 'Text', media: []});
before(async () => {
  process.env.PORTFOLIO_ADMIN_TOKEN = token;
  process.env.DATABASE_URL = 'postgresql://test:test@example.test/test';
  await db.exec(await readFile(new URL('../schema.sql', import.meta.url), 'utf8'));
  neonConfig.fetchFunction = async (_url, options) => {
    const body = JSON.parse(options.body);
    async function run(query) {
      const result = await db.query(query.query, query.params);
      return {fields: result.fields, rows: result.rows.map(row => result.fields.map(field => {
        const value = row[field.name];
        return value == null ? null : typeof value === 'object' ? JSON.stringify(value) : String(value);
      }))};
    }
    if (body.queries) {
      await db.exec('BEGIN');
      try {
        const results = [];
        for (const query of body.queries) results.push(await run(query));
        await db.exec('COMMIT');
        return Response.json({results});
      } catch (error) {await db.exec('ROLLBACK'); throw error;}
    }
    return Response.json(await run(body));
  };
});
after(async () => {await db.close(); neonConfig.fetchFunction = undefined;});

test('hosted publishing persists, updates in place, and unpublishes', async () => {
  await updateContent('publish', entry('a'));
  await updateContent('publish', entry('b'));
  await updateContent('publish', {...entry('a'), title: 'Changed'});
  assert.deepEqual((await content()).map(row => row.id), ['a', 'b']);
  assert.equal((await content())[0].title, 'Changed');
  await updateContent('unpublish', entry('a'));
  assert.deepEqual((await content()).map(row => row.id), ['b']);
});
test('replacing a profile preserves unrelated sections', async () => {
  await updateContent('publish', entry('profile-a', 'profile'));
  await updateContent('publish', entry('profile-b', 'profile'));
  const rows = await content();
  assert.equal(rows.filter(row => row.section === 'profile').length, 1);
  assert.ok(rows.some(row => row.id === 'b'));
  assert.ok(rows.some(row => row.id === 'profile-b'));
});
test('invalid entries and unsafe links are rejected', () => {
  for (const draft of [entry('', 'projects'), entry('x', 'bogus'), {...entry('x'), url: 'javascript:alert(1)'},
    {...entry('x'), body: 'a'.repeat(50001)}, {...entry('x'), media: [{id: '../../.env', name: 'secret'}]}]) {
    assert.throws(() => validateEntry({action: 'publish', draft}), {status: 400});
  }
  assert.throws(() => validateEntry({action: 'delete', draft: entry('x')}), {status: 400});
});
test('missing and incorrect credentials cannot sign in or publish', async () => {
  for (const authorization of ['', 'Bearer wrong', 'Basic wrong']) {
    const req = request({headers: {authorization, 'content-type': 'application/json'}, body: {action: 'publish', draft: entry('attack')}});
    for (const handler of [session, contentHandler]) {
      const res = response(); await handler(req, res); assert.equal(res.statusCode, 401);
    }
  }
  assert.ok(!(await content()).some(row => row.id === 'attack'));
});
test('credentials are checked without requiring database access', async () => {
  const res = response(); session(request({headers: {authorization: 'Bearer ' + token}}), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {authenticated: true});
});
test('public content is readable; authorized publishing validates JSON and persists', async () => {
  const get = response(); await contentHandler(request({method: 'GET'}), get);
  assert.equal(get.statusCode, 200); assert.ok(Array.isArray(get.body));
  const headers = {authorization: 'Bearer ' + token, 'content-type': 'application/json'};
  const bad = response(); await contentHandler(request({headers, body: '{'}), bad); assert.equal(bad.statusCode, 400);
  const good = response(); await contentHandler(request({headers, body: {action: 'publish', draft: entry('api')}}), good);
  assert.equal(good.statusCode, 200); assert.ok(good.body.some(row => row.id === 'api'));
});
test('upload token requests require authentication before issuing a token', async () => {
  process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_test_test';
  const res = response();
  await mediaHandler(request({body: {type: 'blob.generate-client-token', payload: {pathname: '00000000-0000-4000-8000-000000000000.jpg', multipart: false}}}), res);
  assert.equal(res.statusCode, 401);
});
test('unconfigured admin fails closed', () => {
  delete process.env.PORTFOLIO_ADMIN_TOKEN;
  const res = response(); session(request(), res); assert.equal(res.statusCode, 503);
  process.env.PORTFOLIO_ADMIN_TOKEN = token;
});
test('unpublished attachments and invalid filenames cannot be resolved', async () => {
  for (const id of ['../../.env', '00000000-0000-4000-8000-000000000000.jpg']) {
    const res = response(); await fileHandler(request({method: 'GET', query: {id}}), res);
    assert.equal(res.statusCode, 404);
  }
});

test('private media lookup resolves a published attachment from Postgres', async () => {
  const id = '00000000-0000-4000-8000-000000000000.mp4';
  await updateContent('publish', {...entry('video'), media: [{id, name: 'Video.mp4'}]});
  const handler = createFileHandler({headBlob: async () => ({size: 20})});
  const res = response();
  res.end = () => res;
  await handler(request({method: 'HEAD', query: {id}}), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['Content-Type'], 'video/mp4');
  await updateContent('unpublish', entry('video'));
  const missing = response();
  await handler(request({method: 'HEAD', query: {id}}), missing);
  assert.equal(missing.statusCode, 404);
});

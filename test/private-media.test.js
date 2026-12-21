import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createFileHandler} from '../api/file.js';

const id = '00000000-0000-4000-8000-000000000000.mp4';
const data = Buffer.alloc(6 * 1024 * 1024, 7);
let published = true;
let reads = [];
let metadataReads = 0;
const handler = createFileHandler({
  lookup: async requested => published && requested === id ? {id, name: 'Example résumé.mp4'} : undefined,
  headBlob: async () => {metadataReads++; return {size: data.length};},
  getBlob: async (_id, options) => {
    reads.push(options);
    let start = 0, end = data.length - 1;
    const headers = new Headers();
    if (options.headers?.Range) {
      [start, end] = options.headers.Range.slice(6).split('-').map(Number);
      headers.set('Content-Range', `bytes ${start}-${end}/${data.length}`);
    }
    return {headers, stream: new ReadableStream({start(controller) {
      // Multiple chunks also exercise the server's streaming path.
      for (let offset = start; offset <= end; offset += 65536) controller.enqueue(data.subarray(offset, Math.min(offset + 65536, end + 1)));
      controller.close();
    }})};
  },
});
const server = createServer(async (req, res) => {
  req.query = {id: new URL(req.url, 'http://localhost').searchParams.get('id')};
  res.status = code => {res.statusCode = code; return res;};
  res.json = value => {res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(value));};
  await handler(req, res);
});
let url;
before(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}/?id=${id}`;
});
after(async () => {await new Promise(resolve => server.close(resolve));});

test('private media streams more than 4.5 MB without a Blob redirect or token disclosure', async () => {
  const res = await fetch(url);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('location'), null);
  assert.equal(res.headers.get('content-type'), 'video/mp4');
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  assert.match(res.headers.get('content-disposition'), /^inline; filename\*=UTF-8''Example%20r%C3%A9sum%C3%A9.mp4$/);
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), data);
  assert.equal(reads.at(-1).access, 'private');
});
test('video byte ranges return just the requested bytes with status 206', async () => {
  for (const [range, start, end] of [['bytes=10-29', 10, 29], ['bytes=-15', data.length - 15, data.length - 1], ['bytes=6291450-', 6291450, data.length - 1]]) {
    const res = await fetch(url, {headers: {Range: range}});
    assert.equal(res.status, 206);
    assert.equal(res.headers.get('content-range'), `bytes ${start}-${end}/${data.length}`);
    assert.equal(Number(res.headers.get('content-length')), end - start + 1);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), data.subarray(start, end + 1));
  }
});
test('HEAD returns metadata without retrieving the private file body', async () => {
  const count = reads.length;
  const res = await fetch(url, {method: 'HEAD'});
  assert.equal(res.status, 200);
  assert.equal(Number(res.headers.get('content-length')), data.length);
  assert.equal((await res.arrayBuffer()).byteLength, 0);
  assert.equal(reads.length, count);
});
test('invalid or unsatisfiable ranges fail without retrieving file bodies', async () => {
  const count = reads.length;
  for (const range of ['bytes=99999999-', 'bytes=20-10', 'bytes=-0', 'bytes=0-1,3-4', 'not-a-range']) {
    const res = await fetch(url, {headers: {Range: range}});
    assert.equal(res.status, 416);
    assert.equal(res.headers.get('content-range'), `bytes */${data.length}`);
    await res.arrayBuffer();
  }
  assert.equal(reads.length, count);
});
test('unpublishing denies subsequent reads, ranges and HEAD before touching storage', async () => {
  published = false;
  const count = metadataReads;
  for (const options of [{}, {headers: {Range: 'bytes=0-9'}}, {method: 'HEAD'}]) {
    const res = await fetch(url, options);
    assert.equal(res.status, 404);
    await res.arrayBuffer();
  }
  assert.equal(metadataReads, count);
});
test('published documents download under their original filename', async () => {
  const docId = id.replace('.mp4', '.pdf');
  const docHandler = createFileHandler({
    lookup: async () => ({id: docId, name: 'My résumé.pdf'}),
    headBlob: async () => ({size: 3}),
    getBlob: async () => ({headers: new Headers(), stream: new ReadableStream({start(c) {c.enqueue(new Uint8Array([1, 2, 3])); c.close();}})}),
  });
  // Use the same real HTTP response path for a download.
  const docServer = createServer(async (req, res) => {
    req.query = {id: docId};
    res.status = code => {res.statusCode = code; return res;};
    res.json = value => res.end(JSON.stringify(value));
    await docHandler(req, res);
  });
  await new Promise(resolve => docServer.listen(0, '127.0.0.1', resolve));
  try {
    const res = await fetch(`http://127.0.0.1:${docServer.address().port}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    assert.match(res.headers.get('content-disposition'), /^attachment; filename\*=UTF-8''My%20r%C3%A9sum%C3%A9.pdf$/);
    assert.equal((await res.arrayBuffer()).byteLength, 3);
  } finally {await new Promise(resolve => docServer.close(resolve));}
});

import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {put} from '@vercel/blob';
import {updateContent} from '../lib/db.js';
import {validateEntry, mediaLimit, mediaTypes} from '../lib/validation.js';
const [input, mediaDirectory] = process.argv.slice(2);
if (!input || !mediaDirectory || !process.env.DATABASE_URL || !process.env.BLOB_READ_WRITE_TOKEN) {
  console.error('Usage: set DATABASE_URL and BLOB_READ_WRITE_TOKEN, then node scripts/import-local.mjs <content.json> <media-directory>');
  process.exit(1);
}
const entries = JSON.parse(await readFile(input, 'utf8'));
if (!Array.isArray(entries)) throw new Error('Content must be an array.');
// Validate the entire backup before making remote changes.
const files = new Map();
const prepared = [];
for (const entry of entries) {
  const media = [];
  if (entry.media != null && !Array.isArray(entry.media)) throw new Error('Invalid media array.');
  for (const file of entry.media ?? []) {
    if (!file || !/^[a-f0-9]{32}\.[a-z0-9]+$/.test(file.id)) throw new Error('Invalid local media ID.');
    const extension = file.id.split('.').pop();
    if (!mediaTypes[extension]) throw new Error('Unsupported attachment.');
    if (!files.has(file.id)) {
      const bytes = await readFile(join(mediaDirectory, file.id));
      if (!bytes.length || bytes.length > mediaLimit) throw new Error('Invalid attachment size.');
      files.set(file.id, {id: randomUUID() + '.' + extension, bytes, extension});
    }
    media.push({id: files.get(file.id).id, name: file.name});
  }
  prepared.push(validateEntry({action: 'publish', draft: {...entry, media}}));
}
for (const file of files.values()) {
  await put(file.id, file.bytes, {access: 'private', contentType: mediaTypes[file.extension],
    addRandomSuffix: false, allowOverwrite: false, multipart: file.bytes.length > 5 * 1024 * 1024});
}
for (const entry of prepared) await updateContent('publish', entry);
console.log(`Imported ${prepared.length} entries and ${files.size} attachments.`);

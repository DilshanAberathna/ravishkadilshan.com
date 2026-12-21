export const mediaTypes = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', webm: 'video/webm', pdf: 'application/pdf', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain', odt: 'application/vnd.oasis.opendocument.text',
};
export const mediaLimit = 50 * 1024 * 1024;
export const validMediaId = id => typeof id === 'string' && /^[a-f0-9-]{36}\.[a-z0-9]+$/.test(id)
  && Boolean(mediaTypes[id.split('.').pop()]);
const sections = new Set(['profile', 'projects', 'blogs', 'writeups', 'achievements', 'career', 'background', 'toolkit', 'github', 'contact', 'sections']);
export function validateEntry(payload) {
  const invalid = () => { throw Object.assign(new Error('Invalid portfolio entry.'), {status: 400}); };
  if (!payload || !['publish', 'unpublish'].includes(payload.action) || !payload.draft || typeof payload.draft !== 'object') invalid();
  const fields = {id: 100, section: 30, title: 120, body: 50000, url: 2048, platform: 40, role: 120, github: 300};
  const entry = {};
  for (const [key, limit] of Object.entries(fields)) {
    const value = payload.draft[key] ?? '';
    if (typeof value !== 'string' || value.length > limit) invalid();
    entry[key] = value;
  }
  if (!sections.has(entry.section) || !entry.id || !entry.title.trim()) invalid();
  if (entry.section === 'sections' && !/^[a-zA-Z0-9-]+$/.test(entry.id)) invalid();
  if (entry.section === 'writeups' && !['Hack The Box', 'TryHackMe'].includes(entry.platform)) invalid();
  for (const key of ['url', 'github']) {
    if (!entry[key]) continue;
    try { if (!['https:', 'http:'].includes(new URL(entry[key]).protocol)) invalid(); } catch { invalid(); }
  }
  const media = payload.draft.media ?? [];
  if (!Array.isArray(media) || media.length > 20) invalid();
  entry.media = media.map(item => {
    if (!item || !validMediaId(item.id) || typeof item.name !== 'string' || !item.name.length || item.name.length > 255) invalid();
    return {id: item.id, name: item.name};
  });
  return entry;
}

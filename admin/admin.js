import {mediaTypes, mediaLimit} from '../lib/validation.js';
import {createAuthClient} from 'better-auth/client';
import {twoFactorClient} from 'better-auth/client/plugins';
import {passkeyClient} from '@better-auth/passkey/client';
import QRCode from 'qrcode';
const authClient = createAuthClient({plugins: [passkeyClient(), twoFactorClient()]});
const localServer = ['127.0.0.1', 'localhost'].includes(location.hostname);
const loginPanel = document.querySelector('#login-panel');
const workspace = document.querySelector('.admin-grid');
const securityPanel = document.querySelector('#security-panel');
const loginMessage = document.querySelector('#login-status');
const securityMessage = document.querySelector('#security-status');
const logout = document.querySelector('#sign-out');
let access = {};
let authAvailable = false;
const codeForm = document.querySelector('#totp-form');
const codeInput = codeForm.elements.namedItem('code');
const verifyButton = codeForm.querySelector('button');
function updateCodeProgress() {
  const length = codeInput.value.length;
  document.querySelector('#code-progress').value = length;
  document.querySelector('#code-count').textContent = length + ' / 6';
  verifyButton.disabled = length !== 6 || verifyButton.hasAttribute('aria-busy');
}
codeInput.addEventListener('input', () => {
  codeInput.value = codeInput.value.replace(/[^0-9]/g, '');
  updateCodeProgress();
});
codeInput.addEventListener('paste', event => {
  const pasted = event.clipboardData?.getData('text').trim();
  if (!pasted || !/^\d{3}[ -]?\d{3}$/.test(pasted)) return;
  event.preventDefault();
  codeInput.value = pasted.replace(/\D/g, '');
  updateCodeProgress();
});
const retryLogin = document.querySelector('#retry-login');
function availability(ready) {
  authAvailable = ready;
  loginPanel.querySelector('#google-login').disabled = !ready;
  loginPanel.querySelector('#passkey-login').disabled = !ready || !window.PublicKeyCredential;
}
function lockEditor() {
  document.body.dataset.authState = 'signed-out';
  workspace.hidden = true;
  loginPanel.hidden = false;
  securityPanel.hidden = true;
}
async function refreshAccess() {
  if (localServer) {
    document.body.dataset.authState = 'ready';
    workspace.hidden = false;
    loginPanel.hidden = true;
    securityPanel.hidden = true;
    logout.hidden = true;
    return;
  }
  try {
    const response = await fetch('/api/session', {cache: 'no-store'});
    if (!response.ok) {
      throw new Error(response.status === 503
        ? 'Sign-in setup is incomplete. Google authentication must be configured before you can continue.'
        : 'Sign-in is temporarily unavailable. Please try again.');
    }
    access = await response.json();
    availability(true);
    retryLogin.hidden = true;
    loginMessage.textContent = '';
    if (access.origin && access.origin !== location.origin) {
      location.replace(access.origin + '/admin/');
      return;
    }
    loginPanel.hidden = access.authenticated;
    logout.hidden = !access.authenticated;
    const ready = access.verified && access.authenticator;
    workspace.hidden = !ready;
    document.querySelector('#register-key').hidden = !ready || !window.PublicKeyCredential;
    securityPanel.hidden = !access.authenticated || ready;
    document.body.dataset.authState = ready ? 'ready' : access.authenticated ? 'verify' : 'signed-out';
    document.querySelector('#enable-authenticator').hidden = access.authenticator;
    document.querySelector('#totp-form').hidden = !access.authenticator || ready;
    document.querySelector('#factor-summary').textContent = access.authenticator
      ? 'Enter the six-digit code from Google Authenticator to open your workspace.'
      : 'Connect Google Authenticator to verify this sign-in and future visits.';
    if (ready) await loadPublished();
  } catch (error) {
    lockEditor();
    availability(false);
    document.body.dataset.authState = 'error';
    retryLogin.hidden = false;
    loginMessage.textContent = error.message;
  }
}
async function action(button, callback, message = securityMessage) {
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  message.textContent = '';
  try {await callback();}
  catch (error) {message.textContent = error.message || 'Authentication failed. Please try again.';}
  finally {
    button.removeAttribute('aria-busy');
    if (button === verifyButton) updateCodeProgress();
    else button.disabled = button.matches('#google-login, #passkey-login') && !authAvailable;
  }
}
retryLogin.addEventListener('click', () => action(retryLogin, refreshAccess, loginMessage));
function checked(result) {
  if (result.error) {
    const error = result.error;
    const message = error.status === 503
      ? 'Sign-in setup is incomplete. Please finish configuring Google authentication.'
      : error.message || 'Could not sign in. Please try again.';
    throw new Error(message);
  }
  return result.data;
}
document.querySelector('#passkey-login').addEventListener('click', event => action(event.currentTarget, async () => {
  loginMessage.textContent = 'Follow the prompt on your device or security key.';
  const result = await authClient.signIn.passkey();
  if (result.error) throw new Error('Security key sign-in did not finish. Try again or continue with Google.');
  await refreshAccess();
}, loginMessage));
const keyStatus = document.querySelector('#key-status');
document.querySelector('#register-key').addEventListener('click', event => action(event.currentTarget, async () => {
  keyStatus.textContent = 'Follow the registration prompt on your device.';
  checked(await authClient.passkey.addPasskey({name: 'Portfolio admin'}));
  keyStatus.textContent = 'Key registered. Use it the next time you sign in.';
}, keyStatus));
document.querySelector('#google-login').addEventListener('click', event => action(event.currentTarget, async () => {
  loginMessage.textContent = 'Opening Google sign-in…';
  checked(await authClient.signIn.social({provider: 'google', callbackURL: '/admin/'}));
}, loginMessage));
document.querySelector('#enable-authenticator').addEventListener('click', event => action(event.currentTarget, async () => {
  const button = event.currentTarget;
  securityMessage.textContent = 'Preparing your setup code…';
  const data = checked(await authClient.twoFactor.enable({method: 'totp'}));
  const uri = new URL(data.totpURI);
  document.querySelector('#totp-secret').textContent = uri.searchParams.get('secret');
  document.querySelector('#totp-qr').src = await QRCode.toDataURL(data.totpURI);
  document.querySelector('#totp-enrollment').hidden = false;
  document.querySelector('#totp-form').hidden = false;
  button.hidden = true;
  document.querySelector('#totp-form input').focus();
  securityMessage.textContent = 'Scan this QR code with Google Authenticator, then enter its six-digit code. Keep the setup key private.';
}));
document.querySelector('#totp-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  action(form.querySelector('button'), async () => {
    const code = form.elements.namedItem('code').value.trim();
    securityMessage.textContent = 'Checking your code…';
    checked(await authClient.twoFactor.verifyTotp({code, trustDevice: false}));
    form.reset();
    updateCodeProgress();
    document.querySelector('#totp-enrollment').hidden = true;
    document.querySelector('#totp-qr').removeAttribute('src');
    document.querySelector('#totp-secret').textContent = '';
    await refreshAccess();
  });
});
logout.addEventListener('click', event => action(event.currentTarget, async () => {
  checked(await authClient.signOut());
  location.reload();
}));
const sections = {
  sections: ['Custom sections', 'Section name (also used in navigation)', 'Section content', 'Optional link URL'],
  profile: ['Profile', 'Name', 'Bio', 'Profile URL'],
  projects: ['Projects', 'Project title', 'Project details', 'Project URL'],
  blogs: ['Blogs', 'Post title', 'Post content', 'Article URL'],
  writeups: ['Writeups', 'Writeup title', 'Walkthrough', 'Reference URL'],
  achievements: ['Achievements', 'Achievement title', 'Details', 'Evidence URL'],
  career: ['Work (job experience)', 'Role or position', 'Company, dates, and responsibilities', 'Reference URL'],
  toolkit: ['Skills', 'Skill or tool', 'Details', 'Reference URL'],
  contact: ['Contact', 'Contact heading', 'Contact message', 'Contact URL'],
  background: ['Education', 'Entry title', 'Education or credential details', 'Reference URL'],
  github: ['GitHub', 'Repository or activity title', 'Details', 'Repository URL'],
};
const storageKey = 'rd-portfolio-admin-drafts-v1';
const editor = document.querySelector('#editor');
const draftPreview = document.querySelector('#draft-preview');
function updateDraftPreview() {
  draftPreview.querySelector('h3').textContent = editor.elements.title.value.trim() || 'Untitled draft';
  draftPreview.querySelector('p').textContent = editor.elements.body.value.trim() || 'Your draft text will appear here.';
}
draftPreview.addEventListener('toggle', updateDraftPreview);
editor.addEventListener('input', () => {
  if (draftPreview.open) updateDraftPreview();
});
const entries = document.querySelector('#entries');
const status = document.querySelector('#status');
const deleteButton = document.querySelector('#delete-entry');
let drafts = [];
try { drafts = JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch {}
if (!Array.isArray(drafts)) drafts = [];
let section = 'profile';
let activeId = null;
let published = [];
const unpublish = document.querySelector('#unpublish-entry');

const mediaInput = document.querySelector('#media-input');
const mediaList = document.querySelector('#media-list');
let media = [];
let editorRevision = 0;
let uploading = false;

function renderMedia() {
  mediaList.replaceChildren(...media.map(item => {
    const row = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = item.name;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove ' + item.name);
    remove.addEventListener('click', () => {
      media = media.filter(file => file.id !== item.id);
      renderMedia();
    });
    row.append(name, remove);
    return row;
  }));
}

document.querySelector('#add-media').addEventListener('click', () => mediaInput.click());
mediaInput.addEventListener('change', async () => {
  const files = [...mediaInput.files];
  mediaInput.value = '';
  if (!files.length || uploading) return;
  if (media.length + files.length > 20) {
    status.textContent = 'You can attach up to 20 files per entry.';
    return;
  }
  const revision = editorRevision;
  let failed = 0;
  uploading = true;
  status.textContent = 'Uploading media…';
  try {
    for (const file of files) {
      if (revision !== editorRevision) break;
      try {
        let attachment;
        if (localServer) {
          const response = await fetch('../api/media?name=' + encodeURIComponent(file.name), {
            method: 'POST', headers: {'Content-Type': 'application/octet-stream'}, body: file,
          });
          if (!response.ok) throw new Error('Upload failed');
          attachment = await response.json();
        } else {
          const extension = file.name.split('.').pop().toLowerCase();
          if (!mediaTypes[extension] || !file.size || file.size > mediaLimit) throw new Error('Invalid file');
          const id = crypto.randomUUID() + '.' + extension;
          const {upload} = await import('@vercel/blob/client');
          const blob = await upload(id, file, {
            access: 'private', handleUploadUrl: '/api/media',
            contentType: mediaTypes[extension], multipart: file.size > 5 * 1024 * 1024,
          });
          attachment = {id: blob.pathname, name: file.name};
        }
        if (revision === editorRevision) media.push(attachment);
      } catch {
        failed++;
      }
    }
  } finally {
    uploading = false;
    if (revision === editorRevision) {
      renderMedia();
      status.textContent = failed ? failed + ' file(s) failed to upload. Check the format and size.' : 'Media attached. Save or publish this entry.';
    }
  }
});

function openDraft(draft) {
  editorRevision++;
  media = [...(draft?.media ?? [])];
  renderMedia();
  editor.reset();
  activeId = draft?.id ?? null;
  if (draft) {
    for (const field of ['title', 'body', 'url', 'platform', 'role', 'github']) {
      if (draft[field]) editor.elements.namedItem(field).value = draft[field];
    }
  }
  updateDraftPreview();
  const isPublished = published.some(item => item.id === activeId);
  deleteButton.hidden = !draft || isPublished;
  unpublish.hidden = !isPublished;
  status.textContent = '';
  renderEntries();
}

function renderEntries() {
  const items = sectionEntries();
  document.querySelector('#empty').hidden = items.length > 0;
  entries.replaceChildren(...items.map(draft => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = draft.title + (published.some(item => item.id === draft.id) ? ' · Published' : ' · Draft');
    if (draft.id === activeId) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => openDraft(draft));
    item.append(button);
    return item;
  }));
}

function openSection() {
  const hash = location.hash.slice(1);
  section = Object.hasOwn(sections, hash) ? hash : 'profile';
  const [heading, title, body, link] = sections[section];
  document.querySelector('#entries-title').textContent = heading;
  document.querySelector('#title-label').textContent = title;
  document.querySelector('#body-label').textContent = body;
  document.querySelector('#link-label').textContent = link;
  document.querySelector('#platform-field').hidden = section !== 'writeups';
  document.querySelectorAll('.admin-nav a').forEach(anchor => {
    if (anchor.hash === '#' + section) anchor.setAttribute('aria-current', 'page');
    else anchor.removeAttribute('aria-current');
  });
  document.querySelector('.media-help').textContent = section === 'profile'
    ? 'The first image appears in the homepage hero portrait. The first PDF or document becomes the downloadable résumé. Up to 50 MB per file.'
    : 'Images, MP4 or WebM videos, PDFs, and documents. Up to 50 MB per file.';
  document.querySelector('#github-field').hidden = section !== 'profile';
  document.querySelector('#role-field').hidden = section !== 'profile';
  openDraft(section === 'sections' ? null : sectionEntries()[0]);
  document.querySelector('#new-entry').textContent = section === 'sections' ? '+ Add section' : '+ New draft';
}

function save(next) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
    drafts = next;
    return true;
  } catch {
    status.textContent = 'Could not save drafts in this browser.';
    return false;
  }
}

function sectionEntries() {
  return [...drafts, ...published.filter(item => !drafts.some(draft => draft.id === item.id))]
    .filter(item => item.section === section);
}

async function updatePublication(action, draft) {
  const response = await fetch('../api/content', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({action, draft}),
  });
  if (response.status === 401 || response.status === 403) { lockEditor(); await refreshAccess(); }
  if (!response.ok) throw new Error('Publishing request failed.');
  published = await response.json();
}

editor.addEventListener('submit', async event => {
  event.preventDefault();
  if (uploading) {
    status.textContent = 'Wait for uploads to finish before saving.';
    return;
  }
  const fields = new FormData(editor);
  const title = fields.get('title').trim();
  if (!title) {
    status.textContent = 'Enter a title before saving.';
    return;
  }
  const draft = {
    id: activeId ?? crypto.randomUUID(),
    section,
    title,
    body: fields.get('body').trim(),
    media: [...media],
    url: fields.get('url').trim(),
    role: section === 'profile' ? fields.get('role').trim() : '',
    github: section === 'profile' ? fields.get('github').trim() : '',
    platform: section === 'writeups' ? fields.get('platform') : '',
  };
  if (save([...drafts.filter(item => item.id !== draft.id), draft])) {
    openDraft(draft);
    status.textContent = 'Draft saved in this browser.';
    if (event.submitter?.id === 'publish-entry') {
      const button = event.submitter;
      button.disabled = true;
      try {
        await updatePublication('publish', draft);
        if (activeId === draft.id) {
          openDraft(draft);
          status.textContent = 'Published to your portfolio.';
        } else renderEntries();
      } catch {
        if (activeId === draft.id) status.textContent = 'Draft saved. Publishing failed. Check your sign-in, links, and deployment settings.';
      } finally {
        button.disabled = false;
      }
    }
  }
});

document.querySelector('#new-entry').addEventListener('click', () => {
  openDraft(null);
  editor.elements.namedItem('title').focus();
});
deleteButton.addEventListener('click', () => {
  if (confirm('Delete this local draft?') && save(drafts.filter(draft => draft.id !== activeId))) {
    openDraft(null);
    status.textContent = 'Draft deleted.';
  }
});
unpublish.addEventListener('click', async () => {
  const draft = published.find(item => item.id === activeId);
  if (!draft || !confirm('Remove this entry from the portfolio?')) return;
  unpublish.disabled = true;
  try {
    if (!drafts.some(item => item.id === draft.id) && !save([...drafts, draft])) return;
    await updatePublication('unpublish', draft);
    if (activeId === draft.id) {
      openDraft(drafts.find(item => item.id === draft.id));
      status.textContent = 'Unpublished. Your draft is still available.';
    } else renderEntries();
  } catch {
    status.textContent = 'Could not unpublish this entry.';
  } finally {
    unpublish.disabled = false;
  }
});
window.addEventListener('hashchange', openSection);
async function loadPublished() {
  try {
    const response = await fetch('../api/content', {cache: 'no-store'});
    if (!response.ok) throw new Error();
    published = await response.json();
    openSection();
  } catch { status.textContent = 'Published content is unavailable. Check the server or database setup.'; }
}
refreshAccess();
openSection();

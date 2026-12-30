import {cp, mkdir, rm} from 'node:fs/promises';
import {build} from 'esbuild';
await rm('public', {recursive: true, force: true});
await mkdir('public', {recursive: true});
for (const path of ['index.html', 'style.css', 'app.js', 'theme.js', 'published.js', 'assets', 'admin', 'notes']) {
  await cp(path, 'public/' + path, {recursive: true});
}
await build({entryPoints: ['admin/admin.js'], outfile: 'public/admin/admin.js', bundle: true, minify: true, platform: 'browser', target: 'es2022'});

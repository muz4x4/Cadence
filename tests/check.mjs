// Release checks: the page's script parses, and its version matches version.json (or the update check misleads people).
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), problems = [];
for (const dir of ['', 'beta/']) {
  const html = read(dir + 'index.html'), ver = /const VERSION='([^']+)'/.exec(html)[1], json = JSON.parse(read(dir + 'version.json')).version;
  if (ver !== json) problems.push(`${dir}index.html is ${ver} but ${dir}version.json is ${json}`);
  for (const m of html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)) try { new Function(m[1]); } catch (e) { problems.push(`${dir}index.html: ${e.message}`); }
  console.log(`${dir || 'main'}: ${ver}`);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

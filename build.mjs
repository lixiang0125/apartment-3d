import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
  legalComments: 'inline',
  loader: { '.jpg': 'dataurl', '.glb': 'dataurl' },
});
const iconDir = 'node_modules/@phosphor-icons/web/src/regular/';
const iconCss = await readFile(iconDir + 'style.css', 'utf8');
const iconFont = await readFile(iconDir + 'Phosphor.woff2');
const glyphs = [...iconCss.matchAll(/\.ph\.ph-[a-z0-9-]+:before\s*\{[^}]+\}/g)].map(match => match[0]).join('');
if (!glyphs) throw new Error('Phosphor icon definitions missing');
const icons = '@font-face{font-family:Phosphor;src:url(data:font/woff2;base64,' + iconFont.toString('base64') +
  ') format("woff2");font-display:block}.ph{font-family:Phosphor!important;font-style:normal}' + glyphs;
const style = icons + await readFile('src/style.css', 'utf8');
const template = await readFile('src/page.html', 'utf8');
const plan = await readFile('src/media/plan.jpg');
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
await writeFile('户型导览.html', template
  .replace('__PLAN_IMAGE__', () => 'data:image/jpeg;base64,' + plan.toString('base64'))
  .replace('<!-- style -->', () => '<style>' + style + '</style>')
  .replace('<!-- script -->', () => '<script>' + script + '</script>'));

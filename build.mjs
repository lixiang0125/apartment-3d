import { splitModel } from './scripts/offline-model.mjs';
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const {model,images,hints}=splitModel(await readFile('src/media/apartment-fittings.glb'));
const result = await build({
  define:{__APARTMENT_PROGRAMS__:JSON.stringify(hints)},
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
  legalComments: 'inline',
  plugins: [{
    name: 'reference-frames',
    setup(build) {
      build.onResolve({ filter: /^frames:/ }, ({ path }) => ({ path, namespace: 'frames' }));
      build.onLoad({ filter: /.*/, namespace: 'frames' }, ({ path }) => {
        const [, set, list] = path.split(':');
        const keys = list.split(',');
        const imports = keys.map((key, i) => `import f${i} from "./${set}-${key.replace('.', '-')}.jpg";`);
        return { resolveDir: resolve('src/media'), contents: imports.join('\n') +
          `export default {${keys.map((key,i)=>`"${key}":f${i}`).join(',')}};` };
      });
    },
  }],
  loader: { '.jpg': 'dataurl' },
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
const probe = await readFile('src/media/room-environment.rgba16f.gz');
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const page = template
  .replace('__PLAN_IMAGE__', () => 'data:image/jpeg;base64,' + plan.toString('base64'))
  .replace('<!-- style -->', () => '<style>' + style + '</style>')
  .replace('<!-- script -->', () => '<script>' + script + '</script>');
const block=(id,data)=>'<script type="application/octet-stream" id="'+id+'">'+data.toString('base64')+'</script>\n';
await writeFile('户型导览.html', page.replace('</body>', () =>
  block('apartment-data',gzipSync(model,{level:6}))+block('room-probe',probe)+
  '<script>document.dispatchEvent(new Event("apartment-archives"))</script>\n'+
  images.map((bytes,i)=>{
    const id='apartment-images-'+(i+1);
    return block(id,bytes)+'<script id="'+id+'-ready">document.dispatchEvent(new Event("'+id+'"))</script>\n';
  }).join('')+'</body>'));

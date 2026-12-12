import { packLayouts } from './scripts/layout-assets.mjs';
import { layouts } from './src/plan.js';
import { referenceSets } from './src/reference-sets.js';
import { finishes } from './src/finishes.js';
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const {catalog,models}=await packLayouts(layouts,finishes,file=>readFile(resolve('src/media',file)));
const result = await build({
  define:{__APARTMENT_CATALOG__:JSON.stringify(catalog)},
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
  legalComments: 'inline',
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
// Keep large originals out of the JS parser and off the model loading path.
const photos=new Set();
for(const {referenceSet:key} of layouts) {
  if(!key) continue;
  const {plan,photos:stills,video,extra}=referenceSets[key];
  for(const path of [plan,...Object.values(stills).map(([path])=>path),...Object.values(video),...Object.values(extra)]) {
    if(!/^[a-z0-9_/-]+\.jpg$/i.test(path)) throw Error('Invalid reference path '+path);
    photos.add(path);
  }
}
const probe = await readFile('src/media/room-environment.rgba16f.gz');
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const block=(id,data)=>'<script type="application/octet-stream" id="'+id+'">'+data.toString('base64')+'</script>\n';
const originals=await Promise.all([...photos].map(async file=>
  block('photo-'+file,await readFile(resolve('src/media',file)))));
const page = template
  .replace('<!-- style -->', () => '<style>' + style + '</style>')
  .replace('<!-- script -->', () => originals.join('') + '<script>' + script + '</script>');
await writeFile('户型导览.html', page.replace('</body>', () =>
  models.map(({prefix,geometry})=>block(prefix+'apartment-data',geometry)).join('')+block('room-probe',probe)+
  '<script>document.dispatchEvent(new Event("apartment-archives"))</script>\n'+
  models.flatMap(({prefix,images})=>images.map((bytes,i)=>{
    const id=prefix+'apartment-images-'+(i+1);
    return block(id,bytes)+'<script id="'+id+'-ready">document.dispatchEvent(new Event("'+id+'"))</script>\n';
  })).join('')+'</body>'));

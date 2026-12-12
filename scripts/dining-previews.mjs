// Compose a contact sheet from check-interiors.mjs camera captures.
// Run with node scripts/dining-previews.mjs <capture directory> [output directory].
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {withChrome} from './chrome.mjs';

const [input,out='previews']=process.argv.slice(2);
if(!input) throw Error('请指定 check-interiors.mjs 生成的截图目录');
await mkdir(out,{recursive:true});
const styles=[
  ['french','法式','直边高柜 · 横向玻璃格 · 藤编双抽屉','椭圆石桌 · 藤背餐椅 · 软包卡座'],
  ['italian','意式','开放层架 · 胡桃木格栅 · 单片钢板桌脚','深色石桌 · 鞍皮椅 · 皮革长凳'],
  ['luxe','轻奢','圆镜与玻璃塔柜 · 黄铜鼓座 · 绗缝椅','浅色石桌 · 竖纹金属底座 · 贝壳椅'],
];
const layouts=[
  ['pulled','内嵌餐桌 · 外移后','两人餐桌　 /　柜宽 149 cm · 深 45 cm　 /　桌面 161 × 78 cm　 /　嵌入 16.5 cm'],
  ['long','纵向餐桌','西侧柜宽 155 cm · 深 45 cm　 /　桌面约 161 × 88 cm　 /　东侧设卡座'],
];
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{background:#f6f4ed;color:#202e29;font-family:"PingFang SC",sans-serif;padding:42px 46px 30px}
header,footer{display:flex;justify-content:space-between;align-items:baseline}
header{border-bottom:2px solid #2a4338;padding-bottom:23px;margin-bottom:26px}
h1{font-weight:600;font-size:43px;letter-spacing:.02em}
h1 span{font-size:26px;color:#637066;font-weight:500;margin-right:24px}
main{display:grid;gap:20px}article{min-width:0}
h2{font-size:27px;line-height:40px;font-weight:600}p,header div,footer{font-size:19px;color:#46534c}
p{line-height:34px}img{display:block;width:100%;height:auto;margin-top:14px}
footer{margin-top:26px;border-top:1px solid #b4baaf;padding-top:17px}
</style><body>`;
await withChrome(async({send,evaluate})=>{
  await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1700,deviceScaleFactor:1,mobile:false});
  async function sheet(id,name,detail,columns,caption) {
    const cards=await Promise.all(columns.map(async([title,copy,...views])=>{
      const images=await Promise.all(views.map(async view=>{
        const bytes=await readFile(join(input,view+'.jpg'));
        return '<img src="data:image/jpeg;base64,'+bytes.toString('base64')+'">';
      }));
      return '<article><h2>'+title+'</h2><p>'+copy+'</p>'+images.join('')+'</article>';
    }));
    const html=page+'<header><h1><span>2 栋 03 户型</span>'+name+'</h1><div>'+detail+'</div></header>'+
      '<main style="grid-template-columns:repeat('+columns.length+',1fr)">'+cards.join('')+'</main>'+
      '<footer><span>'+caption+'</span><span>三维模型截图　 /　尺寸为方案估算，请现场复尺</span></footer>';
    await evaluate('document.open();document.write('+JSON.stringify(html)+');document.close();true');
    const height=await evaluate('Promise.all(Array.from(document.images,im=>im.decode())).then(()=>document.body.offsetHeight)');
    const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:95,clip:{x:0,y:0,width:1920,height,scale:1}});
    await writeFile(join(out,'dining-'+id+'.jpg'),Buffer.from(data,'base64'));
  }
  for(const [key,name,detail] of layouts) {
    const nested=key==='pulled';
    await sheet(key,name,detail,styles.map(([id,title,a,b])=>
      [title,nested?a:b,id+'-'+key,id+(nested?'-pulled-cabinet':'-west')]),
      '上排从客厅看餐厨　 /　下排看'+(nested?'短墙一体柜':'西侧餐边柜')+'　 /　每排使用同一机位');
  }
  await sheet('footprint','餐厨布局对照','法式方案　 /　双人对坐　 /　柜深 45 cm　 /　同一机位及比例',[
    ['内嵌原位','桌边距半岛约 61 cm，北排椅背到半岛约 32 cm。','french-nested','french-plan-nested'],
    ['餐桌外移 12 cm · 向客厅移 8 cm','桌边距半岛约 69 cm，北排椅背到半岛约 40 cm。','french-pulled','french-plan-pulled'],
  ],'俯视图上方为厨房，左侧为入户通道，右下方通往卧室');
});

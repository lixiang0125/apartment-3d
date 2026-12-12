const frames=(prefix,times)=>Object.fromEntries(times.map(time=>
  [time,prefix+'-'+String(time).replace('.','-')+'.jpg']));
const video=frames('frame',[10,11,14,17,24.5,25,30,41,47,49,53,57,65,66,68,82,92]);
const extra=frames('alt',[7,10,16,18,19,21,22,25,26,29,30,32,33,34,36,37,38,39,41,42.6,43,46,52,54,55,57,58,59,61,63,64]);

const photos={
  living:['ref-living-room.jpg','客厅实拍','img_20261205_155945.HEIC'],
  wall:['ref-tv-wall.jpg','电视背景墙实拍','IMG_7195.JPG'],
};
const extraLabels={
  7:'玄关',10:'厨房',16:'客厅',18:'阳台单椅与边几',19:'阳台',21:'沙发旁书柜与绿植',22:'客餐厅反向',
  25:'餐厅与长凳',26:'餐桌与靠墙长凳',29:'公卫门口看过道',30:'卧室过道',
  32:'公卫门口',33:'公卫镜柜和淋浴',34:'公卫',36:'多功能房和主卧门口',37:'多功能房',38:'多功能房挂衣区',39:'多功能房地台',
  41:'次卧窗边卧榻',43:'次卧与书桌',46:'主卧与主卫入口',52:'主卧床品',54:'主卧玻璃展柜',55:'展柜与窗角陈列近景',
  57:'南窗坐榻',58:'主卧床头',59:'主卫外墙饰面',61:'主卧过道',63:'过道挂画',64:'主卫',42.6:'次卧画桌与靠门窄开放格',
};
const videoLabels={11:'玄关柜开放格',17:'厨房正面与闭合百叶',24.5:'两把餐椅和长凳',25:'餐厅桌面与吊灯',47:'从餐厅看卧室过道',57:'次卧百叶升起时的卧榻',65:'主卫门口',68:'主卫镜柜收纳',92:'主卧门套与过道对面的挂衣区'};
const defaultAlt={entry:7,kitchen:10,dining:25,balcony:19,study:37,bed:43,bath:34,suite:64};

export const referenceSets={yunSong:{plan:'plan.jpg',photos,extraLabels,videoLabels,defaultAlt,video,extra}};

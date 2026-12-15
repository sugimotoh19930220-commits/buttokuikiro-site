import manifest from './bindings.json' with {type:'json'};
import catalog from './catalog.json' with {type:'json'};


const SERVICE='sunzdining-buttoku';
const ORIGIN='https://buttokuikiro.com';
const LANG={ja:'日本語',en:'English',ko:'한국어','zh-hans':'简体中文','zh-hant':'繁體中文'};
const CATEGORY={ja:['商品案内','限定麺','営業案内','イベント'],en:['Menu news','Limited menu','Opening hours','Event'],ko:['메뉴 소식','한정 메뉴','영업 안내','이벤트'],'zh-hans':['菜单消息','限定菜单','营业通知','活动'],'zh-hant':['菜單消息','限定菜單','營業通知','活動']};
const CATEGORIES=CATEGORY.ja;
export const escapeText=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const select=x=>Array.isArray(x)?x[0]:x;
const prefix=code=>code==='ja'?'':'/'+code;
const newsPath=(code,slug='')=>prefix(code)+'/news/'+(slug?slug+'/':'');
const jstDate=now=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(now);
const dateOK=x=>/^\d{4}-\d{2}-\d{2}$/.test(x??'')&&!Number.isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
export function safeURL(value,{image=false}={}){
  if(typeof value!=='string'||!value||value.includes('\\')||value.startsWith('//')||/[\u0000-\u0020]/.test(value))return null;
  try{const u=new URL(value,ORIGIN); if(u.username||u.password)return null;
    if(image)return u.protocol==='https:'?value:null;
    return ['https:','tel:','mailto:'].includes(u.protocol)?value:null;
  }catch{return null;}
}
const textHTML=(x,numeric)=>{
  let s=escapeText(x).replace(/\n/g,'<br>');
  if(numeric)s=s.replace(/(?<!&#)\d[\d,.:%〜～–—\-]*/g,'<span class="numeric-font">$&</span>');
  return s;
};
function rowMap(data){return Object.fromEntries(Object.entries(data).filter(([k])=>endpoints.includes(k)).map(([k,v])=>[k,new Map(v.map(r=>[r.id,r]))]));}
export function renderMapped(source,path,data){
  const spec=manifest[path]; if(!spec)return source;
  const map=rowMap(data), changes=[];
  for(const r of data.pages||[]) if(r.contentKey&&!map.pages.has(r.contentKey))map.pages.set(r.contentKey,r);
  for(const b of spec.bindings){
    const row=map[b.api]?.get(b.id)||map[b.api]?.get(b.key); if(!row)continue;
    let value=row[b.field]; if(b.kind==='image'&&row.image?.url)value=row.image.url;
    if(value===''||value===undefined||value===null||value===b.baseline)continue;
    if(source.slice(b.start,b.end)!==b.original)continue;
    let replacement;
    if(b.kind==='number'){
      if(!Number.isSafeInteger(value)||value<0)continue;
      replacement=b.format==='comma'?value.toLocaleString('en-US'):String(value);
    }else if(b.kind==='phone-url'){
      const digits=String(value).replace(/[^\d+]/g,'');if(!/^\+?\d{8,15}$/.test(digits))continue;
      replacement='tel:'+digits;
    }else if(b.kind==='url'||b.kind==='image'){
      const safe=safeURL(value,{image:b.kind==='image'}); if(safe===null)continue;
      replacement=escapeText(safe);
    }else if(b.kind==='attribute')replacement=escapeText(value);
    else replacement=textHTML(value,b.numeric);
    changes.push({...b,replacement});
  }
  for(const b of changes.sort((a,b)=>b.start-a.start))source=source.slice(0,b.start)+b.replacement+source.slice(b.end);
  return source;
}
const category=(r,code)=>CATEGORY[code][CATEGORIES.indexOf(select(r.category))]??select(r.category)??'';
const imageURL=r=>safeURL(r.image?.url||r.sourceImageURL||'',{image:true});
function baselineImage(r){const u=imageURL(r);return u?.startsWith(ORIGIN+'/')?u.slice(ORIGIN.length):u;}
function newsRow(r,code){
  const image=baselineImage(r);
  return '<a class="news-entry"'+(dateOK(r.topUntil)?' data-valid-until="'+r.topUntil+'"':'')+' href="'+newsPath(code,r.slug)+'"><time class="news-date" datetime="'+r.articleDate+'">'+r.articleDate.replaceAll('-','.')+'</time><span class="news-category">'+escapeText(category(r,code))+'</span><span class="news-copy"><span class="news-title">'+escapeText(r.title)+'</span><span class="news-summary">'+escapeText(r.summary)+'</span></span>'+(image?'<img class="news-thumb" src="'+escapeText(image)+'" alt="" width="72" height="72" loading="lazy">':'<span></span>')+'<span class="news-arrow" aria-hidden="true">→</span></a>';
}
export function renderNewsDetail(source,r,code){
  const title=escapeText(r.title), summary=escapeText(r.summary);
  source=source.replace(/<title>[\s\S]*?<\/title>/,()=>'<title>'+title+'｜麺屋 ぶっとく生きろ。</title>')
    .replace(/(<meta name="description" content=")[^"]*(")/,(_,a,b)=>a+summary+b)
    .replace(/(<h1>)[\s\S]*?(<\/h1>)/,(_,a,b)=>a+title+b)
    .replace(/(<time class="news-date" datetime=")[^"]*(">)[\s\S]*?(<\/time>)/,(_,a,b,c)=>a+r.articleDate+b+r.articleDate.replaceAll('-','.')+c)
    .replace(/(<span class="news-category">)[\s\S]*?(<\/span>)/,(_,a,b)=>a+escapeText(category(r,code))+b);
  const body=String(r.body).split(/\n\s*\n/).map(x=>'<p>'+escapeText(x).replace(/\n/g,'<br>')+'</p>').join('');
  const image=imageURL(r);
  const existingCaption=source.match(/<figcaption>([\s\S]*?)<\/figcaption>/)?.[1]??'';
  const oldImage=source.match(/<img class="news-image" src="([^"]+)/)?.[1];
  const caption=image&&image===oldImage&&existingCaption?'<figcaption>'+existingCaption+'</figcaption>':'';
  const picture=image?'<figure style="margin:0"><img class="news-image" src="'+escapeText(baselineImage(r))+'" alt="'+escapeText(r.imageAlt||r.title)+'" width="'+Number(r.image?.width||1402)+'" height="'+Number(r.image?.height||1752)+'">'+caption+'</figure>':'';
  const oldSource=source.match(/<p><a href="https:\/\/www.instagram.com[^>]*>(.*?)<\/a><\/p>/)?.[1]??(code==='ja'?'情報元':'Source');
  const link=safeURL(r.sourceURL||'')?'<p><a href="'+escapeText(r.sourceURL)+'" target="_blank" rel="noopener">'+oldSource+'</a></p>':'';
  source=source.replace(/(<h1>[\s\S]*?<\/h1>)[\s\S]*?(<a class="news-back")/,(_,a,b)=>a+body+picture+link+b);
  const schema={'@context':'https://schema.org','@type':'NewsArticle',headline:r.title,description:r.summary??'',datePublished:r.articleDate,dateModified:dateOK(r.updatedAt?.slice(0,10))?r.updatedAt.slice(0,10):r.articleDate,inLanguage:code,mainEntityOfPage:ORIGIN+newsPath(code,r.slug),author:{'@type':'Organization',name:'麺屋 ぶっとく生きろ。',url:ORIGIN+'/'},image:image?[image]:[]};
  source=source.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,()=>'<script type="application/ld+json">'+JSON.stringify(schema).replaceAll('<','\\u003c')+'</script>');
  return source;
}

// Treat each original product as static until its first publication. Once
// managed by the CMS, removing it from the published set retires it.
const groups=['まぜそば','ラーメン','つけ麺','jiro','トッピング','ドリンク'];
const locales=['en','ko','zh-hans','zh-hant'];
const words=new Map([
 ['マヨネーズ',['Mayonnaise','마요네즈','蛋黄酱','美乃滋']],
 ['カットレモン',['Lemon wedge','레몬 조각','柠檬角','檸檬角']],
 ['無限ごはん',['Unlimited rice','무한 리필 밥','米饭无限续','白飯無限續']],
 ['生玉子',['Raw egg','생달걀','精选生鸡蛋','精選生雞蛋']],
 ['ネギ盛り',['Extra spring onion','파 듬뿍','加量葱花','加量蔥花']],
 ['キムチ',['Kimchi','김치','泡菜','泡菜']],
 ['背脂',['Jiggly pork back fat','탱글탱글한 돼지 등지방','弹嫩猪背脂','彈嫩豬背脂']],
 ['塊チャーシュー',['Thick-cut chashu (max 3 per bowl)','두툼한 덩어리 차슈 (한 그릇당 최대 3개)','大块叉烧（每碗限3块）','大塊叉燒（每碗限3塊）']]
]);
function menuData(data,code){
 const items=new Map(catalog.base.filter(r=>!data.retired?.includes(r.id)).map(r=>[r.id,r]));
 const localized=[];
 for(const r of data.menu||[]){
   const cat=select(r.category), lang=select(r.language);
   if(!groups.includes(cat)||cat==='jiro'||!r.title?.trim()||!Number.isSafeInteger(r.price)||r.price<0)continue;
   const initial=items.get(r.id);
   const row={...r,group:r.id.startsWith('ja-jiro-extra-')?'jiro':cat,sortOrder:r.sortOrder??initial?.sortOrder??999};
   if(lang===LANG.ja)items.set(r.id,row);
   else if(lang===LANG[code])localized.push(row);
 }
 const list=[...items.values()].map(r=>{
   if(code==='ja')return r;
   const old=catalog.base.find(a=>a.id===r.id);
   const title=old?.title===r.title?catalog.titles[code][r.id]:r.title.split('／').map(t=>words.get(t)?.[locales.indexOf(code)]||words.get(t.replace(/^(?:ぷるぷる|こだわりの|どっかん)/,'').replace(/^.*塊チャーシュー（1杯につき3個まで）$/,'塊チャーシュー'))?.[locales.indexOf(code)]||t).join(' / ');
   return {...r,title,description:'',salesNote:''};
 });
 for(const l of localized){
   const i=list.findIndex(a=>a.group===l.group&&a.sortOrder===l.sortOrder);
   if(i<0)list.push(l);else list[i]={...l,price:list[i].price};
 }
 return groups.map(g=>list.filter(r=>r.group===g).sort((a,b)=>a.sortOrder-b.sortOrder||a.id.localeCompare(b.id)));
}
const amount=r=>r.price.toLocaleString('en-US');
function price(r,code){
 const each=r.pricePrefix==='各',n=amount(r);
 if(code==='ja')return (r.pricePrefix?'<span style="font-size:.68em">'+escapeText(r.pricePrefix)+'</span>':'')+'<span class="numeric-font">'+n+'</span><span style="font-size:.66em;margin-left:.12em">'+escapeText(r.priceSuffix||'円')+'</span>';
 if(code==='en')return n+' yen'+(each?' each':'');
 if(code==='ko')return (each?'각 ':'')+n+'엔';
 return (each?'各':'')+n+(code==='zh-hant'?'日圓':'日元');
}
function label(r,code){
 const details=[r.description,r.salesNote].filter(Boolean).map(t=>'<small style="display:block;line-height:1.6">'+textHTML(t,false)+'</small>').join('');
 const img=imageURL(r);
 return textHTML(r.title,code==='ja')+details+(img?'<img loading="lazy" style="display:block;width:120px;max-width:100%;height:auto" src="'+escapeText(img)+'" alt="'+escapeText(r.imageAlt||r.title)+'">':'');
}
function jpRow(r,end){
 const border=end?';border-bottom:1px solid rgba(255,255,255,.14)':'';
 const size=r.title.length>20?'clamp(15px,1.7vw,19px)':'clamp(16px,1.85vw,21px)';
 return '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:15px 0;border-top:1px solid rgba(255,255,255,.14)'+border+'"><span style="min-width:0;overflow-wrap:anywhere;font-family:\'Yuji Syuku\',serif;font-weight:400;font-size:'+size+';line-height:1.5;color:#f5f1e8">'+label(r,'ja')+'</span><span style="white-space:nowrap;font-family:\'Shippori Mincho B1\',serif;font-weight:700;font-size:clamp(21px,2.4vw,28px);letter-spacing:.01em;color:#f5f1e8">'+price(r,'ja')+'</span></div>';
}
function renderMenu(html,data,code){
 const list=menuData(data,code);
 if(code!=='ja'){
   let i=0;
   const result=html.replace(/(?:<div class="mrow"><s>[\s\S]*?<\/s><em>[^<]*<\/em><\/div>)+/g,()=>{
     const rows=list[[0,3,1,2,4,5][i++]];
     return rows.map(r=>'<div class="mrow"><s style="min-width:0;overflow-wrap:anywhere">'+label(r,code)+'</s><em>'+price(r,code)+'</em></div>').join('');
   });
   if(i!==6)throw Error('menu template');
   return result;
 }
 const marker='id="menu"',p=html.indexOf(marker),q=html.indexOf('id="saho"',p);
 if(p<0||q<p)throw Error('menu range');
 let idx=0;
 const extras=list[3].map(r=>textHTML(r.title.replace(/^ぶっといジロー[：:]/,''),true)+' <span class="numeric-font">'+amount(r)+'</span>円').join('／');
 const chunk=html.slice(p,q).replace(/(?:<div style="display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:15px 0;[^"]*"><span [^>]*>[\s\S]*?<\/span><\/span><\/div>)+/g,()=>{
   const group=[0,1,2,4,5][idx++],rows=list[group];
   return rows.map((r,i)=>jpRow(r,i===rows.length-1&&group!==0)).join('');
 }).replace(/「ぶっといジロー」のみのトッピング　[\s\S]*?(?=<\/span><\/div><div style="border-top)/,()=>extras&&list[0].some(r=>r.id==='ja-menu-5')?'「ぶっといジロー」のみのトッピング　'+extras:'');
 if(idx!==5)throw Error('menu template');
 return html.slice(0,p)+chunk+html.slice(q);
}
const jsText=obj=>JSON.stringify(obj).replaceAll('<','\\u003c');
function syncSchema(source,data,menuChanged){
 const reg=data.recruit?.find(r=>r.id==='ja-regular'),shop=data.store?.find(r=>r.id==='ja-hommachi');
 return source.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g,(full,a,json,b)=>{
   const obj=JSON.parse(json);
   if(obj.hasMenu?.hasMenuSection&&menuChanged){
     const lists=menuData(data,'ja');
     if(!lists[0].some(r=>r.id==='ja-menu-5'))lists[3]=[];
     obj.hasMenu.hasMenuSection=obj.hasMenu.hasMenuSection.map((section,i)=>({...section,hasMenuItem:lists[i].flatMap(r=>
       (r.pricePrefix==='各'?r.title.split('／'):[r.title]).map(name=>({'@type':'MenuItem',name:name.replace(/^ぶっといジロー：/,''),offers:{'@type':'Offer',price:String(r.price),priceCurrency:'JPY'}}))
     )})).filter(s=>s.hasMenuItem.length);
   }
   if(shop&&obj.telephone){
     if(shop.phone)obj.telephone=shop.phone;
     if(safeURL(shop.mapURL))obj.hasMap=shop.mapURL;
     ['weekdayLunch','weekdayDinner','weekendHours'].forEach((f,i)=>{
       const m=shop[f]?.match(/^(\d\d:\d\d)\s*[〜～–-]\s*(\d\d:\d\d)$/);
       if(m&&obj.openingHoursSpecification?.[i])Object.assign(obj.openingHoursSpecification[i],{opens:m[1],closes:m[2]});
     });
   }
   if(obj['@type']==='JobPosting'&&reg?.monthlySalary&&obj.baseSalary?.value?.unitText==='MONTH')obj.baseSalary.value.value=reg.monthlySalary;
   return JSON.stringify(obj)===JSON.stringify(JSON.parse(json))?full:a+jsText(obj)+b;
 });
}

function langOf(row){return Object.keys(LANG).find(l=>LANG[l]===select(row.language));}
const articleKey=r=>newsPath(langOf(r),r.slug);
const validArticle=r=>langOf(r)&&dateOK(r.articleDate)&&/^[a-z0-9][a-z0-9-]{0,140}$/.test(r.slug)&&r.title&&r.body;
function articles(data,today){
 return data.news.filter(r=>validArticle(r)&&r.articleDate<=today);
}
function newsList(html,data,code,home,today){
 const news=articles(data,today).filter(r=>langOf(r)===code);
 if(!news.length&&!data.removed.length)return html;
 return html.replace(/(<div class="news-list">)([\s\S]*?)(<\/div>(?:<div class="news-actions"|<a class="news-back"))/,(_,a,body,b)=>{
   const entries=new Map();
   for(const m of body.matchAll(/<a class="news-entry"[^>]+href="([^"]+)"[^>]*>[\s\S]*?<\/a>/g)){
     const until=m[0].match(/data-valid-until="([^"]+)"/)?.[1];
     if(!data.removed.includes(m[1])&&(!home||!until||until>=today))
       entries.set(m[1],{date:m[0].match(/datetime="([^"]+)"/)?.[1]||'',html:m[0]});
   }
   for(const r of news){
     if(home&&r.topUntil&&(!dateOK(r.topUntil)||r.topUntil<today))entries.delete(articleKey(r));
     else entries.set(articleKey(r),{date:r.articleDate,html:newsRow(r,code),pinned:home&&r.important});
   }
   const rows=[...entries.values()].sort((a,b)=>(+!!b.pinned- +!!a.pinned)||b.date.localeCompare(a.date));
   return a+rows.slice(0,home?3:rows.length).map(r=>r.html).join('\n')+b;
 });
}
function sitemap(xml,data,today){
 for(const path of data.removed)xml=xml.replace(/<url>[\s\S]*?<\/url>/g,block=>block.includes('<loc>'+ORIGIN+path+'</loc>')?'':block);
 for(const r of articles(data,today)){
   const location='<loc>'+ORIGIN+articleKey(r)+'</loc>';
   if(!xml.includes(location))xml=xml.replace('</urlset>','<url>'+location+'<lastmod>'+r.articleDate+'</lastmod></url>\n</urlset>');
 }
 return xml;
}
const initialSlug='2026-10-07-noodle-update';
export function render(source,path,data,now=new Date(),newPage=false){
 const today=jstDate(now),code=manifest[path]?.language||locales.find(c=>path.startsWith('/'+c+'/'))||'ja';
 if(path==='/sitemap.xml')return sitemap(source,data,today);
 if(manifest[path]){
   let html=renderMapped(source,path,data);
   const changed=!!(data.menu.length||data.retired.length);
   if(path!=='/recruit/'){
     if(changed)html=renderMenu(html,data,code);
     html=newsList(html,data,code,true,today);
   }
   return syncSchema(html,data,changed);
 }
 if(path.endsWith('/news/'))return newsList(source,data,code,false,today);
 const all=articles(data,today),r=all.find(r=>articleKey(r)===path);
 if(!r)return source;
 let html=renderNewsDetail(source,r,code);
 if(newPage){
   html=html.replaceAll('/news/'+initialSlug+'/', '/news/'+r.slug+'/');
   html=html.replace(/<link rel="alternate" hreflang="([^"]+)" [^>]+>|<a href="[^"]+" hreflang="([^"]+)"[^>]*>[\s\S]*?<\/a>/g,(whole,a,b)=>{
     const lang=(a||b).toLowerCase();
     return all.some(x=>langOf(x)===(lang==='x-default'?'ja':lang)&&x.slug===r.slug)?whole:'';
   });
 }
 return html;
}

// Only the content API's published GET endpoint is used. No client URLs,
// request headers, draft keys or credentials are forwarded to the CMS.
const endpoints=['menu','news','store','recruit','pages'];
const cutoff='2026-12-15T00:00:00.000Z';
async function readPublished(api,key,filtered=true){
 let items=[],total;
 do{
   const url=new URL('https://'+SERVICE+'.microcms.io/api/v1/'+api);
   url.searchParams.set('limit','100');
   url.searchParams.set('offset',String(items.length));
   if(filtered)url.searchParams.set('orders','createdAt');
   if(filtered&&api==='pages')url.searchParams.set('filters','revisedAt[greater_than]'+cutoff);
   const ctrl=new AbortController();
   const timer=setTimeout(()=>ctrl.abort(),5500);
   let res;
   try{
     res=await fetch(url.href,{method:'GET',headers:{'X-MICROCMS-API-KEY':key},redirect:'manual',signal:ctrl.signal});
   }catch(e){
     const code=ctrl.signal.aborted?'timeout':/header/i.test(e.message)?'header':/redirect/i.test(e.message)?'redirect':/limit/i.test(e.message)?'limit':/fetch|network/i.test(e.message)?'network':'transport';
     throw Error(code);
   }finally{clearTimeout(timer);}
   if(res.status===400&&filtered)return readPublished(api,key,false);
   if(!res.ok)throw Error('http'+res.status);
   const page=await res.json().catch(()=>{throw Error('json')});
   if(page.id&&api==='store'&&!page.contents){page.contents=[{...page}];page.totalCount=1;}
   if(!Array.isArray(page.contents)||!Number.isInteger(page.totalCount)||page.totalCount<0||page.totalCount>2000||
      (total!==undefined&&total!==page.totalCount)||(!page.contents.length&&items.length<page.totalCount))throw Error('invalid page');
   total=page.totalCount;items.push(...page.contents);
 }while(items.length<total);
 if(items.length!==total||new Set(items.map(r=>r.id)).size!==total||items.some(r=>!r.id||!r.publishedAt))throw Error('incomplete result');
 return {total,items:items.filter(r=>(r.revisedAt||r.publishedAt)>=cutoff||api==='menu'&&!r.id.startsWith('ja-jiro-extra-')).map(({notes,...publicFields})=>publicFields)};
}
export function buildState(data,old){
 const handled=new Set([...(old?.retired||[]),...(old?.menu||[]).map(r=>r.id)]);
 data.retired=catalog.base.filter(r=>handled.has(r.id)&&!data.menu.some(x=>x.id===r.id)).map(r=>r.id);
 const prev=new Set([...(old?.removed||[]),...(old?.news||[]).filter(validArticle).map(articleKey)]);
 data.removed=[...prev].filter(path=>!data.news.some(r=>validArticle(r)&&articleKey(r)===path));
 return data;
}
// One single-flight, demand-driven refresh shared by all regions. The
// encrypted binding stays on the server. Store only the last published result.
export class PublishedContent {
 constructor(ctx,env){this.ctx=ctx;this.env=env;}
 async update(){
   const now=Date.now();
   const previous=this.state||await this.ctx.storage.get('snapshot');
   if(previous&&now-previous.time<60000)return this.state=previous;
   if(!this.env.MICROCMS_API_KEY)throw Error('binding');
   const results=await Promise.all(endpoints.map(async api=>{
     try{return await readPublished(api,this.env.MICROCMS_API_KEY);}
     catch(e){return {failure:api+'-'+(/^http[0-9]{3}$/.test(e.message)?e.message:e.message==='invalid page'?'format':e.message==='incomplete result'?'partial':/^(timeout|header|redirect|limit|network|transport|json)$/.test(e.message)?e.message:'request')};}
   }));
   const issues=results.filter(r=>r.failure).map(r=>r.failure);
   if(issues.length)throw Error(issues.join('.'));
   const pairs=endpoints.map((k,i)=>[k,results[i].items]);
   const data=buildState(Object.fromEntries(pairs),previous?.data);
   const fresh={time:now,data};
   if(JSON.stringify(previous?.data)!==JSON.stringify(data)||now-((await this.ctx.storage.get('snapshot'))?.time||0)>900000)
     await this.ctx.storage.put('snapshot',fresh);
   this.state=fresh;
   return fresh;
 }
 async fetch(){
   try{
     if(Date.now()<this.retry)throw Error(this.reason||'backoff');
     if(!this.pending)this.pending=this.update().finally(()=>{this.pending=null;});
     return Response.json(await this.pending);
   }catch(e){
     this.reason=/^(?:binding|backoff|(?:(?:news|menu|store|recruit|pages)-(?:http[0-9]{3}|format|partial|timeout|header|redirect|limit|network|transport|json|request)\.?)+)$/.test(e.message)?e.message:'storage';
     this.retry=Date.now()+30000;
     const cached=this.state||await this.ctx.storage.get('snapshot');
     return cached&&Date.now()-cached.time<86400000?Response.json({...cached,stale:true}):new Response(null,{status:503,headers:{'x-cms-state':this.reason}});
   }
 }
}
function pageResponse(base,html,state,time){
 const headers=new Headers(base.headers);
 for(const h of ['content-length','content-encoding','content-range','etag','last-modified','accept-ranges'])headers.delete(h);
 headers.set('cache-control','no-store');
 headers.set('x-buttoku-cms',state);
 if(headers.get('content-type')?.includes('text/html')){
   html=html.replace('<head>',()=>'<head><meta name="buttoku-cms" content="'+state+(time?' '+new Date(time).toISOString():'')+'">');
 }
 return new Response(html,{headers});
}
export default {
 async fetch(request,env){
   const url=new URL(request.url),path=url.pathname.replace(/\/index\.html$/,'/');
   const match=path.match(/^\/(en\/|ko\/|zh-hans\/|zh-hant\/)?news\/(?:([a-z0-9-]+)\/)?$/);
   if(!['GET','HEAD'].includes(request.method)||(!Object.hasOwn(manifest,path)&&!match&&path!=='/sitemap.xml')||!env.MICROCMS_API_KEY)
     return env.ASSETS.fetch(request);
   let phase='connect';
   const raw=async()=>env.ASSETS.fetch(new Request(new URL(url.pathname,url.origin).href));
   try{
     const [original,result]=await Promise.all([raw(),env.PUBLISHED.get(env.PUBLISHED.idFromName('website')).fetch('https://published.internal/')]);
     if(original.status>=300&&original.status<400)return original;
     if(!result.ok){phase=result.headers.get('x-cms-state')||'offline';throw Error('CMS offline');}
     phase='decode';
     const {data,time,stale}=await result.json();
     let base=original;
     if(match?.[2]){
       if(data.removed.includes(path))return new Response('Not found',{status:404});
       if(!original.ok&&articles(data,jstDate(new Date())).some(r=>articleKey(r)===path))
         base=await env.ASSETS.fetch(new Request(new URL('/'+(match[1]||'')+'news/'+initialSlug+'/',url.origin)));
     }
     if(!base.ok)return original;
     phase='template';
     const html=render(await base.text(),path,data,new Date(),!original.ok);
     const response=pageResponse(base,html,stale?'cached':'live',time);
     return request.method==='HEAD'?new Response(null,{headers:response.headers}):response;
   }catch{
     const base=await env.ASSETS.fetch(request);
     if(base.ok&&request.method==='GET'&&base.headers.get('content-type')?.includes('text/html')){
       const out=pageResponse(base,await base.text(),'fallback-'+phase);
       out.headers.set('x-buttoku-cms','fallback');
       return out;
     }
     const headers=new Headers(base.headers);headers.set('x-buttoku-cms','fallback');
     return new Response(base.body,{status:base.status,headers});
   }
 }
};

const main=document.querySelector('main'), topbar=document.querySelector('#top')
const icons={
close:'M6 6l12 12M6 18L18 6',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',tick:'M4 12l5 5L20 6',
settings:'M9.5 3l.5-1h4l.8 2.2 2 .9 2.2-.8 2.5 3.5-1.5 2 .3 2.1L22 13v3.2l-2.7.8-1 1.5.1 2-3.6 1.4-1.6-2.1h-2.4l-1.6 2.1-3.6-1.4.1-2-1-1.5-2.7-.8V13l1.7-1.1.3-2.1-1.5-2L5 4.3l2.2.8 2-.9z M15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0',
tune:'M3 7h3m4 0h11M3 17h11m4 0h3M10.5 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0zm8 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z',
flash:'M14 2L4 14h7l-1 8L20 10h-7z',
scan:'M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3m0 8v3q0 2-2 2h-3m-8 0H5q-2 0-2-2v-3M7 8v8m3-8v8m4-8v8m3-8v8',
history:'M3 11a9 9 0 1 1 2 7m-2-7V5m0 6h5m4-4v5l3.5 2',
search:'M18.2 10.6a7.6 7.6 0 1 1-15.2 0 7.6 7.6 0 1 1 15.2 0zm-2.3 5.3L21 21',
save:'M5 5q0-2 2-2h10q2 0 2 2v16l-7-4-7 4z',
bag:'M6 7h12q1.5 0 1.6 1.6l1 11q0 1.5-1.6 1.5H5q-1.6 0-1.6-1.5l1-11Q4.5 7 6 7zm2.5 2V6a3.5 3.5 0 0 1 7 0v3',
edit:'M15 5l4 4M4 20l5-1L21 7q1-1 0-2l-2-2q-1-1-2 0L5 15z',
info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0zM12 11v5m0-9v.25',
chart:'M5 20v-6m7 6V5m7 15V9',reset:'M3.5 10a9 9 0 1 1 1.1 7M3.5 4v6h6',
play:'M6 3.8q0-1 1-.4l13 8q1 .6 0 1.2l-13 8q-1 .6-1-.4z',back:'M9 5h11q2 0 2 2v10q0 2-2 2H9L2 12zM12 9l6 6m0-6-6 6',shop:'M4 11v10h16V11M4 3h16l2 6q-1.6 5-5 1-2.5 4-5 0-2.5 4-5 0-3.4 4-5-1zM10 21v-6h4v6',
pin:'M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 0 1 15 0zm-5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z',
lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',bell:'M4 17q2-3 2-8a6 6 0 1 1 12 0q0 5 2 8zM10 20q2 3 4 0',
star:'M12 2l3 6.4 7 1-5 5 1.2 7-6.2-3.5-6.2 3.5 1.2-7-5-5 7-1z',
receipt:'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 9h6m-6 4h6',
plus:'M5 12h14M12 5v14',minus:'M5 12h14',globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0zM2 12h20M12 2q-9 10 0 20 9-10 0-20'
}
const icon=(key,size=22,fill=false)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`
const status=`<div class="status" aria-hidden="true">9:41<svg width="72" height="15" viewBox="0 0 72 15" fill="currentColor"><rect y="9" width="3.4" height="5" rx="1"/><rect x="5" y="6.5" width="3.4" height="7.5" rx="1"/><rect x="10" y="4" width="3.4" height="10" rx="1"/><rect x="15" y="1" width="3.4" height="13" rx="1"/><path d="M23 5Q32 -3 41 5l-1.9 2Q32 1 25 7zm3.6 3.4q5.4-5 10.8 0l-1.8 2Q32 7 28.4 10.4zm3.2 3.5q2.2-2 4.4 0L32 14.3z"/><rect x="46" y="1.7" width="23" height="11.6" rx="3.4" stroke="currentColor" fill="none" opacity=".6"/><rect x="47.6" y="3.3" width="19.8" height="8.4" rx="2"/><path d="M70.5 5v5q3-2.5 0-5" opacity=".6"/></svg></div>`
const btn=(act,content,cls='',label='')=>`<button data-act="${act}" class="${cls}" ${label?'aria-label="'+label+'" title="'+label+'"':''}>${content}</button>`
const round=(act,ico,label,cls='',fill=false,sz=22)=>btn(act,icon(ico,sz,fill),'round '+cls,label)
const logo='<span class="logo">pexi</span>',meta=x=>'<span class="meta">'+x+'</span>'
const products=[
 {name:'Orange Squeeze',brand:'OLIPOP',size:'355 mL',tone:'#fff0dc',usual:369,prices:[249,349,369,399,429],code:'850027702456'},
 {name:'Barista Oat Milk',brand:'Oatly',size:'1 L',tone:'#e1f1fb',usual:599,prices:[699,499,549,599,649],code:'oat'},
 {name:'Sea Salt Chips',brand:'Kettle Brand',size:'241 g',tone:'#ffe7e2',usual:449,prices:[349,399,449,479,499],code:'kettle'},
 {name:'Strawberry Jam',brand:'Bonne Maman',size:'370 mL',tone:'#fff1d1',usual:699,prices:[799,549,599,699,749],code:'jam'}]
const stores=['Loblaws','No Frills','Walmart','Metro','Sobeys'],brandColors=['#ff7917','#ffda06','#086ed5','#dc2627','#067847']
const cash=c=>'$'+(Math.abs(c)/100).toFixed(2)
const thumb=i=>`<span class="thumb" style="--tile:${products[i].tone}"><img src="product${i}.webp" alt=""></span>`
const emptySlot=()=>({view:'scan',id:0,modal:'',from:'scan',query:'',filter:0,period:0,day:-1})
let prefs,records,slots,saved,group=0,solo=new URLSearchParams(location.search).has('play'),flash=false
function reset(){
 prefs={great:30,good:20,high:15,torch:true,haptics:true,tracking:false,estimate:false,store:0,region:0}
 records=[[0,249,0,0],[1,699,0,0],[2,349,1,1],[3,549,1,1],[1,449,1,2],[3,499,1,2],[2,399,1,3],[0,269,1,4],[1,499,1,4],[3,449,1,5],[0,249,1,5],[2,309,1,6],[1,459,1,6],[2,379,1,8],[3,629,1,10],[1,559,1,13],[0,239,1,18],[3,579,1,24],[2,379,1,28],[0,289,1,39]].map(([p,price,bought,age],id)=>({id,p,price,bought:!!bought,age,store:id<2?0:id%5}))
 saved=new Set([3]);flash=false
}
reset()
const get=id=>records.find(x=>x.id===id)
const diff=r=>products[r.p].usual-r.price
const target=p=>Math.floor(p.usual*(100-prefs.good)/100)
function rating(r){
 const raw=100*diff(r)/products[r.p].usual
 if(r.price==null)return ['Target price','var(--violet)','No price']
 if(raw>=prefs.great)return ['Great price!','var(--lime)','Great price']
 if(raw>=prefs.good)return ['Good price!','#bef6ad','Good price']
 if(-raw>=prefs.high)return ['Pricey!','#ffab95','Pricey']
 return ['Fair price','#ffe299','Fair price']
}
const groups=['Overview','Price check','Activity','Settings']
const views=[['scan','result','activity'],['search','entry','result'],['activity','list','result'],['settings','deals','privacy']]
const gallery=new URLSearchParams(location.search).has('gallery');document.body.classList.toggle('gallery',gallery)
let compact=()=>innerWidth<=1000, mobile=()=>innerWidth<=680
function arrange(g){
 group=g;slots=views[g].map((view,j)=>({...emptySlot(),view:!records.length&&view==='result'?'scan':view,id:get(g===2&&j===2?1:0)?.id??records[0]?.id??0,...(view==='entry'?{digits:'249',p:0,store:0,qty:1,off:0,edit:false}:{})}))
 paint()
}
function fit(){
 const z=gallery&&compact()?Math.min((innerWidth-56)/390,(innerHeight-104)/838,1.1):mobile()?Math.min(innerWidth/390,innerHeight/618,1.26):Math.min((innerHeight-(compact()?98:124))/838,(innerWidth-Math.min(innerWidth*.025,40)*2-65)/(solo||compact()?390:1170),1.13)
 document.documentElement.style.setProperty('--zoom',Math.max(.5,z))
}
function paint(){
 fit()
 topbar.innerHTML=btn('home',logo,'','Pexi overview')+'<nav class="tabs">'+groups.map((g,i)=>btn('group:'+i,g,!solo&&group===i?'on':'')).join('')+'</nav><div class="tools">'+btn('reset',icon('reset',20),'','Reset prototype')+btn('demo',icon(solo?'close':'play',16,true)+(solo?'Exit demo':'Play demo'),'demo')+'</div>'
 main.innerHTML=slots.slice(0,solo||(compact()&&!gallery)?1:3).map((s,j)=>`<section class="phone" data-slot="${j}" aria-label="Pexi ${s.view}"></section>`).join('')
 slots.forEach(s=>render(s));main.scrollLeft=0
}
function camera(){
 return `<div class="screen cam ${flash?'flash':''}"><img class="photo" src="aisle.webp" alt="Olipop Orange Squeeze in a grocery aisle">${status}
 <div class="bar">${round('settings','tune','Settings')}${logo}${round('flash','flash','Flashlight',flash?'lime':'',flash)}</div>
 ${btn('check:0',`<svg class="corners" viewBox="0 0 234 134" preserveAspectRatio="none" fill="none" stroke="var(--lime)" stroke-width="5" stroke-linecap="round"><path d="M3 34V18Q3 3 18 3H43M191 3h25q15 0 15 15v16m0 66v16q0 15-15 15h-25m-148 0H18q-15 0-15-15v-16"/></svg><i class="beam"></i>`,'target','Scan Orange Squeeze')}
 ${btn('target',icon('tick',18)+' Good at <b>'+cash(target(products[0]))+'</b> or less','hint')}
 <div class="space camFoot">${round('activity','history','Activity','',false,25)}${btn('check:0',icon('scan',23)+'Check price','cta lime')}${round('search','search','Find a product','',false,25)}</div>
 </div>`
}
function badge(num){
 let pts=Array.from({length:36},(_,i)=>[50+(i%2?44:49)*Math.cos(i*Math.PI/18),50+(i%2?44:49)*Math.sin(i*Math.PI/18)].join(',')).join(' ')
 return `<span class="stamp"><svg viewBox="0 0 100 100"><polygon points="${pts}" stroke="#121311" stroke-linejoin="round" stroke-width="2.5" fill="#fff"/></svg><span>${num>0?'+':''}${num}<em>%</em></span></span>`
}
function ruler(p,r){
 let low=Math.min(...p.prices),high=Math.max(...p.prices)
 
 let price=r.price??target(p)
 let pos=Math.max(5,Math.min(95,50+(price-p.usual)*40/(price>p.usual?high-p.usual:p.usual-low)))
 let ticks=Array.from({length:55},(_,i)=>`<i style="background:${i<17?'#93d958':i<24?'#c2e378':i<33?'#f3d35e':i<42?'#ffb366':'#ff806b'}"></i>`).join('')
 return `<div><div class="scale" title="Drag to try a different price" style="--pos:${pos}%">${ticks}<span class="marker">${r.price==null?'Goal':'You'}</span><input type="range" min="0" max="100" step="0.1" value="${pos}" aria-label="Try another price" aria-valuetext="${cash(price)}"></div><div class="scaleLabels"><span>Low<b>${cash(low)}</b></span><span>Typical<b>${cash(p.usual)}</b></span><span>High<b>${cash(high)}</b></span></div></div>`
}
function spoken(r,description){
 const who=new URLSearchParams(location.search).get('voice')
 if(!['Warm','Blunt','Deadpan'].includes(who)||!r.price||r.qty>1)return description
 let amount=cash(diff(r)),below=diff(r)>0,usual=cash(products[r.p].usual)
 let quote=who==='Warm'?(below?'Nice find! That’s '+amount+' less than usual.':'That’s '+amount+' above usual. I’d wait.'):who==='Blunt'?(below?'It’s '+amount+' below the usual price.':'Ouch. That’s '+amount+' over the usual price.'):cash(r.price)+'. Typically '+usual+'.'
 if(!diff(r))quote='Right at the typical price.'
 return '<div class="voiceLine"><img alt="'+who+'" src="launch/'+who+'.png">'+quote+'</div>'
}
function verdict(s){
 let draft=s.tryPrice!=null,r=draft?{...get(s.id),price:s.tryPrice,qty:1}:get(s.id),p=products[r.p],d=diff(r),[title,tone]=rating(r),percent=Math.round(-100*d/p.usual),book=saved.has(r.p)
 let explanation=r.price==null?'Aim for <span class="highlight">'+cash(target(p))+'</span> or less.':!d?'Right at the typical price.':'You pay <span class="highlight">'+cash(d)+(d>0?' less':' more')+'</span> '+(r.qty>1?'per item.':'than usual.')
 if(draft)explanation=explanation.replace('You pay','You’d pay')
 return `<div class="screen result" style="--tone:${tone}">
 <div class="hero">${status}<div class="bar">${round('exitResult','close','Close result')}${logo}${round('save','save',book?'Remove bookmark':'Bookmark item','',book)}</div>
 <div class="heroTitle">${title}</div>
 <div class="heroPic ${r.p?'other':''}">
 <svg class="doodles" viewBox="0 0 350 224" fill="var(--ink)"><path d="M70 66q-1 23-19 24 18 1 19 24 2-23 20-24-18-1-20-24M88 56q0 10-9 11 9 1 9 12 1-11 10-12-9-1-10-11 M286 137q-1 17-15 19 14 2 15 20 2-18 16-20-14-2-16-19 M262 168q-1 10-10 11 9 1 10 11 1-10 10-11-9-1-10-11"/>
 <path d="M220 31l13-19m-5 30 24-10M96 154l-20 10m29 1-11 20" stroke="var(--ink)" stroke-width="4.5" stroke-linecap="round"/></svg>
 <img src="product${r.p}.webp" alt="${p.brand} ${p.name}">${r.price!=null&&Math.abs(percent)<100?badge(percent):''}</div></div>
 <div class="paper tear bill"><div class="priceRow"><div><div class="mono">${p.brand} · ${p.size}${r.qty>1?' × '+r.qty:''}</div><h3>${p.name}</h3></div>${btn('edit',r.price==null?'Add price':cash(r.price)+(draft?'':icon('edit',16)),r.price==null?'textbtn':'price','Edit shelf price')}</div>
 <div class="dashed"></div><div class="explain">${draft?explanation:spoken(r,explanation)}</div>${ruler(p,r)}
 ${btn('compare',icon('shop',17)+'Compare 5 stores '+icon('right',15),'details')}
 <div class="action">${draft?btn('applyPrice',icon('tick')+'Use '+cash(r.price),'cta')+round('cancelPrice','close','Cancel preview','pale'):btn(r.price==null?'edit':'buy',icon(r.bought?'tick':'bag',21)+(r.price==null?'Enter shelf price':r.bought?'Bought':'Mark as bought'),'cta')}${round('scan','scan','Scan next','lime',false,26)}</div></div></div>`
}

function dock(active){
 return '<nav class="dock">'+btn('activity',icon('chart',24)+'Activity',active==='activity'?'active':'')+btn('scan',icon('scan',27),'scan','Scan a barcode')+btn('settings',icon('tune',24)+'Settings',active==='settings'?'active':'')+'</nav>'
}
function scanrows(arr){
 return arr.map(r=>{
  const p=products[r.p],ver=rating(r)[2]
  return btn('open:'+r.id,thumb(r.p)+'<div class="grow">'+p.name+meta(p.brand+' · '+p.size)+'</div><div class="right">'+(r.price==null?'—':cash(r.price))+'<span class="meta" style="color:'+(ver==='Pricey'?'#bd432c':ver==='Fair price'?'#896327':ver==='No price'?'#686961':'#377723')+'">'+ver+'</span></div>','item')
 }).join('')||'<p class="info">Your next scan will appear here.</p>'
}
const periods=['This week','Last 30 days','All time']
function totals(s){
 const limit=[7,30,Infinity][s.period],pool=records.filter(r=>r.age<limit&&r.bought)
 let labels=[['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],['Nov 20','25','30','Dec 5','10','15'],['Nov','Dec']][s.period]
 const chunks=labels.map(()=>[])
 pool.forEach(r=>{let n=[6-r.age,5-Math.floor(r.age/5),r.age<19?1:0][s.period];chunks[n].push(r)})
 let sum=a=>a.reduce((v,r)=>v+(r.qty>1?products[r.p].usual*r.qty-r.total:diff(r)),0), amounts=chunks.map(sum),max=Math.max(...amounts.map(Math.abs),1),sel=s.day<0?amounts.indexOf(Math.max(...amounts)):s.day
 return {labels,amounts,max,sel,items:s.day<0?pool:chunks[s.day],total:s.day<0?sum(pool):amounts[s.day]}
}
function activity(s){
 let {labels,amounts,max,sel,items,total}=totals(s)
 let chart=labels.map((label,i)=>btn('day:'+i,`<span class="graph" style="--height:${Math.max(5,Math.abs(amounts[i])*100/max)}%">${'<i></i>'.repeat(6)}</span>${label}`,(sel===i?'selected':'')+(amounts[i]<0?' negative':''),label+' · '+cash(amounts[i])+(amounts[i]<0?' over':' saved'))).join('')
 return `<div class="screen activity">${status}<div class="bar"><h1>Activity</h1>${round('list:2','save','Saved products')}</div>
 <div class="summary"><img src="receipt.webp" alt="Pexi the running receipt">${btn('period',(s.day<0?periods[s.period]:labels[sel])+' '+icon('down',17),'period')}
 <div class="total bold" style="${Math.abs(total)>9999?'font-size:42px':''}">${cash(total)}</div><div class="meta">${total<0?'Over typical':'Saved'} on ${items.length} ${items.length===1?'purchase':'purchases'}</div></div>
 <div class="chart">${chart}</div>
 <div class="paper tear history"><div class="space"><h2>${s.day<0?'Recent scans':'Purchases'}</h2>${btn(s.day<0?'list:0':'day:'+sel,s.day<0?'See all '+icon('right',15):'Clear','textbtn')}</div>
 <div class="scroll list">${scanrows(s.day<0?records:items)}</div>${dock('activity')}</div></div>`
}
const header=(title,back='scan')=>status+'<div class="bar">'+round(back,'left','Back','pale')+'<h2>'+title+'</h2><div class="spacer"></div></div>'
function results(q,arr=products.map((_,i)=>i)){
 q=q.trim().toLowerCase()
 return arr.filter(i=>[products[i].name,products[i].brand,products[i].size,products[i].code].join(' ').toLowerCase().includes(q))
 .map(i=>btn('check:'+i,thumb(i)+'<div class="grow">'+products[i].name+meta(products[i].brand+' · '+products[i].size)+'</div>'+icon('right',17),'item')).join('')||'<p class="info">No matches in the demo catalogue. Try “oat” or “chips”.</p>'
}
function search(s){
 return `<div class="screen plain">${header('Find a product')}
 <label class="find">${icon('search')}<input type="search" aria-label="Product name or barcode" placeholder="Product name or barcode" autocomplete="off" maxlength="70"></label><div class="scroll list"><div class="mono">Sample catalogue</div><div class="matches">${results(s.query)}</div></div></div>`
}
function historyScreen(s){
 let filtered=s.filter===2?[...saved].map(p=>records.find(r=>r.p===p)).filter(Boolean):records.filter(r=>!s.filter||r.bought)
 return `<div class="screen plain">${header('Your scans','activity')}<nav class="filters">${['All scans','Bought','Saved'].map((x,i)=>btn('list:'+i,x,s.filter===i?'on':'')).join('')}</nav><div class="scroll list">${filtered.length?scanrows(filtered):'<div class="footnote">'+(s.filter===2?'Bookmark a product to keep it here.':'Mark a scan as bought to see it here.')+'</div>'}</div>${dock('activity')}</div>`
}
const option=(act,name,ico='',tail='',desc='')=>btn(act,(ico?icon(ico,21):'')+'<div class="grow">'+name+(desc?meta(desc):'')+'</div>'+(tail?'<span class="right">'+tail+'</span>':'')+icon('right',18),'option')
const toggle=(key,name,desc)=>btn('toggle:'+key,'<div class="grow">'+name+meta(desc)+'</div><span class="toggle '+(prefs[key]?'yes':'')+'"></span>','option',name+(prefs[key]?' on':' off'))
const groupBox=(label,content)=>'<div class="group"><div class="mono">'+label+'</div>'+content+'</div>'
const regions=['Toronto','Hamilton','Markham','Canada']
function settings(){
 return `<div class="screen plain">${status}<div class="bar"><h1>Settings</h1>${round('help','info','How Pexi works','pale')}</div><div class="scroll pad">
 ${btn('deals','<div><h2>Your deal rules</h2>'+meta('Good at '+prefs.good+'% below typical')+'</div>'+icon('tune',28),'tile lime')}
 ${groupBox('In the aisle', option('store','My store','shop',stores[prefs.store])+option('region','Compare prices in','pin',regions[prefs.region])+toggle('torch','Auto flashlight','Turn on in low light')+toggle('haptics','Scan feedback','Vibrate when a barcode is found'))}
 ${groupBox('Your account',option('privacy','Privacy & data','lock')+option('plus','Pexi Plus','star','View plans')+option('welcome','Replay welcome','info')+option('help','How Pexi works','info'))}
 <p class="meta center">Interactive concept · Sample prices in CAD</p></div>${dock('settings')}</div>`
}
const rules=[['great','Great price','below',10,50],['good','Good price','below',5,45],['high','Pricey','above',5,40]]
function deals(){
 return `<div class="screen plain">${header('Deal rules','settings')}<div class="scroll pad"><h1>What’s a deal<br>to you?</h1><p class="info">See how your rules work on a $10 item.</p>
 ${rules.map(([k,label,dir,min,max])=>`<div class="dealSetting"><div class="space"><h3>${label}</h3><b id="pct-${k}">${prefs[k]}% ${dir}</b></div><input aria-label="${label}" type="range" min="${min}" max="${max}" step="5" data-rule="${k}" value="${prefs[k]}"><div class="meta" id="eg-${k}">${example(k)}</div></div>`).join('')}
 ${btn('settings','Done','cta')}${btn('defaults','Restore defaults','details','Restore defaults')}</div></div>`
}
function example(k){return cash(1000+(k==='high'?10:-10)*prefs[k])+(k==='high'?' or more':' or less')}
function privacy(){
 return `<div class="screen plain">${header('Privacy & data','settings')}<div class="scroll pad">
 <div class="tile"><div><h2>Shop privately</h2>${meta('No location permission needed.')}</div>${icon('lock',26)}</div>
 ${groupBox('Price comparisons',option('region','Shopping area','pin',regions[prefs.region])+toggle('estimate','AI price estimates','Allow unmatched typed searches to go to Claude for a labelled estimate.'))}
 ${groupBox('Your data',toggle('tracking','Help improve Pexi','Share anonymous usage details.')+option('wipe','<span class="danger">Clear demo history</span>','history'))}
 <p class="footnote">These controls are a preview. No camera, GPS, analytics or AI service is connected. Reloading resets the sample data.</p></div></div>`
}
function unit(s){return Math.round(Number(s.digits)*(100-s.off)/(100*s.qty))}
function entry(s){
 let p=products[s.p],v=unit(s),tag=rating({p:s.p,price:v})[2]
 return `<div class="sheet keys"><div class="space head"><div class="product">${thumb(s.p)}<div><strong>${p.name}</strong>${meta(p.brand+' · '+p.size)}</div></div>${round('cancelEntry','close','Cancel','pale')}</div>
 ${btn('store',icon('shop',16)+stores[s.store]+icon('down',15),'store')}
 <div class="cost ${!v?'empty':''}">${cash(Number(s.digits))}</div>
 <div class="liveInfo">${!v?'Good at <b>'+cash(target(p))+'</b> or less':(s.qty>1||s.off?cash(v)+' each':'Usually '+cash(p.usual))+' · <b>'+tag+'</b>'}</div>
 <div class="dealOptions">${btn('offer:off',s.off?s.off+'% off':'% off',s.off?'on':'')}${btn('offer:qty',s.qty>1?s.qty+' for '+cash(Number(s.digits)):'Multi-buy',s.qty>1?'on':'')}${btn('skip','Skip price')}</div>
 <div class="keypad">${[1,2,3,4,5,6,7,8,9,'Clear',0,'del'].map(key=>btn('key:'+key,key==='del'?icon('back',24):key,'',key==='del'?'Delete digit':'')).join('')}</div>
 ${btn(v?'submit':'sample',v?'Check price':'Use sample price · '+cash(p.prices[s.store]),'cta lime')}</div>`
}


function sheet(s){
 let content='',title='',r=get(s.id),p=products[r?.p??0]
 const choices=(items,a,selected)=>items.map((item,i)=>btn(a+':'+i,'<span class="grow">'+item+'</span>'+(selected===i?icon('tick'):''),'option')).join('')
 switch(s.modal){
 case 'target':title='Your target price';content='<h1>'+cash(target(products[0]))+' or less</h1><p class="info">Orange Squeeze usually costs $3.69. Your good price starts at '+prefs.good+'% below that.</p>'+btn('check:0','Enter shelf price','cta lime');break
 case 'compare':
 title='Compare stores'
 content=`<div class="product">${thumb(r.p)}<div><strong>${p.name}</strong>${meta(p.brand+' · '+p.size)}</div></div><p class="footnote">Typical price <b>${cash(p.usual)}</b> · Median of these five sample prices. The ruler shows the lowest and highest store prices.</p>`+
 stores.map((name,i)=>({name,i,v:p.prices[i]})).sort((a,b)=>a.v-b.v).map(({name,i,v},j)=>`<div class="option retailer"><span class="brandmark" style="--tile:${brandColors[i]};--brand:${i===1?'black':'white'}">${['L','NF','W','M','S'][i]}</span><div class="grow"><b>${name}</b>${j===0?meta('Lowest price'):i===r.store?meta('Your store'):''}</div><b>${cash(v)}</b></div>`).join('')+'<p class="meta">Illustrative prices in CAD. Your entry only changes your own scan.</p>'
 break
 case 'period':title='Savings period';content=choices(periods,'setPeriod',s.period)+'<p class="footnote">Savings compare what you marked as bought with the typical price for each product. Overpayments count against savings. Tap a bar to see its purchases.</p>';break
 case 'region':title='Shopping area';content='<p class="info">Choose your city manually. This concept uses one sample catalogue in every area.</p>'+choices(regions,'setRegion',prefs.region);break
 case 'store':title='Choose a store';content=choices(stores,'setStore',s.view==='entry'?s.store:prefs.store);break
 case 'qty':title='Multi-buy';content='<p class="info">Type the total price for the whole offer. Pexi will compare the price per item.</p>'+choices(['Single item','2 for','3 for','4 for','5 for','6 for'],'quantity',s.qty-1);break
 case 'off':title='Discount';content=choices([0,5,10,15,20,25,30,40,50].map(n=>n?n+'% off':'No discount'),'discount',[0,5,10,15,20,25,30,40,50].indexOf(s.off));break
 case 'help':title='How Pexi works';content='<div class="center"><img src="receipt.webp" alt=""><h2>Meet your price checker.</h2></div><p class="info">Tap the barcode to check an item, or use search to try another product. Type the shelf price in cents or use the sample.</p><p class="info">A verdict compares one item with the median across five stores. Mark it bought to include it in Activity.</p><p class="footnote">This demo uses a staged camera view and sample prices in Canadian dollars.</p>'+btn('scan','Try a scan','cta lime');break
 case 'plus':title='Pexi Plus';content='<h1>98 scans left</h1><p class="info">2 of 100 weekly scans used.</p><p class="footnote">Example subscription. Billing and account changes are disabled in the prototype.</p>';break
 case 'wipe':title='Clear demo history?';content='<p class="info">Remove all saved items, scans and purchases from this preview. Reload to restore the samples.</p>'+btn('clear','Clear history','cta');break
 }
 return `<div class="shade"><div role="dialog" aria-label="${title}" class="sheet"><div class="space head"><h2>${title}</h2>${round('dismiss','close','Close','pale')}</div>${content}</div></div>`
}
function el(s){return main.children[slots.indexOf(s)]}
function render(s,animate=false){
 const frame=el(s)
 if(!frame)return;frame.setAttribute('aria-label','Pexi '+s.view)
 const views={scan:camera,result:verdict,activity,search,list:historyScreen,settings,deals,privacy,entry:camera}
 frame.innerHTML=views[s.view](s)+(s.view==='entry'?'<div class="shade">'+entry(s)+'</div>':'')+(s.modal?sheet(s):'')
 if(s.modal||s.view==='entry')frame.querySelector('.screen').inert=true;
 if(s.modal&&s.view==='entry')frame.querySelector('.shade').inert=true;
 if(s.view==='search')frame.querySelector('input').value=s.query
 if(animate)frame.querySelector(s.modal?'.shade:last-child .sheet':s.view==='entry'?'.keys':'.screen')?.classList.add(s.view==='result'&&!s.modal?'fly':'enter')
}
function toast(s,msg){
 let e=document.createElement('div');e.className='toast';e.role='status';e.textContent=msg
 el(s).querySelector('.toast')?.remove();el(s).append(e);setTimeout(()=>e.remove(),1700)
}
function refresh(s){slots.filter(t=>t!==s).forEach(t=>{let pos=el(t)?.querySelector('.scroll')?.scrollTop;render(t);if(pos)el(t).querySelector('.scroll').scrollTop=pos})}
function show(s,view){s.tryPrice=null;s.modal='';s.view=view;render(s,true)}
function act(s,cmd){
 let [a,k]=cmd.split(':'),n=Number(k),r=get(s?.id)
 if(['group','home','reset','demo'].includes(a)){
  if(a==='reset')reset()
  solo=a==='demo'?!solo:false;arrange(a==='group'?n:0);return
 }
 switch(a){
 case 'plus':location.href='launch/index.html#paywall';return
 case 'welcome':location.href='launch/index.html#onboarding';return
 case 'scan':case 'activity':case 'settings':case 'search':case 'privacy':case 'deals':
  s.query='';s.day=-1;show(s,a);return
 case 'check':case 'edit':
  Object.assign(s,{p:a==='edit'?r.p:n,digits:'',store:a==='edit'?r.store:prefs.store,qty:1,off:0,edit:a==='edit',prev:s.view})
  if(prefs.haptics)navigator.vibrate?.(18)
  show(s,'entry');return
 case 'cancelEntry':show(s,s.prev||'scan');return
 case 'flash':flash=!flash;el(s).querySelector('.cam').classList.toggle('flash',flash);render(s);return
 case 'key':
  if(k==='Clear')s.digits=''
  else if(k==='del')s.digits=s.digits.slice(0,-1)
  else if(s.digits.length<5)s.digits=(s.digits+k).replace(/^0+/,'')
  render(s);return
 case 'quantity':s.qty=n+1;s.off=0;break
 case 'discount':s.off=[0,5,10,15,20,25,30,40,50][n];s.qty=1;break
 case 'sample':case 'submit':case 'skip':{
  let price=a==='skip'?null:a==='sample'?products[s.p].prices[s.store]:unit(s)
  if(s.edit){r.qty=a==='submit'?s.qty:1;r.total=Number(s.digits);r.price=price;r.store=s.store;if(price==null)r.bought=false}
  else{
    s.id=records.length?Math.max(...records.map(t=>t.id))+1:0
    records.unshift({id:s.id,p:s.p,price,qty:a==='submit'?s.qty:1,total:Number(s.digits),bought:false,age:0,store:s.store})
    s.from='scan'
  }
  s.edit=false;show(s,'result');refresh(s);return
 }
 case 'open':s.from=s.view;s.id=n;show(s,'result');return
 case 'exitResult':show(s,s.from||'scan');return
 case 'save':{
  const marked=saved.has(r.p);if(marked)saved.delete(r.p);else saved.add(r.p)
  render(s);refresh(s);toast(s,marked?'Removed from saved':'Saved to Activity');return
 }
 case 'applyPrice':r.price=s.tryPrice;r.qty=1;s.tryPrice=null;break
 case 'cancelPrice':s.tryPrice=null;break
 case 'buy':
  r.bought=!r.bought;render(s);refresh(s);toast(s,r.bought?'Added to Activity':'Purchase removed');return
 case 'list':s.filter=n;show(s,'list');return
 case 'day':s.day=s.day===n?-1:n;render(s);return
 case 'setPeriod':s.period=n;s.day=-1;break
 case 'setStore':if(s.view==='entry')s.store=n;else prefs.store=n;break
 case 'setRegion':prefs.region=n;break
 case 'defaults':Object.assign(prefs,{good:20,great:30,high:15});break
 case 'toggle':prefs[k]=!prefs[k];break
 case 'clear':records=[];saved.clear();slots.forEach(t=>{if(t.view==='result'||t.view==='entry')Object.assign(t,emptySlot())});break
 case 'dismiss':break
 default:s.modal=a;render(s,true);return
 }
 let y=el(s).querySelector('.scroll')?.scrollTop
 s.modal='';render(s);if(y)el(s).querySelector('.scroll').scrollTop=y;refresh(s)
}
document.addEventListener('click',e=>{
 let button=e.target.closest('[data-act]'),s=slots[e.target.closest('.phone')?.dataset.slot]
 if(button)act(s,button.dataset.act)
 else if(e.target.matches('.shade'))act(s,s.modal?'dismiss':'cancelEntry')
})
main.addEventListener('input',e=>{
 const input=e.target,s=slots[input.closest('.phone').dataset.slot],rule=input.dataset.rule
 if(input.closest('.scale')){
  const p=products[get(s.id).p],x=Number(input.value)-50
  const width=x<0?p.usual-Math.min(...p.prices):Math.max(...p.prices)-p.usual
  s.tryPrice=Math.max(1,Math.round(p.usual+x/40*width))
  const model=document.createElement('div')
  model.innerHTML=verdict(s)
  const current=el(s)
  for(const selector of ['.heroTitle','.heroPic','.explain','.priceRow','.action','.marker']){
    current.querySelector(selector).innerHTML=model.querySelector(selector).innerHTML
  }
  current.querySelector('.result').style.cssText=model.querySelector('.result').style.cssText
  current.querySelector('.scale').style.cssText=model.querySelector('.scale').style.cssText
  input.setAttribute('aria-valuetext',cash(s.tryPrice))
  return
 }
 if(input.type==='search'){
  s.query=input.value;el(s).querySelector('.matches').innerHTML=results(s.query);return
 }
 if(rule){
  prefs[rule]=+input.value
  if(prefs.good>=prefs.great){if(rule==='great')prefs.good=prefs.great-5;else prefs.great=prefs.good+5}
  rules.forEach(([key,label,dir])=>{
   el(s).querySelector('[data-rule="'+key+'"]').value=prefs[key]
   el(s).querySelector('#pct-'+key).textContent=prefs[key]+'% '+dir
   el(s).querySelector('#eg-'+key).textContent=example(key)
  });refresh(s)
 }
})
document.addEventListener('keydown',e=>{
 let s=slots[e.target.closest('.phone')?.dataset.slot]||slots.find(t=>t.modal||t.view==='entry')||slots[0]
 if(e.key==='Escape'){if(s.modal)act(s,'dismiss');else if(s.view==='entry')act(s,'cancelEntry');else act(s,'scan')}
 else if(s.view==='entry'&&!s.modal){
  if(/^\d$/.test(e.key))act(s,'key:'+e.key)
  if(e.key==='Backspace')act(s,'key:del')
  if(e.key==='Enter'&&e.target.tagName!=='BUTTON')act(s,unit(s)?'submit':'sample')
 }
})
let isCompact=compact()
window.addEventListener('resize',()=>{if(isCompact!==compact()){isCompact=compact();paint()}else fit()})
arrange(0)


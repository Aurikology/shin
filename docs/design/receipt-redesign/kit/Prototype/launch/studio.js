const select=q=>document.querySelector(q), main=select('main'),modal=select('dialog')
const voices=['Warm','Deadpan','Blunt'], demos=['“Nice find! That’s $1.20 less than usual.”','“$2.49. Typically $3.69. You save $1.20.”','“Grab it. It’s $1.20 below the usual price.”']
const posters=['01-Verdict','02-Scanner','03-Stores','04-Offers','05-Savings','06-Voices']
const examples=['Is that a good price?','Scan it in the aisle.','See what stores charge.','Two for $5. Worth it?','See what you saved.','How blunt should I be?']
const stages=['01-Welcome','02-Scan','03-Guess','04-Verdict'],steps=['Welcome','Sample scan','Price guess','Verdict','Choose a voice']
const descriptions=['Is that a good price? Scan a barcode to see what’s typical before it goes in your cart.','Tap the barcode to scan a sample soda can. No camera access needed.','Would you buy this 355 mL can of Orange Squeeze at $2.49?','Great price. The shelf price is $2.49. That’s $1.20 less than the typical price of $3.69.']
let page='brand',step=0,voice=0,year=true,guess=''
function hit(label,action,x,y,w,h){
 return '<button class="hit" style="left:'+x/4.4+'%;top:'+y/9.56+'%;width:'+w/4.4+'%;height:'+h/9.56+'%" aria-label="'+label+'" data-go="'+action+'"></button>'
}
function screen(){
 let name=stages[step]||'05-'+voices[voice],alt=descriptions[step]||('Pick your Pexi. '+voices[voice]+' says '+demos[voice]),h=''
 const center=(t,k,y)=>hit(t,k,18,y,404,74)
 if(page==='paywall'){
 name=year?'Annual':'Monthly'
 alt='Pexi Plus. 100 scans per week, compared with 10 on Free. '+(year?'Yearly for $29.99':'Monthly for $3.99')+'. Renews automatically. Cancel in Apple ID settings at least 24 hours before renewal.'
 h=hit('Close paywall','exit',15,26,68,68)+hit('Yearly, $29.99','yr',20,503,400,100)+hit('Monthly, $3.99','mo',20,605,400,100)+center('Preview subscription','subscribe',755)+hit('Restore purchases','restore',8,899,174,56)+hit('Terms','terms',192,899,110,56)+hit('Privacy','privacy',304,899,124,56)
 }else{
 if(step>0)h+=hit('Back','step'+(step-1),18,32,64,68)
 if(step>0&&step<4)h+=hit('Skip to scanner','scan',340,30,100,72)
 if(step===0)h+=center('Try a sample scan','step1',800)+hit('Skip to scanner','scan',40,877,360,77)
 if(step===1)h+='<span class="beam"></span>'+hit('Scan the barcode','step2',68,490,304,194)+center('Scan this can','step2',825)
 if(step===2)h+=hit('Good deal','good',18,790,200,94)+hit('Too much','bad',220,790,200,94)+center('Show me the answer','reveal',878)
 if(step===3)h+=center('Choose your Pexi','step4',843)+(guess?'<div class="feedback">'+guess+'</div>':'')
 if(step===4)h+=voices.map((v,i)=>hit(v,'tone'+i,22+i*132,648,128,150)).join('')+center('Start scanning','scan',822)
 }
 return '<section class="device" aria-live="polite"><img src="'+name+'.webp" alt="'+alt+'">'+h+'</section>'
}
function choices(){
 return '<div class="choices">'+voices.map((n,i)=>'<button aria-pressed="'+(i===voice)+'" data-go="voice'+i+'"><img alt="" src="'+n+'.png"><span>'+n+'</span></button>').join('')+'</div><p class="quote" aria-live="polite">'+demos[voice]+'</p>'
}
function brand(){
 return '<div class="wrap"><div class="left"><div class="art"><img class="word" alt="Pexi wordmark" src="Pexi-Ink.svg"><img class="icon" alt="Smiling receipt app icon" src="Pexi-Icon.svg"></div><div class="personas">'+choices()+'</div></div>'+screen()+'</div>'
}
function store(){
 return '<section class="store"><div class="listing"><img src="Pexi-Icon.svg" alt=""><div><h1>Pexi: Grocery Price Scanner</h1><p>Is that a good price?</p></div><a class="dark" href="#onboarding">Open</a></div><div class="posters">'+posters.map((img,i)=>'<button data-go="poster'+i+'"><img src="'+img+'.webp" alt="'+examples[i]+'"></button>').join('')+'</div><article><strong>That yellow sale tag looks convincing.</strong><p>But what does this usually cost? Scan a grocery barcode or type the product name to see a typical price. Enter the shelf price and Pexi tells you how it stacks up.</p></article></section>'
}
function detail(){
 const plus=page==='paywall'
 return '<div class="preview"><div class="steps"><h1>'+(plus?'Pexi Plus':'First scan')+'</h1><p>'+(plus?'Compare plans or preview the purchase flow. This demo won’t charge you.':'Try the sample barcode, guess the price verdict and pick a voice for your next shop.')+'</p><div>'+(plus?['Yearly','Monthly']:steps).map((n,i)=>'<button aria-pressed="'+(plus?(year?i===0:i===1):step===i)+'" data-go="'+(plus?(i?'mo':'yr'):'step'+i)+'">'+n+'</button>').join('')+'</div></div>'+screen()+'</div>'
}
function draw(){
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('current',a.hash==='#'+page))
 main.innerHTML=page==='brand'?brand():page==='store'?store():detail()
}
function route(){
 page=['onboarding','paywall','store'].includes(location.hash.slice(1))?location.hash.slice(1):'brand'
 step=0;guess='';draw();window.scrollTo(0,0)
}
function message(title,content){
 select('#dialogBody').innerHTML='<article><h2>'+title+'</h2><p>'+content+'</p><button class="dark" data-go="close">Done</button></article>'
 modal.showModal()
}
function poster(i){
 const n=(i+posters.length)%posters.length
 select('#dialogBody').innerHTML='<img style="max-height:83dvh" alt="'+examples[n]+'" src="'+posters[n]+'.webp"><div class="row"><button data-go="poster'+((n+5)%6)+'">Previous</button><span>'+(n+1)+' / 6</span><button data-go="poster'+((n+1)%6)+'">Next</button></div>'
 if(!modal.open)modal.showModal()
}
document.addEventListener('click',e=>{
 let a=e.target.closest('[data-go]')?.dataset.go
 if(!a)return
 let i=+a.slice(-1)
 if(a.startsWith('poster'))return poster(i)
 if(a==='close')return modal.close()
 if(a==='scan')return location.assign('../index.html?play&voice='+voices[voice])
 if(a==='exit')return location.assign(document.referrer.includes(location.origin+'/?')?'../index.html?play':'#brand')
 if(a==='restore')return message('Restore purchases','This demo has no linked Apple ID. In the app, this checks for an existing Pexi Plus subscription.')
 if(a==='terms')return message('Subscription terms','Pexi Plus includes 100 barcode scans per week. Payment is charged to your Apple ID at confirmation. Manage or cancel in your Apple ID settings at least 24 hours before renewal. Apple handles refunds. Sold by Jamin Xu (Pexi). Contact usepexiapp@gmail.com.')
 if(a==='privacy')return message('Privacy in this preview','The sample scan uses a photo. This preview has no camera, account or billing connection. No purchase or scan is submitted.')
 if(a==='subscribe')return message('Subscription preview','You selected Pexi Plus for '+(year?'$29.99 per year':'$3.99 per month')+'. The live app would request confirmation from Apple. No charge was made.')
 if(a==='yr'||a==='mo')year=a==='yr'
 if(['good','bad','reveal'].includes(a)){guess=({good:'You called it.',bad:'Better than you thought.',reveal:''})[a];step=3}
 if(a.startsWith('step')){step=i;if(i<=2)guess=''}
 if(a.startsWith('voice')||a.startsWith('tone'))voice=i
 draw()
})
select('#close').onclick=()=>modal.close()
modal.addEventListener('click',e=>{if(e.target===modal)modal.close()})
window.addEventListener('hashchange',route)
route()
;[...stages,...voices.map(v=>'05-'+v),'Annual','Monthly'].forEach(n=>{const img=new Image();img.src=n+'.webp'})


Object.assign(glyphs,{
 menu:'M3 5h18M3 12h13M3 19h18',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 bell:'M5 10a7 7 0 1 1 14 0v4l2 3H3l2-3zM10 20q2 3 4 0',
 exit:'M14 4H4v16h10M10 12h12m-5-5 5 5-5 5',
 people:icons[4]
});
const mobileUI=matchMedia('(max-width:1000px)');
let narrow=false,rangeDays=7,toastTimer;
const navItems=[...$('nav').children];
navItems.forEach((b,i)=>{
 b.title=titles[i];b.setAttribute('aria-label',titles[i]);
 b.innerHTML=b.querySelector('svg').outerHTML+'<span>'+titles[i]+'</span>';
});
$('#toggle').innerHTML=glyph('menu');
$('#logout').innerHTML=glyph('exit')+'<span>تسجيل الخروج</span>';
$('#logout').title='تسجيل الخروج';
$('#access').innerHTML=glyph('people')+'<span>الإدارة</span>';
$('#access').title='الإدارة';
$('#lookup').insertAdjacentHTML('afterbegin',glyph('search'));
function setDrawer(open){
 const small=mobileUI.matches;
 $('#panel').classList.toggle('narrow',!small&&narrow);
 $('#shade').hidden=!(small&&open);
 $('#side').inert=small&&!open;
 $('article').inert=$('#dock').inert=small&&open;
 $('#toggle').setAttribute('aria-expanded',small?open:!narrow);
 if(small&&open)$('#dismiss').focus();
}
$('#toggle').onclick=()=>{if(!mobileUI.matches)narrow=!narrow;setDrawer(true)};
$('#dismiss').onclick=$('#shade').onclick=()=>{setDrawer(false);$('#toggle').focus()};
mobileUI.addEventListener('change',()=>setDrawer(false));
setDrawer(false);
function savedToast(){
 clearTimeout(toastTimer);
 $('#toast').innerHTML=glyph('check')+' تم الحفظ بنجاح';
 $('#toast').hidden=false;
 toastTimer=setTimeout(()=>$('#toast').hidden=true,2300);
}
function visit(i,q=''){
 navItems[i].click();
 const input=$('#find')||$('#query');
 if(input){input.value=q;input.oninput()}
}
function pending(){
 return kitchenOnly?[]:orders.filter(o=>o.date<=today&&!['ملغى','تم التسليم'].includes(o.status)).sort((a,b)=>a.date.localeCompare(b.date));
}
const restock=()=>stock.filter(x=>x.qty<=x.min).sort((a,b)=>a.qty-b.qty);
function palette(alerts){
 show('<h2>'+(alerts?'مركز التنبيهات':'البحث الشامل')+'</h2><input id="term" type="search" placeholder="'+(alerts?'تصفية التنبيهات':'ابحث في الأقسام والسجلات…')+'"><div id="matches"></div>');
 const input=$('#term');
 function draw(){
  const q=input.value.trim().toLowerCase(),hits=[];
  function result(group,text,sub,action){
   if([group,text,sub].join(' ').toLowerCase().includes(q))hits.push({group,text,sub,action});
  }
  if(!alerts)navItems.forEach((b,i)=>{if(!b.hidden)result('الأقسام',titles[i],'',()=>{dialog.close();visit(i)})});
  if(alerts||q){
   for(const o of alerts?pending():kitchenOnly?[]:orders)
    result(alerts?(o.date<today?'تأخر التسليم':'تسليم اليوم'):'الطلبات',o.name+' · '+o.id,[o.date,o.status,o.items].join(' · '),()=>detailsOf(o));
   for(const x of alerts?restock():stock)
    result(alerts?'تحتاج للتزويد':'المخزون',x.name,x.qty+' '+x.unit,()=>{dialog.close();visit(2,x.name)});
   if(!alerts)for(const i of [3,4].filter(i=>sectionLevel(i)))for(const x of i===3?products:clients)
    if(!x.archived)result(titles[i],x.name,x.category||x.phone||'',()=>{dialog.close();visit(i,x.name)});
  }
  $('#matches').innerHTML=hits.map(({group,text,sub},i)=>'<button data-hit="'+i+'"><span>'+esc(group)+'</span><b>'+esc(text)+'</b><small>'+esc(sub)+'</small></button>').join('')||'<p class="empty">'+(alerts&&!q?'لا توجد طلبات مستحقة أو مواد تحتاج للتزويد':'لا توجد نتائج')+'</p>';
  $('#matches').querySelectorAll('button').forEach((b,i)=>b.onclick=hits[i].action);
 }
 input.oninput=draw;draw();input.focus();
 dialog.addEventListener('close',()=>{$('#details').onkeydown=null},{once:true});
 $('#details').onkeydown=e=>{
  if(!input.isConnected)return;
  const buttons=[...document.querySelectorAll('[data-hit]')],idx=buttons.indexOf(e.target);
  if(e.key==='Enter'&&e.target===input){e.preventDefault();buttons[0]?.click()}
  if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();(buttons[idx+(e.key==='ArrowDown'?1:-1)]||input).focus();
  }
 };
}
$('#lookup').onclick=()=>palette(false);
$('#bell').onclick=()=>palette(true);
document.addEventListener('keydown',e=>{
 if($('#panel').hidden||dialog.open)return;
 if(e.key==='Escape'&&!$('#shade').hidden)$('#dismiss').click();
 if((e.ctrlKey||e.metaKey)&&e.code==='KeyK'){e.preventDefault();setDrawer(false);palette(false)}
});
function orderTabs(){
 const filter=$('#filter');
 let tabs=$('#orderTabs');
 if(!tabs){tabs=document.createElement('div');tabs.id='orderTabs';$('.tools').after(tabs)}
 tabs.innerHTML=[...filter.options].map((o,i)=>'<button aria-pressed="'+o.selected+'" data-state="'+i+'">'+esc(o.text)+'</button>').join('');
 tabs.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{filter.selectedIndex=i;filter.onchange();tabs.children[i].focus()});
}
function syncUI(){
 navItems.forEach((b,i)=>b.setAttribute('aria-current',page===i?'page':'false'));
 const count=pending().length+restock().length;
 $('#bell').innerHTML=glyph('bell')+(count?'<sup>'+count+'</sup>':'');
 $('#bell').title='التنبيهات · '+count;
 const links=navItems.map((_,i)=>i).filter(i=>!navItems[i].hidden).slice(0,4);
 $('#dock').innerHTML=links.map(i=>'<button class="'+(page===i?'chosen':'')+'">'+navItems[i].innerHTML+'</button>').join('')+'<button>'+glyph('menu')+'المزيد</button>';
 [...$('#dock').children].forEach((b,j)=>b.onclick=()=>j===links.length?setDrawer(true):visit(links[j]));
 if(!page){
  drawRevenue();
  const low=restock();
  const active=orders.filter(o=>o.date===$('#day').value&&o.status!=='ملغى');
  const delivered=active.filter(o=>o.status==='تم التسليم').length;
  const counts=[null,[delivered,active.length],[active.length-delivered,active.length],[low.length,stock.length]];
  document.querySelectorAll('.metric').forEach((el,i)=>{
   if(i===0){
    const payments=orders.flatMap(paymentsFor);
    const vals=Array.from({length:7},(_,j)=>sumBy(payments.filter(x=>x.date===dateAt($('#day').value,j-6)),x=>x.value));
    const min=Math.min(0,...vals),span=Math.max(0,...vals)-min||1;
    const points=vals.map((v,j)=>[j*12,27-24*(v-min)/span].join(',')).join(' ');
    el.insertAdjacentHTML('beforeend','<svg class="spark" viewBox="0 0 72 30" aria-label="صافي آخر سبعة أيام"><polyline fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" points="'+points+'"/></svg>');
    return;
   }
   const [a,b]=counts[i];
   el.insertAdjacentHTML('beforeend','<button class="meter" aria-label="'+['','عرض الطلبات','عرض الطلبات بانتظار التسليم','عرض المخزون'][i]+'" style="--part:'+(b?100*a/b:0)+'%">'+glyph('arrow')+'</button>');
   el.querySelector('button').onclick=()=>{
    if(i===3)return $('#viewStock').click();
    visit(1);
    if(i===2){$('#filter').value='pending';$('#filter').onchange()}
   };
  });
  $('.alerts').insertAdjacentHTML('beforeend',low.length?low.slice(0,3).map(material).join(''):'<div class="clearStock">'+glyph(stock.length?'check':'box')+'<b>'+(stock.length?'المخزون فوق الحد الأدنى':'ابدأ بتسجيل المواد')+'</b><small>'+(stock.length?'لا توجد مواد تحتاج للتزويد':'حدّد الحد الأدنى لكل مادة لتظهر تنبيهات التزويد هنا')+'</small></div>');
  $('#viewStock').onclick=()=>{visit(2);if(low.length){$('#kind').selectedIndex=3;$('#kind').onchange()}};
  if(low.length)$('#viewStock').textContent='عرض النواقص ←';
  $('.orders .sectionTitle').insertAdjacentHTML('beforeend','<button id="seeOrders">كل الطلبات ←</button>');
  $('#seeOrders').onclick=()=>visit(1);
  if(allowed('stock')===2&&!stock.length&&!products.length&&!orders.length){
   $('.orders .empty').innerHTML='<b>جهّز أول طلب</b><p>سجّل المواد والمنتجات، ثم أضف الوصفة وسجّل الإنتاج.</p><button id="startStock">إضافة أول مادة</button>';
   $('#startStock').onclick=()=>{visit(2);$('#add').click()};
  }
 }
}
function drawRevenue(){
 const end=$('#day').value,days=Array.from({length:rangeDays},(_,i)=>dateAt(end,i+1-rangeDays));
 const receipts=orders.flatMap(paymentsFor);
 const vals=days.map(d=>sumBy(receipts.filter(x=>x.date===d),x=>x.value));
 const hi=Math.max(0,...vals),lo=Math.min(0,...vals),span=hi-lo||1;
 const X=i=>100*i/(rangeDays-1),Y=v=>92-84*(v-lo)/span;
 // Smooth joins that stay inside the two adjacent daily values.
 const path=vals.map((v,i)=>{
  if(!i)return '0,'+Y(v);
  const mid=(X(i-1)+X(i))/2;
  return ' C'+mid+','+Y(vals[i-1])+' '+mid+','+Y(v)+' '+X(i)+','+Y(v);
 }).join('');
 const scale=hi===lo?'':Array.from({length:5},(_,i)=>'<bdi class="axis" style="top:'+(8+21*i)+'%">'+Number((hi-span*i/4).toFixed(2)).toLocaleString('en-US',{notation:'compact',maximumFractionDigits:2})+'</bdi>').join('');
 const short=d=>d.slice(5).split('-').reverse().join('/');
 const graph='<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="honey" x2="0" y2="1"><stop stop-color="#ffbd27" stop-opacity=".52"/><stop offset="1" stop-color="#ffdc82" stop-opacity=".04"/></linearGradient></defs><path fill="url(#honey)" d="M'+path+' L100,'+Y(0)+' H0 Z"/><path d="M0 '+Y(0)+' H100" stroke="#cfc1ae" stroke-dasharray="4 5" vector-effect="non-scaling-stroke"/><path d="M'+path+'" stroke="#ed900e" fill="none" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-width="3.5"/></svg>';
 const points=vals.map((v,i)=>'<button style="left:'+X(i)+'%;top:'+Y(v)+'%" aria-label="'+days[i]+' · '+money(v)+'"></button>').join('');
 const ticks=days.map((d,i)=>Array.from({length:7},(_,n)=>Math.round(n*(rangeDays-1)/6)).includes(i)?'<span style="left:'+X(i)+'%">'+short(d)+'</span>':'').join('');
 $('.revenue').innerHTML=title('chart','صافي التحصيلات','<select aria-label="مدة الرسم" id="range">'+[7,14,30].map(n=>'<option value="'+n+'" '+(rangeDays===n?'selected':'')+'>'+n+(n===7?' أيام':' يوماً')+'</option>').join('')+'</select>')+
 '<strong>'+money(sumBy(vals,v=>v))+'</strong><output id="reading"></output><div class="plot">'+scale+graph+points+ticks+'</div>';
 $('#range').onchange=e=>{rangeDays=Number(e.target.value);drawRevenue();$('#range').focus()};
 const nodes=[...document.querySelectorAll('.plot button')];
 function read(i){
  nodes.forEach((b,k)=>b.classList.toggle('point',k===i));
  $('#reading').textContent=short(days[i])+'  ·  '+money(vals[i]);
  $('.plot').style.setProperty('--cursor',X(i)+'%');
 }
 nodes.forEach((b,i)=>b.onfocus=b.onmouseenter=b.onclick=()=>read(i));read(rangeDays-1);
}
const validPhoto=s=>typeof s==='string'&&s.length<=60000&&/^data:image\/webp;base64,[a-zA-Z0-9+/]+=*$/.test(s);
function thumbnail(x){return validPhoto(x.photo)?'<img class="thumb" alt="" src="'+x.photo+'">':glyph('box')}
function photoField(record){
 const submit=$('#details [type=submit]');
 submit.insertAdjacentHTML('beforebegin','<div id="photoBox"><i></i><label>صورة المنتج<input type="file" accept="image/png,image/jpeg,image/webp"></label><input type="hidden" name="photo"><button type="button">حذف الصورة</button></div>');
 const box=$('#photoBox'),file=box.querySelector('[type=file]'),remove=box.querySelector('button');
 function preview(photo){
  box.querySelector('i').innerHTML=thumbnail({photo});box.querySelector('[name=photo]').value=validPhoto(photo)?photo:'';
  remove.hidden=!validPhoto(photo);
 }
 preview(record.photo);
 remove.onclick=()=>{file.value='';preview('')};
 file.onchange=async()=>{
  const f=file.files[0];if(!f)return;
  submit.disabled=remove.disabled=file.disabled=true;
  const error=box.parentElement.querySelector('#error');error.textContent='';
  try{
   if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>8000000)throw Error();
   const pic=await createImageBitmap(f),canvas=document.createElement('canvas');
   const side=Math.min(pic.width,pic.height);
   canvas.width=canvas.height=220;
   canvas.getContext('2d').drawImage(pic,(pic.width-side)/2,(pic.height-side)/2,side,side,0,0,220,220);pic.close();
   const photo=canvas.toDataURL('image/webp',0.78);
   if(!validPhoto(photo))throw Error();
   preview(photo);
  }catch{error.textContent='تعذّر تحميل الصورة. اختر صورة JPG أو PNG أو WebP بحجم أقل من 8 ميغابايت.'}
  finally{submit.disabled=remove.disabled=file.disabled=false}
 };
}

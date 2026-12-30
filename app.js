const $=s=>document.querySelector(s);
document.querySelectorAll('.mark').forEach(el=>el.append($('#brand').content.cloneNode(true)));
const titles=['لوحة التحكم','الطلبات','المخزون','المنتجات','الزبناء','الوصفات','الإنتاج','المشتريات','المالية'];
const icons=['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','M5 4h14v17H5zM9 9h6M9 14h6','M2 7l10-5 10 5v11l-10 5-10-5zM2 7l10 5 10-5M12 12v11'];
icons.push('M3 3h9l10 10-9 9L3 12ZM8 8h.1','M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2a8 6 0 0 1 16 0v2');
icons.push('M4 3h16v18H4zM8 3v18m3-13h6m-6 5h5','M6 17V12a4 4 0 0 1 1-8 6 6 0 0 1 10 0 4 4 0 0 1 1 8v9H6zM6 17h12','M2 3h3l3 13h11l3-10H6M9 20h1m8 0h1');
icons.push('M3 7V5a2 2 0 0 1 2-2h13v4M3 6h16a2 2 0 0 1 2 2v11H5a2 2 0 0 1-2-2ZM21 11h-6v4h6');
let kitchenOnly=false,ownerMode=false;
let page=0,orders=[],stock=[],auth,stops=[],generation=0;
const localDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Casablanca'}).format(new Date());
let today=localDay();
setInterval(()=>{
 const next=localDay();if(today===next||$('dialog').open)return;
 const previous=today;today=next;
 if($('#day').value===previous)$('#day').value=next;
 if(endDate===previous)endDate=next;
 if(!$('#panel').hidden)refreshView();
},30000);
const dateAt=(date,i)=>new Date(Date.parse(date)+86400000*i).toISOString().slice(0,10);
const money=x=>Number(x).toLocaleString('en-US',{maximumFractionDigits:2})+' د.م.';
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const glyphs={
 cash:'M3 7V5a2 2 0 0 1 2-2h13v4M3 6h16a2 2 0 0 1 2 2v11H5a2 2 0 0 1-2-2ZM21 11h-6v4h6',
 bag:'M4 7h16l1 14H3ZM8 10V6a4 4 0 0 1 8 0v4',
 time:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 box:icons[2],chart:'M3 3v18h18M8 16v-5m5 5V5m5 11V9',
 arrow:'M19 12H5m6-6-6 6 6 6',check:'M4 12l5 5L20 6'
};
const glyph=k=>`<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${glyphs[k]}"/></svg>`;
const metric=(key,name,value,hint)=>`<section class="card metric ${key}"><div class="label"><i>${glyph(key)}</i>${name}</div><strong>${value}</strong><small>${hint}</small></section>`;
const title=(key,name,extra='')=>`<div class="sectionTitle"><h2>${glyph(key)}${name}</h2>${extra}</div>`;
function material(x){
 const qty=Number(x.qty),min=Number(x.min),low=qty<=min;
 const pct=min>0?Math.min(100,Math.max(0,50*qty/min)):qty>0?100:0;
 return `<div class="material ${low?'warn':''}">
 <div><b>${esc(x.name)}</b><span class="tag ${low?'':'done'}">${qty<=0?'نفد المخزون':qty===min?'بلغ الحد الأدنى':low?'يلزم التزويد':'متوفر'}</span></div>
 <div class="track"><i style="width:${pct}%"></i></div>
 <div><b>${qty} ${esc(x.unit)}</b><small>الحد الأدنى ${min} ${esc(x.unit)}</small></div></div>`;
}
function orderTile(o,i){
 const state=o.status==='تم التسليم'?'done':o.status==='جاهز للتسليم'?'ready':'';
 const due=outstanding(o);
 return `<button class="orderTile" data-i="${i}">
 <span class="line"><bdi>${esc(o.id)}</bdi><span data-stage="${states.indexOf(o.status)}" class="tag ${state}">${returnsOf(o).length?'مرتجع':esc(o.status)}</span></span>
 <span class="client"><i>${esc(Array.from(o.name||'?')[0])}</i><span><b>${esc(o.name)}</b><small>${esc(o.items)}</small></span></span>
 <span class="line price"><b>${money(netSale(o))}</b><small>${o.status==='ملغى'?'ملغى':due>0?'باقي '+money(due):'مدفوع بالكامل'}</small></span>
 <span class="line more">${page===1?esc(o.date):"تفاصيل الطلب"} ${glyph('arrow')}</span></button>`;
}
const total=list=>list.reduce((s,o)=>s+Number(o.paid||0),0);
const row=(a,b,c='')=>'<div class="row"><span>'+a+'</span><span>'+b+'</span>'+c+'</div>';
$('nav').innerHTML=titles.map((t,i)=>`<button><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="${icons[i]}"/></svg>${t}</button>`).join('');
[...$('nav').children].forEach((b,i)=>b.onclick=()=>{page=i;setDrawer(false);render();window.scrollTo(0,0)});
$('#day').onchange=()=>{if(!$('#day').value)$('#day').value=today;render()};
$('#close').onclick=()=>$('dialog').close();
function openPanel(mode){
 $('#login').hidden=true;$('#panel').hidden=false;$('#mode').textContent=mode;
 $('#day').value=today;page=kitchenOnly?2:0;render();
}
function refreshView(){
 const fields=['#query','#filter','#allDays','#find','#kind','#from','#to'];
 const current=fields.map(s=>[s,$(s)?.value,$(s)?.checked,document.activeElement===$(s)]);
 render();
 for(const [s,value,checked,focus] of current){
  const el=$(s);if(!el||value===undefined)continue;
  el.value=value;if(el.type==='checkbox')el.checked=checked;
  if(focus)el.focus();
 }
 for(const s of ['#query','#find'])$(s)?.oninput?.();
}
function render(){renderPage();syncUI()}
function renderPage(){
 if(!sectionLevel(page))page=titles.findIndex((_,i)=>sectionLevel(i));
 editable=sectionLevel(page)===2;
 const date=$('#day').value;
 const list=orders.filter(o=>o.date===date&&o.status!=='ملغى');
 const low=stock.filter(x=>x.qty<=x.min);
 $('#heading').textContent=$('#current').textContent=titles[page];$('#day').hidden=page>=2;
 $('.banner').dataset.section=['overview','orders','stock','products','clients','recipes','production','purchases','finance'][page];
 $('#dateText').textContent=page>=2?['المخزون الحالي','دليل المنتجات والأسعار','سجل الزبناء','المقادير وتكلفة الوحدة','دفعات الإنتاج','استلام المواد','الحسابات والتقارير'][page-2]:new Date(date+'T12:00').toLocaleDateString('ar-MA',{dateStyle:'full'});
 $('#add').hidden=!editable;
 $('#add').textContent=page===3?'＋ منتج جديد':page===4?'＋ زبون جديد':'＋ طلب جديد';
 [...$('nav').children].forEach((b,i)=>b.classList.toggle('active',page===i));
 if(page===8)return finance();
 if(page===2||page>=5)return operations();
 if(page>=3)return directory();
 const table=page===0?`<section class="orders">${title('bag',date===today?'طلبات اليوم':'طلبات '+esc(date),'<span class="count">'+list.length+'</span>')}
 <div class="tiles">${list.map(orderTile).join('')||'<p class="card empty">لا توجد طلبات لهذا التاريخ</p>'}</div></section>`:"";
 const net=sumBy(orders.flatMap(paymentsFor).filter(p=>p.date===date),p=>p.value);
 const delivered=list.filter(o=>o.status==='تم التسليم').length;
 const metrics=`<div class="cards">
 ${metric('cash','صافي التحصيلات',money(net),'بعد الإرجاعات')}
 ${metric('bag','عدد الطلبات',list.length,'تم تسليم '+delivered+' من '+list.length)}
 ${metric('time','بانتظار التسليم',list.length-delivered,'جاهز للتسليم · '+list.filter(o=>o.status==='جاهز للتسليم').length)}
 ${metric('box','تحتاج للتزويد',low.length,'من أصل '+stock.length+' مواد بالمخزون')}</div>`;
 $('#content').innerHTML=page===1?orderDirectory():
 metrics+`<div class="split"><section class="card revenue"></section>
 <section class="card alerts">${title('box','تنبيهات المخزون','<button id="viewStock">عرض الكل ←</button>')}</section></div>`+table;
 if(page===1)bindOrders();
 else bindTiles(list);
}
$('#add').onclick=()=>page===8?expenseForm():page===2||page>=5?newOperation():page>=3?editRecord():editOrder();
function reset(message=''){
 setDrawer(false);$('#toast').hidden=true;$('#dock').replaceChildren();
 $('#access').hidden=true;$('#access').onclick=null;$('#mode').textContent='';
 $('#google').disabled=false;
 clearAdmin();documentStore=null;resetFinance();recipes=[];moves=[];products=[];clients=[];writeRemote=null;editable=false;generation++;stops.reverse().forEach(stop=>stop());stops=[];orders=[];stock=[];
 $('dialog').close();$('#content').replaceChildren();$('#details').replaceChildren();
 $('#panel').hidden=true;$('#login').hidden=false;$('#notice').textContent=message;
 auth=null;
}
$('#logout').onclick=async()=>{
 const current=auth;
 reset('جارٍ تسجيل الخروج…');
 $('#google').disabled=true;
 try{
  await current.signOut();
  $('#notice').textContent='';
 }catch{
  $('#notice').textContent='تعذّر تأكيد تسجيل الخروج. افتح الحساب وأعد المحاولة.';
 }finally{$('#google').disabled=false}
};

const sdk='https://www.gstatic.com/firebasejs/11.10.0/firebase-';
function loadFirebase(){
 return Promise.all(['app','auth','firestore'].map(m=>import(sdk+m+'.js')));
}
let firebaseReady;
async function prepareFirebase(){
 const [app,a,f]=await loadFirebase();
 const instance=app.initializeApp(window.firebaseConfig,'session-1');
 const current=a.getAuth(instance);
 await current.authStateReady();
 await a.setPersistence(current,a.browserLocalPersistence);
 return {a,f,instance,current};
}
async function startSession(restore){
 if(!window.firebaseConfig||location.protocol==='file:'){
 $('#notice').textContent='افتح الموقع من رابط الويب لتسجيل الدخول.';return;
 }
 const id=++generation;
 $('#google').disabled=true;
 $('#notice').textContent='جارٍ التحقق من صلاحية الدخول…';
 try{
 const {a,f,instance,current}=await (firebaseReady??=prepareFirebase().catch(err=>{firebaseReady=null;throw err}));
 if(id!==generation)return;
 let user=current.currentUser;
 if(!restore){
  const provider=new a.GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  ({user}=await a.signInWithPopup(current,provider));
 }
 if(id!==generation)return;
 if(!user)return reset();
 auth=current;
 stops.push(a.onAuthStateChanged(current,next=>{
  if(id===generation&&next?.uid!==user.uid)reset();
 }));
 const db=f.getFirestore(instance);
 adminApi=managementStore(f,db,user.email);
 documentStore=orderDocuments(f,db,user.email);
 writeRemote=(key,item,extra)=>f.runTransaction(db,async tx=>{
  const changes=[[key,item],...extra];
  if(['orders','expenses','products','clients','recipes','settings','staff','users'].includes(key)){
   const entry=f.doc(f.collection(db,'audit'));
   item.auditId=entry.id;
   changes.push(['audit',{id:entry.id,version:1,by:user.email,at:f.serverTimestamp(),source:key,recordId:item.id,snapshot:{...item}}]);
  }
  const movement=changes.find(([key])=>key==='moves')?.[1];
  if(movement){
   movement.operator=user.uid;movement.at=f.serverTimestamp();
   if(!movement.operator)delete movement.operator;
   movement.deltas={};
   for(const [collection,doc] of changes){
    if(collection!=='stock')continue;
    const line=byId(movement.lines,doc.id);
    if(!line)throw Error('حركة المخزون غير مكتملة');
    doc.movementId=movement.id;
    movement.deltas[doc.id]=line.delta;
   }
  }
  for(const [collection,doc] of changes){
   if(collection==='audit')continue;
   if(collection==='users'){
    const old=await tx.get(f.doc(db,collection,doc.id));
    if((old.data()?.version||0)!==doc.version-1||old.exists()!==!!doc.existing)throw Error('conflict');
    continue;
   }
   const previous=await tx.get(f.doc(db,collection,doc.id));
   if(previous.exists()&&collection==='moves')throw Error('الحركة مسجلة من قبل. راجع الفاتورة أو الدفعة.');
   if((previous.data()?.version??0)!==doc.version-1)throw Error('conflict');
  }
  if(financialWrite(key,item))await guardBook(f,db,tx,user.email,key,item);
  for(const [collection,doc] of changes)tx.set(f.doc(db,collection,doc.id),doc);
 });
 const fail=()=>{if(id===generation)reset('تعذّر الوصول. تحقق من الاتصال واعتماد البريد الإلكتروني.')};
 const ready=new Set();
 let subscribed=false;
 stops.push(f.onSnapshot(f.doc(db,'users',user.email),{includeMetadataChanges:true},snap=>{
 if(id!==generation||snap.metadata.fromCache)return;
 if(snap.data()?.active!==true)return fail();
 const owner=snap.data().admin===true;
 const scope=!owner&&snap.data().kitchen===true;
 const edit=owner||snap.data().canEdit===true;
 const signature=JSON.stringify([owner,scope,edit,snap.data().rights]);
 if(subscribed&&signature!==accessSignature)return reset('تغيّرت صلاحياتك، سجّل الدخول من جديد.');
 accessSignature=signature;ownerMode=owner;kitchenOnly=scope;rights=owner?null:snap.data().rights||legacyRights(scope,edit);
 if(!titles.some((_,i)=>sectionLevel(i)))return reset('لا توجد أقسام متاحة لهذا الحساب.');
 editable=edit;
 [...$('nav').children].forEach((btn,i)=>btn.hidden=!sectionLevel(i));
 $('#access').hidden=!owner;
 $('#access').onclick=owner?()=>adminPanel():null;
 if(!owner&&$('#team'))dialog.close();
 $('#mode').textContent=user.email+' · '+(owner?'المدير':editable?'تعديل':'قراءة فقط');
 if(subscribed)return;
 subscribed=true;
 const keys=['settings',...['stock','products','recipes','clients','orders'].filter(k=>allowed(k))];
 const kinds=visibleMoves();
 if(kinds.length)keys.push('moves');
 if(owner)keys.push('expenses','funds','closings','books');
 for(const key of keys){
 const ref=f.collection(db,key);
 const source=key==='moves'&&!owner&&snap.data().rights?f.query(ref,f.where('kind','in',kinds)):ref;
 stops.push(f.onSnapshot(source,{includeMetadataChanges:true},s=>{
 if(id!==generation||s.metadata.fromCache&&!ready.has(key))return;
 if(ready.has(key)&&!s.docChanges().length)return;
 const data=s.docs.map(d=>({...d.data(),id:d.id}));
 if(key==='orders')orders=data.sort((a,b)=>b.id.localeCompare(a.id));
 else if(key==='products')products=data;
 else if(key==='clients')clients=data;
 else if(key==='recipes')recipes=data;
 else if(key==='moves')moves=data;
 else if(key==='expenses')expenses=data;
 else if(key==='funds')funds=data;
 else if(key==='closings')closings=data;
 else if(key==='books')book=data[0]||emptyBook();
 else if(key==='settings')profile=byId(data,'project')||{};
 else stock=data;
 ready.add(key);
 if(ready.size===keys.length){if($('#panel').hidden)openPanel($('#mode').textContent);else refreshView()}
 },fail));
 }
 },fail));
 }catch(e){
  const reason={
   'auth/web-storage-unsupported':'فعّل تخزين بيانات الموقع في المتصفح للاحتفاظ بتسجيل الدخول.',
   'auth/popup-closed-by-user':'أُغلقت نافذة Google قبل إتمام الدخول.',
   'auth/popup-blocked':'اسمح بالنوافذ المنبثقة ثم حاول من جديد.',
   'auth/unauthorized-domain':'عنوان الموقع غير معتمد في إعدادات Firebase.',
   'auth/operation-not-allowed':'يلزم تفعيل تسجيل الدخول عبر Google في Firebase.',
   'auth/configuration-not-found':'إعدادات المصادقة غير مكتملة في Firebase.'
  };
  if(id===generation)reset(reason[e.code]||'تعذّر تسجيل الدخول. تحقق من الاتصال ثم حاول من جديد.');
 }
}
$('#google').onclick=()=>startSession(false);
window.addEventListener('DOMContentLoaded',()=>startSession(true),{once:true});


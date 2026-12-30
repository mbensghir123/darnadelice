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
 <span class="line"><bdi>${esc(o.id)}</bdi><span class="tag ${state}">${returnsOf(o).length?'مرتجع':esc(o.status)}</span></span>
 <span class="client"><i>${esc(Array.from(o.name||'?')[0])}</i><span><b>${esc(o.name)}</b><small>${esc(o.items)}</small></span></span>
 <span class="line price"><b>${money(netSale(o))}</b><small>${o.status==='ملغى'?'ملغى':due>0?'باقي '+money(due):'مدفوع بالكامل'}</small></span>
 <span class="line more">${page===1?esc(o.date):"تفاصيل الطلب"} ${glyph('arrow')}</span></button>`;
}
const total=list=>list.reduce((s,o)=>s+Number(o.paid||0),0);
const row=(a,b,c='')=>'<div class="row"><span>'+a+'</span><span>'+b+'</span>'+c+'</div>';
$('nav').innerHTML=titles.map((t,i)=>`<button><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="${icons[i]}"/></svg>${t}</button>`).join('');
[...$('nav').children].forEach((b,i)=>b.onclick=()=>{page=i;render()});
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
function render(){
 if(kitchenOnly&&![2,5,6,7].includes(page))page=2;
 if(!ownerMode&&page===8)page=0;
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
 const inventory=items=>items.map(material).join('')||'<p class="empty">لا توجد مواد لعرضها</p>';
 const table=page===0?`<section class="orders">${title('bag',date===today?'طلبات اليوم':'طلبات '+esc(date),'<span class="count">'+list.length+'</span>')}
 <div class="tiles">${list.map(orderTile).join('')||'<p class="card empty">لا توجد طلبات لهذا التاريخ</p>'}</div></section>`:"";
 const week=Array.from({length:7},(_,i)=>dateAt(date,i-6));
 const receipts=orders.flatMap(paymentsFor);
 const values=week.map(d=>sumBy(receipts.filter(p=>p.date===d),p=>p.value));
 const signed=values.some(v=>v<0);
 const chart=values.map((v,i)=>`<div class="bar ${v<0?'negative':''}"><bdi>${+v.toFixed(2)}</bdi><span><i style="height:${Math.abs(v)*(signed?68:138)/Math.max(1,...values.map(Math.abs))}px"></i></span>${week[i].slice(5).split('-').reverse().join('/')}</div>`).join('');
 const delivered=list.filter(o=>o.status==='تم التسليم').length;
 const metrics=`<div class="cards">
 ${metric('cash','صافي التحصيلات',money(values[6]),'بعد الإرجاعات')}
 ${metric('bag','عدد الطلبات',list.length,'تم تسليم '+delivered+' من '+list.length)}
 ${metric('time','بانتظار التسليم',list.length-delivered,'جاهز للتسليم · '+list.filter(o=>o.status==='جاهز للتسليم').length)}
 ${metric('box','تحتاج للتزويد',low.length,'من أصل '+stock.length+' مواد بالمخزون')}</div>`;
 $('#content').innerHTML=page===1?orderDirectory():
 metrics+`<div class="split"><section class="card revenue">${title('chart','المبالغ المحصّلة','<small>آخر 7 أيام</small>')}<strong>${money(values.reduce((a,b)=>a+b,0))}</strong><div class="chart ${signed?'signed':''}">${chart}</div></section>
 <section class="card alerts">${title('box','تنبيهات المخزون','<button id="viewStock">عرض الكل ←</button>')}${low.length?inventory(low.slice(0,3)):'<p class="empty">لا توجد تنبيهات</p>'}</section></div>`+table;
 if($('#viewStock'))$('#viewStock').onclick=()=>{$('nav').children[2].click();window.scrollTo(0,0)};
 if(page===1)bindOrders();
 else bindTiles(list);
}
$('#add').onclick=()=>page===8?expenseForm():page===2||page>=5?newOperation():page>=3?editRecord():editOrder();
function reset(message=''){
 $('#access').hidden=true;$('#access').onclick=null;$('#mode').textContent='';
 $('#google').disabled=false;
 resetFinance();recipes=[];moves=[];products=[];clients=[];writeRemote=null;editable=false;generation++;stops.reverse().forEach(stop=>stop());stops=[];orders=[];stock=[];
 $('dialog').close();$('#content').replaceChildren();$('#details').replaceChildren();
 $('#panel').hidden=true;$('#login').hidden=false;$('#notice').textContent=message;
 auth=null;
}
$('#logout').onclick=()=>reset();

const sdk='https://www.gstatic.com/firebasejs/11.10.0/firebase-';
function loadFirebase(){
 return Promise.all(['app','auth','firestore'].map(m=>import(sdk+m+'.js')));
}
let libraries=location.protocol==='file:'?null:loadFirebase().catch(()=>null);
$('#google').onclick=async()=>{
 if(!window.firebaseConfig||location.protocol==='file:'){
 $('#notice').textContent='افتح الموقع من رابط الويب لتسجيل الدخول.';return;
 }
 const id=++generation;
 $('#google').disabled=true;
 $('#notice').textContent='جارٍ التحقق من صلاحية الدخول…';
 try{
 const [app,a,f]=await libraries||await loadFirebase();
 const instance=app.initializeApp(window.firebaseConfig,'session-'+id);
 auth=a.getAuth(instance);
 const currentAuth=auth;
 stops.push(()=>currentAuth.signOut().catch(()=>{}).then(()=>app.deleteApp(instance)).catch(()=>{}));
 await a.setPersistence(auth,a.inMemoryPersistence);
 const provider=new a.GoogleAuthProvider();
 provider.setCustomParameters({prompt:'select_account'});
 const {user}=await a.signInWithPopup(auth,provider);
 const db=f.getFirestore(instance);
 writeRemote=(key,item,extra)=>f.runTransaction(db,async tx=>{
  const changes=[[key,item],...extra];
  if(key==='orders'||key==='expenses'){
   const entry=f.doc(f.collection(db,'audit'));
   item.auditId=entry.id;
   changes.push(['audit',{id:entry.id,version:1,by:user.email,at:f.serverTimestamp(),source:key,recordId:item.id,snapshot:{...item}}]);
  }
  const movement=changes.find(([key])=>key==='moves')?.[1];
  if(movement){
   movement.operator=user.uid;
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
   const previous=await tx.get(f.doc(db,collection,doc.id));
   if(previous.exists()&&collection==='moves')throw Error('الحركة مسجلة من قبل. راجع الفاتورة أو الدفعة.');
   if((previous.data()?.version??0)!==doc.version-1)throw Error('conflict');
  }
  for(const [collection,doc] of changes)tx.set(f.doc(db,collection,doc.id),doc);
 });
 const fail=()=>{if(id===generation)reset('تعذّر الوصول. تحقق من الاتصال واعتماد البريد الإلكتروني.')};
 const ready=new Set();
 let subscribed=false;
 stops.push(f.onSnapshot(f.doc(db,'users',user.email),snap=>{
 if(id!==generation)return;
 if(snap.data()?.active!==true)return fail();
 const owner=snap.data().admin===true;
 const scope=!owner&&snap.data().kitchen===true;
 const edit=owner||snap.data().canEdit===true;
 if(subscribed&&(owner!==ownerMode||scope!==kitchenOnly||edit!==editable))return reset('تغيّرت صلاحياتك، سجّل الدخول من جديد.');
 ownerMode=owner;kitchenOnly=scope;editable=edit;
 [...$('nav').children].forEach((btn,i)=>btn.hidden=scope?![2,5,6,7].includes(i):i===8&&!owner);
 $('#access').hidden=!owner;
 $('#access').onclick=owner?()=>manageAccess(f,db,id):null;
 if(!owner&&$('#team'))dialog.close();
 $('#mode').textContent=user.email+' · '+(owner?'المدير':editable?'تعديل':'قراءة فقط');
 if(subscribed)return;
 subscribed=true;
 const keys=['stock','products','recipes','moves'];
 if(!scope)keys.push('orders','clients');
 if(owner)keys.push('expenses');
 for(const key of keys){
 stops.push(f.onSnapshot(f.collection(db,key),s=>{
 if(id!==generation)return;
 const data=s.docs.map(d=>({...d.data(),id:d.id}));
 if(key==='orders')orders=data.sort((a,b)=>b.id.localeCompare(a.id));
 else if(key==='products')products=data;
 else if(key==='clients')clients=data;
 else if(key==='recipes')recipes=data;
 else if(key==='moves')moves=data;
 else if(key==='expenses')expenses=data;
 else stock=data;
 ready.add(key);
 if(ready.size===keys.length){if($('#panel').hidden)openPanel($('#mode').textContent);else refreshView()}
 },fail));
 }
 },fail));
 }catch(e){
  const reason={
   'auth/popup-closed-by-user':'أُغلقت نافذة Google قبل إتمام الدخول.',
   'auth/popup-blocked':'اسمح بالنوافذ المنبثقة ثم حاول من جديد.',
   'auth/unauthorized-domain':'عنوان الموقع غير معتمد في إعدادات Firebase.',
   'auth/operation-not-allowed':'يلزم تفعيل تسجيل الدخول عبر Google في Firebase.',
   'auth/configuration-not-found':'إعدادات المصادقة غير مكتملة في Firebase.'
  };
  if(id===generation)reset(reason[e.code]||'تعذّر تسجيل الدخول. تحقق من الاتصال ثم حاول من جديد.');
 }
};

async function manageAccess(f,db,session){
 if(session!==generation||$('#access').hidden)return;
 show(`<section id="team"><h2>إدارة المستخدمين</h2>
 <p>المالية وإدارة الحسابات للمدير فقط. فريق المطبخ يشوف المخزون والوصفات والإنتاج والمشتريات وتكلفتها دون الزبناء والطلبات. فريق التسيير يشوف أيضاً الطلبات والتحصيلات.</p>
 <form><label>حساب Google<input type="email" required dir="ltr" maxlength="254"></label>
 <label>الصلاحية<select><option value="kread">المطبخ · قراءة</option><option value="kwrite">المطبخ · تعديل</option><option value="read">التسيير · قراءة</option><option value="write">التسيير · تعديل</option></select></label>
 <button disabled>اعتماد البريد</button></form><p role="status">جارٍ التحميل…</p><div id="members"></div></section>`);
 const panel=$('#team'),form=panel.querySelector('form'),status=panel.querySelector('[role=status]');
 const active=()=>session===generation&&panel.isConnected&&!$('#access').hidden;
 async function save(email,data,create=false){
  if(!active())return;
  panel.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
   const ref=f.doc(db,'users',email);
   await f.runTransaction(db,async tx=>{
    const existing=await tx.get(ref);
    if(create&&existing.exists())throw Error('exists');
    if(create)tx.set(ref,data);else tx.update(ref,data);
   });
   if(active()&&dialog.open)await manageAccess(f,db,session);
  }catch(e){
   status.textContent=e.message==='exists'?'البريد مسجّل من قبل.':'تعذّر الحفظ. تأكّد من الصلاحيات والاتصال.';
   panel.querySelectorAll('button').forEach(b=>b.disabled=false);
  }
 }
 form.onsubmit=e=>{
  e.preventDefault();
  const email=form.querySelector('input').value.trim().toLowerCase();
  if(!/^[^ @/]+@[^ @/]+[.][^ @/]+$/.test(email)){status.textContent='راجع البريد الإلكتروني';return}
  const scope=form.querySelector('select').value;
  save(email,{active:true,canEdit:scope.endsWith('write'),kitchen:scope.startsWith('k')},true);
 };
 try{
  const users=await f.getDocs(f.collection(db,'users'));
  if(!active())return;
  status.textContent='الحسابات المسجلة · '+users.size;
  form.querySelector('button').disabled=false;
  users.forEach(doc=>{
   const u=doc.data(),el=document.createElement('div');
   el.className='row';
   el.innerHTML='<bdi>'+esc(doc.id)+'</bdi><small>'+(u.admin?'مدير':!u.active?'موقوف':(u.kitchen?'المطبخ · ':'التسيير · ')+(u.canEdit?'محرّر':'قراءة فقط'))+'</small>';
   if(!u.admin){
    for(const [label,patch] of [[u.kitchen?'نقل للتسيير':'حصر في المطبخ',{kitchen:!u.kitchen}],[u.active?'إيقاف':'تفعيل',{active:!u.active}],[u.canEdit?'للقراءة فقط':'السماح بالتعديل',{canEdit:!u.canEdit}]]){
     const btn=document.createElement('button');btn.textContent=label;
     btn.onclick=()=>save(doc.id,patch);el.append(btn);
    }
   }
   $('#members').append(el);
  });
 }catch{status.textContent='تعذّر تحميل المستخدمين.'}
}




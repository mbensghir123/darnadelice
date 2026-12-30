const sectionKeys=['dashboard','orders','stock','products','clients','recipes','production','purchases','finance'];
const sectionNames=Object.fromEntries(sectionKeys.map((k,i)=>[k,titles[i]]));
const defaultBusiness={name:'دارنا ديليس',address:'بركان',phone:'',footer:'شكراً لثقتكم بدارنا ديليس'};
const businessInfo=()=>Object.fromEntries(Object.keys(defaultBusiness).map(k=>[k,profile[k]??defaultBusiness[k]]));
let rights=null,profile={},adminApi=null,accessSignature='';
function clearAdmin(){rights=null;profile={};adminApi=null;accessSignature='';ownerMode=false;kitchenOnly=false}
function legacyRights(kitchen,edit){
 const level=edit?2:1;
 return {orders:kitchen?0:level,clients:kitchen?0:level,products:kitchen?1:level,stock:level,recipes:level,production:level,purchases:level};
}
const allowed=k=>ownerMode?2:rights?.[k]||0;
function sectionLevel(i){
 if(i===0)return allowed('stock')?allowed('orders'):0;
 if(i===8)return ownerMode?2:0;
 return allowed(sectionKeys[i]);
}
function visibleMoves(){
 return Object.entries({stock:['opening','adjust'],orders:['sale','return'],production:['production'],purchases:['purchase','settlement']}).flatMap(([k,v])=>allowed(k)?v:[]);
}
const groupsAdmin={users:'المستخدمون',staff:'الموظفون',audit:'سجل العمليات',bin:'سلة المحذوفات',backup:'النسخ الاحتياطي',settings:'معلومات المشروع'};
const collectionsAdmin=['adminEvents','users','staff','settings','products','clients','orders','stock','recipes','moves','expenses','funds','closings','books','audit','invoices','invoiceYears'];
const sourceNames={...sectionNames,...groupsAdmin,expenses:'المصاريف',moves:'حركة مخزون',invoices:'الفواتير',closings:'الإغلاق',funds:'التمويل'};
const moveNames={sale:'تسليم',return:'إرجاع',adjust:'تسوية',opening:'مادة جديدة',production:'إنتاج',purchase:'شراء',settlement:'تسديد مورد'};
function managementStore(f,db,email){
 return {email,async event(action,count){
  await f.addDoc(f.collection(db,'adminEvents'),{by:email,at:f.serverTimestamp(),action,count});
 },async list(key){
  if(!ownerMode||!collectionsAdmin.includes(key))throw Error('صلاحية المدير مطلوبة');
  const snap=await f.getDocsFromServer(f.collection(db,key));
  return snap.docs.map(d=>({...d.data(),id:d.id}));
 }};
}
function adminPanel(tab='users'){
 if(!ownerMode||!adminApi)return;
 show('<section id="team"><h2>الإدارة والحماية</h2><div class="adminTabs">'+Object.entries(groupsAdmin).map(([k,v])=>'<button data-admin="'+k+'" aria-pressed="'+(k===tab)+'">'+v+'</button>').join('')+'</div><section id="adminBody" aria-live="polite">جارٍ التحميل…</section></section>');
 document.querySelectorAll('[data-admin]').forEach(b=>b.onclick=()=>adminPanel(b.dataset.admin));
 const el=$('#adminBody');
 Promise.resolve().then(()=>({users:peoplePanel,staff:()=>peoplePanel(el,true),audit:activityPanel,bin:binPanel,backup:backupPanel,settings:settingsPanel}[tab])(el)).catch(()=>{el.textContent='تعذّر تحميل البيانات. تحقق من الصلاحيات والاتصال.'});
}
function adminForm(el,body,action,label='حفظ'){
 el.innerHTML='<form>'+body+'<p role="alert"></p><button type="submit">'+label+'</button></form>';
 const form=el.querySelector('form'),btn=form.querySelector('[type=submit]'),msg=form.querySelector('[role=alert]');
 form.onsubmit=async e=>{
  e.preventDefault();btn.disabled=true;msg.textContent='';
  try{if(!ownerMode||!form.isConnected)return;await action(Object.fromEntries(new FormData(form)),form)}
  catch(err){msg.textContent=err.message==='conflict'?'تغيّر السجل أو سبق تسجيله. أعد فتح القسم.':/^[ء-ي]/.test(err.message)?err.message:'تعذّرت العملية. تحقق من الاتصال والبيانات.'}
  finally{btn.disabled=false}
 };
 return form;
}
async function adminSave(key,doc,tab){
 const session=generation,el=$('#adminBody');
 await writeRemote(key,doc,[]);
 if(session===generation&&el?.isConnected&&dialog.open){adminPanel(tab);savedToast()}
}
const adminRow=(name,desc,action,i)=>'<div class="adminRow"><div><bdi>'+esc(name)+'</bdi><small>'+esc(desc)+'</small></div>'+(action?'<button data-pick="'+i+'">'+action+'</button>':'')+'</div>';
async function peoplePanel(el,staff=false){
 const key=staff?'staff':'users',rows=await adminApi.list(key);
 if(!el.isConnected)return;
 const visible=rows.filter(x=>!x.deleted).sort((a,b)=>Number(!!b.admin)-Number(!!a.admin)||a.id.localeCompare(b.id));
 el.innerHTML='<p>'+(staff?'ملف الموظف مستقل عن حساب الدخول. لإيقاف الدخول استعمل قسم المستخدمين.':'الدخول بحساب Google معتمد. الإدارة والمالية للمدير فقط.')+'</p><button id="personAdd">＋ '+(staff?'إضافة موظف':'اعتماد بريد')+'</button>'+visible.map((x,i)=>adminRow(x.name||x.id,[x.name&&!staff?x.id:'',x.job,x.admin?'المدير':x.active?'نشط':'موقوف'].filter(Boolean).join(' · '),x.admin||x.id===adminApi.email?'':'تعديل',i)).join('');
 el.querySelector('#personAdd').onclick=()=>personEditor(el,staff);
 el.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>personEditor(el,staff,visible[b.dataset.pick]));
}
function personEditor(el,staff,x={}){
 const current=x.rights||(x.id?legacyRights(x.kitchen,x.canEdit):{});
 const keys=sectionKeys.slice(1,-1);
 const email=staff?field('الهاتف','phone',x.phone,'type="tel" maxlength="24" dir="ltr"'):field('بريد Google','email',x.id,'type="email" required dir="ltr" maxlength="254" '+(x.id?'readonly':''));
 const access=staff?'':'<div class="accessGrid">'+keys.map(k=>'<label>'+sectionNames[k]+'<select name="'+k+'">'+['ممنوع','قراءة','تعديل'].map((v,i)=>opt(String(i),v,String(current[k]||0))).join('')+'</select></label>').join('')+'</div><p id="requires"></p>';
 const form=adminForm(el,'<div class="adminContact">'+field('الاسم','name',x.name)+email+field('المهمة','job',x.job,'maxlength="80"')+'</div>'+
 '<label class="tick"><input type="checkbox" name="active" '+(x.active!==false?'checked':'')+'> نشط</label>'+access+
 (staff&&x.id?'<label class="tick"><input type="checkbox" name="deleted"> نقل ملف الموظف للسلة</label>':''),async d=>{
  const data={name:d.name.trim(),job:d.job.trim(),active:!!d.active,version:(x.version||0)+1};
  if(!data.name)throw Error('أدخل الاسم');
  if(staff)return adminSave('staff',{...data,phone:d.phone.trim(),id:x.id||keyOf('EMP'),deleted:!!d.deleted},'staff');
  const id=x.id||d.email.trim().toLowerCase(),permissions=resolve();
  if(!/^[^ @/]+@[^ @/]+[.][^ @/]+$/.test(id)||id===adminApi.email)throw Error('راجع بريد المستخدم');
  if(data.active&&!Object.values(permissions).some(Boolean))throw Error('اختر قسماً واحداً على الأقل');
  await adminSave('users',{...data,id,existing:!!x.id,canEdit:Object.values(permissions).includes(2),kitchen:false,rights:permissions},'users');
 });
 function resolve(){
  const p=Object.fromEntries(keys.map(k=>[k,Number(form.elements[k].value)])),extra=new Set();
  function requireRead(...deps){for(const k of deps)if(!p[k]){p[k]=1;extra.add(sectionNames[k])}}
  if(p.production)requireRead('recipes','stock','products');
  if(p.recipes)requireRead('products','stock');
  if(p.purchases)requireRead('stock');
  if(p.orders===2)requireRead('products','clients','stock');
  for(const k of keys){
   const select=form.elements[k];
   select.options[0].text=extra.has(sectionNames[k])?'قراءة لازمة':'ممنوع';
   select.dataset.level=p[k];
  }
  form.querySelector('#requires').textContent=(extra.size?'ستضاف القراءة تلقائياً للأقسام اللازمة للعمل · '+[...extra].join('، ')+'. ':'')+
   (p.orders&&p.stock?'تشمل الصلاحيات لوحة التحكم. ':'')+'تعديل الطلبات والإنتاج والمشتريات يحدّث الكميات المرتبطة بها. القراءة تشمل أثمنة القسم.';
  return p;
 }
 if(!staff){form.onchange=resolve;resolve()}
}
function settingsPanel(el){
 const b=businessInfo();
 adminForm(el,'<p>تطبّق المعلومات على الوثائق الجديدة. تحتفظ الفواتير الصادرة بمعلومات الإصدار والترقيم الأصلي.</p>'+
 field('اسم المشروع','name',b.name,'required maxlength="45"')+field('العنوان','address',b.address,'required maxlength="80"')+
 field('هاتف المشروع','phone',b.phone,'type="tel" dir="ltr" maxlength="22"')+field('عبارة أسفل الوثائق','footer',b.footer,'required maxlength="90"')+
 '<small>ترقيم سنوي تلقائي · FAC-'+today.slice(0,4)+'-0001</small>',async d=>{
  for(const k in d)d[k]=d[k].trim();
  if(!d.name||!d.address||!d.footer)throw Error('أكمل الحقول المطلوبة');
  if(d.phone&&!/^\+?[\d ()-]{7,22}$/.test(d.phone))throw Error('راجع رقم الهاتف');
  return adminSave('settings',{...d,id:'project',version:(profile.version||0)+1},'settings');
 });
}
async function binPanel(el){
 const employees=await adminApi.list('staff');
 const list=[...products.filter(x=>x.archived).map(x=>['products',x]),...clients.filter(x=>x.archived).map(x=>['clients',x]),...employees.filter(x=>x.deleted).map(x=>['staff',x]),...expenses.filter(x=>x.voided).map(x=>['expenses',x])];
 el.innerHTML='<p>تظهر هنا المنتجات والزبناء المؤرشفون وملفات الموظفين المحذوفة والمصاريف الملغاة. تبقى الفواتير وحركات المخزون محفوظة. عالج الطلبات بالإلغاء أو الإرجاع.</p>'+list.map(([k,x],i)=>adminRow(x.name||x.category+' · '+money(x.value),sourceNames[k],k==='expenses'&&x.date<=book.through?'فترة مغلقة':'استرجاع',i)).join('')+(list.length?'':'<p class="empty">السلة فارغة</p>');
 el.querySelectorAll('[data-pick]').forEach(b=>{
  const [key,x]=list[b.dataset.pick];
  if(key==='expenses'&&x.date<=book.through){b.disabled=true;return}
  b.onclick=()=>adminForm(el,'<p>تأكيد استرجاع '+esc(x.name||x.category)+'؟ '+(key==='expenses'?'سيعود المصروف للحسابات بقيمة '+money(x.value):'')+'</p>',()=>adminSave(key,{...x,version:(x.version||0)+1,[key==='expenses'?'voided':key==='staff'?'deleted':'archived']:false},'bin'),'تأكيد الاسترجاع');
 });
}
async function activityPanel(el){
 const [audit,invoices,events]=await Promise.all(['audit','invoices','adminEvents'].map(k=>adminApi.list(k)));
 if(!el.isConnected)return;
 const log=audit.map(a=>({...a,action:a.snapshot.restored?'استرجاع من نسخة':a.snapshot.deleted||a.snapshot.archived||a.snapshot.voided?'أرشفة أو إلغاء':a.snapshot.version===1?'إضافة':'تعديل',data:a.snapshot}));
 for(const e of events)log.push({...e,source:'backup',recordId:e.count+' سجل',data:e});
 for(const [source,list] of Object.entries({moves,funds,closings,invoices}))for(const d of list)log.push({source,action:moveNames[d.kind]||fundNames[d.kind]||(source==='invoices'?serial(d):'تسجيل'),by:d.by||d.operator,recordId:d.id,at:d.at||d.created||d.date,data:d});
 const time=x=>x?.toMillis?.()||Number(x)||Date.parse(x)||0;
 log.sort((a,b)=>time(b.at)-time(a.at));
 el.innerHTML='<input type="search" placeholder="ابحث بالاسم أو البريد أو الرقم" id="logFind"><select id="logSource" aria-label="القسم">'+opt('','جميع الأقسام')+[...new Set(log.map(x=>x.source))].map(k=>opt(k,sourceNames[k]||k)).join('')+'</select><div id="logList"></div>';
 const search=el.querySelector('input'),filter=el.querySelector('select'),list=el.querySelector('#logList');
 let limit=40;
 function draw(){
  const found=log.filter(a=>(!filter.value||filter.value===a.source)&&[a.action,a.recordId,a.by,a.data.name,a.data.supplier,a.data.notes].join(' ').toLowerCase().includes(search.value.trim().toLowerCase()));
  list.innerHTML=found.slice(0,limit).map((a,i)=>'<details><summary>'+esc(sourceNames[a.source]||a.source)+' · '+esc(a.action)+' · '+esc(a.data.name||a.data.supplier||a.recordId)+'<small>'+esc(new Date(time(a.at)).toLocaleString('ar-MA',{timeZone:'Africa/Casablanca'}))+' · '+esc(a.by||'غير مسجّل')+'</small></summary><pre dir="ltr" data-log="'+i+'"></pre></details>').join('')||'لا توجد عمليات مطابقة';
  list.querySelectorAll('details').forEach((d,i)=>d.ontoggle=()=>{if(d.open)d.querySelector('pre').textContent=JSON.stringify(found[i].data,(k,v)=>k==='photo'?'صورة':v,2)});
  if(found.length>limit){const more=document.createElement('button');more.textContent='عرض المزيد';more.onclick=()=>{limit+=40;draw()};list.append(more)}
 }
 search.oninput=filter.onchange=draw;draw();
}

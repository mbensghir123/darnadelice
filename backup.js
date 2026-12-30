// DARNA12 archives contain a random 16-byte salt, 12-byte IV and authenticated ciphertext.
const archiveMagic='DARNA12\n';
async function archiveKey(password,salt){
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function sealArchive(data,password){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await archiveKey(password,salt);
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(data)));
 return new Blob([archiveMagic,salt,iv,bytes],{type:'application/octet-stream'});
}
async function readArchive(file,password){
 const bytes=new Uint8Array(await file.arrayBuffer()),decoder=new TextDecoder();
 if(decoder.decode(bytes.slice(0,8))!==archiveMagic)throw Error('صيغة غير مدعومة');
 const key=await archiveKey(password,bytes.slice(8,24));
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(24,36)},key,bytes.slice(36));
 const data=JSON.parse(decoder.decode(plain));
 if(data.project!=='darna-delice'||data.format!==1||!collectionsAdmin.every(k=>Array.isArray(data.records?.[k])))throw Error('نسخة غير متوافقة');
 return data;
}
function backupPanel(el){
 const session=generation,api=adminApi;
 const live=()=>session===generation&&ownerMode&&el.isConnected&&dialog.open;
 const password=field('كلمة مرور النسخة · 12 حرفاً على الأقل','pass','','type="password" autocomplete="new-password" minlength="12" required');
 el.innerHTML='<p>نسخة يدوية مشفّرة تضمّ سجلات المشروع والحسابات والفواتير والصلاحيات. أنشئها أثناء توقف التسجيل للحصول على بيانات متناسقة. احتفظ بالملف وكلمة المرور في مكانين آمنين، فلا يمكن استرجاعها إذا ضاعت.</p><div id="backupOut"></div><hr><h3>فحص واسترجاع نسخة</h3><p>يمكن استرجاع المنتجات والزبناء وملفات الموظفين والوصفات المفقودة فقط. لا تُستبدل بيانات قائمة ولا تُعاد كتابة الحسابات أو الصلاحيات.</p><div id="backupIn"></div>';
 const out=el.querySelector('#backupOut'),restore=el.querySelector('#backupIn');
 adminForm(out,password+field('تأكيد كلمة المرور','again','','type="password" autocomplete="new-password" required'),async(d,form)=>{
  if(d.pass!==d.again)throw Error('كلمتا المرور غير متطابقتين');
  const status=form.querySelector('[role=alert]'),records={};let count=0;
  for(const key of collectionsAdmin){
   if(!live())return;
   status.textContent='جارٍ جمع البيانات… '+Object.keys(records).length+' / '+collectionsAdmin.length;
   records[key]=await api.list(key);count+=records[key].length;
  }
  const archive=await sealArchive({project:'darna-delice',format:1,created:new Date().toISOString(),records},d.pass);
  if(!live())return;
  await api.event('تصدير نسخة',count);
  if(!live())return;
  saveFinancial(archive,'Darna-'+localDay()+'.darna');
  form.reset();status.textContent='تم تجهيز النسخة · '+count+' سجل';
 },'تنزيل نسخة مشفّرة');
 adminForm(restore,'<input type="file" accept=".darna" required aria-label="ملف النسخة">'+password,async(d,form)=>{
  let data;
  try{data=await readArchive(form.querySelector('[type=file]').files[0],d.pass)}
  catch{throw Error('تعذّر فتح النسخة. راجع الملف وكلمة المرور.')}
  if(!live())return;
  const candidates=[];
  for(const key of ['products','clients','staff','recipes']){
   const present=new Set((await api.list(key)).map(x=>x.id));
   for(const x of data.records[key]){
    if(!x||typeof x.id!=='string'||!/^[A-Za-z0-9_-]{1,160}$/.test(x.id)||present.has(x.id)||x.archived||x.deleted)continue;
    if(key==='recipes'){
     if(!byId(products,x.id)||!Array.isArray(x.lines)||!x.lines.length||!x.lines.every(l=>byId(stock,l.id)&&Number.isFinite(l.amount)&&l.amount>0))continue;
    }else if(typeof x.name!=='string'||!x.name.trim())continue;
    if(key==='products'&&(!Number.isFinite(x.price)||x.price<=0||typeof x.unit!=='string'))continue;
    candidates.push([key,x]);present.add(x.id);
   }
  }
  if(!live())return;
  const info='<p>نسخة '+esc(data.created)+' · '+collectionsAdmin.reduce((sum,k)=>sum+data.records[k].length,0)+' سجل</p>';
  if(!candidates.length){restore.innerHTML=info+'<p>لا توجد سجلات مفقودة قابلة للاسترجاع.</p>';return}
  adminForm(restore,info+'<div class="restoreList">'+candidates.map(([k,x],i)=>'<label class="tick"><input type="checkbox" name="r'+i+'">'+sourceNames[k]+' · '+esc(x.name||x.id)+'</label>').join('')+'</div>',async(selection,review)=>{
   if(!Object.keys(selection).length)throw Error('اختر السجلات المراد استرجاعها');
   let count=0;
   for(const [i,[key,x]] of candidates.entries()){
    if(!selection['r'+i]||!live())continue;
    const fields={staff:['name','phone','job'],products:['name','unit','price','category','photo'],clients:['name','phone','address'],recipes:['lines','notes']}[key];
    const doc={id:x.id,version:1,restored:true};
    for(const field of fields)if(x[field]!==undefined)doc[field]=x[field];
    if(key==='staff')doc.active=false;
    try{await writeRemote(key,doc,[]);count++}
    catch{throw Error('تم استرجاع '+count+' سجل قبل توقف العملية. افحص النسخة من جديد.')}
   }
   if(live()){await api.event('استرجاع نسخة',count);restore.textContent='تم استرجاع '+count+' سجل.'}
  },'استرجاع المحدد');
 },'فحص النسخة دون تعديل');
}

let documentStore=null;
const paperTypes={FAC:'فاتورة',BC:'سند الطلب',BL:'سند التسليم',REC:'وصل الأداء'};
const serial=d=>'FAC-'+d.year+'-'+String(d.seq).padStart(4,'0');
const stamp=(t,time=false)=>new Intl.DateTimeFormat(time?'ar-MA':'sv-SE',{timeZone:'Africa/Casablanca',...(time?{dateStyle:'medium',timeStyle:'short'}:{})}).format(t.toDate());
function orderDocuments(f,db,email){
 const invoice=id=>f.doc(db,'invoices',id);
 return {
  get:async id=>(await f.getDocFromServer(invoice(id))).data(),
  history:async id=>(await f.getDocs(f.query(f.collection(db,'audit'),f.where('recordId','==',id)))).docs.map(x=>x.data()).filter(x=>x.source==='orders').sort((a,b)=>a.snapshot.version-b.snapshot.version),
  async issue(o){
   const ref=invoice(o.id),year=localDay().slice(0,4),counter=f.doc(db,'invoiceYears',year);
   let attempted;
   const reserve=()=>f.runTransaction(db,async tx=>{
    if((await tx.get(ref)).exists())return;
    const original=(await tx.get(f.doc(db,'orders',o.id))).data();
    if(!original||original.version!==o.version||!closedSale(original))throw Error('conflict');
    const contact=original.clientId?(await tx.get(f.doc(db,'clients',original.clientId))).data():null;
    const seq=((await tx.get(counter)).data()?.last||0)+1;
    attempted=seq;
    tx.set(counter,{last:seq,orderId:o.id});
    tx.set(ref,{business:businessInfo(),year,seq,at:f.serverTimestamp(),by:email,order:original,phone:contact?.phone||'',address:contact?.address||''});
   });
   for(let n=0;n<4;n++){
    try{await reserve();break}
    catch(error){
     // A competing commit can invalidate the counter before rules are evaluated.
     if(error.code!=='permission-denied'||n===3)throw error;
     const existing=(await f.getDocFromServer(ref)).data();
     if(existing)return existing;
     if(!attempted||(await f.getDocFromServer(counter)).data()?.last<attempted)throw error;
     await new Promise(done=>setTimeout(done,100+Math.random()*200));
    }
   }
   return (await f.getDocFromServer(ref)).data();
  }
 };
}
function paperBack(o){
 const root=$('#papers');
 root.querySelector('.backOrder').onclick=()=>detailsOf(byId(orders,o.id)||o);
 return root;
}
async function historyPanel(o){
 show('<section id="papers"><button class="backOrder">العودة للطلب</button><h2>سجل التعديلات</h2><div id="timeline">جارٍ تحميل السجل…</div></section>');
 const root=paperBack(o),timeline=$('#timeline');
 try{
  const rows=await documentStore.history(o.id);
  if(!root.isConnected)return;
  const fields={name:'الزبون',clientId:'رقم الزبون',date:'التاريخ',status:'الحالة',items:'المنتجات',fee:'التوصيل',total:'المجموع',paid:'المدفوع',materialCost:'تكلفة المواد',deliveredOn:'تاريخ التسليم',notes:'الملاحظات'};
  const cards=rows.map(({snapshot:s,by,at},i)=>{
   const old=rows[i-1]?.snapshot;
   const changes=Object.entries(fields).filter(([key])=>old?.[key]!==s[key]).map(([key,label])=>row(label,(old?'<del>'+esc(old[key]??'—')+'</del> ':'')+esc(s[key]??'—'))).join('');
   const lines=(s.lines||[]).map(l=>row(esc(l.name)+' × '+esc(l.qty)+' '+esc(l.unit),money(l.price))).join('');
   const payments=paymentsFor(s).map(x=>row(esc(x.date),money(x.value))).join('');
   return '<details '+(i===rows.length-1?'open':'')+'><summary>النسخة '+Number(s.version)+' · '+esc(s.status)+'<small>'+esc(stamp(at,true))+' · <bdi>'+esc(by)+'</bdi></small></summary>'+changes+row('صافي البيع',money(netSale(s)))+returnsOf(s).map(r=>row('إرجاع · '+esc(r.reason),money(r.amount))).join('')+'<details><summary>البنود وثمن الوحدة والدفعات</summary>'+lines+payments+'</details></details>';
  });
  timeline.innerHTML=cards.reverse().join('')||'لا توجد تعديلات مسجّلة لهذا الطلب.';
 }catch{timeline.textContent='تعذّر تحميل السجل. تحقق من الاتصال وصلاحيات المدير.'}
}
function documentPanel(o){
 const paid=paymentsFor(o).map((x,i)=>({...x,index:i+1})).filter(x=>x.value>0);
 const enabled=o.status!=='ملغى';
 show('<section id="papers"><button class="backOrder">العودة للطلب</button><h2>وثائق الطلب</h2><bdi>'+esc(o.id)+'</bdi>'+
 '<div class="paperTabs">'+Object.entries(paperTypes).map(([key,name])=>'<button data-paper="'+key+'" '+(!enabled||key==='REC'&&!paid.length?'disabled':'')+'>'+name+'</button>').join('')+'</div>'+
 '<div id="paperOptions"><select id="size" aria-label="مقاس الورق"><option>A4</option><option value="80">80 مم</option></select><select id="payment" aria-label="الدفعة">'+paid.map(x=>'<option>'+esc(x.date)+' · '+money(x.value)+'</option>').join('')+'</select></div>'+
 '<p id="paperNote"></p><button id="issue" hidden>إصدار الفاتورة</button><div id="paperActions" hidden><button id="downloadDoc">تحميل PDF</button><button id="printDoc">طباعة</button><button id="sendDoc">مشاركة عبر WhatsApp</button></div><small id="paperMessage" role="status"></small><div id="sheets"></div></section>');
 const root=paperBack(o),note=$('#paperNote'),box=$('#sheets'),actions=$('#paperActions'),msg=$('#paperMessage'),issue=$('#issue'),payment=$('#payment'),size=$('#size');
 const tabs=[...root.querySelectorAll('[data-paper]')];
 let kind=closedSale(o)?'FAC':'BC',revision=0,file,doc,issuing=false;
 if(paid.length)payment.selectedIndex=paid.length-1;
 const current=()=>root.isConnected&&dialog.open;
 const disable=flag=>{tabs.forEach(b=>{if(b.dataset.paper!=='REC'||paid.length)b.disabled=flag});size.disabled=flag;issue.disabled=flag};
 async function draw(create=false){
  const rev=++revision;
  const live=()=>current()&&rev===revision;
  const small=size.value==='80';
  file=null;actions.hidden=true;box.replaceChildren();msg.textContent='';issue.hidden=true;
  payment.hidden=kind!=='REC';
  tabs.forEach(b=>b.setAttribute('aria-pressed',kind===b.dataset.paper));
  if(!enabled){note.textContent='الطلب ملغى. لا يمكن إصدار وثائق له.';return}
  note.textContent='جارٍ تجهيز الوثيقة…';
  try{
   let inv;
   if(kind==='FAC'){
    if(!closedSale(o)){note.textContent='تتاح الفاتورة بعد تسليم الطلب. يمكنك الآن طباعة سند الطلب.';return}
    if(create){issuing=true;disable(true)}
    inv=create?await documentStore.issue(o):await documentStore.get(o.id);
    if(!live())return;
    if(!inv){
     note.textContent=allowed('orders')===2?'سيتم تخصيص رقم نهائي وحفظ نسخة ثابتة من الطلب عند الإصدار.':'لم تُصدر الفاتورة بعد. تواصل مع مسؤول التسيير.';
     issue.hidden=allowed("orders")!==2;return;
    }
   }
   const order=inv?.order||o,contact=inv||byId(clients,order.clientId)||{},part=paid[payment.selectedIndex];
   const number=inv?serial(inv):kind+'-'+order.id+(kind==='REC'?'-'+part.index:'');
   const date=inv?stamp(inv.at):kind==='REC'?part.date:kind==='BL'?(order.deliveredOn||localDay()):order.date;
   const changed=inv&&order.version!==(byId(orders,o.id)||o).version;
   note.textContent=changed?'نسخة الإصدار الأصلية. تغيّر الطلب بعدها، راجع السجل قبل المشاركة.':kind==='REC'?'هذا الوصل يخص الدفعة المحددة فقط.':kind==='BL'?'سند تسليم دون أسعار.':inv?'نسخة ثابتة بتاريخ الإصدار.':'';
   doc={kind,order,contact,part,date,number,small,business:inv?(inv.business||defaultBusiness):businessInfo()};
   const pages=await renderSheets(doc);
   if(!live())return;
   box.append(...pages);box.dataset.size=size.value;
   file=pdfFile(pages,number,small);
   actions.hidden=false;
  }catch(err){
   if(live())note.textContent=err.message==='conflict'?'تغيّر الطلب، أعد فتحه قبل الإصدار.':'تعذّر تجهيز الوثيقة. تحقق من الاتصال والصلاحيات ثم أعد المحاولة.';
  }finally{if(issuing){disable(false);issuing=false}}
 }
 tabs.forEach(b=>b.onclick=()=>{kind=b.dataset.paper;draw()});
 size.onchange=payment.onchange=()=>draw();issue.onclick=()=>draw(true);
 function download(){
  const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download=file.name;link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
 }
 $('#downloadDoc').onclick=download;
 $('#printDoc').onclick=()=>{
  const style=document.createElement('style');
  style.textContent='@page{size:'+(doc.small?'80mm 200mm':'A4')+';margin:0}';
  document.head.append(style);
  document.body.classList.add('printingDoc');
  try{window.print()}finally{style.remove();document.body.classList.remove('printingDoc')}
 };
 $('#sendDoc').onclick=async()=>{
  const title=doc.business.name+' · '+paperTypes[doc.kind]+' '+doc.number;
  try{
   if(navigator.canShare?.({files:[file]})){
    msg.textContent='اختر WhatsApp ثم المحادثة من قائمة المشاركة.';
    await navigator.share({files:[file],title,text:title});return;
   }
  }catch(e){if(e.name==='AbortError'){msg.textContent='تم إلغاء المشاركة.';return}}
  download();
  msg.textContent='تم تنزيل الملف. أرفقه في المحادثة قبل الإرسال.';
  let phone=String(doc.contact.phone||'').replace(/[\s()-]/g,'').replace(/^\+|^00/,'');
  if(/^0[567]\d{8}$/.test(phone))phone='212'+phone.slice(1);
  if(!/^[1-9]\d{7,14}$/.test(phone))phone='';
  const link=document.createElement('a');link.textContent='فتح WhatsApp';link.href='https://wa.me/'+phone+'?text='+encodeURIComponent(title);link.target='_blank';link.rel='noopener noreferrer';msg.append(' ',link);
 };
 draw();
}

let products=[],clients=[],editable=false,writeRemote=null;
const states=['جديد','مؤكد','قيد التحضير','جاهز للتسليم','في التوصيل','تم التسليم','ملغى'];
const dialog=$('dialog');
const attr=v=>esc(v).replaceAll('"','&quot;');
const round=v=>cents(v)/100;
const keyOf=prefix=>prefix+'-'+Date.now().toString(36).toUpperCase()+'-'+crypto.randomUUID().slice(0,4);
const byId=(rows,id)=>rows.find(x=>x.id===id);
const historyOf=c=>orders.filter(o=>o.clientId===c.id).sort((a,b)=>b.date.localeCompare(a.date));
function show(html){
 $('#details').innerHTML=html;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
function formView(heading,body,submit){
 show('<h2>'+heading+'</h2><form>'+body+'<p role="alert" id="error"></p><button type="submit">حفظ</button></form>');
 const form=$('#details form');
 bindChoices(form);
 form.onsubmit=async e=>{
  e.preventDefault();
  const error=$('#error'),button=form.querySelector('[type=submit]');
  const session=generation;
  button.disabled=true;
  try{

   const data=Object.fromEntries(new FormData(form));
   for(const k in data)data[k]=data[k].trim();
   const [key,item,extra=[]]=submit(data);
   if(!ownerMode&&allowed(key==='moves'?({purchase:'purchases',production:'production'}[item.kind]||'stock'):key)!==2)throw Error('ما عندكش صلاحية التعديل');
   if(!writeRemote)throw Error("offline");
   await writeRemote(key,item,extra);
   if(generation!==session)return;
   if(key==='orders')$('#day').value=item.date;
   dialog.close();savedToast();if(key==='orders'&&page===1&&item.version===1)render();else refreshView();
  }catch(err){
   error.textContent=err.message==='conflict'?'تغيّرت البيانات. أعد فتح البطاقة.':/^[\u0600-\u06ff]/.test(err.message)?err.message:'تعذّر الحفظ. تحقق من الاتصال والصلاحيات.';
  }finally{button.disabled=false}
 };
 return form;
}
const field=(label,key,value='',opts='required maxlength="80"')=>`<label>${label}<input name="${key}" value="${attr(value)}" ${opts}></label>`;
const amount='type="number" required min="0" max="9999999" step="0.01"';
const opt=(value,label,selected)=>`<option value="${attr(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`;
function editRecord(record={}){
 const product=page===3;
 formView((record.id?'تعديل ':'إضافة ')+(product?'منتج':'زبون'),
 field(product?'اسم المنتج':'اسم الزبون','name',record.name)+
 (product?categoryChoice(record.category)+unitChoice('وحدة البيع',record.unit??'قطعة')+field('ثمن البيع بالدرهم','price',record.price,amount.replace('min="0"','min=".01"')):
 field('الهاتف','phone',record.phone,'type="tel" maxlength="20" dir="ltr"')+field('العنوان','address',record.address,'maxlength="180"'))+
 (record.id?'<label class="tick"><input type="checkbox" name="archived" '+(record.archived?'checked':'')+'> أرشفة وإخفاء من الطلبات الجديدة</label>':''),data=>{
  if(!data.name||product&&(!data.category||!data.unit))throw Error('أكمل الحقول المطلوبة');
  if(product&&record.id&&record.unit!==data.unit&&(byId(recipes,record.id)||byId(stock,'ready-'+record.id)))throw Error('الوحدة مرتبطة بوصفة أو مخزون جاهز. أضف منتجاً مستقلاً للوحدة الجديدة.');
  if(product){data.price=Number(data.price);if(!data.photo)delete data.photo}
  else if(data.phone&&!/^\+?[\d ()-]{7,20}$/.test(data.phone))throw Error('تحقق من رقم الهاتف');
  return [product?'products':'clients',{...data,id:record.id||keyOf(product?'P':'C'),archived:!!data.archived,version:(record.version||0)+1}];
 });
 if(product)photoField(record);
}
function directory(){
 const product=page===3,rows=product?products:clients;
 $('#content').innerHTML='<div class="tools"><input type="search" id="query" placeholder="'+(product?'ابحث بالاسم أو الصنف':'ابحث بالاسم أو الهاتف')+'"><select aria-label="الحالة" id="filter"><option>الحالية</option><option>الأرشيف</option></select><span class="count"></span></div><div class="tiles"></div>';
 function draw(){
  const q=$('#query').value.trim().toLowerCase();
  const list=rows.filter(x=>!!x.archived===!!$('#filter').selectedIndex&&[x.name,x.category,x.phone].join(' ').toLowerCase().includes(q));
  $('.tools .count').textContent=list.length;
  $('.tiles').innerHTML=list.map((x,i)=>{
   const valid=product?[]:historyOf(x).filter(o=>o.status!=='ملغى');
   const balance=valid.reduce((s,o)=>s+outstanding(o),0);
   return `<section class="card record"><div class="client"><i>${product?thumbnail(x):esc(x.name[0])}</i><span><b>${esc(x.name)}</b><small><bdi>${esc(product?x.category:x.phone||'بدون هاتف')}</bdi></small></span></div>
   ${product?row(money(x.price),'لكل '+esc(x.unit)):row('الطلبات · '+valid.length,'المتبقي '+money(balance))}
   <div class="actions">${editable?'<button data-edit="'+i+'">تعديل</button>':''}${!product&&allowed('orders')?'<button data-history="'+i+'">سجل الطلبات</button>':''}${allowed('orders')===2&&!x.archived?'<button data-new="'+i+'">＋ طلب</button>':''}</div></section>`;
  }).join('')||'<p class="card empty">لا توجد نتائج</p>';
  document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editRecord(list[b.dataset.edit]));
  document.querySelectorAll('[data-new]').forEach(b=>b.onclick=()=>editOrder({},list[b.dataset.new]));
  document.querySelectorAll('[data-history]').forEach(b=>b.onclick=()=>{
   const c=list[b.dataset.history],past=historyOf(c);
   show('<h2>'+esc(c.name)+'</h2><p>'+esc(c.phone)+' · '+esc(c.address)+'</p>'+row('إجمالي الطلبات غير الملغاة',money(past.reduce((s,o)=>s+(o.status==='ملغى'?0:netSale(o)),0)))+row('المدفوع',money(total(past)))+past.map((o,i)=>'<button class="history" data-past="'+i+'">'+esc(o.date)+' · '+esc(o.status)+' · '+money(o.total)+'</button>').join(''));
   document.querySelectorAll('[data-past]').forEach(el=>el.onclick=()=>detailsOf(past[el.dataset.past]));
  });
 }
 $('#query').oninput=$('#filter').onchange=draw;draw();
}
function orderDirectory(){
 return '<div class="tools"><input type="search" id="query" placeholder="رقم الطلب، الزبون، المنتج"><select aria-label="حالة الطلب" id="filter"><option value="">كل الحالات</option><option value="pending">بانتظار التسليم</option>'+states.map(s=>opt(s,s)).join('')+'</select><label class="tick"><input type="checkbox" id="allDays"> جميع التواريخ</label></div><section class="orders"><div id="orderTitle"></div><div class="tiles"></div></section>';
}
function bindOrders(){
 function draw(){
  const q=$('#query').value.trim().toLowerCase(),state=$('#filter').value,all=$('#allDays').checked;
  const list=orders.filter(o=>(all||o.date===$('#day').value)&&(!state||state===o.status||state==='pending'&&!['تم التسليم','ملغى'].includes(o.status))&&[o.id,o.name,o.items].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.date.localeCompare(a.date));
  $('#orderTitle').innerHTML=title('bag',all?'جميع الطلبات':'طلبات التاريخ المحدد','<span class="count">'+list.length+'</span>');
  $('.tiles').innerHTML=list.map(orderTile).join('')||'<p class="card empty">لا توجد طلبات مطابقة</p>';
  bindTiles(list);orderTabs();
 }
 $('#query').oninput=$('#filter').onchange=$('#allDays').onchange=draw;draw();
}
function bindTiles(list){
 document.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>detailsOf(list[b.dataset.i]));
}
function detailsOf(o){
 const c=byId(clients,o.clientId);
 show(title('bag',esc(o.name),'<bdi>'+esc(o.id)+'</bdi>')+'<p>'+esc(o.date)+' · '+esc(o.status)+'</p>'+
 (c?'<p>'+esc(c.phone)+' '+esc(c.address)+'</p>':'')+
 (o.lines?.map(l=>row(esc(l.name)+' × '+esc(l.qty)+' '+esc(l.unit),money(l.qty*l.price))).join('')||esc(o.items))+
 row('التوصيل',money(o.fee||0))+row('المجموع',money(o.total))+(returnsOf(o).length?row('بعد الإرجاع',money(netSale(o))):'')+row('المدفوع',money(o.paid))+row('المتبقي',o.status==='ملغى'?'—':money(outstanding(o)))+
 returnsOf(o).map(r=>row('إرجاع · '+esc(r.date),money(r.amount),esc(r.reason))).join('')+
 (closedSale(o)&&!o.tracked?'<p>طلب قديم. راجع تسوية المخزون يدوياً قبل أي إرجاع.</p>':'')+
 (allowed('orders')===2&&o.tracked&&o.lines.some(l=>returnedQty(o,l.id)<l.qty)?'<button id="returnOrder">إرجاع منتجات</button>':'')+
 '<p>'+esc(o.notes)+'</p><div class="actions">'+(allowed('orders')===2?'<button id="modify">تعديل الطلب</button>':'')+'<button id="print">الوثائق والطباعة</button>'+(ownerMode?'<button id="changes">سجل التعديلات</button>':'')+'</div>');
 if(allowed('orders')===2){$('#modify').hidden=o.status==='ملغى';$('#modify').onclick=()=>editOrder(o)}
 if($('#returnOrder'))$('#returnOrder').onclick=()=>returnOrder(o);
 $('#print').onclick=()=>documentPanel(o);
 if($('#changes'))$('#changes').onclick=()=>historyPanel(o);
}


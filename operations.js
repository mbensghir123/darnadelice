let recipes=[],moves=[];
const precise=v=>Math.round(v*1e6)/1e6;
const units='type="number" min="0" step="0.001" max="1000000" required';
const positive=units.replace('min="0"','min="0.001"');
const raw=()=>stock.filter(x=>!x.finished);
function supplierPayments(p){
 return [{date:p.date,method:p.method,value:p.initialPaid??p.total},...moves.filter(m=>m.kind==='settlement'&&m.purchaseId===p.id)];
}
function supplierBalance(p){
 return round(p.total-sumBy(supplierPayments(p),x=>x.value));
}
function paySupplier(p){
 const due=supplierBalance(p),payments=supplierPayments(p);
 const first=payments.map(x=>x.date).sort().at(-1);
 formView('دفعة للمورد · '+esc(p.supplier),field('تاريخ الدفع','date',today,dateInput()+' min="'+attr(first)+'"')+
  methodField()+field('المبلغ بالدرهم','value',due,'type="number" required step=".01" min=".01" max="'+due+'"'),d=>{
   if(+d.value<=0||+d.value>due)throw Error('تحقق من مبلغ الدفعة');
   return ['moves',{id:'pay-'+p.id+'-'+payments.length,kind:'settlement',purchaseId:p.id,date:d.date,
    method:d.method,value:+d.value,version:1,created:Date.now(),supplier:p.supplier,lines:[]}];
  });
}
const unitCost=x=>Number(x.cost||0);
const ingredients=r=>r.lines.map(l=>({...byId(stock,l.id),amount:l.batchAmount??l.amount,inputQty:l.inputQty,inputUnit:l.inputUnit}));
const recipeCost=r=>ingredients(r).reduce((s,x)=>s+x.amount*unitCost(x),0)/(r.batchYield||1);
const movementDate=()=>field('التاريخ','date',today,'type="date" required max="'+today+'"');
const button=(text,task,i)=>`<button data-task="${task}" data-index="${i}">${text}</button>`;
function newOperation(){
 if(page===2)return stockForm();
 if(page===6)return produce();
 return linesForm(page===7);
}
function goFirst(target){
 if(sectionLevel(target)!==2)return show('<p>اطلب من المسؤول إكمال البيانات المطلوبة أولاً.</p>');
 show('<h2>قبل المتابعة</h2><button id="start">'+({2:'أضف مادة للمخزون',3:'أضف منتجاً',5:'أضف وصفة للمنتج'})[target]+'</button>');
 $('#start').onclick=()=>{dialog.close();$('nav').children[target].click();$('#add').click()};
}
function operations(){
 const inventory=page===2,recipe=page===5,buy=page===7;
 $('#add').textContent='＋ '+({2:'مادة جديدة',5:'وصفة جديدة',6:'تسجيل إنتاج',7:'استلام مشتريات'})[page];
 const list=inventory?stock:recipe?recipes:moves.filter(m=>m.kind===(buy?'purchase':'production')).sort((a,b)=>b.date.localeCompare(a.date)||b.created-a.created);
 const label=inventory?'المخزون الحالي':recipe?'وصفات المنتجات':buy?'المشتريات المستلمة':'دفعات الإنتاج';
 const aggregate=inventory?list.reduce((s,x)=>s+x.qty*unitCost(x),0):list.reduce((s,x)=>s+(x.total||0),0);
 $('#content').innerHTML=`<section class="stockList kitchen">
 ${title(inventory?'box':'bag',label,recipe?'':('<b>'+(inventory?'قيمة المخزون':buy?'إجمالي المشتريات':'تكلفة الإنتاج')+' · '+money(aggregate)+'</b>'))}
 <div class="tools"><input type="search" placeholder="بحث بالاسم أو التاريخ" id="find">
 ${inventory?'<select id="kind" aria-label="نوع المخزون"><option>الكل</option><option>مواد أولية وتغليف</option><option>منتجات جاهزة</option><option>تحتاج للتزويد</option></select>':''}
 <span class="count"></span></div><div class="tiles"></div></section>`;
 function draw(){
  const q=$('#find').value.toLowerCase().trim(),kind=$('#kind')?.selectedIndex||0;
  const cards=list.map((x,i)=>{
   const product=recipe?byId(products,x.id):null;
   const name=product?.name||x.name||x.supplier;
   if(![name,x.date,x.reference,...(x.lines||[]).map(l=>l.name||byId(stock,l.id)?.name)].join(' ').toLowerCase().includes(q))return '';
   if(kind===1&&x.finished||kind===2&&!x.finished||kind===3&&x.qty>x.min)return '';
   if(inventory)return `<section class="card"><small>${x.finished?'منتج جاهز':'مادة أولية أو تغليف'}</small>${material(x)}
   ${row('تكلفة '+esc(x.unit),unitPrice(unitCost(x)))}${packSummary(x)}<div class="actions">${button('الحركات','log',i)}${editable&&!x.finished?button('وحدات التعبئة','pack',i):''}${editable?button('تسوية الجرد','adjust',i):''}</div></section>`;
   if(recipe)return `<section class="card"><h2>${esc(name)}</h2><small>مقادير دفعة · ${x.batchYield||1} ${esc(product?.unit)}</small>
   ${ingredients(x).map(l=>row(esc(l.name),ingredientLabel(l))).join('')}
   ${batchReport(recipeCost(x)*(x.batchYield||1),x.batchYield||1,product?.unit,product?.price)}
   <p>${esc(x.notes)}</p><div class="actions">${(editable?button('تعديل','recipe',i):'')+(allowed('production')===2&&product&&!product.archived?button('إنتاج','make',i):'')}</div></section>`;
   return `<section class="card"><small>${esc(x.date)} · ${esc(x.reference||x.id)}</small><h2>${esc(name)}</h2>
   ${buy?'':row('الكمية المنتجة',esc(x.qty)+' '+esc(x.unit))}
   ${x.lines.filter(l=>!l.output).map(l=>row(esc(l.name)+' · '+ingredientLabel(l),money(l.value??l.amount*l.cost))).join('')}
   ${buy?row('إجمالي الشراء',money(x.total)):batchReport(x.total,x.qty,x.unit,x.salePrice)}
   ${buy?row('باقي المورد',money(supplierBalance(x)),ownerMode&&supplierBalance(x)>0?button('تسجيل دفعة','pay',i):''):''}
   <small>${esc(x.notes)}</small></section>`;
  }).filter(Boolean);
  $('.count').textContent=cards.length;
  $('.tiles').innerHTML=cards.join('')||'<p class="empty card">لا توجد سجلات مطابقة</p>';
  document.querySelectorAll('[data-task]').forEach(b=>b.onclick=()=>{
   const x=list[b.dataset.index];
   if(b.dataset.task==='pay')return paySupplier(x);
   if(b.dataset.task==='log')return logOf(x);
   if(b.dataset.task==='pack')return editPack(x);
   if(b.dataset.task==='adjust')return stockForm(x);
   if(b.dataset.task==='recipe')return linesForm(false,x);
   produce(x.id);
  });
 }
 $('#find').oninput=draw;if(inventory)$('#kind').onchange=draw;draw();
}
function logOf(x){
 const entries=moves.filter(m=>m.lines.some(l=>l.id===x.id)).sort((a,b)=>b.created-a.created);
 show(title('box',esc(x.name))+row('المتوفر',x.qty+' '+esc(x.unit))+
 (entries.map(m=>{
  const line=m.lines.find(l=>l.id===x.id);
  const label=({opening:'رصيد أولي',adjust:'جرد',purchase:'شراء',production:'إنتاج',sale:'تسليم',return:'إرجاع'})[m.kind];
  return row(esc(m.date)+' · '+label,'<bdi>'+(line.delta>0?'+':'')+line.delta+'</bdi> '+esc(x.unit))+'<small>'+esc(m.notes||m.supplier||m.name)+'</small>';
 }).join('')||'<p>لا توجد حركات مسجلة</p>'));
}
function movement(kind,data,lines,updates){
 return ['moves',{id:keyOf('M'),version:1,created:Date.now(),kind,date:today,...data,lines},updates.map(x=>['stock',x])];
}
function linesForm(buy,recipe){
 if(!buy)return batchEditor(false,recipe?.id);
 const available=raw();
 if(!available.length)return goFirst(2);
 const form=formView('استلام مشتريات',supplierChoice()+field('مرجع الفاتورة','reference','','maxlength="60"')+movementDate()+
 '<div id="lines"></div><button type="button" id="plus">＋ مادة أخرى</button>'+
 methodField()+field('المدفوع للمورد الآن (اتركه فارغاً للأداء الكامل)','initialPaid','',amount.replace('required',''))+
 field('ملاحظات','notes','','maxlength="300"')+'<div id="summary"></div>',d=>{
  const lines=read();
  lines.forEach(l=>quantity(l.amount,l.unit));
  if(new Set(lines.map(l=>l.id)).size!==lines.length)throw Error('اجمع كمية المادة المكررة في سطر واحد');
  if(lines.some(l=>l.amount<=0))throw Error('الكمية صغيرة جداً لوحدة المخزون');
  const purchase=stockPurchase(d,lines,available);
  reviewPurchase(form,d,lines,available,true);
  return purchase;
 });
 function add(line){measurementLine(form,available,buy,line,preview)}
 function read(){
  return [...form.querySelectorAll('.measureCard')].map(el=>el.readLine());
 }
 function preview(){
  const cards=[...form.querySelectorAll('.measureCard')];
  const lines=[];
  cards.forEach(el=>{
   el.querySelector('.removeLine').disabled=cards.length===1;
   try{lines.push(el.readLine())}catch{}
  });
  if(lines.length!==cards.length){$('#summary').textContent='أكمل بيانات المواد لحساب المجموع';return}
   reviewPurchase(form,stockData(form),lines,available);
 }
 add();
 $('#plus').onclick=()=>{add();preview()};form.oninput=ev=>{if(ev.target.id!=='stockAck')preview()};preview();
}
function produce(id){batchEditor(true,id)}

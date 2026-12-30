// Stock and purchase entry share invoice checks and the same atomic movement.
const stockData=form=>Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
const stockStep=units.replace('0.001','0.000001');
const normalized=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const stockHeader=(icon,text)=>'<h3>'+glyph(icon)+text+'</h3>';
const stockTotal=lines=>round(lines.reduce((sum,l)=>sum+l.value,0));
const stockBalance=(x,qty)=>row(esc(x.name||'الرصيد'),'من '+x.qty+' إلى '+qty+' '+esc(unitTitle(x.unit)));
function purchaseAmounts(d,lines){
 const total=stockTotal(lines),initialPaid=d.initialPaid===''?total:round(+d.initialPaid);
 if(initialPaid<0||initialPaid>total)throw Error('راجع المبلغ المدفوع للمورد');
 return {total,initialPaid};
}
function invoiceCheck(d){
 if(!d.reference||!d.supplier)return;
 if(moves.some(m=>m.kind==='purchase'&&normalized(m.supplier)===normalized(d.supplier)&&normalized(m.reference)===normalized(d.reference)))throw Error('هذه الفاتورة مسجلة من قبل لنفس المورد');
}
function stockPurchase(d,lines,available){
 if(!d.supplier)throw Error('أدخل اسم المورد');
 invoiceCheck(d);
 const {total,initialPaid}=purchaseAmounts(d,lines);
 const updates=lines.map(l=>{
  const x=byId(available,l.id),qty=precise(x.qty+l.amount);
  return {...x,qty,cost:precise((unitCost(x)*x.qty+l.value)/qty),version:(x.version||0)+1};
 });
 const purchase=movement('purchase',{supplier:d.supplier,date:d.date,method:d.method,reference:d.reference||'',notes:d.notes||'',initialPaid,total},lines,updates);
 if(d.reference)purchase[1].id='bill-'+[d.supplier,d.reference].map(t=>encodeURIComponent(normalized(t))).join(':');
 return purchase;
}
function checkReview(form,body,warnings,submit){
 const el=form.querySelector('#summary');
 const warning=warnings.join(' • ');
 if(submit){
  if(warning&&(!el.querySelector('#stockAck')?.checked||el.dataset.warning!==warning))throw Error('راجع التنبيه وأكّد العملية قبل الحفظ');
  return;
 }
 el.dataset.warning=warning;
 el.innerHTML='<div class="stockReview">'+stockHeader('check','ملخص قبل الحفظ')+body+'</div>'+
 (warning?'<label class="stockAlert"><input type="checkbox" id="stockAck" required><span>'+esc(warning)+'<br><b>راجعت البيانات وأؤكد العملية</b></span></label>':'');
}
function priceWarning(x,cost){
 const last=moves.filter(m=>m.kind==='purchase'&&m.lines.some(l=>l.id===x.id)).sort((a,b)=>b.date.localeCompare(a.date)||b.created-a.created)[0];
 const old=(last&&byId(last.lines,x.id).cost)||unitCost(x);
 return old>0&&cost>old*1.5?x.name+' · ثمن '+unitTitle(x.unit)+' ارتفع من '+unitPrice(old)+' إلى '+unitPrice(cost):'';
}
function reviewPurchase(form,d,lines,available,submit=false){
 try{
  invoiceCheck(d);
  const {total,initialPaid}=purchaseAmounts(d,lines);
  const warnings=[];
  let body=lines.map(l=>{
   const x=byId(available,l.id),warning=priceWarning(x,l.cost);
   if(warning)warnings.push(warning);
   return stockBalance(x,precise(x.qty+l.amount));
  }).join('');
  if(!d.reference&&d.supplier&&moves.some(m=>m.kind==='purchase'&&normalized(m.supplier)===normalized(d.supplier)&&m.date===d.date&&m.total===total))warnings.push('كاينة عملية شراء بنفس التاريخ والمورد والمبلغ. تأكد أنها عملية جديدة أو أدخل مرجع الفاتورة.');
  body+=row('مجموع الفاتورة',money(total))+row('الخارج من '+methodName(d.method),money(initialPaid))+row('الباقي للمورد',money(round(total-initialPaid)));
  checkReview(form,body,warnings,submit);
 }catch(err){if(submit)throw err;form.querySelector('#summary').textContent=err.message}
}
function sourceTile(key,icon,label,text){
 return '<label class="sourceTile"><input type="radio" name="origin" value="'+key+'" '+(key==='empty'?'checked':'')+'>'+glyph(icon)+'<span><b>'+label+'</b><small>'+text+'</small></span></label>';
}
function stockForm(x){
 if(x)return adjustmentMenu(x);
 const buy=allowed('purchases')===2&&allowed('stock')===2;
 const form=formView('إضافة مادة جديدة',
 '<div class="stockFlow"><div class="stockStack"><section>'+stockHeader('box','معلومات المادة')+
 field('اسم المادة','name')+'<div class="stockPair">'+unitChoice('وحدة المخزون','كغ')+field('الحد الأدنى','min',0,stockStep)+'</div></section>'+
 '<section>'+stockHeader('bag','طريقة الشراء والثمن')+packMarkup()+stockPriceMarkup()+'</section></div>'+
 '<div class="stockStack"><section>'+stockHeader('chart','مصدر المخزون')+
 sourceTile('empty','box','مادة بلا مخزون','الرصيد صفر حتى أول شراء')+
 sourceTile('opening','time','مخزون افتتاحي','كمية موجودة مسبقاً بلا مصروف')+
 (buy?sourceTile('purchase','bag','شراء جديد','زيادة الرصيد وتسجيل الفاتورة مرة واحدة'):'')+
 '<fieldset class="stockPair" id="stockCount" hidden disabled>'+field('الكمية','qty',1,stockStep)+'<label>وحدة الكمية<select name="countUnit"></select></label></fieldset></section>'+
 (buy?'<fieldset id="stockBill" hidden disabled>'+stockHeader('cash','تفاصيل الشراء')+supplierChoice()+'<div class="stockPair">'+movementDate()+field('مرجع الفاتورة','reference','','maxlength="60"')+'</div>'+methodField()+field('المدفوع الآن · فارغ للأداء الكامل','initialPaid','',amount.replace('required',''))+'</fieldset>':'')+
 '<div id="summary" aria-live="polite"></div></div></div>',d=>{
  if(!d.name)throw Error('أدخل اسم المادة');
  if(raw().some(r=>normalized(r.name)===normalized(d.name)))throw Error('المادة موجودة. سجّل الشراء من المشتريات أو صحح الرصيد من الجرد.');
  const {item,line}=calculate(d);
  quantity(item.min,item.unit);
  if(d.origin==='purchase'){
   if(!buy)throw Error('صلاحية الشراء مطلوبة');
   reviewPurchase(form,d,[line],[item],true);
   return stockPurchase(d,[line],[item]);
  }
  item.qty=line?.amount||0;item.version=1;
  return movement('opening',{notes:d.origin==='opening'?'مخزون افتتاحي':'مادة بلا مخزون'},[{id:item.id,delta:item.qty}],[item]);
 });
 const id=keyOf('S'),e=form.elements,summary=form.querySelector('#summary');
 bindPack(form);bindStockPrice(form);
 function calculate(d){
  const item={id,name:d.name,unit:d.unit,qty:0,min:+d.min,cost:form.readCost(),pack:packData(d,d.unit),version:0};
  if(d.origin==='empty')return {item};
  if(!(+d.qty>0))throw Error('أدخل كمية أكبر من صفر');
  const rate=item.cost*packRatios(item.unit,item.pack).get(d.countUnit);
  const line=computeLine(item,d.countUnit,d.origin==='purchase'?'quantity':'recipe',+d.qty,rate);
  return {item,line};
 }
 let signature;
 function update(ev){
  if(ev?.target.id==='stockAck')return;
  const origin=e.origin.value,invoice=origin==='purchase';
  const count=form.querySelector('#stockCount'),bill=form.querySelector('#stockBill');
  count.hidden=count.disabled=origin==='empty';
  if(bill)bill.hidden=bill.disabled=!invoice;
  const keys=[...new Set([e.outer.value,e.outer.value&&e.inner.value,...conversions(e.unit.value).keys()].filter(Boolean))];
  const next=JSON.stringify(keys);
  if(next!==signature){
   e.countUnit.innerHTML=keys.map(u=>opt(u,unitTitle(u),keys[0])).join('');
   signature=next;
  }
  e.min.step=e.unit.value==='قطعة'?1:.000001;
  e.qty.min=e.qty.step=e.countUnit.value==='قطعة'?1:.000001;
  form.querySelector('[type=submit]').textContent=invoice?'حفظ المادة وتسجيل الشراء':'حفظ المادة';
  try{
   const d=stockData(form),{item,line}=calculate(d);
   if(invoice)return reviewPurchase(form,d,[line],[item]);
   const qty=line?.amount||0;
   checkReview(form,stockBalance(item,qty)+row('قيمة المخزون',money(qty*item.cost))+row('الخارج من الحساب',money(0)),[],false);
  }catch(err){summary.textContent=err.message}
 }
 form.addEventListener('input',update);form.addEventListener('change',update);update();
}

const adjustmentTypes={
 qty:['box','تصحيح الكمية','سجّل الرصيد بعد العدّ'],
 price:['cash','تصحيح الثمن','غيّر التكلفة مع الحفاظ على الكمية'],
 loss:['chart','تلف أو ضياع','اخصم الكمية المتضررة فقط'],
 pack:['bag','وحدات التعبئة','حدّد محتوى الكيس أو العلبة'],
 min:['bell','الحد الأدنى','حدّد متى تحتاج للتزويد']
};
function adjustmentMenu(x){
 const options=Object.entries(adjustmentTypes).filter(([key])=>!x.finished||key!=='pack');
 show('<h2>تسوية الجرد · '+esc(x.name)+'</h2><div class="adjustMenu">'+row('الرصيد الحالي',displayAmount(x.qty,x.unit))+
 options.map(([k,[icon,title,help]])=>'<button type="button" data-adjust="'+k+'">'+glyph(icon)+'<span><b>'+title+'</b><small>'+help+'</small></span>'+glyph('arrow')+'</button>').join('')+'</div>');
 document.querySelectorAll('[data-adjust]').forEach(b=>b.onclick=()=>b.dataset.adjust==='pack'?editPack(x):adjustStock(x,b.dataset.adjust));
}
function adjustStock(x,key){
 const label=adjustmentTypes[key][1];
 const unit=esc(unitTitle(x.unit));
 const step=x.unit==='قطعة'?stockStep.replace('step="0.000001"','step="1"'):stockStep;
 const fields={
  qty:field('الرصيد الفعلي ('+unit+')','qty',x.qty,step),
  price:stockPriceMarkup()+(!x.pack&&!x.finished?'<button id="configurePack" type="button">كتشريها بالعبوة؟ حدّد التعبئة أولاً</button>':''),
  min:field('الحد الأدنى ('+unit+')','min',x.min,step),
  loss:'<label>سبب الخصم<select name="reason">'+['تلف','ضياع','انتهاء الصلاحية'].map(t=>opt(t,t)).join('')+'</select></label>'+field('الكمية المفقودة ('+unit+')','loss','',step)
 };
 const form=formView(label+' · '+esc(x.name),'<div class="stockAdjust">'+row('الرصيد الحالي',displayAmount(x.qty,x.unit))+fields[key]+
 field('ملاحظة اختيارية','notes','','maxlength="160"')+'<div id="summary" aria-live="polite"></div></div>',d=>{
  const updated=calculate(d,true);
  const delta=precise(updated.qty-x.qty);
  const notes=[d.reason||label,d.notes].filter(Boolean).join(' · ');
  return movement('adjust',{notes},[{id:x.id,delta,oldCost:unitCost(x),cost:updated.cost,oldMin:x.min,min:updated.min}],[updated]);
 });
 if(key==='price')bindStockPrice(form,x);
 if($('#configurePack'))$('#configurePack').onclick=()=>editPack(x);
 function calculate(d,submit=false){
  const updated={...x,version:x.version+1,cost:unitCost(x)};
  if(key==='loss'){
   if(!(+d.loss>0)||+d.loss>x.qty)throw Error('أدخل كمية موجبة لا تتجاوز الرصيد');
   quantity(+d.loss,x.unit);
   updated.qty=precise(x.qty-d.loss);
  }else if(key==='price')updated.cost=form.readCost();
  else updated[key]=+d[key];
  quantity(updated.qty,x.unit);quantity(updated.min,x.unit);
  const warnings=[];
  if(x.qty>0&&updated.qty===0)warnings.push('غادي يتصفّر المخزون ديال '+x.name);
  if(key==='price'){
   const high=priceWarning(x,updated.cost);
   if(high)warnings.push(high);
   if(unitCost(x)>0&&!updated.cost)warnings.push('سيتم تصفير تكلفة المادة');
  }
  let body=stockBalance(x,updated.qty);
  if(key==='min')body+=row('الحد الأدنى',x.min+' ← '+updated.min+' '+unit);
  if(key==='price')body+=row('تكلفة '+unit,unitPrice(unitCost(x))+' ← '+unitPrice(updated.cost));
  if(key==='loss')body+=row('قيمة الضياع',money(+d.loss*updated.cost));
  body+=row('قيمة المخزون بعد التسوية',money(updated.qty*updated.cost));
  checkReview(form,body,warnings,submit);
  return updated;
 }
 function preview(ev){
  if(ev?.target.id==='stockAck')return;
  try{calculate(stockData(form))}catch(err){$('#summary').textContent=err.message}
 }
 form.addEventListener('input',preview);preview();
}

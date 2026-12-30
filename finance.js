let expenses=[],startDate=today.slice(0,8)+'01',endDate=today,ledgerType='';
const groups=['الكراء','الأجور','الكهرباء والماء','الغاز','التوصيل','الإشهار','الصيانة','أخرى'];
const dateInput=()=> 'type="date" required max="'+today+'"';
const sumBy=(list,f)=>round(list.reduce((s,x)=>s+Number(f(x)),0));
function resetFinance(){
 funds=[];closings=[];book=emptyBook();expenses=[];startDate=today.slice(0,8)+'01';endDate=today;ledgerType='';
}
function accountFields(o){
 return methodField()+'<details class="account"><summary>تواريخ الأداء والتسليم وتكلفة المواد</summary>'+
 field('تاريخ الدفعة أو الإرجاع عند تغيير المدفوع','paymentDate',today,dateInput())+
 field('تاريخ التسليم عند اختيار تم التسليم','deliveredOn',o.deliveredOn||(o.status==='تم التسليم'?o.date:today),dateInput())+
 field('تكلفة مواد الطلب كاملة بالدرهم','costInput',(o.manualCost||!o.tracked)?o.materialCost??'':'',amount.replace('required',''))+
 '<small>اتركها فارغة لحساب التكلفة من مخزون المنتج الجاهز عند التسليم. لا تُخصم المواد الأولية مرتين.</small></details>';
}
function paymentsFor(o){
 return o.payments??(+o.paid?[{date:o.date,value:+o.paid}]:[]);
}
function accountOrder(record,old){
 const delta=round(record.paid-(+old.paid||0));
 record.payments=[...paymentsFor(old)];
 if(delta)record.payments.push({date:record.paymentDate,value:delta,method:record.method});
 delete record.method;
 delete record.paymentDate;
 if(record.status!=='تم التسليم')delete record.deliveredOn;
 if(delta&&record.payments.some(p=>p.date>record.payments.at(-1).date))throw Error('تاريخ الدفعة يسبق آخر حركة');
}
function expenseForm(old={}){
 const date=old.date||today;
 formView(old.id?'تعديل المصروف':'مصروف جديد',
 '<p>سجّل المصاريف المؤدّاة فقط. مشتريات المخزون محسوبة تلقائياً.</p>'+
 field('تاريخ الأداء','date',date,dateInput())+methodField(old.method||(!old.id?'cash':'unknown'))+
 '<label>الصنف<select name="category">'+groups.map(g=>opt(g,g,old.category)).join('')+'</select></label>'+
 field('المبلغ بالدرهم','value',old.value,amount.replace('min="0"','min="0.01"'))+
 field('البيان أو مرجع الوصل','notes',old.notes,'maxlength="200"')+
 (old.id?'<label class="tick"><input type="checkbox" name="voided" '+(old.voided?'checked':'')+'> إلغاء المصروف مع الاحتفاظ بالسجل</label>':''),d=>{
  if(d.date<startDate||d.date>endDate){startDate=d.date.slice(0,8)+'01';endDate=d.date}
  ledgerType='مصروف';
  return ['expenses',{...d,value:+d.value,voided:!!d.voided,id:old.id||keyOf('E'),version:(old.version||0)+1}];
 });
}
function report(from,to){
 const within=d=>d>=from&&d<=to;
 const delivered=orders.filter(o=>o.status==='تم التسليم'&&within(o.deliveredOn||o.date));
 const missing=delivered.filter(o=>!Number.isFinite(o.materialCost));
 const credits=orders.flatMap(o=>returnsOf(o).filter(r=>within(r.date)).map(r=>({...r,order:o})));
 const sales=round(sumBy(delivered,o=>o.total)-sumBy(credits,r=>r.amount));
 const costs=round(sumBy(delivered,o=>o.materialCost||0)-sumBy(credits,r=>r.cost));
 const bills=expenses.filter(e=>within(e.date));
 const spending=sumBy(bills.filter(e=>!e.voided),e=>e.value);
 const purchases=moves.filter(m=>m.kind==='purchase'&&m.date<=to);
 const invoiced=sumBy(purchases.filter(m=>within(m.date)),m=>m.total);
 const consumed=sumBy(moves.filter(m=>m.kind==='production'&&within(m.date)),m=>m.total);
 const supplierLedger=purchases.flatMap(p=>supplierPayments(p).map(x=>({...x,p})));
 const disbursed=supplierLedger.filter(x=>x.value&&within(x.date));
 const bought=sumBy(disbursed,x=>x.value);
 const payable=round(sumBy(purchases,p=>p.total)-sumBy(supplierLedger.filter(x=>x.date<=to),x=>x.value));
 const payments=orders.flatMap(o=>paymentsFor(o).filter(p=>within(p.date)).map(p=>({...p,o})));
 const income=sumBy(payments,p=>p.value);
 const due=sumBy(delivered,outstanding);
 const closing=sumBy(orders.filter(o=>closedSale(o)&&(o.deliveredOn||o.date)<=to),o=>
  o.total-sumBy(returnsOf(o).filter(r=>r.date<=to),r=>r.amount)-sumBy(paymentsFor(o).filter(p=>p.date<=to),p=>p.value));
 const ledger=[
  ...payments.map(p=>({method:p.method,type:p.value<0?'إرجاع':'تحصيل',date:p.date,desc:p.o.name+' · '+p.o.id,value:p.value,order:p.o})),
  ...disbursed.map(({date,value,p,method})=>({method,type:'شراء',date,desc:p.supplier+' · '+(p.reference||p.id),value:-value})),
  ...bills.map(e=>({method:e.method,type:'مصروف',date:e.date,desc:e.category+' · '+(e.notes||e.id),value:-e.value,expense:e}))
 ].sort((a,b)=>b.date.localeCompare(a.date));
 return {invoiced,consumed,operatingPaid:round(bought+spending),payable,credits,closing,delivered,missing,sales,costs,bills,spending,bought,income,due,ledger,
  profit:missing.length?null:round(sales-costs-spending),cash:round(income-bought-spending)};
}
function finance(){
 $('#add').textContent='＋ مصروف جديد';
 const r=report(startDate,endDate);
 const inventoryValue=sumBy(stock,x=>x.qty*unitCost(x));
 const net=r.profit===null?'غير مكتمل':money(r.profit);
 const distribution=groups.map(g=>[g,sumBy(r.bills.filter(e=>!e.voided&&e.category===g),e=>e.value)]).filter(a=>a[1]).sort((a,b)=>b[1]-a[1]);
 const issues=r.missing.map((o,i)=>'<button data-fix="'+i+'">'+esc(o.name)+' · '+esc(o.id)+'</button>').join('');
 const summary=[['صافي المبيعات',r.sales],['رصيد الديون نهاية الفترة',r.closing],['تكلفة المواد المعروفة',r.costs],['المصاريف الأخرى',r.spending],['مشتريات المخزون بالفاتورة',r.invoiced],['مجموع المدفوعات التشغيلية',r.operatingPaid],['تكلفة المواد المستهلكة في الإنتاج',r.consumed],['قيمة المخزون الحالية · '+today,inventoryValue],['نتيجة التشغيل التقديرية',r.profit],['صافي التحصيلات',r.income],['دفعات الموردين',r.bought],['ديون الموردين',r.payable],['صافي الحركة التشغيلية',r.cash],['باقي التحصيل حالياً للطلبات المسلّمة',r.due]];
 $('#content').innerHTML=`<section class="finance">
 <div class="tools"><select id="period" aria-label="الفترة"><option value="">اختر الفترة</option><option value="day">اليوم</option><option value="month">هذا الشهر</option><option value="year">هذه السنة</option></select>
 <label>من <input type="date" id="from" value="${startDate}" max="${today}"></label>
 <label>إلى <input type="date" id="to" value="${endDate}" max="${today}"></label>
 <button id="apply">عرض</button><button id="csv">تصدير CSV</button><button id="paper">طباعة</button><button id="financialPdf">PDF</button><button id="xlsx">Excel</button></div>
 <p id="rangeError" role="alert"></p>
 ${title('chart','التقرير المالي','<small><bdi>'+startDate+' — '+endDate+'</bdi> · بالدرهم</small>')}
 <div class="cards">
 ${metric('cash','نتيجة التشغيل التقديرية',net,r.missing.length?'تكاليف ناقصة · '+r.missing.length:'بعد المواد والمصاريف')}
 ${metric('bag','صافي المبيعات',money(r.sales),'طلبات مسلّمة · '+r.delivered.length)}
 ${metric('box','سيولة التشغيل',money(r.cash),'قبل التمويل والاستثمار والسحب')}
 ${metric('time','المصاريف الأخرى',money(r.spending),'المصاريف المؤدّاة خارج المخزون')}
 ${metric('bag','مشتريات المخزون',money(r.invoiced),'فواتير الفترة بما فيها الشراء بالأجل')}
 ${metric('cash','المدفوعات التشغيلية',money(r.operatingPaid),'دفعات الموردين والمصاريف الأخرى')}
 ${metric('time','المواد المستهلكة',money(r.consumed),'تكلفة المواد في دفعات الإنتاج')}
 ${metric('box','قيمة المخزون الحالي',money(inventoryValue),'المواد والمنتجات الجاهزة الآن')}

 </div>
 ${issues?'<section class="card warning">تكلفة المواد ناقصة لهاد الطلبات. افتح الطلب وأكمل التكلفة من التعديل باش يتحسب الربح.<div class="actions">'+issues+'</div></section>':''}
 <div class="split"><section class="card">${title('cash','حركة السيولة')}
 ${row('التحصيلات بعد الإرجاعات',money(r.income))}${row('دفعات الموردين',money(r.bought))}${row('المصاريف المؤدّاة',money(r.spending))}${row('مجموع المدفوعات التشغيلية',money(r.operatingPaid))}${row('صافي الحركة','<b>'+money(r.cash)+'</b>')}
 <small>الفواتير القديمة بلا تفاصيل أداء تُعتبر مؤدّاة عند الاستلام. صافي الحركة لا يشمل الرصيد الافتتاحي.</small></section>
 <section class="card">${title('chart','توزيع المصاريف الأخرى')}
 ${distribution.map(([g,v])=>'<div class="material">'+row(g,money(v))+'<div class="track"><i style="width:'+100*v/r.spending+'%"></i></div></div>').join('')||'<p>لا توجد مصاريف مؤدّاة</p>'}</section></div>
 <section class="card result">${title('bag','نتيجة الطلبات المسلّمة')}
 ${row('التكلفة المعروفة للمواد',money(r.costs))}${row('الهامش قبل المصاريف',r.missing.length?'غير مكتمل':money(round(r.sales-r.costs)))}
 ${row('ديون الموردين حتى نهاية الفترة',money(r.payable))}
 ${row('مرتجعات الفترة',money(sumBy(r.credits,x=>x.amount)))}
 ${row('ديون جميع التسليمات حتى نهاية الفترة',money(r.closing))}
 ${row('المتبقي حالياً من تسليمات الفترة',money(r.due))}
 <small>المبيعات حسب تاريخ التسليم. عند غياب تواريخ التسليم أو الأداء القديمة يُستعمل تاريخ الطلب. تُخصم تكلفة المواد مرة واحدة عند البيع.</small>
 <details><summary>تفاصيل المبيعات والتكاليف</summary>${r.delivered.map((o,i)=>'<button class="sale" data-sale="'+i+'">'+esc(o.name)+' · '+esc(o.id)+' | '+money(o.total)+' | التكلفة '+(o.materialCost==null?'ناقصة':money(o.materialCost))+'</button>').join('')}</details></section>
 <section class="card">${title('cash','سجل الحركات','<select id="ledger" aria-label="نوع الحركة">'+['','تحصيل','إرجاع','شراء','مصروف'].map(k=>opt(k,k||'جميع الحركات',ledgerType)).join('')+'</select>')}<div id="entries"></div></section></section>`;
 renderTreasury(r,summary);
 function entries(){
  $('#entries').innerHTML=r.ledger.map((x,i)=>{
   if(ledgerType&&x.type!==ledgerType)return '';
   const voided=x.expense?.voided;
   return `<div class="entryRow ${voided?'voided':''}"><small>${esc(x.date)}</small><span>${methodName(x.method)} · ${x.type}${voided?' ملغى':''}</span><span>${esc(x.desc)}</span><bdi class="${x.value<0?'out':'in'}">${money(x.value)}</bdi>${x.order||editable&&x.expense?'<button data-entry="'+i+'">'+(x.order?'الطلب':'تعديل')+'</button>':''}</div>`;
  }).join('')||'<p class="empty">لا توجد حركات</p>';
  document.querySelectorAll('[data-entry]').forEach(b=>b.onclick=()=>{
   const x=r.ledger[b.dataset.entry];if(x.order)detailsOf(x.order);else expenseForm(x.expense);
  });
 }
 entries();
 $('#ledger').onchange=e=>{ledgerType=e.target.value;entries()};
 document.querySelectorAll('[data-sale]').forEach(b=>b.onclick=()=>detailsOf(r.delivered[b.dataset.sale]));
 document.querySelectorAll('[data-fix]').forEach(b=>b.onclick=()=>editable?editOrder(r.missing[b.dataset.fix]):detailsOf(r.missing[b.dataset.fix]));
 $('#apply').onclick=()=>{
  const from=$('#from').value,to=$('#to').value;
  if(!from||!to||from>to||to>today){$('#rangeError').textContent='راجع تاريخ البداية والنهاية.';return}
  startDate=from;endDate=to;ledgerType='';finance();
 };
 $('#period').onchange=e=>{
  if(!e.target.value)return;
  $('#from').value=e.target.value==='day'?today:e.target.value==='month'?today.slice(0,8)+'01':today.slice(0,4)+'-01-01';
  $('#to').value=today;$('#apply').click();
 };
 $('#paper').onclick=()=>{ledgerType='';$('#ledger').value='';entries();window.print()};
 $('#csv').onclick=()=>downloadFinance([
  ['دارنا ديليس',startDate,endDate,'درهم'],...summary,...distribution,[],
  ['تاريخ التسليم','الطلب','الزبون','البيع','التكلفة'],
  ...r.delivered.map(o=>[o.deliveredOn||o.date,o.id,o.name,o.total,o.materialCost??'ناقصة']),[],
  ['تاريخ الإرجاع','الطلب','قيمة الإرجاع','التكلفة المعكوسة'],...r.credits.map(r=>[r.date,r.order.id,r.amount,r.cost]),[],
  ['التاريخ','نوع الحركة','الحساب','البيان','الصافي','الحالة'],
  ...r.ledger.map(x=>[x.date,x.type,methodName(x.method),x.desc,x.expense?.voided?0:x.value,x.expense?.voided?'ملغى':'مسجل'])
 ]);
}
function downloadFinance(rows){
 const quote=v=>{
  let s=String(v??'غير مكتمل');
  if(typeof v==='string'&&/^\s*[=+@-]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
 };
 const text=rows.map(line=>line.map(quote).join(';')).join('\r\n');
 const a=document.createElement('a');
 a.download='Darna-'+startDate+'-'+endDate+'.csv';
 a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv;charset=utf-8'}));
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}

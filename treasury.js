glyphs.bank='M2 9l10-6 10 6H2ZM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20';
glyphs.unknown='M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3v.1';
const emptyBook=()=>({revision:0,through:''});
let funds=[],closings=[],book=emptyBook();
const fundNames={capital:'رأس المال الأولي',deposit:'تمويل إضافي',draw:'سحب شخصي',asset:'شراء معدات',investment:'استثمار',transfer:'تحويل داخلي'};
const methodName=k=>k==='bank'?'البنك':k==='cash'?'الصندوق':'غير محدد';
function methodField(value='cash',label='طريقة الأداء'){
 return '<label>'+label+'<select name="method">'+(value==='unknown'?opt('unknown','غير محدد',value):'')+opt('cash','نقداً · الصندوق',value)+opt('bank','تحويل · البنك',value)+'</select></label>';
}
const financialWrite=(key,item)=>['orders','expenses','funds','closings'].includes(key)||key==='moves'&&['purchase','settlement'].includes(item.kind);
async function guardBook(f,db,tx,email,key,item){
 const ref=f.doc(db,'books','current'),state=(await tx.get(ref)).data()||emptyBook();
 let through=state.through;
 if(key==='closings'){
  if(item.revision!==state.revision)throw Error('تغيّرت الحركات، راجع الأرصدة وأعد الإغلاق');
  through=item.end;
  item.by=email;item.at=f.serverTimestamp();
 }else if(through){
  const locked=d=>d&&d<=through;
  const old=byId(key==='expenses'?expenses:orders,item.id);
  let blocked=key!=='orders'&&(locked(item.date)||key==='expenses'&&locked(old?.date));
  if(key==='orders'){
   const prev=old||{};
   blocked=item.payments.slice(paymentsFor(prev).length).some(p=>locked(p.date))||
    returnsOf(item).slice(returnsOf(prev).length).some(p=>locked(p.date))||
    closedSale(item)&&locked(item.deliveredOn)&&(!closedSale(prev)||!sameBasket(item,prev)||item.materialCost!==prev.materialCost);
  }
  if(blocked)throw Error('الحسابات مغلقة حتى '+through);
 }
 if(key==='funds'){item.by=email;item.at=f.serverTimestamp()}
 tx.set(ref,{revision:state.revision+1,through,...(key==='closings'?{closeId:item.id}:{})});
}
const fundCodes={capital:'CAP',deposit:'DEP',draw:'RET',asset:'EQP',investment:'INV',transfer:'TRF'};
function fundDetails(kind,method,date,token){
 const account=methodName(method);
 const descriptions={
  capital:'إيداع رأس المال الأولي في '+account,
  deposit:'تمويل إضافي في '+account,
  draw:'سحب شخصي من '+account,
  asset:'شراء معدات من حساب '+account,
  investment:'استثمار من حساب '+account,
  transfer:'تحويل من '+account+' إلى '+methodName(method==='bank'?'cash':'bank')
 };
 return {description:descriptions[kind],reference:date?[fundCodes[kind],date.replaceAll('-',''),token].join('-'):''};
}
function fundForm(){
 const token=crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
 const form=formView('حركة مالية',
 '<label>نوع الحركة<select name="kind">'+Object.entries(fundNames).filter(([k])=>k!=='capital'||!byId(funds,'capital')).map(([k,v])=>opt(k,v)).join('')+'</select></label>'+
 field('التاريخ','date',today,dateInput())+methodField('cash','الحساب')+
 field('المبلغ بالدرهم','value','',amount.replace('min="0"','min="0.01"'))+
 '<output class="fundDetails" aria-live="polite"><small>البيان والمرجع التلقائي</small><strong id="fundDesc"></strong><bdi dir="ltr" id="fundRef"></bdi></output>'+
 field('ملاحظة أو رقم الوصل (اختياري)','notes','','maxlength="160"')+'<p id="fundHint"></p>',d=>{
  if(!(+d.value>0))throw Error('أدخل المبلغ');
  const {description,reference}=fundDetails(d.kind,d.method,d.date,token);
  if(!reference||!description)throw Error('راجع تاريخ الحركة ونوعها');
  const id=d.kind==='capital'?'capital':reference;
  const notes=[description,reference,d.notes].filter(Boolean).join(' · ');
  return ['funds',{...d,notes,reference,value:round(+d.value),id,version:1}];
 });
 function hint(){
  const {kind,method,date}=form.elements;
  const {description,reference}=fundDetails(kind.value,method.value,date.value,token);
  $('#fundDesc').textContent=description;
  $('#fundRef').textContent=reference;
  $('#fundHint').textContent=kind.value==='transfer'?'اختَر الحساب الذي سيُخصم منه المبلغ.':
   kind.value==='capital'?'يسجّل مرة واحدة. لتوزيعه على حسابين سجّل المجموع ثم حوّل الجزء المطلوب.':
   'تؤثر هذه الحركة على الرصيد فقط. لا تُخصم من الربح التشغيلي.';
 }
 form.oninput=form.onchange=hint;hint();
}
function fundRows(x){
 const base={date:x.date,type:fundNames[x.kind],desc:x.notes,method:x.method};
 if(x.kind==='transfer')return [{...base,value:-x.value},{...base,method:x.method==='cash'?'bank':'cash',value:x.value}];
 return [{...base,value:['deposit','capital'].includes(x.kind)?x.value:-x.value}];
}
const closingActions={carry:'ترحيل المبلغ كامل',transfer:'تحويل للبنك',draw:'سحب شخصي'};
function cashPlan(snapshot,d){
 const action=d.action;
 if(!Object.hasOwn(closingActions,action))throw Error('اختر طريقة التصرف في الصندوق');
 const read=v=>{
  if(!/^\d+(\.\d{1,2})?$/.test(String(v))||Number(v)>9999999)throw Error('أدخل مبلغاً صحيحاً بالسنتيم');
  return cents(v);
 };
 const counted=read(d.counted),remaining=action==='carry'?counted:read(d.remaining);
 if(remaining>counted)throw Error('المبلغ المتروك أكبر من الجرد الفعلي');
 if(action!=='carry'&&remaining===counted)throw Error('اختر الترحيل الكامل إذا لم تخرج أي مبلغ');
 const outgoing=counted-remaining;
 return {action,counted:counted/100,diff:(counted-cents(snapshot.cash))/100,
  remaining:remaining/100,outgoing:outgoing/100,
  bankAfter:(cents(snapshot.bank)+(action==='transfer'?outgoing:0))/100};
}
// Derive all postings from the immutable closing, in the same transaction as the lock.
// Legacy closings recorded discrepancies for information only.
function closingRows(x){
 if(!Object.hasOwn(closingActions,x.action))return [];
 const result=[];
 if(x.diff)result.push({date:x.end,method:'cash',type:'تسوية فرق الجرد',desc:x.notes,value:x.diff});
 if(x.outgoing)result.push(...fundRows({kind:x.action,date:x.end,method:'cash',value:x.outgoing,notes:'إغلاق الصندوق · '+x.end}));
 return result;
}
function treasury(from,to){
 const r=report('0000-01-01',to);
 const closed=closings.filter(x=>x.end<=to&&Object.hasOwn(closingActions,x.action));
 const rows=[...r.ledger.filter(x=>!x.expense?.voided),...funds.filter(x=>x.date<=to).flatMap(fundRows),...closed.flatMap(closingRows)]
  .map(x=>({...x,method:x.method||'unknown'})).sort((a,b)=>b.date.localeCompare(a.date));
 const ledger=rows.filter(x=>x.date>=from);
 const balances=['cash','bank','unknown'].map(key=>{
  const list=rows.filter(x=>x.method===key);
  const sum=fn=>list.reduce((n,x)=>fn(x)?n+cents(x.value):n,0)/100;
  return [methodName(key),sum(x=>x.date<from),sum(x=>x.date>=from&&x.value>0),Math.abs(sum(x=>x.date>=from&&x.value<0)),sum(()=>true)];
 });
 const account=balances.reduce((s,b)=>s+cents(b[4]),0)/100;
 const period=closed.filter(x=>x.end>=from);
 const grouped=Object.entries(fundNames).map(([k,label])=>[label,round(sumBy(funds.filter(x=>x.kind===k&&x.date>=from&&x.date<=to),x=>x.value)+sumBy(period.filter(x=>x.action===k),x=>x.outgoing))]);
 grouped.push(['صافي تسويات الجرد',sumBy(period,x=>x.diff)]);
 const clientsDue=r.delivered.map(o=>[o.name,o.id,round(o.total-sumBy(returnsOf(o).filter(x=>x.date<=to),x=>x.amount)-sumBy(paymentsFor(o).filter(x=>x.date<=to),x=>x.value))]).filter(x=>x[2]);
 const suppliers=moves.filter(m=>m.kind==='purchase'&&m.date<=to).map(p=>[p.supplier,p.reference||p.id,round(p.total-sumBy(supplierPayments(p).filter(x=>x.date<=to),x=>x.value))]).filter(x=>x[2]);
 return {balances,account,ledger,grouped,clientsDue,suppliers,unknown:ledger.filter(x=>x.method==='unknown').length};
}
function closePeriod(){
 const form=formView('إغلاق الحسابات',
 '<label>الفترة<select name="cycle"><option value="day">إغلاق يومي</option><option value="month">إغلاق شهري</option></select></label>'+
 field('تاريخ الإغلاق','end',endDate,dateInput())+'<div id="closeReview"></div>'+
 field('الجرد الفعلي قبل السحب أو التحويل','counted','',amount)+
 '<label>بعد الجرد<select name="action"><option value="carry">ترحيل المبلغ كامل لليوم الموالي</option><option value="transfer">تحويل الفائض للبنك وترك الفكة</option><option value="draw">سحب شخصي وترك مبلغ في الصندوق</option></select></label>'+
 '<div id="keepCash">'+field('شحال غتخلي في الصندوق؟','remaining','',amount)+'</div>'+
 '<div id="cashPreview" aria-live="polite"></div>'+
 field('ملاحظة الجرد (ضرورية إذا كان فرق)','notes','','maxlength="160"')+
 '<label class="tick"><input type="checkbox" required name="confirm"> أوافق على قفل الحركات حتى نهاية الفترة، بما فيها الأيام السابقة. لا يمكن التراجع.</label>',d=>{
   if(!snapshot||book.revision!==snapshot.revision)throw Error('أعد فتح الإغلاق بعد تحديث الأرصدة');
   const plan=cashPlan(snapshot,sameEnd?{action:'carry',counted:snapshot.cash}:d);
   if(plan.diff&&!d.notes)throw Error('وضّح سبب الفرق في ملاحظة الجرد');
   if(!d.confirm)throw Error('أكد الإغلاق بعد مراجعة المبالغ');
   return ['closings',{...snapshot,...plan,notes:d.notes,version:1}];
 });
 let snapshot,sameEnd;
 function review(){
  const cycle=form.elements.cycle.value,date=form.elements.end.value,month=cycle==='month';
  const el=$('#closeReview');snapshot=null;sameEnd=false;
  form.elements.counted.readOnly=form.elements.action.disabled=false;
  form.elements.counted.value=form.elements.remaining.value=form.elements.notes.value='';
  form.elements.action.value='carry';
  form.querySelector('[type=submit]').disabled=true;form.elements.confirm.checked=false;
  if(!date||date>today){el.textContent='راجع التاريخ';return}
  const from=month?date.slice(0,8)+'01':date;
  const end=month?dateAt(dateAt(from,32).slice(0,8)+'01',-1):date;
  const id=cycle+'-'+(month?from.slice(0,7):from);
  if(end>today){el.textContent='لا يمكن إغلاق الشهر قبل آخر يوم فيه';return}
  if(end<book.through||byId(closings,id)){el.textContent='سبق إغلاق هذه الفترة أو فترة لاحقة';return}
  const r=report(from,end),t=treasury(from,end);
  if(r.missing.length){el.textContent='أكمل تكاليف الطلبات قبل الإغلاق';return}
  snapshot={id,cycle,from,end,revision:book.revision,cash:t.balances[0][4],bank:t.balances[1][4],unknown:t.balances[2][4],income:r.income,profit:r.profit,sales:r.sales,spending:r.spending,payable:r.payable,due:r.closing};
  el.innerHTML=row('القفل إلى غاية',esc(end))+t.balances.map(b=>row(b[0],money(b[4]))).join('')+row('نتيجة الفترة',money(r.profit));
  sameEnd=closings.some(x=>x.end===end&&Object.hasOwn(closingActions,x.action));
  if(sameEnd){
   form.elements.counted.value=snapshot.cash;
   form.elements.counted.readOnly=form.elements.action.disabled=true;
   el.innerHTML+='<small>سبق جرد الصندوق لهذا التاريخ. غادي يتسجل ملخص الفترة بلا تكرار التسوية أو السحب.</small>';
  }
  form.querySelector('[type=submit]').disabled=false;
 }
 function preview(){
  const {action,counted,remaining,confirm}=form.elements;
  confirm.checked=false;
  remaining.disabled=$('#keepCash').hidden=action.value==='carry';
  const out=$('#cashPreview');
  out.replaceChildren();
  if(!snapshot||!counted.value)return;
  try{
   const p=cashPlan(snapshot,{action:action.value,counted:counted.value,remaining:remaining.value});
   out.innerHTML=row('تسوية فرق الجرد',money(p.diff))+
    (p.outgoing?row(closingActions[p.action],money(p.outgoing)):'')+
    row('البنك بعد الإغلاق',money(p.bankAfter))+
    row('افتتاح الصندوق · '+dateAt(snapshot.end,1),money(p.remaining))+
    '<small>كتتسجّل الحركات محاسبياً فقط. التحويل البنكي أو السحب كتديرو بنفسك. التسوية ما كتبدّلش الربح التشغيلي.</small>';
  }catch(e){out.textContent=e.message}
 }
 const refresh=()=>{review();preview()};
 form.elements.cycle.onchange=form.elements.end.onchange=refresh;
 form.elements.action.onchange=form.elements.counted.oninput=form.elements.remaining.oninput=preview;
 refresh();
}
function renderTreasury(r,summary){
 const t=treasury(startDate,endDate);
 const names=['cash','bank','unknown'];
 const card=(b,i)=>'<div class="wallet '+names[i]+'"><span>'+glyph(names[i])+b[0]+'</span><strong>'+money(b[4])+'</strong><small>افتتاحي '+money(b[1])+'</small><div><bdi>دخول '+money(b[2])+'</bdi><bdi>خروج '+money(b[3])+'</bdi></div></div>';
 const debt=(label,list)=>'<details><summary>'+label+' · '+money(sumBy(list,x=>x[2]))+'</summary>'+list.map(x=>row(esc(x[0])+' · '+esc(x[1]),money(x[2]))).join('')+'</details>';
 const closeList=closings.slice().sort((a,b)=>b.end.localeCompare(a.end)).map(x=>'<details><summary>'+(x.cycle==='day'?'يومي':'شهري')+' · '+esc(x.end)+' · فرق '+money(x.diff)+'</summary>'+
  row('الصندوق قبل الجرد',money(x.cash))+row('الجرد الفعلي',money(x.counted))+
  (Object.hasOwn(closingActions,x.action)?
   row('تسوية الجرد',money(x.diff))+row(closingActions[x.action],money(x.action==='carry'?x.remaining:x.outgoing))+
   row('افتتاح اليوم الموالي',money(x.remaining))+row('البنك بعد الإغلاق',money(x.bankAfter)):
   row('البنك',money(x.bank))+'<small>إغلاق سابق بدون تسوية تلقائية</small>')+
  row('غير محدد',money(x.unknown))+row('نتيجة الفترة',money(x.profit))+row(esc(x.by),esc(x.notes))+'</details>').join('');
 const assets=funds.filter(x=>x.date<=endDate&&['asset','investment'].includes(x.kind)).sort((a,b)=>b.date.localeCompare(a.date));
 const register='<details><summary>المعدات والاستثمارات حتى نهاية الفترة · '+money(sumBy(assets,x=>x.value))+'</summary>'+assets.map(x=>row(esc(x.date)+' · '+fundNames[x.kind]+' · '+esc(x.notes),money(x.value))).join('')+'</details>';
 const section=document.createElement('section');section.className='treasury';
 section.innerHTML='<div class="sectionTitle"><h2>الأرصدة حتى '+esc(endDate)+'</h2><div class="actions"><button id="bookClose">إغلاق الحسابات</button><button id="fundAdd">＋ حركة مالية</button></div></div>'+
 '<div class="wallets">'+t.balances.map(card).join('')+'</div>'+
 '<div class="balanceLine">مجموع الأرصدة <b>'+money(t.account)+'</b> · '+(book.through?'مغلق حتى '+esc(book.through):'لا توجد فترات مغلقة')+'</div>'+
 '<small>الحركات القديمة بدون طريقة أداء تظهر في «غير محدد». التحويل الداخلي لا يغيّر المجموع.</small>'+
 '<div class="bookGrid"><section class="card"><h2>التمويل والسحوبات خلال الفترة</h2>'+t.grouped.map(x=>row(x[0],money(x[1]))).join('')+'<small>المعدات والاستثمارات مسجّلة بقيمة الشراء، دون احتساب الإهلاك.</small></section>'+
 '<section class="card"><h2>الديون والإغلاقات</h2>'+debt('على الزبناء',t.clientsDue)+debt('للموردين',t.suppliers)+register+'<details><summary>سجل الإغلاقات · '+closings.length+'</summary>'+closeList+'</details></section></div>'+
 '<details class="card"><summary>كشف الحسابات · '+t.ledger.length+' حركة</summary><select aria-label="الحساب" id="walletFilter"><option value="">كل الحسابات</option>'+names.map(k=>opt(k,methodName(k))).join('')+'</select><div id="walletLines"></div></details>';
 $('#rangeError').after(section);
 const draw=()=>$('#walletLines').innerHTML=t.ledger.filter(x=>!$('#walletFilter').value||x.method===$('#walletFilter').value).map(x=>row(esc(x.date)+' · '+methodName(x.method)+' · '+esc(x.type)+' · '+esc(x.desc),money(x.value))).join('')||'لا توجد حركات';
 $('#walletFilter').onchange=draw;draw();
 $('#fundAdd').onclick=fundForm;$('#bookClose').onclick=closePeriod;
 const sheets=financialSheets(r,t,summary,startDate,endDate);
 $('#xlsx').onclick=()=>excelReport(sheets);
 $('#financialPdf').onclick=()=>financialPdf(sheets);
}

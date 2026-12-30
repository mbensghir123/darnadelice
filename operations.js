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
const ingredients=r=>r.lines.map(l=>({...byId(stock,l.id),amount:l.amount}));
const recipeCost=r=>ingredients(r).reduce((s,x)=>s+x.amount*unitCost(x),0);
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
   ${row('تكلفة الوحدة',money(unitCost(x)))}<div class="actions">${button('الحركات','log',i)}${editable?button('تسوية الجرد','adjust',i):''}</div></section>`;
   if(recipe)return `<section class="card"><h2>${esc(name)}</h2><small>مقادير وحدة واحدة · ${esc(product?.unit)}</small>
   ${ingredients(x).map(l=>row(esc(l.name),esc(l.amount)+' '+esc(l.unit))).join('')}
   ${row('تكلفة المواد',money(recipeCost(x)))}${row('هامش قبل المصاريف',money(product?.price-recipeCost(x)))}
   <p>${esc(x.notes)}</p><div class="actions">${(editable?button('تعديل','recipe',i):'')+(allowed('production')===2&&product&&!product.archived?button('إنتاج','make',i):'')}</div></section>`;
   return `<section class="card"><small>${esc(x.date)} · ${esc(x.reference||x.id)}</small><h2>${esc(name)}</h2>
   ${buy?'':row('الكمية المنتجة',esc(x.qty)+' '+esc(x.unit))}
   ${x.lines.filter(l=>!l.output).map(l=>row(esc(l.name)+' · '+esc(l.amount)+' '+esc(l.unit),money(l.amount*l.cost))).join('')}
   ${row(buy?'إجمالي الشراء':'تكلفة المواد',money(x.total))}
   ${buy?row('باقي المورد',money(supplierBalance(x)),ownerMode&&supplierBalance(x)>0?button('تسجيل دفعة','pay',i):''):''}
   <small>${esc(x.notes)}</small></section>`;
  }).filter(Boolean);
  $('.count').textContent=cards.length;
  $('.tiles').innerHTML=cards.join('')||'<p class="empty card">لا توجد سجلات مطابقة</p>';
  document.querySelectorAll('[data-task]').forEach(b=>b.onclick=()=>{
   const x=list[b.dataset.index];
   if(b.dataset.task==='pay')return paySupplier(x);
   if(b.dataset.task==='log')return logOf(x);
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
function stockForm(x){
 formView(x?'تسوية الجرد · '+esc(x.name):'إضافة مادة',
 (x?'<p>الرصيد الحالي '+x.qty+' '+esc(x.unit)+'</p>':field('اسم المادة','name')+unitChoice('وحدة القياس','كغ'))+
 field('الكمية الفعلية','qty',x?.qty??0,units.replace("0.001","0.000001"))+field('الحد الأدنى','min',x?.min??0,units)+
 field('تكلفة الوحدة بالدرهم','cost',unitCost(x||{}),amount.replace("0.01","0.000001"))+
 (x?adjustmentChoice():''),d=>{
  if(x?!d.notes:!d.name||!d.unit)throw Error('أكمل البيانات المطلوبة');
  if(!x&&raw().some(r=>r.name===d.name))throw Error('المادة موجودة بالفعل');
  const item={...x,id:x?.id||keyOf('S'),name:x?.name||d.name,unit:x?.unit||d.unit,qty:+d.qty,min:+d.min,cost:+d.cost,version:(x?.version||0)+1};
  quantity(item.qty,item.unit);quantity(item.min,item.unit);
  const delta=precise(item.qty-(x?.qty||0));
  return movement(x?'adjust':'opening',{notes:d.notes||''},[{id:item.id,delta}], [item]);
 });
}
function linesForm(buy,recipe){
 const available=raw();
 if(!available.length)return goFirst(2);
 const choices=products.filter(p=>recipe?p.id===recipe.id:!p.archived&&!byId(recipes,p.id));
 if(!buy&&!choices.length)return goFirst(3);
 const form=formView(buy?'استلام مشتريات':recipe?'تعديل الوصفة':'وصفة جديدة',
 (buy?supplierChoice()+field('مرجع الفاتورة','reference','','maxlength="60"')+movementDate():
 '<label>المنتج<select required name="product">'+choices.map(p=>opt(p.id,p.name+' · لكل '+p.unit,recipe?.id)).join('')+'</select></label><p>أدخل مقادير وحدة بيع واحدة. تُحوّل الكمية تلقائياً إلى وحدة المخزون.</p>')+
 '<div id="lines"></div><button type="button" id="plus">＋ مادة أخرى</button>'+
 (buy?methodField()+field('المدفوع للمورد الآن (اتركه فارغاً للأداء الكامل)','initialPaid','',amount.replace('required','')):'')+
 field('ملاحظات','notes',recipe?.notes,'maxlength="300"')+'<div id="summary"></div>',d=>{
  const lines=read();
  lines.forEach(l=>quantity(l.amount,l.unit));
  if(new Set(lines.map(l=>l.id)).size!==lines.length)throw Error('اجمع كمية المادة المكررة في سطر واحد');
  if(lines.some(l=>l.amount<=0))throw Error('الكمية صغيرة جداً لوحدة المخزون');
  if(!buy)return ['recipes',{id:d.product,notes:d.notes,lines:lines.map(({id,amount,inputUnit})=>({id,amount,inputUnit})),version:(recipe?.version||0)+1}];
  if(!d.supplier)throw Error('أدخل اسم المورد');
  if(d.reference&&moves.some(m=>m.supplier===d.supplier&&m.reference===d.reference))throw Error('الفاتورة مسجلة لهذا المورد');
  const updates=lines.map(l=>{
   const x=byId(available,l.id),qty=precise(x.qty+l.amount);
   return {...x,qty,cost:precise((unitCost(x)*x.qty+l.cost*l.amount)/qty),version:(x.version||0)+1};
  });
  const initialPaid=d.initialPaid===''?sum(lines):+d.initialPaid;
  if(initialPaid>sum(lines))throw Error('المبلغ المدفوع أكبر من الفاتورة');
  const purchase=movement('purchase',{...d,initialPaid,total:sum(lines)},lines,updates);
  if(d.reference)purchase[1].id='bill-'+[d.supplier,d.reference].map(t=>encodeURIComponent(t.toLowerCase().trim())).join(':');
  return purchase;
 });
 function add(line){
  const el=document.createElement('div');el.className='productLine measured '+(buy?'purch':'');
  el.innerHTML='<label>المادة<select required>'+available.map(x=>opt(x.id,x.name+' · '+x.unit,line?.id)).join('')+'</select></label>'+
  '<label>الكمية<input class="qty" '+positive.replaceAll('0.001','0.000001')+'></label><label>الوحدة<select class="measure"></select></label>'+
  (buy?'<label>ثمن الوحدة<input class="cost" '+amount+'></label>':'')+'<button type="button" aria-label="حذف السطر">×</button>';
  $('#lines').append(el);
  const source=el.querySelector('select'),measure=el.querySelector('.measure'),qty=el.querySelector('.qty');
  function populate(saved){
   const base=byId(available,source.value).unit;
   const ratios=conversions(base);
   const selected=ratios.has(saved?.inputUnit)?saved.inputUnit:base;
   measure.innerHTML=[...ratios.keys()].map(u=>opt(u,({'غ':'غرام','مل':'مل'}[u]||u),selected)).join('');
   qty.step=qty.min=base==='قطعة'?'1':'0.000001';
   qty.value=saved?precise(saved.amount/ratios.get(selected)):1;
   if(buy)el.querySelector('.cost').value='';
  }
  populate(line);
  source.oninput=()=>populate();
  measure.oninput=()=>{if(buy)el.querySelector('.cost').value=''};
  el.querySelector('button').onclick=()=>{if($('#lines').children.length>1)el.remove();preview()};
 }
 function read(){
  return [...form.querySelectorAll('.productLine')].map(el=>{
   const x=byId(available,el.querySelector('select').value),inputUnit=el.querySelector('.measure').value;
   const ratio=conversions(x.unit).get(inputUnit),amount=precise(+el.querySelector('.qty').value*ratio);
   return {id:x.id,name:x.name,unit:x.unit,inputUnit,amount,delta:amount,cost:buy?+el.querySelector('.cost').value/ratio:unitCost(x)};
  });
 }
 const sum=lines=>round(lines.reduce((s,l)=>s+l.cost*l.amount,0));
 function preview(){
  const lines=read();
  $('#summary').innerHTML=lines.filter(l=>l.unit!==l.inputUnit).map(l=>row(esc(l.name),l.amount+' '+esc(l.unit))).join('')+
   (buy?'<small>الثمن للوحدة المختارة. أدخل صفر للشراء بالأجل.</small>':'')+row(buy?'مجموع الفاتورة':'تكلفة المواد للوحدة',money(sum(lines)));
 }
 (recipe?.lines||[null]).forEach(add);
 $('#plus').onclick=()=>{add();preview()};form.oninput=preview;preview();
}
function produce(id){
 const options=recipes.filter(r=>{const p=byId(products,r.id);return p&&!p.archived});
 if(!options.length)return goFirst(5);
 const form=formView('تسجيل دفعة إنتاج',
 '<label>المنتج<select name="product">'+options.map(r=>opt(r.id,byId(products,r.id).name,id)).join('')+'</select></label>'+
 field('الكمية المنتجة','qty',1,positive)+movementDate()+field('ملاحظات','notes','','maxlength="300"')+'<div id="summary"></div>',d=>{
  const {lines,product,total}=preview();
  quantity(+d.qty,product.unit);
  const updates=lines.map(l=>{
   const x=byId(stock,l.id);
   quantity(l.amount,x.unit);
   if(l.amount<=0)throw Error('راجع دقة الكمية');
   if(x.qty<l.amount)throw Error('كمية غير كافية من '+x.name);
   return {...x,qty:precise(x.qty-l.amount),version:(x.version||0)+1};
  });
  const output='ready-'+product.id,prev=byId(stock,output),qty=precise((prev?.qty||0)+ +d.qty);
  if(prev&&prev.unit!==product.unit)throw Error('وحدة المنتج تغيّرت. راجع وحدة البيع');
  updates.push({id:output,name:product.name,unit:product.unit,finished:true,qty,min:prev?.min||0,version:(prev?.version||0)+1,cost:precise(((prev?.qty||0)*(prev?.cost||0)+total)/qty)});
  lines.push({id:output,delta:+d.qty,output:true});
  return movement('production',{...d,qty:+d.qty,name:product.name,unit:product.unit,total},lines,updates);
 });
 function preview(){
  const recipe=byId(options,form.elements.product.value),product=byId(products,recipe.id),qty=+form.elements.qty.value;
  const lines=ingredients(recipe).map(x=>{
   const amount=precise(qty*x.amount);
   return {id:x.id,name:x.name,unit:x.unit,amount,delta:-amount,cost:unitCost(x)};
  });
  const total=precise(recipeCost(recipe)*qty);
  $('#summary').innerHTML=lines.map(l=>{
   const missing=precise(l.amount-byId(stock,l.id).qty);
   return row(esc(l.name),l.amount+' '+esc(l.unit),missing>0?'<span class="tag">ينقص '+missing+'</span>':'');
  }).join('')+row('تكلفة المواد',money(total));
  return {lines,product,total};
 }
 form.oninput=preview;preview();
}


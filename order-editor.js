function editOrder(o={},preset){
 const customerId=o.clientId||(page===4?preset?.id:'');
 const people=clients.filter(c=>!c.archived||c.id===customerId);
 const catalogue=products.filter(p=>!p.archived||o.lines?.some(l=>l.id===p.id));
 const legacy=o.id&&!o.lines;
 if(!legacy&&(!people.length||!catalogue.length)){
  const target=people.length?3:4;
  if(sectionLevel(target)!==2)return show('<p>اطلب من المسؤول إضافة الزبون أو المنتج أولاً.</p>');
  show('<h2>قبل إنشاء الطلب</h2><button id="first">أضف '+(target===3?'منتجاً':'زبوناً')+' أولاً</button>');
  $('#first').onclick=()=>{dialog.close();$('nav').children[target].click();editRecord()};
  return;
 }
 const customer=legacy?field('الزبون','name',o.name):'<label>الزبون<select required name="clientId"><option value="">اختر الزبون</option>'+people.map(c=>opt(c.id,c.name+' · '+(c.phone||c.id),customerId)).join('')+'</select></label>';
 const cart=legacy?field('المنتجات','items',o.items)+field('المجموع شامل التوصيل','total',o.total,amount):'<div id="lines"></div><button type="button" id="plus">＋ إضافة منتج آخر</button>'+field('مصاريف التوصيل','fee',o.fee??0,amount);
 const form=formView(o.id?'تعديل الطلب':'طلب جديد',
 customer+field('تاريخ الطلب','date',o.date||$('#day').value,'type="date" required min="2000-01-01" max="2100-12-31"')+
 '<label>الحالة<select name="status">'+(closedSale(o)?[o.status]:states).map(s=>opt(s,s,o.status)).join('')+'</select></label>'+cart+
 field('المدفوع بالدرهم','paid',o.paid??0,amount)+
 accountFields(o)+field('ملاحظات التوصيل','notes',o.notes,'maxlength="300"')+
 '<div id="summary" aria-live="polite"></div>',data=>{
  const {lines,sum}=calculate();
  if(data.status==='ملغى'&&+data.paid)throw Error('سجّل إرجاع المبلغ المدفوع بتصفيره قبل الإلغاء');
  if(!sum||sum<+data.paid)throw Error('تحقق من المجموع والمبلغ المدفوع');
  if(!legacy&&new Set(lines.map(l=>l.id)).size!==lines.length)throw Error('المنتج مكرر. عدّل الكمية في سطر واحد');
  const record={...data,total:sum,fee:+data.fee||0,paid:+data.paid,id:o.id||keyOf('DD'),version:(o.version||0)+1};
  if(!legacy)Object.assign(record,{lines,name:byId(people,data.clientId).name,items:lines.map(l=>l.name+' × '+l.qty+' '+l.unit).join('، ')});
  accountOrder(record,o);
  const extra=settleOrder(record,o);
  if(record.paid>netSale(record))throw Error('المبلغ المدفوع أكبر من صافي البيع');
  return ['orders',record,extra];
 });
 function addLine(line){
  const el=document.createElement('div');
  el.className='productLine';
  el.innerHTML='<label>المنتج<select required><option value="">اختر المنتج</option>'+catalogue.map(p=>{
   const item=o.lines?.find(l=>l.id===p.id)||p;
   return opt(p.id,item.name+' · '+money(item.price)+' / '+item.unit,line?.id);
  }).join('')+'</select></label><label>الكمية<input type="number" min="0.001" max="10000" step=".001" required value="'+attr(line?.qty??1)+'"></label><button type="button" aria-label="حذف المنتج">×</button>';
  $('#lines').append(el);
  const select=el.querySelector('select'),qty=el.querySelector('input');
  function setUnit(){
   const item=byId(o.lines||[],select.value)||byId(catalogue,select.value);
   qty.min=qty.step=item?.unit==='قطعة'?'1':'0.001';
   qty.parentElement.firstChild.textContent=item?'الكمية ('+item.unit+')':'الكمية';
  }
  select.oninput=setUnit;setUnit();
  el.querySelector('button').onclick=()=>{if($('#lines').children.length>1)el.remove();calculate()};
 }
 function calculate(){
  const lines=Array.from(form.querySelectorAll('.productLine'),el=>{
   const id=el.querySelector('select').value;
   const p=o.lines?.find(l=>l.id===id)||byId(catalogue,id);
   if(p)return {id,name:p.name,unit:p.unit,price:p.price,qty:+el.querySelector('input').value};
  }).filter(Boolean);
  const sum=legacy?+form.elements.total.value:round(lines.reduce((s,l)=>s+round(l.price*l.qty),+form.elements.fee.value));
  form.elements.paid.max=round(sum-sumBy(returnsOf(o),r=>r.amount));
  $('#summary').innerHTML=row('المجموع',money(sum))+row('المتبقي',money(round(+form.elements.paid.max-form.elements.paid.value)));
  return {lines,sum};
 }
 if(!legacy){
  (o.lines||[page===3?preset:null]).forEach(addLine);
  $('#plus').onclick=()=>{addLine();calculate()};
 }
 form.oninput=calculate;calculate();
}

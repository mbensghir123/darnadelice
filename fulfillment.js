// Amounts in documents are MAD. Round each billed line to centimes, half away from zero.
function cents(value){
 const n=Number(value);
 if(!Number.isFinite(n))throw Error('قيمة مالية غير صالحة');
 const x=Math.abs(n)*100;
 if(!Number.isSafeInteger(Math.trunc(x)))throw Error('المبلغ كبير جداً');
 return Math.sign(n)*Math.round(x+Number.EPSILON*x);
}
function quantity(q,unit){
 if(!Number.isFinite(q)||q<0||(unit==='قطعة'&&!Number.isInteger(q)))
  throw Error('استعمل عدداً صحيحاً من القطع وكميات غير سالبة');
 return q;
}
const returnsOf=o=>o.returns||[];
const returnedQty=(o,id)=>precise(returnsOf(o).reduce((n,r)=>n+(byId(r.lines,id)?.qty||0),0));
const netSale=o=>round(o.total-sumBy(returnsOf(o),r=>r.amount));
const outstanding=o=>o.status==='ملغى'?0:round(netSale(o)-o.paid);
const closedSale=o=>o.status==='تم التسليم';
const sameBasket=(a,b)=>a.total===b.total&&a.fee===b.fee&&a.lines?.length===b.lines?.length&&
 (a.lines||[]).every(l=>{const line=byId(b.lines,l.id);return line?.qty===l.qty&&line.price===l.price});
function movementForOrder(order,kind,date,changes,notes){
 if(!changes.length)return [];
 const move={id:keyOf('M'),kind,date,version:1,created:Date.now(),orderId:order.id,notes,
  lines:changes.map(({item,delta,cost})=>({id:item.id,delta,cost}))};
 order.lastMove=move.id;
 return [['moves',move],...changes.map(c=>['stock',c.item])];
}
function changeFinished(line,delta,cost){
 const x=byId(stock,'ready-'+line.id);
 if(!x||!x.finished||x.unit!==line.unit)throw Error('راجع المخزون الجاهز ووحدة المنتج · '+line.name);
 const qty=precise(x.qty+delta);
 if(qty<0)throw Error('الكمية الجاهزة غير كافية · '+line.name+' · المتوفر '+x.qty+' '+x.unit);
 quantity(qty,x.unit);
 const nextCost=delta>0?precise((x.qty*x.cost+delta*cost)/qty):x.cost;
 return {delta,cost,item:{...x,qty,cost:nextCost,version:(x.version||0)+1}};
}
function settleOrder(next,old){
 const delivered=closedSale(old),changed=delivered&&!sameBasket(next,old);
 const manual=next.costInput;
 delete next.costInput;
 if(old.status==='ملغى')throw Error('الطلب ملغى. أنشئ طلباً جديداً');
 if(delivered&&!closedSale(next))throw Error('استعمل إرجاع المنتجات للطلب المسلّم');
 if(!closedSale(next)){delete next.deliveredOn;if(manual!==''){next.manualCost=true;next.materialCost=+manual}return []}
 if(next.deliveredOn<next.date||next.deliveredOn>today)throw Error('راجع تاريخ التسليم في تفاصيل الأداء');
 if(delivered&&next.deliveredOn!==(old.deliveredOn||old.date))throw Error('لا يمكن تغيير تاريخ تسليم مسجل');
 if(delivered&&changed&&(!old.tracked||returnsOf(old).length))
  throw Error('هذا الطلب قديم أو فيه مرتجعات. لا يمكن تغيير بنوده مباشرة');
 if(old.manualCost&&!sameBasket(next,old)&&manual!=='')throw Error('امسح التكلفة اليدوية لإعادة حسابها قبل تغيير البنود');
 next.returns=returnsOf(old);
 if(old.lastMove)next.lastMove=old.lastMove;
 next.tracked=delivered?!!old.tracked:true;
 if(!next.tracked){
  if(manual!=='')next.materialCost=Number(manual);
  else if(old.materialCost!=null)next.materialCost=old.materialCost;
  return [];
 }
 const previous=delivered?old.lines:[];
 const changes=[];
 for(const l of next.lines){
  quantity(l.qty,l.unit);
  const before=byId(previous,l.id);
  const delta=precise(l.qty-(before?.qty||0));
  const x=byId(stock,'ready-'+l.id);
  if(delta>0&&(!x||x.qty<delta))throw Error('الكمية الجاهزة غير كافية · '+l.name+' · المتوفر '+(x?.qty||0)+' '+l.unit);
  const oldCost=before?.unitCost??0;
  l.unitCost=delta>0?precise(((before?.qty||0)*oldCost+delta*x.cost)/l.qty):oldCost;
  if(delta)changes.push(changeFinished(l,-delta,delta>0?x.cost:oldCost));
 }
 for(const l of previous)if(!byId(next.lines,l.id))changes.push(changeFinished(l,l.qty,l.unitCost));
 next.manualCost=manual!=='';
 if(next.manualCost)next.materialCost=Number(manual);
 else if(next.lines.every(l=>l.unitCost>0))next.materialCost=round(next.lines.reduce((s,l)=>s+l.unitCost*l.qty,0));
 if(next.returns.length&&next.materialCost!==old.materialCost)throw Error('التكلفة ثابتة بعد الإرجاع');
 return movementForOrder(next,'sale',delivered?today:next.deliveredOn,changes,'تسليم · '+next.id);
}
function returnOrder(o){
 const lines=o.lines.filter(l=>returnedQty(o,l.id)<l.qty);
 const form=formView('إرجاع منتجات',
 '<p>اختر الكمية المرتجعة. المبلغ الزائد عن صافي الطلب يُسجّل كمبلغ مُرجع للزبون. أكّد الإرجاع بعد ردّ المبلغ فعلياً.</p>'+
 field('تاريخ الإرجاع','date',today,dateInput()+' min="'+attr(o.deliveredOn||o.date)+'"')+
 lines.map((l,i)=>field(esc(l.name)+' · '+esc(l.unit),'q'+i,0,'type="number" required min="0" step="'+(l.unit==='قطعة'?1:0.001)+'" max="'+precise(l.qty-returnedQty(o,l.id))+'"')).join('')+
 '<label>حالة المنتجات<select name="condition"><option value="damaged">تالف أو غير صالح للبيع</option><option value="restock">سليم ويعود للمخزون</option></select></label>'+
 (o.fee&&!returnsOf(o).some(r=>r.fee)?'<label class="tick"><input type="checkbox" name="fee"> ردّ مصاريف التوصيل</label>':'')+
 methodField()+field('سبب الإرجاع','reason')+'<div id="summary"></div>',d=>{
  const {items,amount,refund,fee}=calc();
  if(!items.length||!d.reason)throw Error('حدّد الكمية وسبب الإرجاع');
  if([...paymentsFor(o),...returnsOf(o)].some(x=>x.date>d.date))throw Error('التاريخ يسبق آخر حركة');
  const next={...o,version:(o.version||0)+1,paid:round(o.paid-refund),payments:[...paymentsFor(o)]};
  if(refund)next.payments.push({date:d.date,value:-refund,method:d.method});
  const restock=d.condition==='restock';
  const changes=restock?items.map(l=>changeFinished(l,l.qty,l.unitCost)):[];
  const restored=id=>returnsOf(o).filter(r=>r.restock).reduce((n,r)=>n+(byId(r.lines,id)?.qty||0),0);
  const base=o.lines.reduce((s,l)=>s+l.unitCost*l.qty,0);
  const ratio=base>0?o.materialCost/base:0;
  if(o.materialCost==null||(!base&&o.materialCost>0))throw Error('راجع تكلفة المواد قبل الإرجاع');
  const cost=restock?round(o.lines.reduce((s,l)=>s+l.unitCost*ratio*(restored(l.id)+(byId(items,l.id)?.qty||0)),0)-sumBy(returnsOf(o),r=>r.cost)):0;
  next.returns=[...returnsOf(o),{date:d.date,amount,refund,fee,cost,restock,lines:items,reason:d.reason}];
  return ['orders',next,movementForOrder(next,'return',d.date,changes,'إرجاع · '+o.id)];
 });
 function calc(){
  const items=lines.map((l,i)=>({...l,qty:+form.elements['q'+i].value})).filter(l=>l.qty>0);
  const fee=form.elements.fee?.checked?o.fee:0;
  const amount=round(fee+sumBy(items,l=>{
   const prev=returnedQty(o,l.id);
   return round((prev+l.qty)*l.price)-round(prev*l.price);
  }));
  const refund=Math.max(0,round(amount-outstanding(o)));
  $('#summary').innerHTML=row('قيمة الإرجاع',money(amount))+row('المبلغ الواجب ردّه',money(refund));
  return {items,amount,refund,fee};
 }
 form.oninput=calc;calc();
}

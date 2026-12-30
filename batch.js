// Keep the exact batch alongside per-sale-unit amounts for older recipe readers.
function batchReport(total,qty,unit,price){
 const cost=total/qty,u=esc(unitTitle(unit||'وحدة'));
 return row('تكلفة مواد الدفعة',money(total))+row('تكلفة كل '+u,money(cost))+
  (Number.isFinite(price)?row('هامش كل '+u+' قبل المصاريف',money(price-cost)):'');
}
function batchOutput(n,unit){
 if(!Number.isFinite(n)||n<=0)throw Error('أدخل الكمية الناتجة عن الدفعة');
 quantity(n,unit);
 return n;
}
function saveBatch(recipe,product,d,lines,total){
 const updates=lines.map(l=>{
  const x=byId(stock,l.id);
  if(!x||x.qty<l.amount)throw Error('كمية غير كافية من '+l.name);
  return {...x,qty:precise(x.qty-l.amount),version:x.version+1};
 });
 const output='ready-'+product.id,prev=byId(stock,output),qty=precise((prev?.qty||0)+ +d.qty);
 if(prev&&prev.unit!==product.unit)throw Error('وحدة المنتج تغيّرت. راجع وحدة البيع');
 updates.push({id:output,name:product.name,unit:product.unit,finished:true,qty,min:prev?.min||0,version:(prev?.version||0)+1,cost:precise(((prev?.qty||0)*unitCost(prev||{})+total)/qty)});
 const changes=lines.map(l=>({...l,delta:-l.amount}));
 changes.push({id:output,delta:+d.qty,output:true});
 return movement('production',{...d,qty:+d.qty,name:product.name,unit:product.unit,total,salePrice:product.price,recipeVersion:recipe.version||1,plannedYield:recipe.batchYield||1,costPerUnit:precise(total/d.qty)},changes,updates);
}
function batchEditor(production,id){
 const available=raw(),editing=!production&&id?byId(recipes,id):null;
 if(!available.length)return goFirst(2);
 const choices=products.filter(p=>production?!p.archived&&byId(recipes,p.id):editing?p.id===id:!p.archived&&!byId(recipes,p.id));
 if(!choices.length)return goFirst(production?5:3);
 const heading=production?'تسجيل دفعة إنتاج':editing?'تعديل وصفة الدفعة':'وصفة جديدة';
 const form=formView(heading,
 '<div class="batchEditor"><div class="batchMain">'+
 '<label>المنتج<select name="product" required>'+choices.map(p=>opt(p.id,p.name,id)).join('')+'</select></label>'+
 '<div class="batchInfo">'+stockHeader('box',production?'المواد المستعملة':'مقادير الدفعة كاملة')+
 (production?'<select name="mode" aria-label="طريقة حساب المقادير"><option value="actual">المقادير الفعلية لهذه الدفعة</option><option value="scale">حساب المقادير حسب الكمية المنتجة</option></select>':'')+
 '<p id="batchHint"></p></div><div id="lines"></div><div id="scaled" hidden></div><button id="plus" type="button">＋ مادة أخرى</button></div>'+
 '<div class="batchSide"><section class="batchYield">'+stockHeader('chart',production?'الإنتاج الفعلي':'ناتج الوصفة')+
 '<label><span id="yieldLabel"></span><input type="number" name="qty" max="1000000" required></label><small id="batchBase"></small></section>'+
 '<div id="summary" aria-live="polite"></div>'+(production?movementDate():'')+field('ملاحظات','notes',editing?.notes,'maxlength="300"')+
 '</div></div>',d=>{
  const {product,lines,qty,total}=calculate();
  if(production)return saveBatch(current(),product,d,lines,total);
  return ['recipes',{id:product.id,batchYield:qty,notes:d.notes,version:(editing?.version||0)+1,
   lines:lines.map(({id,amount,inputUnit,inputQty,ratio})=>({id,amount:amount/qty,batchAmount:amount,inputUnit,inputQty,ratio}))}];
 });
 const e=form.elements,holder=$('#lines'),summary=$('#summary'),scaled=$('#scaled'),plus=$('#plus');
 const selected=()=>byId(choices,e.product.value);
 const current=()=>production?byId(recipes,e.product.value):editing;
 const auto=()=>production&&e.mode.value==='scale';
 const cards=()=>Array.from(holder.children);
 function add(line){
  measurementLine(form,available,false,line,preview);
 }
 function calculate(){
  const product=selected(),r=current();
  const qty=auto()?batchOutput(+e.qty.value,product.unit):+e.qty.value;
  let lines;
  if(auto()){
   lines=r.lines.map(l=>{
    const x=byId(available,l.id);
    const raw=(l.batchAmount??l.amount)*qty/(r.batchYield||1);
    if(!x)throw Error('مادة غير متوفرة في المخزون');
    if(x.unit==='قطعة'&&Math.abs(raw-Math.round(raw))>1e-9)throw Error('عدد غير صحيح من '+x.name+'، استعمل المقادير الفعلية');
    return computeLine(x,x.unit,'recipe',precise(raw));
   });
  }else{
   let invalid;
   lines=cards().map(c=>{try{return c.readLine()}catch(err){invalid=err}});
   if(invalid)throw invalid;
  }
  batchOutput(qty,product.unit);
  if(!lines.length)throw Error('أضف مادة إلى الوصفة');
  if(new Set(lines.map(l=>l.id)).size!==lines.length)throw Error('اجمع كمية المادة المكررة في سطر واحد');
  const total=precise(lines.reduce((sum,l)=>sum+l.amount*l.cost,0));
  return {product,qty,lines,total};
 }
 function preview(){
  const automatic=auto(),product=selected();
  holder.hidden=plus.hidden=automatic;scaled.hidden=!automatic;scaled.replaceChildren();
  for(const c of cards()){
   c.querySelector('.removeLine').disabled=holder.children.length===1;
   c.querySelectorAll('input,select').forEach(input=>input.disabled=automatic);
  }
  $('#batchHint').textContent=!production?'أدخل مجموع المواد، ثم حدّد شحال كتخرج لك الدفعة.':automatic?'تتغيّر كميات المواد تلقائياً مع الكمية المنتجة.':'تغيير الناتج لا يغيّر المقادير. التعديلات تخصّ هذه الدفعة فقط.';
  try{
   const {lines,total,qty}=calculate();
   if(automatic)scaled.innerHTML=lines.map(l=>row(esc(l.name),displayAmount(l.amount,l.unit))).join('');
   const missing=production?lines.filter(l=>l.amount>byId(available,l.id).qty):[];
   summary.innerHTML='<div class="batchTotals">'+stockHeader('cash','تكلفة الدفعة')+batchReport(total,qty,product.unit,product.price)+
    row('هامش الدفعة قبل المصاريف',money(product.price*qty-total))+'</div>'+
    missing.map(l=>'<div class="batchError">ينقص '+displayAmount(precise(l.amount-byId(available,l.id).qty),l.unit)+' من '+esc(l.name)+'</div>').join('');
  }catch(err){summary.textContent=err.message}
 }
 function setup(reset){
  const product=selected(),recipe=current(),base=recipe?.batchYield||1,unit=unitTitle(product.unit);
  e.qty.step=e.qty.min=product.unit==='قطعة'?1:.001;
  $('#yieldLabel').textContent=(production?'الكمية الناتجة فعلياً':'الكمية المتوقعة')+' ('+unit+')';
  $('#batchBase').textContent=production?'الوصفة الأصلية · '+base+' '+unit:'ثمن البيع لكل '+unit+' · '+money(product.price);
  if(reset){
   e.qty.value=recipe?base:'';
   e.qty.placeholder='مثلاً 20';
   if(production)e.mode.value=base===1?'scale':'actual';
   holder.replaceChildren();
   if(recipe)for(const line of recipe.lines)add({...line,amount:line.batchAmount??line.amount});
   else add();
  }
  preview();
 }
 plus.onclick=()=>{add();preview()};
 form.oninput=ev=>ev.target===e.product?setup(production):preview();
 form.querySelector('[type=submit]').textContent=production?'تسجيل الإنتاج وتحديث المخزون':'حفظ الوصفة';
 setup(true);
}

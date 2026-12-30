// Packaging is specific to one material. Quantities and weighted costs stay in its base unit.
const packs=['علبة','ساشي','باكية','كيس','بلاطو','قنينة','كرتونة','رزمة','برطمان','دلو','لفة','صندوق','عبوة'];
const unitTitle=u=>unitNames.get(u)||({'غ':'غرام','مل':'مليلتر'})[u]||u;
const unitPrice=n=>n>=1?money(n):Number(n.toFixed(6)).toLocaleString('en-US',{maximumFractionDigits:6})+' د.م.';
function packRatios(unit,p){
 const ratios=conversions(unit);
 if(!p?.outer)return ratios;
 const factor=ratios.get(p.unit),single=p.size*factor,all=single*p.count;
 if(!factor||!packs.includes(p.outer)||ratios.has(p.outer)||p.inner&&(!packs.includes(p.inner)||p.inner===p.outer||ratios.has(p.inner)))throw Error('راجع وحدات التعبئة');
 if(!Number.isInteger(p.count)||p.count<1||!Number.isFinite(all)||single<=0||all>1e9||Math.abs(precise(single)-single)>1e-10)throw Error('راجع محتوى العبوة ودقة الكمية');
 if(unit==='قطعة'&&!Number.isInteger(single))throw Error('أدخل عدداً صحيحاً من القطع');
 if(p.inner)ratios.set(p.inner,precise(single));
 ratios.set(p.outer,precise(all));
 return ratios;
}
function packMarkup(){
 return '<section class="packConfig"><label>وحدة الشراء<select name="outer"><option value="">بدون تعبئة · بالعبار أو القطعة</option>'+packs.map(x=>opt(x,x)).join('')+'</select></label>'+
 '<div class="packDetails" hidden><label>داخل العبوة<select name="inner"><option value="">محتوى مباشر</option></select></label>'+
 field('العدد داخل العبوة','count',1,'type="number" min="1" max="1000000" step="1" required')+
 '<label><span class="sizeText"></span><input type="number" name="size" step="0.000001" min="0.000001" max="1000000" required></label>'+
 '<label>وحدة المحتوى<select name="packUnit"></select></label></div><output></output></section>';
}
function packData(d,unit){
 if(!d.outer)return null;
 const p={outer:d.outer,inner:d.inner||'',count:d.inner?Number(d.count):1,size:Number(d.size),unit:d.packUnit};
 packRatios(unit,p);return p;
}
function bindPack(form,x){
 const p=x?.pack,e=form.elements,box=form.querySelector('.packConfig'),panel=box.querySelector('.packDetails'),out=box.querySelector('output');
 const base=()=>x?.unit||e.unit.value;
 function resetUnits(saved){
  const list=[...conversions(base()).keys()];
  e.packUnit.innerHTML=list.map(u=>opt(u,unitTitle(u),saved||list.at(-1))).join('');
  e.size.step=e.size.min=base()==='قطعة'?'1':'0.000001';
 }
 function fillInner(saved){
  e.inner.innerHTML='<option value="">محتوى مباشر</option>'+packs.filter(k=>k!==e.outer.value).map(k=>opt(k,k,saved)).join('');
 }
 function display(){
  panel.hidden=!e.outer.value;
  for(const input of panel.querySelectorAll('input,select'))input.disabled=panel.hidden;
  e.count.disabled=panel.hidden||!e.inner.value;e.count.parentElement.hidden=e.count.disabled;
  box.querySelector('.sizeText').textContent='محتوى كل '+(e.inner.value||e.outer.value);
  out.textContent='';
  if(panel.hidden||!e.size.value)return;
  try{
   const config=packData(Object.fromEntries(new FormData(form)),base());
   const total=precise(config.size*config.count);
   out.textContent='1 '+config.outer+' = '+(config.inner?config.count+' '+config.inner+' = ':'')+total+' '+unitTitle(config.unit);
  }catch(err){out.textContent=err.message}
 }
 e.outer.value=p?.outer||'';fillInner(p?.inner);resetUnits(p?.unit);
 e.size.value=p?.size??'';e.count.value=p?.count||1;
 if(!x)e.unit.onchange=()=>{resetUnits();e.size.value='';display()};
 e.outer.oninput=()=>fillInner(e.inner.value);
 box.oninput=display;display();
}
function editPack(x){
 const form=formView('وحدات '+esc(x.name),'<p>وحدة المخزون · '+esc(unitTitle(x.unit))+'<br>تغيير التعبئة يحافظ على الكميات الحالية ومقادير الوصفات السابقة.</p>'+packMarkup(),d=>{
  const pack=packData(d,x.unit);
  const updated={...x,pack,version:x.version+1};
  return movement('adjust',{notes:'تغيير التعبئة'},[{id:x.id,delta:0,pack}],[updated]);
 });
 bindPack(form,x);
}
function packSummary(x){
 if(!x.pack)return '';
 const p=x.pack,ratios=packRatios(x.unit,p);
 return '<div class="packSummary">'+[p.outer,p.inner].filter(Boolean).map(u=>row('1 '+esc(u)+' · '+precise(ratios.get(u)/ratios.get(p.unit))+' '+esc(unitTitle(p.unit)),unitPrice(x.cost*ratios.get(u)))).join('')+'</div>';
}
function ingredientLabel(x){
 return x.inputUnit&&!conversions(x.unit).has(x.inputUnit)&&x.inputQty?esc(x.inputQty)+' '+esc(x.inputUnit)+' · '+displayAmount(x.amount,x.unit):displayAmount(x.amount,x.unit);
}
function displayAmount(value,unit){
 const smaller=conversions(unit).get('غ')===.001?'غ':conversions(unit).get('مل')===.001?'مل':'';
 return value<1&&smaller?precise(value*1000)+' '+unitTitle(smaller):precise(value)+' '+esc(unit);
}
function computeLine(x,unit,mode,qty,price,total){
 const ratio=packRatios(x.unit,x.pack).get(unit);
 if(!ratio)throw Error('اختر وحدة مناسبة');
 if(mode==='budget'&&!(price>0))throw Error('أدخل ثمن الوحدة لحساب الكمية');
 const input=mode==='budget'?total/price:qty,rawAmount=input*ratio,n=precise(rawAmount);
 if(!Number.isFinite(n)||n<=0||n>1e9)throw Error('تحقق من الكمية');
 if(x.unit==='قطعة'&&Math.abs(rawAmount-Math.round(rawAmount))>1e-9)throw Error('المبلغ أو الكمية لا يعادل عدداً صحيحاً من القطع');
 if(mode!=='budget'&&Math.abs(n-rawAmount)>1e-9)throw Error('الكمية أدق من وحدة التخزين، راجع المقدار');
 quantity(n,x.unit);
 const line={id:x.id,name:x.name,unit:x.unit,inputUnit:unit,inputQty:precise(input),ratio,amount:n,delta:n,cost:unitCost(x)};
 if(mode==='recipe')return line;
 const value=round(mode==='quantity'?input*price:total);
 if(!Number.isFinite(value)||value<=0)throw Error('أدخل ثمن شراء أكبر من صفر');
 return {...line,mode,value,cost:value/n,quotedPrice:mode==='total'?value/input:price};
}
function measurementLine(form,available,buy,saved,preview){
 const el=document.createElement('div');
 el.className='measureCard';
 el.innerHTML='<div class="measureHead"><label>المادة<select class="source" required>'+available.map(x=>opt(x.id,x.name,saved?.id)).join('')+'</select></label><button type="button" class="removeLine" aria-label="حذف السطر">×</button></div>'+
 (buy?'<label>طريقة الشراء<select class="buyMode"><option value="quantity">الكمية وثمن الوحدة</option><option value="budget">بالمبلغ وثمن الوحدة</option><option value="total">الكمية والثمن الإجمالي</option></select></label>':'')+
 '<div class="inputs"><label>الوحدة<select class="measure"></select></label><label>الكمية<input class="qty" type="number" required min=".000001" max="10000000" step=".000001"></label>'+
 (buy?'<label>الثمن الإجمالي بالدرهم<input class="lineValue" type="number" required min=".01" max="9999999" step=".01"></label><label><span class="priceLabel">ثمن الوحدة</span><input class="cost" type="number" required min=".000001" max="9999999" step=".000001"></label>':'')+'</div>'+
 (buy?'<button type="button" class="previous" hidden></button>':'')+'<output aria-live="polite"></output>';
 form.querySelector('#lines').append(el);
 const get=s=>el.querySelector(s),source=get('.source'),measure=get('.measure'),qty=get('.qty'),price=get('.cost'),total=get('.lineValue'),mode=get('.buyMode'),out=get('output');
 const material=()=>byId(available,source.value);
 function layout(){
  const x=material();
  qty.min=qty.step=x.unit==='قطعة'&&measure.value===x.unit?'1':'0.000001';
  if(!buy)return;
  for(const [input,hidden] of [[qty,mode.value==='budget'],[price,mode.value==='total'],[total,mode.value==='quantity']]){
   input.disabled=input.parentElement.hidden=hidden;
  }
  get('.priceLabel').textContent='ثمن '+unitTitle(measure.value)+' بالدرهم';
  const previous=get('.previous'),last=moves.filter(m=>m.kind==='purchase'&&m.lines.some(l=>l.id===x.id)).sort((a,b)=>b.date.localeCompare(a.date)||b.created-a.created)[0];
  const ratio=packRatios(x.unit,x.pack).get(measure.value);
  const previousLine=last&&byId(last.lines,x.id);
  const rate=previousLine?.quotedPrice&&previousLine.ratio?previousLine.quotedPrice/previousLine.ratio:previousLine?.cost;
  previous.hidden=!rate||price.disabled;
  if(!previous.hidden){
   const proposed=precise(rate*ratio);
   previous.textContent='استعمال آخر ثمن · '+unitPrice(proposed);
   previous.onclick=()=>{price.value=proposed;preview()};
  }
 }
 function init(line){
  const x=material(),ratios=packRatios(x.unit,x.pack);
  let selected=buy&&x.pack?x.pack.outer:x.unit;
  if(line&&ratios.has(line.inputUnit)&&(!line.ratio||line.ratio===ratios.get(line.inputUnit)))selected=line.inputUnit;
  measure.innerHTML=[...ratios.keys()].map(u=>opt(u,unitTitle(u),selected)).join('');
  qty.value=line?precise(line.amount/ratios.get(selected)):1;
  if(buy){price.value='';total.value=''}
  layout();
 }
 init(saved);
 source.oninput=()=>init();
 measure.oninput=()=>{if(price)price.value='';layout()};
 if(buy)mode.oninput=layout;
 get('.removeLine').onclick=()=>{if(form.querySelectorAll('.measureCard').length>1)el.remove();preview()};
 el.readLine=()=>{
  const x=material(),key=mode?.value||'recipe';
  try{
   const l=computeLine(x,measure.value,key,+qty.value,+price?.value,+total?.value);
   let desc=displayAmount(l.amount,x.unit);
   if(key==='budget')desc='الكمية المحسوبة ≈ '+desc;
   if(buy){
    const inner=x.pack?.inner;
    if(inner&&l.inputUnit===x.pack.outer){
     const single=packRatios(x.unit,x.pack).get(inner);
     desc+=' · '+unitPrice(l.cost*single)+' لكل '+inner;
    }else if(key==='total'||l.inputUnit!==x.unit)desc+=' · '+unitPrice(l.cost)+' / '+x.unit;
   }
   out.textContent=desc+' · '+money(buy?l.value:l.amount*l.cost);
   out.classList.remove('incomplete');
   return l;
  }catch(error){out.textContent=error.message;out.classList.add('incomplete');throw error}
 };
}

function stockPriceMarkup(){
 return '<section class="stockPrice"><label>وحدة الثمن<select name="priceUnit" required></select></label>'+
 '<label><span class="costTitle"></span><input name="cost" type="number" required min="0" step="any"></label>'+
 '<output aria-live="polite"></output></section>';
}
function bindStockPrice(form,x){
 const e=form.elements,box=form.querySelector('.stockPrice'),out=box.querySelector('output');
 const unit=()=>x?.unit||e.unit.value;
 const packing=()=>x?x.pack:packData(Object.fromEntries(new FormData(form)),unit());
 const price=e.cost,select=e.priceUnit;
 let lastValue,base=unitCost(x||{}),signature,previousBase,previousOuter;
 function options(){
  const u=unit(),outer=x?x.pack?.outer:e.outer.value,inner=x?x.pack?.inner:outer&&e.inner.value;
  const keys=[...new Set([outer,inner,...conversions(u).keys()].filter(Boolean))];
  const next=JSON.stringify(keys);
  if(signature===next)return;
  const same=previousBase===u&&previousOuter===outer&&keys.includes(select.value);
  const selected=same?select.value:outer||u;
  if(signature&&!same){base=0;price.value='0'}
  select.innerHTML=keys.map(k=>opt(k,unitTitle(k),selected)).join('');
  signature=next;previousBase=u;previousOuter=outer;
 }
 function read(){
  const ratios=packRatios(unit(),packing()),ratio=ratios.get(select.value);
  if(!ratio||!price.value||!Number.isFinite(price.valueAsNumber)||price.valueAsNumber<0)throw Error('أدخل ثمناً صالحاً');
  const value=base??(price.valueAsNumber/ratio);
  if(!Number.isFinite(value)||value>9999999)throw Error('تحقق من ثمن وحدة المخزون');
  return value;
 }
 function update(){
  lastValue=null;options();
  box.querySelector('.costTitle').textContent='ثمن '+unitTitle(select.value)+' بالدرهم';
  e.qty.parentElement.firstChild.textContent='الكمية الفعلية ('+unitTitle(unit())+')';
  e.min.parentElement.firstChild.textContent='الحد الأدنى ('+unitTitle(unit())+')';
  try{
   const p=packing(),ratios=packRatios(unit(),p);
   if(base!==null)price.value=String(precise(base*ratios.get(select.value)));
   const value=read();lastValue=value;
   const show=[...new Set([p?.outer,p?.inner,unit(),...ratios.keys()].filter(Boolean))];
   out.replaceChildren();
   for(const k of show){
    if(k===select.value||k===unit()&&p?.inner&&ratios.get(p.inner)===1)continue;
    const line=document.createElement('div');
    line.textContent='ثمن '+unitTitle(k)+' · '+unitPrice(value*ratios.get(k));
    out.append(line);
   }
  }catch(err){out.textContent=err.message}
 }
 price.oninput=()=>{base=null;update()};
 select.oninput=()=>{base=lastValue??0;update()};
 form.addEventListener('input',ev=>{
  if(ev.target===e.unit||ev.target.closest('.packConfig'))update();

 });
 form.addEventListener('change',ev=>{if(ev.target===e.unit)update()});
 form.readCost=read;
 update();
}

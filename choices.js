function choice(label,key,groups,value='',extra=[],custom='أخرى'){
 const seen=new Set();
 const options=Object.entries({...groups,'اختيارات سابقة':[...extra,value]}).map(([group,values])=>{
  const items=values.filter(v=>v&&!seen.has(v)&&seen.add(v));
  return items.length?'<optgroup label="'+attr(group)+'">'+items.map(v=>opt(v,v,value)).join('')+'</optgroup>':'';
 }).join('');
 return '<div class="choice"><label>'+label+'<select name="'+key+'" required><option value="">اختر من القائمة</option>'+options+
 '<option data-custom value="custom">＋ '+custom+'</option></select></label><input disabled hidden required maxlength="80" pattern=".*\\S.*" placeholder="اكتب '+label+'" aria-label="'+label+' المخصص"></div>';
}
function bindChoices(form){
 form.querySelectorAll('.choice').forEach(div=>{
  const select=div.querySelector('select'),input=div.querySelector('input'),key=select.name;
  select.onchange=()=>{
   const custom=select.selectedOptions[0]?.hasAttribute('data-custom');
   input.disabled=input.hidden=!custom;
   select.name=custom?'':key;
   input.name=custom?key:'';
   if(custom)input.focus();
  };
 });
}
const unitNames=new Map([['قطعة','قطعة'],['كغ','كيلوغرام'],['ل','لتر']]);
function unitChoice(label,value){
 const options=[...unitNames].map(([key,text])=>opt(key,text,value)).join('');
 const old=unitNames.has(value)?'':opt(value,value+' (الوحدة السابقة)',value);
 return '<label>'+label+'<select required name="unit">'+options+old+'</select></label>';
}
function categoryChoice(value){
 return choice('الصنف','category',{'أصناف المنتجات':['حلويات','حلويات مغربية','كيك','مملحات','فطائر','خبز ومعجنات','أطباق','طواجن','كسكس','بسطيلة','سلطات','شوربات','سندويتشات','مشروبات','عصائر','مربى ومصبرات','توابل','وجبات المناسبات']},value,products.map(x=>x.category),'صنف آخر');
}
function supplierChoice(){
 const names=[...new Set(moves.filter(m=>m.kind==='purchase').map(m=>m.supplier).filter(Boolean))];
 return names.length?choice('المورد','supplier',{'الموردون':names},'',[],'مورد جديد'):field('اسم المورد الأول','supplier');
}
function adjustmentChoice(){
 return choice('سبب التسوية','notes',{'أسباب الجرد':['تصحيح الكمية','تلف','انتهاء الصلاحية','ضياع','استهلاك داخلي','تسليم طلب','عينات مجانية','إرجاع للمورد','تصحيح التكلفة','تغيير الحد الأدنى']},'',moves.filter(m=>m.kind==='adjust').map(m=>m.notes),'سبب آخر');
}
function conversions(unit){
 if(['كغ','كيلوغرام','كيلو'].includes(unit))return new Map([[unit,1],['غ',0.001]]);
 if(['ل','لتر'].includes(unit))return new Map([[unit,1],['مل',0.001]]);
 if(['غ','غرام'].includes(unit))return new Map([[unit,1],['كغ',1000]]);
 if(['مل','ميليلتر'].includes(unit))return new Map([[unit,1],['ل',1000]]);
 return new Map([[unit,1]]);
}

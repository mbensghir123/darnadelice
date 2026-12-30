// Use the same Arabic browser text shaping in the preview, print and downloaded document.
async function renderSheets({order:o,contact,kind,date,number,part,small,business=businessInfo()}){
 const logos=await Promise.all(['symbol.svg','wordmark.svg'].map(async src=>{
  const img=new Image();img.src=src;await img.decode();return img;
 }));
 await document.fonts.load('500 18px Tajawal','فاتورة');
 const pages=[],W=small?400:840,H=small?1000:1188,m=small?24:52,R=W-m,B=H-99;
 const ink='#402117',gray='#786559',gold='#ffda66',cream='#fff6db';
 const amount=v=>round(v).toFixed(2);
 let c,y;
 function rect(x,top,w,h,fill,r=0){
  c.fillStyle=fill;c.beginPath();c.roundRect(x,top,w,h,r);c.fill();
 }
 function text(value,x,top,size=18,bold=false,align='right',color=ink,max=W-2*m){
  c.font=(bold?'700 ':'500 ')+size+'px Tajawal, Arial';c.textAlign=align;c.textBaseline='middle';
  c.direction=/[ء-ي]/.test(String(value))?'rtl':'ltr';c.fillStyle=color;c.fillText(String(value),x,top,max);
 }
 function lines(s,n){
  let value=String(s||'').trim(),out=[];
  while(value.length>n){const space=value.lastIndexOf(' ',n),i=space>n/2?space:n;out.push(value.slice(0,i));value=value.slice(i).trim()}
  if(value)out.push(value);
  return out;
 }
 function start(){
  const canvas=document.createElement('canvas');canvas.width=W*2;canvas.height=H*2;pages.push(canvas);
  c=canvas.getContext('2d');c.scale(2,2);rect(0,0,W,H,'white');rect(m,small?24:37,W-2*m,6,gold,3);
  const t=small?77:108,s=small?53:84;
  c.drawImage(logos[0],R-s,t-s*.54,s,s*1.06);
  c.drawImage(logos[1],R-s*2.42,t-s*.28,s*1.38,s*.56);
  text(paperTypes[kind],m,t-13,small?24:36,true,'left');
  text(number,m,t+19,small?14:18,true,'left',gray,W*.46);
  const contactY=t+s*.6+14;
  text('العنوان  '+business.address,R,contactY,small?15:17,true,'right',gray,small?158:365);
  const phoneX=m+(small?176:235);
  text('الهاتف',phoneX,contactY,small?15:17,false,'right',gray);
  if(business.phone)text(business.phone,m,contactY,small?15:17,false,'left',gray,small?117:162);else rect(phoneX-(small?152:190),contactY+6,small?100:130,1.5,'#cbbba6');
  y=contactY+24;
  rect(m,y,W-2*m,40,cream,10);
  text('التاريخ  '+date,R-11,y+21,small?14:17,true,'right',ink,W*.38);
  text(o.id,m+10,y+21,small?13:16,true,'left',ink,W*.47);
  y+=64;
  text('الزبون   '+o.name,R,y,small?17:21,true);y+=29;
  if(contact.phone){text(contact.phone,R,y,16,false,'right',gray);y+=25}
  if(kind!=='REC')for(const l of lines(contact.address,small?35:72)){text(l,R,y,16,false,'right',gray);y+=24}
  y+=10;
  rect(m,H-76,W-2*m,1,'#e8dfd3');
  text(business.footer,R,H-49,small?15:18,true,'right',ink,W-2*m-40);
  text(pages.length,m,H-49,15,false,'left',gray);
 }
 const delivery=kind==='BL';
 function heading(){
  rect(m,y,W-2*m,40,ink,9);
  text('المنتج',R-12,y+21,16,true,'right','white');
  if(!small||delivery)text('الكمية',delivery?m+56:403,y+21,16,true,'center','white');
  if(!delivery){
   if(!small)text('ثمن الوحدة',260,y+21,16,true,'center','white');
   text('المجموع',m+12,y+21,16,true,'left','white');
  }
  y+=42;
 }
 function space(h,table=false){if(y+h>B){start();if(table)heading()}}
 function total(label,value,main=false){
  const h=main?46:33;space(h);
  if(main)rect(m,y,W-2*m,h,gold,9);
  text(label,R-11,y+h/2+1,main?19:16,true);
  text(amount(value)+' د.م.',m+11,y+h/2+1,main?19:16,true,'left',ink,W*.44);y+=h;
 }
 start();
 if(kind==='REC'){
  rect(m,y,W-2*m,125,cream,16);
  text('توصلنا بالمبلغ التالي',W/2,y+32,19,true,'center');
  text(amount(part.value)+' د.م.',W/2,y+80,31,true,'center');y+=164;
  text('دفعة عن الطلب  '+o.id,R,y,17,true);y+=50;
 }else{
  heading();
  const items=o.lines?.length?o.lines:[{name:o.items,price:round(o.total-(o.fee||0)),qty:1,unit:''}];
  for(const [i,l] of items.entries()){
   const q=l.qty+' '+l.unit,sub=small&&!delivery;
   const names=lines(l.name,small?22:32);
   const h=Math.max(48,names.length*24+20+(sub?22:0));
   space(h,true);
   if(i%2===0)rect(m,y,W-2*m,h,'#faf8f3',6);
   names.forEach((line,k)=>text(line,R-11,y+23+24*k,17,true,'right',ink,small?W*.51:290));
   if(sub)text(q+' × '+amount(l.price),R-11,y+h-15,15,false,'right',gray,W*.52);
   else text(q,delivery?m+56:403,y+h/2,16,false,'center',ink,100);
   if(!delivery){
    if(!small)text(amount(l.price),260,y+h/2,16,false,'center',ink,120);
    text(amount(l.qty*l.price),m+11,y+h/2,17,true,'left',ink,105);
   }
   y+=h;
  }
  y+=16;
  if(!delivery){
   space(returnsOf(o).length?245:207);
   total('المنتجات',o.total-(o.fee||0));total('التوصيل',o.fee||0);
   if(returnsOf(o).length)total('المرتجعات',netSale(o)-o.total);
   total('الإجمالي',netSale(o),true);total('المدفوع',o.paid);total('المتبقي',outstanding(o));
  }else{
   for(const line of lines(o.notes,small?36:72)){space(25);text(line,R,y+12,16);y+=25}
  }
 }
 space(92);y+=36;
 text(delivery?'توقيع المستلم':'توقيع '+business.name,R,y,16,true);
 rect(R-145,y+50,145,1,'#cbbba6');
 return pages;
}

// PDF 1.4 with one JPEG XObject per sheet. Offsets count bytes, including binary streams.
function pdfFile(pages,number,small){
 const w=small?226.77:595.28,h=small?566.93:841.89;
 const offsets=[0],parts=[],encoder=new TextEncoder();let length=0;
 function add(value){const bytes=typeof value==='string'?encoder.encode(value):value;parts.push(bytes);length+=bytes.length}
 function obj(id,body,bytes){
  offsets[id]=length;add(id+' 0 obj\n'+body);
  if(bytes){add('\nstream\n');add(bytes);add('\nendstream')}
  add('\nendobj\n');
 }
 add('%PDF-1.4\n');
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 pages.forEach((canvas,i)=>{
  const n=3+i*3;
  const jpg=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.95).split(',')[1]),x=>x.charCodeAt(0));
  obj(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /P '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R >>');
  obj(n+1,'<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>',jpg);
  const cmd=encoder.encode('q '+w+' 0 0 '+h+' 0 0 cm /P Do Q');
  obj(n+2,'<< /Length '+cmd.length+' >>',cmd);
 });
 const start=length;
 add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(const x of offsets.slice(1))add(String(x).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 return new File(parts,number+'.pdf',{type:'application/pdf'});
}

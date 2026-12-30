function financialSheets(r,t,summary,from,to){
 const period=from+' — '+to;
 const sheet=(name,columns,rows)=>({name,period,columns,rows});
 return [
  sheet('الأرباح والخسائر',['البيان','درهم'],[...summary.slice(0,-1),['مجموع الأرصدة',t.account],...t.grouped]),
  sheet('الأرصدة',['الحساب','الافتتاح','الدخول','الخروج','الرصيد'],t.balances),
  sheet('الحركات',['التاريخ','الحساب','النوع','البيان','درهم'],t.ledger.map(x=>[x.date,methodName(x.method),x.type,x.desc,x.value])),
  sheet('ديون الزبناء',['الزبون','الطلب','المتبقي'],t.clientsDue),
  sheet('ديون الموردين',['المورد','المرجع','المتبقي'],t.suppliers),
  sheet('المبيعات',['التسليم','الطلب','الزبون','المبلغ','التكلفة'],r.delivered.map(o=>[o.deliveredOn||o.date,o.id,o.name,o.total,o.materialCost])),
  sheet('المرتجعات',['التاريخ','الطلب','قيمة الإرجاع','التكلفة المعكوسة'],r.credits.map(x=>[x.date,x.order.id,x.amount,x.cost])),
  sheet('المعدات والاستثمارات',['التاريخ','النوع','البيان','الحساب','درهم'],funds.filter(x=>['asset','investment'].includes(x.kind)&&x.date<=to).map(x=>[x.date,fundNames[x.kind],x.notes,methodName(x.method),x.value])),
  sheet('الإغلاقات',['الفترة','حتى','الصندوق','الجرد','الفرق'],closings.filter(x=>x.end>=from&&x.end<=to).map(x=>[x.cycle==='day'?'يومي':'شهري',x.end,x.cash,x.counted,x.diff])),
  sheet('ترحيل الصندوق',['حتى','البيان','الخارج','للغد','البنك بعد الإغلاق'],closings.filter(x=>x.end>=from&&x.end<=to&&Object.hasOwn(closingActions,x.action)).map(x=>[x.end,closingActions[x.action],x.outgoing,x.remaining,x.bankAfter]))
 ];
}
function saveFinancial(blob,name){
 const link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(blob);link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
const reportName=sheets=>'Darna-'+sheets[0].period.replace(' — ','-');
async function financialPdf(sheets){
 const session=generation,button=$('#financialPdf');button.disabled=true;
 try{
  const logo=new Image();logo.src='symbol.svg';await logo.decode();await document.fonts.ready;
  if(session!==generation||!ownerMode)return;
  const pages=[];let c,y;
  function text(s,x,top,size,color,max,heavy=false){
   c.font=(heavy?'700 ':'500 ')+size+'px Tajawal, Arial';c.textAlign='right';c.textBaseline='middle';c.direction=/[ء-ي]/.test(s)?'rtl':'ltr';
   c.fillStyle=color;c.fillText(String(s),x,top,max);
  }
  function page(){
   const canvas=document.createElement('canvas');canvas.width=1512;canvas.height=2138;pages.push(canvas);
   c=canvas.getContext('2d');c.scale(1.8,1.8);c.fillStyle='white';c.fillRect(0,0,840,1188);
   c.fillStyle='#ffda66';c.fillRect(48,40,744,7);c.drawImage(logo,720,58,70,76);
   text(businessInfo().name+'  ·  التقرير المالي',700,87,27,'#452319',500,true);
   text(businessInfo().address+'  ·  المبالغ بالدرهم',700,119,16,'#775d4a',380);
   text(sheets[0].period,300,100,17,'#452319',252);
   text('للاستعمال الداخلي  ·  '+pages.length,790,1143,16,'#775d4a',600);
   y=156;
  }
  page();
  for(const {name,columns,rows} of sheets){
   const weights=columns.map(x=>['البيان','الطلب','المرجع'].includes(x)?1.8:1);
   const scale=744/weights.reduce((a,b)=>a+b);
   function line(values,header=false,alt=false){
    c.fillStyle=header?'#44271a':alt?'#fff6df':'#faf9f6';c.fillRect(48,y,744,33);
    let x=792;
    values.forEach((v,i)=>{
     const w=weights[i]*scale;
     text(typeof v==='number'?v.toFixed(2):v??'ناقص',x-10,y+17,16,header?'white':'#402218',w-20,header);x-=w;
    });y+=34;
   }
   function heading(){text(name,790,y+19,20,'#54301e',710,true);y+=41;line(columns,true)}
   if(y+115>1100)page();heading();
   if(!rows.length)line(['لا توجد حركات']);
   rows.forEach((r,i)=>{if(y+34>1100){page();heading()}line(r,false,i%2===0)});
   y+=13;
  }
  const file=pdfFile(pages,reportName(sheets),false);saveFinancial(file,file.name);
 }catch{$('#rangeError').textContent='تعذّر إنشاء التقرير. جرّب فترة أقصر.'}finally{button.disabled=false}
}
// Uncompressed ZIP entries for a self-contained XLSX workbook, without third-party scripts.
function workbookZip(files){
 const data=[],directory=[],encoder=new TextEncoder();
 function header(...fields){
  const bytes=[];
  for(const [v,n=2] of fields)for(let i=0;i<n;i++)bytes.push((v>>>(8*i))&255);
  return Uint8Array.from(bytes);
 }
 let offset=0;
 for(const [path,value] of Object.entries(files)){
  const name=encoder.encode(path),body=encoder.encode(value);let crc=-1;
  for(const b of body){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  const common=[[20],[0],[0],[0],[33],[~crc,4],[body.length,4],[body.length,4],[name.length],[0]];
  const local=header([0x04034b50,4],...common);
  data.push(local,name,body);
  directory.push(header([0x02014b50,4],[20],...common,[0],[0],[0],[0,4],[offset,4]),name);
  offset+=local.length+name.length+body.length;
 }
 const count=directory.length/2;
 return new Blob([...data,...directory,header([0x06054b50,4],[0],[0],[count],[count],[directory.reduce((n,a)=>n+a.length,0),4],[offset,4],[0])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function excelReport(sheets){
 const ns='http://schemas.openxmlformats.org/',main=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships';
 const xml=s=>esc(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'');
 const refs=items=>'<Relationships xmlns="'+ns+'package/2006/relationships">'+items.map(([type,path],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+path+'"/>').join('')+'</Relationships>';
 const files={'_rels/.rels':refs([['officeDocument','xl/workbook.xml']])};
 files['xl/workbook.xml']='<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+s.name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
 files['xl/_rels/workbook.xml.rels']=refs([...sheets.map((s,i)=>['worksheet','worksheets/sheet'+(i+1)+'.xml']),['styles','styles.xml']]);
 const types=[['workbook','sheet.main'],['styles','styles'],...sheets.map((s,i)=>['worksheets/sheet'+(i+1),'worksheet'])];
 files['[Content_Types].xml']='<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+types.map(([file,type])=>'<Override PartName="/xl/'+file+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+type+'+xml"/>').join('')+'</Types>';
 files['xl/styles.xml']='<styleSheet xmlns="'+main+'"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+['FF46261B','FFFFDF73'].map(v=>'<fill><patternFill patternType="solid"><fgColor rgb="'+v+'"/></patternFill></fill>').join('')+'</fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">'+[[0,0,0],[1,2,0],[0,3,0],[0,0,4]].map(([font,fill,num])=>'<xf xfId="0" fontId="'+font+'" fillId="'+fill+'" borderId="0" numFmtId="'+num+'" applyFill="1" applyFont="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" horizontal="right" wrapText="1"/></xf>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 sheets.forEach(({name,period,columns,rows},i)=>{
  const col=j=>String.fromCharCode(65+j),last=col(columns.length-1);
  const body=[[businessInfo().name+'  ·  '+name+'  ·  '+period+'  ·  بالدرهم'],columns,...rows].map((r,k)=>
   '<row r="'+(k+1)+'" ht="'+(k?30:36)+'" customHeight="1">'+r.map((v,j)=>{
    const numeric=typeof v==='number'&&Number.isFinite(v);
    return '<c r="'+col(j)+(k+1)+'" s="'+(!k?1:k===1?2:numeric?3:0)+'" '+(numeric?'t="n"><v>'+v+'</v>':'t="inlineStr"><is><t>'+xml(v??'غير مكتمل')+'</t></is>')+'</c>';
   }).join('')+'</row>').join('');
  files['xl/worksheets/sheet'+(i+1)+'.xml']='<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="2" topLeftCell="A3" state="frozen"/></sheetView></sheetViews><cols>'+columns.map((x,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+(x==='البيان'?48:26)+'" customWidth="1"/>').join('')+'</cols><sheetData>'+body+'</sheetData><autoFilter ref="A2:'+last+(rows.length+2)+'"/><mergeCells count="1"><mergeCell ref="A1:'+last+'1"/></mergeCells></worksheet>';
 });
 saveFinancial(workbookZip(files),reportName(sheets)+'.xlsx');
}

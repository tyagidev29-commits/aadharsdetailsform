/* Coordinates are PDF points from the top left of the supplied 612 x 792 page. */
async function createFilledPdf(data, templateBytes, portraitURL = '') {
  await document.fonts.load('12px ProformaHindi', 'हिन्दी जन्म क्ष त्र ज्ञ श्री');
  if (!document.fonts.check('12px ProformaHindi', 'हिन्दी')) throw new Error('Hindi font load nahi hua. Page refresh karein.');
  const source = await PDFLib.PDFDocument.load(templateBytes);
  const doc = await PDFLib.PDFDocument.create();
  const [page] = await doc.copyPages(source, [0]); doc.addPage(page);
  const {width, height} = page.getSize();
  if (Math.abs(width-612)>1 || Math.abs(height-792)>1) throw new Error('PDF page size badal gaya hai; positions dobara set karni hongi.');
  const canvas = document.createElement('canvas'); const scale = 6;
  canvas.width = width*scale; canvas.height = height*scale;
  const ctx = canvas.getContext('2d'); ctx.scale(scale,scale); ctx.fillStyle='#111'; ctx.textBaseline='top';
  const segmenter = new Intl.Segmenter('hi', {granularity:'grapheme'});
  function wrap(text, maxWidth) {
    const lines=[];
    for (const paragraph of String(text).split(/\r?\n/)) {
      let line='';
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const candidate = line ? line+' '+word : word;
        if (ctx.measureText(candidate).width <= maxWidth) { line=candidate; continue; }
        if (line) {lines.push(line);line='';}
        for(const {segment} of segmenter.segment(word)) {
          if (line && ctx.measureText(line+segment).width>maxWidth) {lines.push(line);line='';}
          line+=segment;
        }
      }
      if(line) lines.push(line);
    }
    return lines;
  }
  function text(value,x,top,w,h,size=10,label='Text',options={}) {
    if (!value) return;
    let lines, actual=size;
    for (;actual>=6.5;actual-=0.25) {
      ctx.font=`${options.bold?'bold ':''}${actual}px ${options.sans?'Arial, sans-serif':options.serif?'"Times New Roman", ProformaHindi, serif':'ProformaHindi, Arial, sans-serif'}`;
      lines=wrap(value,w);
      if(lines.length*actual*(options.leading||1.45)<=h) break;
    }
    if(actual<6.5) throw new Error(label+' ('+w+' × '+h+', '+lines.length+' lines) bahut lamba hai. Is proforma mein fit karne ke liye chhota karein.');
    lines.forEach((line,i)=>ctx.fillText(line,options.center?x+(w-ctx.measureText(line).width)/2:x,top+i*actual*(options.leading||1.45)));
    return lines.length*actual*(options.leading||1.45);
  }
  const number=data.aadhaar.replace(/(.{4})(?=.)/g,'$1 ');
  // Upper letter block follows the supplied reference; DOB/gender remain on the card below.
  if(data.enrolment) text('नामांकन क्रम/ Enrolment No.: '+data.enrolment,84,270,212,17,9,'Enrolment number',{serif:true});
  text('To',88,291,195,10,6.5,'To',{serif:true});
  text(data.nameHi,88,301,195,11,6.5,'Hindi name');
  text(data.name,88,312,195,10,6.5,'English name',{serif:true});
  const addressLines = (data.address||'').replace(/,\s*/g,'\n');
  const mailingAddress = addressLines + (data.mobile?'\nMobile: '+data.mobile:'');
  text(mailingAddress.trim(),88,323,196,83,6.5,'Address',{serif:true});
  text(number,62,520,229,21,14,'Aadhaar number',{serif:true,center:true});
  if(data.vid) text('VID : '+data.vid.replace(/(.{4})(?=.)/g,'$1 '),62,534,229,13,8,'VID',{serif:true,bold:true,center:true});
  // Reference front card: 53 x 65 pt portrait; compact serif text aligned with the notice box.
  text(data.nameHi,132,608,160,11,6.5,'Hindi name');
  text(data.name,132,619,160,10,6.5,'English name',{serif:true});
  text('जन्म तिथि/DOB: '+data.dob,132,629,160,10,6.5,'Date of birth',{serif:true});
  text(data.genderHi+'/'+data.gender.toUpperCase(),132,640,160,10,6.5,'Gender',{serif:true});
  text(number,62,708,229,18,12,'Aadhaar number',{sans:true,bold:true,center:true});
  // Back reference: compact bilingual blocks to the left of the existing QR.
  const backHindiHeight=text('पता:\n'+(data.addressHi||'—'),319,605,136,40,6.5,'Hindi address',{leading:1.05});
  const backEnglishTop=605+backHindiHeight+5;
  text('Address:\n'+(data.address||'—'),319,backEnglishTop,136,690-backEnglishTop,6.5,'English address',{serif:true,leading:1.05});
  text(number,325,698,209,17,11.5,'Back Aadhaar number',{sans:true,bold:true,center:true});
  if(data.vid) text('VID : '+data.vid.replace(/(.{4})(?=.)/g,'$1 '),325,712,209,10,8,'Back VID',{serif:true,bold:true,center:true,leading:1.1});
  if(portraitURL) {
    const img = new Image(); img.src=portraitURL; await img.decode();
    // Fill the portrait box without stretching; centre-crop to the reference aspect ratio.
    const ratio = Math.max(53/img.naturalWidth,65/img.naturalHeight);
    const sw=53/ratio,sh=65/ratio;
    ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,70,607,53,65);
  }
  const overlay=await doc.embedPng(canvas.toDataURL('image/png'));
  page.drawImage(overlay,{x:0,y:0,width,height});
  doc.setTitle('Personal proforma - English and Hindi');
  doc.setSubject('Personal draft. Existing template QR codes do not represent the entered details.');
  return {bytes:await doc.save(),overlay:canvas.toDataURL('image/png')};
}

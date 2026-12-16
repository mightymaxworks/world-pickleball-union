import { create } from "qrcode";

export type CommunitySign = {title:string; detail:string; destination:string; url:string; size:"A4"|"A3"};

function drawPhoto(image:HTMLImageElement,context:CanvasRenderingContext2D,x:number,y:number,width:number) {
  context.drawImage(image,x,y,width,width*image.naturalHeight/image.naturalWidth);
}

export async function communitySignPDF(sign:CommunitySign) {
  const [width,height]=sign.size==="A4"?[595,842]:[842,1191];
  const canvas=document.createElement("canvas");
  canvas.width=width*2;canvas.height=height*2;
  const context=canvas.getContext("2d");
  if(!context)throw new Error("Print sign preview isn’t available in this browser.");
  context.scale(2,2);
  context.fillStyle="#ffffff";context.fillRect(0,0,width,height);
  context.fillStyle="#0b2a66";context.fillRect(0,0,width,height*.25);
  context.fillStyle="#c6ff3d";context.fillRect(0,height*.25,width,4);
  const logo=new Image();
  logo.src="/brand/wpu-logo-approved.png";
  await logo.decode();
  drawPhoto(logo,context,width*.09,height*.022,width*.42);
  const text=(value:string,y:number,scale:number,colour:string,weight:number)=>{
    context.fillStyle=colour;
    context.font=weight+" "+width*scale+"px Montserrat, Arial, sans-serif";
    context.fillText(value,width*.1,height*y,width*.8);
  };
  text(sign.title,.20,.059,"#fff",750);
  text(sign.destination,.334,.048,"#0b2a66",750);
  text(sign.detail,.386,.028,"#0b2a66",600);
  text(sign.url,.829,.025,"#0b2a66",600);
  const qr=create(sign.url,{errorCorrectionLevel:"M"}).modules;
  const cell=width*.45/(qr.size+8),x=(width-(qr.size+8)*cell)/2+4*cell,y=height*.42+4*cell;
  // Keep the QR as vector paths, with a four-module white border.
  let marks="0 0 0 rg\n";
  for(let row=0;row<qr.size;row++)for(let column=0;column<qr.size;column++){
    if(qr.get(row,column))marks+=`${(x+column*cell).toFixed(3)} ${(height-y-(row+1)*cell).toFixed(3)} ${cell.toFixed(3)} ${cell.toFixed(3)} re f\n`;
  }
  const jpeg=atob(canvas.toDataURL("image/jpeg",.92).split(",")[1]);
  const drawing=`q ${width} 0 0 ${height} 0 0 cm /Sign Do Q\n`+marks;
  const objects=[
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Sign 5 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${drawing.length} >>\nstream\n${drawing}endstream`,
    `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n${jpeg}\nendstream`,
  ];
  let output="%PDF-1.4\n";
  const offsets=objects.map((value,index)=>{const offset=output.length;output+=`${index+1} 0 obj\n${value}\nendobj\n`;return offset;});
  const reference=output.length;
  output+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`+offsets.map(offset=>String(offset).padStart(10,"0")+" 00000 n \n").join("")+
    `trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${reference}\n%%EOF\n`;
  return new Blob([Uint8Array.from(output,character=>character.charCodeAt(0))],{type:"application/pdf"});
}

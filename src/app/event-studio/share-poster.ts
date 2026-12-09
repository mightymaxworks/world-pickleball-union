import type { ShareFacts, ShareFormat, ShareLanguage } from "@/lib/events/share-kit";
import { toCanvas } from "qrcode";

async function loadImage(src:string){
  const image=new Image();
  image.src=src;
  await image.decode();
  return image;
}
function cover(ctx:CanvasRenderingContext2D,img:HTMLImageElement,w:number,h:number){
  const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight);
  const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
  ctx.drawImage(img,(w-iw)/2,(h-ih)/2,iw,ih);
}

export async function prepareSharePhoto(file:File){
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>12_000_000)throw Error("Choose a JPG, PNG or WebP image under 12 MB.");
  const url=URL.createObjectURL(file);
  try{
    const img=await loadImage(url);
    const scale=Math.min(1,1280/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const ctx=canvas.getContext("2d")!;
    ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    const photo=canvas.toDataURL("image/jpeg",0.78);
    if(photo.length>480_000)throw Error("This image is too detailed to save on this device. Try a smaller photo.");
    return photo;
  }finally{URL.revokeObjectURL(url);}
}

function lines(ctx:CanvasRenderingContext2D,text:string,max:number,limit:number){
  const out:string[]=[];
  let line="";
  const tokens=text.split(/\s+/u).flatMap(word=>ctx.measureText(word).width<=max?[word]:Array.from(word));
  for(const token of tokens){
    const candidate=line+(line&&(token.length>1||/[a-z0-9]/i.test(token))?" ":"")+token;
    if(ctx.measureText(candidate).width<=max){line=candidate;continue;}
    out.push(line);line=token;
  }
  if(line)out.push(line);
  if(out.length>limit){
    out.length=limit;
    while(ctx.measureText(out[limit-1]+"…").width>max)out[limit-1]=out[limit-1].slice(0,-1);
    out[limit-1]+="…";
  }
  return out;
}

export async function makeSharePoster(facts:ShareFacts,format:ShareFormat,photo:string,language:ShareLanguage){
  const w=1200,h=format==="square"?1200:1700,hero=h-430,pad=76;
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d")!;
  const [mark,heroImage]=await Promise.all([
    loadImage("/brand/wpu-logo-dark.svg").catch(()=>null),
    photo?loadImage(photo):null,
  ]);
  ctx.fillStyle="#102931";ctx.fillRect(0,0,w,hero);
  if(heroImage){cover(ctx,heroImage,w,hero);}
  else{
    const bg=ctx.createLinearGradient(0,0,w,hero);bg.addColorStop(0,"#0a283b");bg.addColorStop(1,"#236358");
    ctx.fillStyle=bg;ctx.fillRect(0,0,w,hero);
    ctx.save();ctx.translate(w*0.81,hero*0.40);ctx.rotate(-0.37);ctx.strokeStyle="#ecffd23a";ctx.lineWidth=6;
    ctx.strokeRect(-215,-300,430,600);ctx.beginPath();ctx.moveTo(-215,0);ctx.lineTo(215,0);ctx.moveTo(-215,-90);ctx.lineTo(215,-90);
    ctx.moveTo(-215,90);ctx.lineTo(215,90);ctx.moveTo(0,-300);ctx.lineTo(0,-90);ctx.moveTo(0,90);ctx.lineTo(0,300);ctx.stroke();ctx.restore();
  }
  const veil=ctx.createLinearGradient(0,0,0,hero);veil.addColorStop(0,"#081c27aa");veil.addColorStop(0.40,"#081c2722");veil.addColorStop(1,"#091f29f5");
  ctx.fillStyle=veil;ctx.fillRect(0,0,w,hero);
  ctx.fillStyle="#e2ff9c";ctx.font="700 26px Arial, sans-serif";ctx.fillText("WPU  /  PICKLEBALL EVENT",pad,92);
  ctx.font="800 86px Arial, sans-serif";ctx.fillStyle="#ffffff";
  const title=lines(ctx,facts.title,w-pad*2,3);
  ctx.save();ctx.shadowColor="#061923b0";ctx.shadowBlur=15;
  title.forEach((line,i)=>ctx.fillText(line,pad,hero-78-(title.length-1-i)*91));ctx.restore();
  ctx.fillStyle="#f2f6eb";ctx.fillRect(0,hero,w,h-hero);
  ctx.fillStyle="#082e35";ctx.font="700 36px Arial, sans-serif";ctx.fillText(facts.date,pad,hero+70);
  ctx.font="500 33px Arial, sans-serif";lines(ctx,facts.venue,620,2).forEach((line,i)=>ctx.fillText(line,pad,hero+118+i*39));
  ctx.fillStyle="#143b38";ctx.font="700 29px Arial, sans-serif";ctx.fillText("SCAN FOR EVENT DETAILS",pad,hero+236);
  if(language==="bilingual"){ctx.font="500 28px Arial, sans-serif";ctx.fillText("扫码查看赛事详情",pad,hero+275);}
  if(mark&&mark.naturalWidth){
    const height=50,width=Math.min(245,height*mark.naturalWidth/mark.naturalHeight);
    ctx.drawImage(mark,pad,hero+303,width,height);
  }
  ctx.font="400 20px Arial, sans-serif";ctx.fillStyle="#3d5551";ctx.fillText("Powered by Waypoint and OurOwn.",pad,hero+387);
  const qr=await toCanvas(facts.url,{scale:12,margin:4,errorCorrectionLevel:"M",color:{dark:"#101c22",light:"#ffffff"}});
  const pixels=qr.width/12,scale=Math.floor(330/pixels),qrSide=pixels*scale;
  ctx.fillStyle="#ffffff";ctx.fillRect(w-pad-340,hero+49,340,340);ctx.imageSmoothingEnabled=false;
  ctx.drawImage(qr,w-pad-340+(340-qrSide)/2,hero+49+(340-qrSide)/2,qrSide,qrSide);
  return canvas.toDataURL("image/png");
}

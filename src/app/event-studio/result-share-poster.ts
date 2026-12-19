import {toCanvas} from "qrcode";
import {sharePlacementGroups,wrapPosterText,type SharePlacement} from "@/lib/tournaments/result-share-layout";

export type ResultShareFacts={event:string;division:string;date:string;brand:string;team:boolean;entries:SharePlacement[]};
const width=1080,pad=64,usable=width-2*pad;
const cream="#f3f6eb",navy="#11294c";
const medalColors={1:"#f4ce66",2:"#cbd5e1",3:"#dda875",4:"#e5edea"} as const;
const font=(size:number,weight=600)=>`${weight} ${size}px system-ui, sans-serif`;

/** Draw a locally generated snapshot of the already-published result; the QR
 * resolves to the live verified edition if the organiser later republishes. */
export async function makeResultPoster(facts:ResultShareFacts,url:string){
  const groups=sharePlacementGroups(facts.entries,facts.team);
  if(!groups.length)throw Error("There are no verified final placings to share.");
  const canvas=document.createElement("canvas");canvas.width=width;
  const context=canvas.getContext("2d");if(!context)throw Error("Image generation is unavailable on this device.");
  const ctx=context;
  await document.fonts.ready;
  const wrap=(value:string,size:number,max:number,weight=600)=>{
    ctx.font=font(size,weight);return wrapPosterText(value,max,s=>ctx.measureText(s).width);
  };
  const brand=wrap(facts.brand,25,usable),title=wrap(facts.event,42,usable,650),division=wrap(facts.division,51,usable,750),date=wrap(facts.date,27,usable,500);
  const rows=groups.map(group=>{
    const names=group.names.flatMap(name=>wrap(name,36,usable-176));
    return {...group,names,height:100+names.length*44};
  });
  const headerHeight=pad+brand.length*32+52+title.length*51+division.length*62+date.length*35+30;
  const height=headerHeight+rows.reduce((total,row)=>total+row.height+16,0)+260;
  if(height>8192)throw Error("There are too many names for one image. Copy the verified results link instead.");
  canvas.height=height;
  ctx.fillStyle=navy;ctx.fillRect(0,0,width,height);
  ctx.textBaseline="top";
  function draw(lines:string[],x:number,y:number,size:number,step:number,color:string,weight=600){
    ctx.font=font(size,weight);ctx.fillStyle=color;
    for(const line of lines){ctx.fillText(line,x,y);y+=step;}
    return y;
  }
  let y=pad;
  y=draw(brand,pad,y,25,32,"#d2ef80");
  y=draw([facts.team?"ORGANISER-VERIFIED TEST RESULTS":"ORGANISER-VERIFIED RESULTS"],pad,y+12,25,40,"#e8eef5",700);
  y=draw(title,pad,y,42,51,"#ffffff",650);
  y=draw(division,pad,y,51,62,"#ffffff",750);
  y=draw(date,pad,y,27,35,"#e8eef5",500)+30;
  for(const row of rows){
    ctx.fillStyle="#203b60";ctx.fillRect(pad,y,usable,row.height);
    ctx.fillStyle=medalColors[row.place];ctx.fillRect(pad,y,112,row.height);
    draw([String(row.place)],pad+36,y+30,62,68,navy,750);
    const nameX=pad+144;
    const rowY=draw([row.label],nameX,y+24,29,40,medalColors[row.place],700);
    draw(row.names,nameX,rowY,36,44,"#ffffff");
    y+=row.height+16;
  }
  ctx.fillStyle=cream;ctx.fillRect(0,y,width,height-y);
  draw(["Scan for the latest verified edition"],pad,y+35,27,35,navy,700);
  draw(["Published result snapshot", "Ranking points not awarded by this pilot."],pad,y+82,24,33,navy,500);
  draw(["Powered by Waypoint and OurOwn"],pad,y+195,24,30,navy,600);
  const qr=await toCanvas(url,{scale:8,margin:4,errorCorrectionLevel:"M"});
  ctx.imageSmoothingEnabled=false;
  const modules=qr.width/8,qrSide=modules*Math.max(1,Math.floor(190/modules));
  ctx.fillStyle="#ffffff";ctx.fillRect(width-pad-190,y+35,190,190);
  ctx.drawImage(qr,width-pad-190+Math.floor((190-qrSide)/2),y+35+Math.floor((190-qrSide)/2),qrSide,qrSide);
  const src=canvas.toDataURL("image/png");
  if(!src.startsWith("data:image/png"))throw Error("This device could not create the poster.");
  return {src,width,height};
}

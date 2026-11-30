type Kinds={entrant:string;seed:string;slot:string;placement:string;bracket:number};
type Kind=keyof Kinds;
const kinds=["entrant","seed","slot","placement","bracket"] as const;
const prefix="application/x-wpu-move-";
const plain="text/plain";
const marker="wpu-studio-move:";
type Transfer=Pick<DataTransfer,"types"|"setData"|"getData"|"effectAllowed"|"dropEffect">;
type TransferEvent={dataTransfer:Transfer;preventDefault:()=>void;stopPropagation:()=>void};
function valid(kind:Kind,value:unknown){
  return kind==="bracket"?typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<4096:
    typeof value==="string"&&value.length>0&&value.length<=260;
}
export function startDrag<K extends Kind>(event:TransferEvent,kind:K,key:Kinds[K]){
  event.stopPropagation();
  const transfer=event.dataTransfer, data=marker+JSON.stringify({kind,key});
  // Firefox/Safari need an ordinary text payload. Prefer the scoped type when supported.
  transfer.setData(plain,data);
  try{transfer.setData(prefix+kind,data);}catch{/* text/plain remains usable */}
  transfer.effectAllowed="move";
}
export function allowDrag(event:TransferEvent,kind:Kind){
  const types=Array.from(event.dataTransfer.types);
  const recognised=kinds.some(k=>types.includes(prefix+k));
  if(recognised?!types.includes(prefix+kind):!types.includes(plain))return false;
  event.preventDefault();
  event.dataTransfer.dropEffect="move";
  return true;
}
export function readDrag<K extends Kind>(event:TransferEvent,kind:K):Kinds[K]|undefined {
  const transfer=event.dataTransfer,raw=transfer.getData(prefix+kind)||transfer.getData(plain);
  if(!raw.startsWith(marker))return;
  try{
    const result=JSON.parse(raw.slice(marker.length)) as {kind?:unknown;key?:unknown}|null;
    if(!result||result.kind!==kind||!valid(kind,result.key))return;
    event.preventDefault();event.stopPropagation();
    return result.key as Kinds[K];
  }catch{return;}
}
// Snap inside the displayed band only. A rejected drop never silently changes
// day/court or moves an unrelated match.
export function bandStarts(start:number,end:number,step=5){
  if(!Number.isInteger(start)||!Number.isInteger(end)||!Number.isInteger(step)||start<0||end>1440||end<=start||step<1)return [];
  return Array.from({length:Math.ceil((end-start)/step)},(_,i)=>start+i*step);
}

export type PlayerDetails={firstName:string;lastName:string;gender:"male"|"female"|null;birthDate:string|null};
export type ExternalPlayer={reference:string;name:string;details?:PlayerDetails};
export const ORGANISER_CSV_HEADER="first_name,last_name,gender,date_of_birth,player_id,team_id";
export const isChineseName=(value:string)=>/^\p{Script=Han}+(?:\s+\p{Script=Han}+)*$/u.test(value.trim());
export const playerReference=/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/;
export function playerDetails(raw:unknown):PlayerDetails|null {
  if(!raw||typeof raw!=="object")return null;
  const {firstName,lastName,gender,birthDate}=raw as Record<string,unknown>;
  const clean=(value:unknown)=>typeof value==="string"&&value.trim().length>0&&value.trim().length<=50&&!/[\p{Cc}\p{Cf}<>]/u.test(value.trim())?value.trim():null;
  const first=clean(firstName),last=clean(lastName);
  const sex=typeof gender==="string"?gender.trim().toLowerCase():gender;
  if(!first||!last||(sex!==null&&sex!==""&&sex!=="male"&&sex!=="female"))return null;
  if(birthDate!==null&&birthDate!==""&&
     (typeof birthDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)||birthDate<"1900-01-01"||
      birthDate>=new Date().toISOString().slice(0,10)||Number.isNaN(Date.parse(birthDate))||new Date(birthDate).toISOString().slice(0,10)!==birthDate))return null;
  return {firstName:first,lastName:last,gender:sex||null,birthDate:birthDate||null};
}
export type ExternalGroup={team:string;players:ExternalPlayer[]};
export const EXTERNAL_CSV_HEADER="player_id,player_name,team_id";
export const EXTERNAL_CSV_LIMIT=32_000;

export function parseExternalCsv(raw:unknown,kind:"singles"|"doubles",capacity:number,min:number):
  {groups:ExternalGroup[]}|{error:string}{
  const error=(message:string)=>({error:message});
  if(typeof raw!=="string"||!raw.trim()||raw.length>EXTERNAL_CSV_LIMIT)return error("Enter or upload a CSV under 32,000 characters.");
  const text=raw.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
  const rows:string[][]=[];
  let row:string[]=[],field="",quoted=false,closed=false;
  const push=()=>{row.push(field.trim());field="";closed=false;};
  const end=()=>{push();if(row.some(Boolean))rows.push(row);row=[];};
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){
      if(c==='"'&&text[i+1]==='"'){field+='"';i++;}
      else if(c==='"'){quoted=false;closed=true;}
      else field+=c;
    }else if(c===",")push();
    else if(c==="\n")end();
    else if(closed){if(c!==" "&&c!=="\t")return error("Check the quoted fields in the CSV.");}
    else if(c==='"'){if(field.length)return error("Check the quoted fields in the CSV.");quoted=true;}
    else field+=c;
  }
  if(quoted)return error("A quoted field was not closed.");
  end();
  const columns=rows.shift()?.map(x=>x.toLowerCase());
  const detailed=columns?.join(",")===ORGANISER_CSV_HEADER;
  if(!detailed&&columns?.join(",")!==EXTERNAL_CSV_HEADER)return error("Use the roster template headers without renaming the columns.");
  if(rows.length>capacity*(kind==="singles"?1:2))return error("This roster exceeds the division capacity.");

  const players=new Set<string>(),groups=new Map<string,ExternalGroup>();
  for(const [i,cols] of rows.entries()){
    const [firstName,lastName,gender,birthDate,source,pair]=cols;
    const details=detailed?playerDetails({firstName,lastName,gender,birthDate}):null;
    if(detailed&&(!details||cols.length!==6))return error("Check the first name, last name, gender and YYYY-MM-DD date of birth on data row "+(i+1)+".");
    const [id,name,team]=detailed?[source,details!.firstName+" "+details!.lastName,pair]:cols;
    if((!detailed&&cols.length!==3)||((id||!detailed)&&!playerReference.test(id))||!name||name.length>(detailed?101:100)||/[\p{Cc}\p{Cf}<>]/u.test(name)||
      (kind==="doubles"?!playerReference.test(team):team!==""))return error("Check the player ID, name and team ID in data row "+(i+1)+".");
    const ref=id?id.toLowerCase():"~row-"+(i+1);
    if(players.has(ref))return error("Player ID "+id+" appears more than once in this division.");
    players.add(ref);
    const key=kind==="singles"?ref:team.toLowerCase();
    const entry=groups.get(key)??{team:key,players:[]};
    entry.players.push({reference:ref,name,...(details?{details}:{})});
    groups.set(key,entry);
  }
  if(kind==="doubles"&&[...groups.values()].some(x=>x.players.length!==2))return error("Each doubles team ID must have exactly two different players.");
  if(groups.size<min||groups.size>capacity)return error("Provide between "+min+" and "+capacity+" "+(kind==="singles"?"players":"pairs")+".");
  return {groups:[...groups.values()].sort((a,b)=>a.team.localeCompare(b.team)).map(g=>({...g,players:g.players.sort((a,b)=>a.reference.localeCompare(b.reference))}))};
}

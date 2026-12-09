export type ExternalPlayer={reference:string;name:string};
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
  if(!columns||columns.join(",")!==EXTERNAL_CSV_HEADER)return error("Use the template header: "+EXTERNAL_CSV_HEADER+".");
  if(rows.length>capacity*(kind==="singles"?1:2))return error("This roster exceeds the division capacity.");
  const reference=/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/;
  const players=new Set<string>(),groups=new Map<string,ExternalGroup>();
  for(const [i,cols] of rows.entries()){
    const [id,name,team]=cols;
    if(cols.length!==3||!reference.test(id)||!name||name.length>100||/[\p{Cc}\p{Cf}<>]/u.test(name)||
      (kind==="doubles"?!reference.test(team):team!==""))return error("Check the player ID, name and team ID in data row "+(i+1)+".");
    if(players.has(id.toLowerCase()))return error("Player ID "+id+" appears more than once in this division.");
    players.add(id.toLowerCase());
    const key=(kind==="singles"?id:team).toLowerCase();
    const entry=groups.get(key)??{team:key,players:[]};
    entry.players.push({reference:id.toLowerCase(),name});
    groups.set(key,entry);
  }
  if(kind==="doubles"&&[...groups.values()].some(x=>x.players.length!==2))return error("Each doubles team ID must have exactly two different players.");
  if(groups.size<min||groups.size>capacity)return error("Provide between "+min+" and "+capacity+" "+(kind==="singles"?"players":"pairs")+".");
  return {groups:[...groups.values()].sort((a,b)=>a.team.localeCompare(b.team)).map(g=>({...g,players:g.players.sort((a,b)=>a.reference.localeCompare(b.reference))}))};
}

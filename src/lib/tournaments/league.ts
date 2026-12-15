// Score points, league points and WPU ranking points are independent.
export const countbackNames={"overall-points":"Overall point difference first","head-to-head":"Head-to-head first"} as const;
export type Countback=keyof typeof countbackNames;
export const isCountback=(value:unknown):value is Countback=>typeof value==="string"&&Object.hasOwn(countbackNames,value);
export const countbackSteps:Record<Countback,readonly string[]> = {
  "overall-points":["Compare points scored minus points conceded across every pool game.","Use the recorded tie-break draw if still tied."],
  "head-to-head":["Compare wins in matches between the tied entries only.","If still tied, compare point difference in those matches, capped at 10 per match.","Use the recorded tie-break draw if still tied."],
};
export type LeagueScoring={mode:"league";win:number;loss:number;countback?:Countback};
export const DEFAULT_POOL_SCORING:Readonly<LeagueScoring>=Object.freeze({mode:"league",win:3,loss:0});
export const poolPoints=(row:{wins:number;losses:number},scoring:LeagueScoring)=>row.wins*scoring.win+row.losses*scoring.loss;
export const poolPointsRule=(scoring:LeagueScoring)=>"Pool points · Win "+scoring.win+" · Loss "+scoring.loss;
export function parseLeagueScoring(value:unknown):LeagueScoring|null {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const {mode,win,loss,countback}=value as Record<string,unknown>;
  if(Object.keys(value).some(key=>!["mode","win","loss","countback"].includes(key))||mode!=="league"||typeof win!=="number"||typeof loss!=="number"||
    (countback!==undefined&&!isCountback(countback))||
    !Number.isInteger(win)||!Number.isInteger(loss)||loss<0||win<=loss||win>99)return null;
  return {mode,win,loss,...(countback?{countback}:{})};
}
export type LeagueMatch={a:string;b:string;winner:string;pointsA:number;pointsB:number};
export type LeagueRow<T>={entry:T;played:number;wins:number;losses:number;pointsFor:number;pointsAgainst:number;difference:number;leaguePoints:number;place:number;
  reason?:"head-to-head"|"tied-pool-wins"|"tied-point-difference"|"total-point-difference"|"recorded-lot"};
type LeagueOptions={scoring?:LeagueScoring;complete:boolean;lot?:readonly string[];fallback?:"seed"|"difference";resolveProvisional?:boolean;totalPointTieBreak?:boolean};
export function leagueStandings<T extends {id:string}>(entries:readonly T[],matches:readonly LeagueMatch[],opt:LeagueOptions):LeagueRow<T>[] {
  const rows=new Map(entries.map((entry,i)=>[entry.id,{entry,played:0,wins:0,losses:0,pointsFor:0,pointsAgainst:0,difference:0,leaguePoints:0,place:0,order:i} as LeagueRow<T>&{order:number}]));
  const valid=matches.filter(m=>m.a!==m.b&&rows.has(m.a)&&rows.has(m.b)&&(m.winner===m.a||m.winner===m.b));
  for(const m of valid){
    const a=rows.get(m.a)!,b=rows.get(m.b)!;
    a.played++;b.played++;
    if(m.winner===m.a){a.wins++;b.losses++;}else{b.wins++;a.losses++;}
    a.pointsFor+=m.pointsA;a.pointsAgainst+=m.pointsB;
    b.pointsFor+=m.pointsB;b.pointsAgainst+=m.pointsA;
  }
  for(const row of rows.values()){
    row.difference=row.pointsFor-row.pointsAgainst;
    row.leaguePoints=opt.scoring?poolPoints(row,opt.scoring):row.wins;
  }
  const ranked=[...rows.values()].sort((a,b)=>b.leaguePoints-a.leaguePoints);
  const lotOrder=new Map((opt.lot??[]).map((id,i)=>[id,i]));
  const overall=opt.scoring?.countback?opt.scoring.countback==="overall-points":opt.totalPointTieBreak;
  for(let i=0;i<ranked.length;){
    let j=i+1;while(j<ranked.length&&ranked[i].leaguePoints===ranked[j].leaguePoints)j++;
    const tied=ranked.slice(i,j);
    if(overall){
      tied.sort((a,b)=>b.difference-a.difference||(opt.complete?(lotOrder.get(a.entry.id)??a.order)-(lotOrder.get(b.entry.id)??b.order):a.order-b.order));
      tied.forEach((r,k)=>{
        r.place=k>0&&r.difference===tied[k-1].difference&&!(opt.complete&&opt.lot)?tied[k-1].place:i+k+1;
        if(tied.length>1)r.reason=tied.some(x=>x!==r&&x.difference===r.difference)?(opt.complete&&opt.lot?"recorded-lot":undefined):"total-point-difference";
      });
    } else if(opt.lot&&opt.complete&&tied.length>1){
      const mini=new Map(tied.map(r=>[r.entry.id,{win:0,diff:0}]));
      for(const m of valid){
        const a=mini.get(m.a),b=mini.get(m.b);if(!a||!b)continue;
        mini.get(m.winner)!.win++;
        const value=Math.max(-10,Math.min(10,m.pointsA-m.pointsB));
        a.diff+=value;b.diff-=value;
      }
      const stat=(r:LeagueRow<T>)=>mini.get(r.entry.id)!;
      tied.sort((a,b)=>stat(b).win-stat(a).win||stat(b).diff-stat(a).diff||
        (lotOrder.get(a.entry.id)??a.order)-(lotOrder.get(b.entry.id)??b.order));
      tied.forEach((r,k)=>{
        const other=tied[k+1]??tied[k-1];
        if(stat(r).win!==stat(other).win)r.reason=tied.length===2?"head-to-head":"tied-pool-wins";
        else r.reason=stat(r).diff!==stat(other).diff?"tied-point-difference":"recorded-lot";
        r.place=i+k+1;
      });
    } else if(!opt.lot&&(opt.complete||opt.resolveProvisional)){
      tied.sort((a,b)=>b.difference-a.difference||a.order-b.order);
      tied.forEach((r,k)=>r.place=k&&r.difference===tied[k-1].difference&&opt.fallback!=="seed"?tied[k-1].place:i+k+1);
    } else tied.forEach(r=>r.place=i+1);
    ranked.splice(i,tied.length,...tied);i=j;
  }
  return ranked.map(({order,...row})=>{void order;return row;});
}
export const leagueRule=(scoring?:LeagueScoring)=>scoring?"Win "+scoring.win+" league points · Loss "+scoring.loss:"Most match wins";
export const tieReason={
  "head-to-head":"Head-to-head result",
  "tied-pool-wins":"Wins in matches between the tied entries",
  "tied-point-difference":"Point difference between tied entries (capped per match)",
  "total-point-difference":"Total point difference across all games",
  "recorded-lot":"Recorded tie-break draw",
} as const;

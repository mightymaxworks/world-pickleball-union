// Shared poster helpers accept only the already-published placements. No private
// identities, player IDs, points or inferred places are added to a share image.
export type SharePlacement={place:1|2|3|4;name:string};
const placeLabels={1:"Champion",2:"Runner-up",3:"Third place",4:"Fourth place"} as const;
const jointLabels={1:"Joint first",2:"Joint second",3:"Joint third",4:"Joint fourth"} as const;
export function sharePlacementGroups(entries:readonly SharePlacement[],team=false){
  return ([1,2,3,4] as const).flatMap(place=>{
    const names=entries.filter(entry=>entry.place===place).map(entry=>entry.name);
    return names.length?[{place,names,label:names.length>1?jointLabels[place]:team&&place===1?"Team champion":placeLabels[place]}]:[];
  });
}

// Wrap rather than truncate. Long unbroken names (including CJK) may wrap at
// grapheme boundaries; spacing between words is preserved where possible.
export function wrapPosterText(text:string,maxWidth:number,measure:(s:string)=>number){
  const lines:string[]=[];
  let line="";
  const segmenter=new Intl.Segmenter(undefined,{granularity:"grapheme"});
  for(const word of text.trim().split(/\s+/u).filter(Boolean)){
    const candidate=line?line+" "+word:word;
    if(measure(candidate)<=maxWidth){line=candidate;continue;}
    if(line){lines.push(line);line="";}
    if(measure(word)<=maxWidth){line=word;continue;}
    for(const {segment} of segmenter.segment(word)){
      if(line&&measure(line+segment)>maxWidth){lines.push(line);line="";}
      line+=segment;
    }
  }
  if(line)lines.push(line);
  return lines;
}

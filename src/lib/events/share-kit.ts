export const MAX_SHARE_MESSAGE=1200;
export type ShareFormat="square"|"portrait";
export type ShareLanguage="english"|"bilingual";
export type ShareTone="short"|"warm"|"bilingual";
export type ShareDraft={message:string;photo:string;format:ShareFormat;language:ShareLanguage};
export const blankShareDraft:ShareDraft={message:"",photo:"",format:"square",language:"english"};

export function readShareDraft(raw:string|null):ShareDraft{
  try{
    const d=raw?JSON.parse(raw):null;
    if(d&&typeof d.message==="string"&&d.message.length<=MAX_SHARE_MESSAGE&&typeof d.photo==="string"&&d.photo.length<=480_000&&
      (!d.photo||/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(d.photo))&&(d.format==="square"||d.format==="portrait")&&
      (d.language==="english"||d.language==="bilingual"))return d;
  }catch{/* default to a fresh local draft */}
  return {...blankShareDraft};
}

export type ShareFacts={title:string;date:string;venue:string;openDivisions:readonly string[];url:string};
export function shareCaption(facts:ShareFacts,message:string,language:ShareLanguage){
  const en=facts.openDivisions.length?"Registration is open for "+facts.openDivisions.join(", ")+".":"Registration is not open.";
  const zh=facts.openDivisions.length?"报名已开放（"+facts.openDivisions.join("、")+"）。":"目前未开放报名。";
  return [facts.title,[facts.date,facts.venue].filter(Boolean).join(" · "),message.trim(),language==="bilingual"?en+"\n"+zh:en,facts.url].filter(Boolean).join("\n\n");
}
export function staleRegistrationCopy(message:string,open:boolean) {
  return !open&&/\b(?:register|sign[ -]?up|enter)\s+(?:now|today|here)\b|\b(?:registration|entries)\s+(?:is\s+|are\s+)?open\b|立即报名|报名已开放|报名现已开放|现可报名/iu.test(message);
}
export function readShareSuggestion(raw:unknown) {
  if(!raw||typeof raw!=="object"||!("response" in raw))return null;
  let value=raw.response;
  if(typeof value==="string"){
    if(value.length>4000)return null;
    try{value=JSON.parse(value.trim().replace(/^```(?:json)?\s*|\s*```$/g,""));}catch{return null;}
  }
  if(!value||typeof value!=="object"||!("message" in value)||typeof value.message!=="string")return null;
  const message=value.message.trim();
  return message&&message.length<=MAX_SHARE_MESSAGE&&!/https?:\/\/|www\./i.test(message)?message:null;
}

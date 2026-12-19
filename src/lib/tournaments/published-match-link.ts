// The only deep-link identifier is an already-published presentation code.
// It is a filter, never an authorization token or a database lookup key.
export const matchSearchText=(value:string)=>value.normalize("NFKC").trim().toLowerCase();
export function publishedMatchCode(value:unknown):string|undefined{
  if(typeof value!=="string"||value.length>160)return;
  const code=value.trim();
  return /^[A-Za-z0-9._:-]+$/.test(code)?code:undefined;
}
type MatchPosition={date:string;time:string;court:string;matchCode?:string};
type PublishedPosition=MatchPosition&{status:"scheduled"|"playing"|"complete"};

export function publishedMatchHref(slug:string,booking:MatchPosition,rows:readonly PublishedPosition[]):string|undefined{
  const code=publishedMatchCode(booking.matchCode);
  if(!code)return;
  const exact=rows.filter(row=>row.matchCode&&matchSearchText(row.matchCode)===matchSearchText(code));
  // An unavailable, changed, completed or ambiguous booking must not produce
  // a misleading "View my match" link or disclose a private reference.
  if(exact.length!==1)return;
  const row=exact[0];
  if(row.status==="complete"||row.date!==booking.date||row.time!==booking.time||row.court!==booking.court)return;
  return "/events/"+encodeURIComponent(slug)+"?"+new URLSearchParams({view:"courts",match:row.matchCode!})+"#match-day";
}

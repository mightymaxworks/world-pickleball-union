export type Locale="en"|"zh-Hans";
export type DisplayMatch={code:string;date:string;time:string;court:string;courtLabel:string;division:string;status:"scheduled"|"playing"|"complete";detail?:string;teams?:[string,string];score?:[number,number];games?:[number,number][];serve?:"a"|"b"};
export type DisplayCall={id:string;code:string;date:string;court:string;time:string;slug:string};
export type DisplayFeedV1={version:1;slug:string;locale:Locale;title:string;date:string;timezone:string;generatedAt:string;matches:DisplayMatch[];calls:DisplayCall[]};
export class WaypointPublicError extends Error{kind:"configuration"|"contract"|"missing"|"unavailable";}
export function displayUrl(origin:string,slug:string,locale?:Locale):URL;
export function projectDisplayV1(value:unknown,context:{slug:string;locale:Locale}):DisplayFeedV1;
export function createPublicClient(options:{origin:string;fetchImpl?:typeof fetch;timeoutMs?:number}):Readonly<{display(slug:string,locale?:Locale):Promise<DisplayFeedV1>}>;

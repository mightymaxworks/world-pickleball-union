export type VenueCourt={id:string;name:string};
export type VenueInput={name:string;localName:string;country:string;city:string;timezone:string;address:string;courtNames:string[]};
export type VenueRecord=Omit<VenueInput,"courtNames">&{id:string;courts:VenueCourt[];createdAt:string};
export const MAX_VENUE_COURTS=64;
export const VENUE_ID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const normaliseVenueSearch=(value:string)=>value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
const text=(value:unknown,max:number,required=false)=>{
 if(typeof value!=="string"||value.length>max||required&&!value.trim())return null;
 return value.trim();
};
export function parseVenueInput(value:unknown):VenueInput|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 const name=text(v.name,160,true),localName=text(v.localName??"",160),country=text(v.country,80,true),city=text(v.city,80,true),timezone=text(v.timezone,100,true),address=text(v.address??"",250);
 if(name===null||localName===null||country===null||city===null||timezone===null||address===null||!(/^[a-zA-Z][a-zA-Z0-9_+/-]*$/).test(timezone))return null;
 try{new Intl.DateTimeFormat("en",{timeZone:timezone});}catch{return null;}
 if(!Array.isArray(v.courtNames)||v.courtNames.length>MAX_VENUE_COURTS)return null;
 const courtNames:string[]=[];
 for(const item of v.courtNames){
   const name=text(item,40,true);
   if(name===null||courtNames.some(c=>normaliseVenueSearch(c)===normaliseVenueSearch(name)))return null;
   courtNames.push(name);
 }
 return {name,localName,country,city,timezone,address,courtNames};
}
export function venueIdentity(v:Pick<VenueInput,"name"|"country"|"city"|"address">){
 // Include address when provided so same-named branches in one city remain distinct.
 return JSON.stringify([v.name,v.country,v.city,v.address].map(normaliseVenueSearch));
}
export function venueSearchKey(v:VenueInput){
 return [v.name,v.localName,v.country,v.city,v.address].map(normaliseVenueSearch).join(" ");
}
export type VenueSelection={venueId?:string;venueCourtIds?:string[];venue:string;timezone:string};
export function validVenueSelection(venue:VenueRecord,selection:VenueSelection){
 return selection.venueId===venue.id&&selection.venue===venue.name&&
 (!!selection.venueCourtIds&&selection.venueCourtIds.every(id=>venue.courts.some(c=>c.id===id)));
}

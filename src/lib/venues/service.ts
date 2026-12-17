import {randomUUID} from "node:crypto";
import {queryD1} from "../supporters-db.ts";
import {organiserPredicate} from "../events/organiser-scope.ts";
import {normaliseVenueSearch,venueIdentity,venueSearchKey,validVenueSelection,type VenueInput,type VenueRecord,type VenueSelection} from "./model.ts";

const scoped=organiserPredicate("v.organisation_id");
const fields="v.id,v.name,v.local_name,v.country,v.city,v.timezone,v.address,v.courts_json,v.created_at";
export async function venuesReady(){
 const [row]=await queryD1("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name='wpu_venues'");
 return row?.ready===1;
}
export async function mayUseVenues(account:string,organisation:string){
 const [row]=await queryD1(`SELECT 1 AS allowed FROM wpu_organisations o WHERE o.id=? AND ${organiserPredicate("o.id")}`,[organisation,account]);
 return row?.allowed===1;
}
function record(row:Record<string,unknown>):VenueRecord{
 return {id:String(row.id),name:String(row.name),localName:String(row.local_name),country:String(row.country),city:String(row.city),timezone:String(row.timezone),address:String(row.address),courts:JSON.parse(String(row.courts_json)),createdAt:String(row.created_at)};
}
export async function listVenues(account:string,organisation:string,search:string){
 const terms=normaliseVenueSearch(search).split(" ").filter(Boolean).slice(0,12);
 return (await queryD1(`SELECT ${fields} FROM wpu_venues v WHERE v.organisation_id=? AND ${scoped}
 ${terms.map(()=>"AND instr(v.search_key,?)>0").join(" ")}
 ORDER BY v.created_at DESC,v.name,v.id LIMIT 30`,[organisation,account,...terms])).map(record);
}
export async function getVenue(account:string,organisation:string,id:string){
 const [row]=await queryD1(`SELECT ${fields} FROM wpu_venues v WHERE v.id=? AND v.organisation_id=? AND ${scoped}`,[id,organisation,account]);
 return row?record(row):null;
}
export async function createVenue(account:string,organisation:string,input:VenueInput){
 const id=randomUUID(),key=venueIdentity(input),courts=input.courtNames.map(name=>({id:randomUUID(),name}));
 const [row]=await queryD1(`INSERT INTO wpu_venues(id,organisation_id,name,local_name,country,city,timezone,address,identity_key,search_key,courts_json,created_by)
 SELECT ?,o.id,?,?,?,?,?,?,?,?,?,? FROM wpu_organisations o WHERE o.id=? AND ${organiserPredicate("o.id")}
 ON CONFLICT(organisation_id,identity_key) DO NOTHING RETURNING id`,
 [id,input.name,input.localName,input.country,input.city,input.timezone,input.address,key,venueSearchKey(input),JSON.stringify(courts),account,organisation,account]);
 if(row){const venue=await getVenue(account,organisation,id);return venue?{venue,reused:false}:null;}
 const [existing]=await queryD1(`SELECT ${fields} FROM wpu_venues v WHERE v.organisation_id=? AND v.identity_key=? AND ${scoped}`,[organisation,key,account]);
 return existing?{venue:record(existing),reused:true}:null;
}
export async function checkVenueSelection(account:string,organisation:string,selection:VenueSelection){
 if(!selection.venueId)return true;
 if(!await venuesReady())return false;
 const venue=await getVenue(account,organisation,selection.venueId);
 return !!venue&&validVenueSelection(venue,selection);
}

"use client";

import { useEffect,useRef,useState } from "react";
import { isSinglesKind } from "@/lib/events/competition";
import { isChineseName, type PlayerDetails } from "@/lib/entries/external-csv";

type PlayerName={key:string;name:string;displayName:string;pinyinOverride?:string;suggestedPinyin?:string};
type Entry={id:string;label:string;players:(PlayerName&{details?:PlayerDetails;passportCode?:string})[]};
type Roster={version:string;locked:boolean;privateList?:boolean;entries:Entry[];players:PlayerName[]};
type Draft={firstName:string;lastName:string;gender:string;birthDate:string;reference:string;existing:string;passportCode:string;pinyinOverride:string;suggestedPinyin:string};
const empty=():Draft=>({firstName:"",lastName:"",gender:"",birthDate:"",reference:"",existing:"",passportCode:"",pinyinOverride:"",suggestedPinyin:""});
const endpoint="/api/event-studio/entries";

export default function ExternalRosterEditor({event,division,startAdd,onDone,onClose}:{event:string;division:{id:string;name:string;kind:string};startAdd:boolean;onDone:(message:string)=>void;onClose:()=>void}){
  const count=isSinglesKind(division.kind)?1:2;
  const label=count===1?"player":"pair";
  const blank=()=>Array.from({length:count},empty);
  const [roster,setRoster]=useState<Roster>();
  const [selection,select]=useState<string|null>(startAdd?"new":null);
  const [draft,setDraft]=useState<Draft[]>(blank);
  const [removal,confirmRemove]=useState<Entry>();
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [reload,setReload]=useState(0);
  const changed=useRef(false);
  const pending=useRef(false);
  useEffect(()=>{
    const abort=new AbortController();
    fetch(endpoint+"?"+new URLSearchParams({event,division:division.id,view:"external-roster"}),{signal:abort.signal})
      .then(async r=>{
        const data=await r.json();
        if(!r.ok)throw new Error(data.error||"Couldn’t load the roster.");
        if(!abort.signal.aborted){setRoster(data);setError("");}
      }).catch(err=>{if(!abort.signal.aborted)setError(err instanceof Error?err.message:"Couldn’t load the roster.");});
    return ()=>abort.abort();
  },[event,division.id,reload]);
  function change(i:number,value:Partial<Draft>){setDraft(old=>old.map((p,j)=>j===i?{...p,...value}:p));}
  function choose(entry?:Entry){
    select(entry?.id??"new");setMessage("");setError("");confirmRemove(undefined);
    setDraft(entry?entry.players.map(p=>{
      if(p.details)return {...empty(),...p.details,gender:p.details.gender??"",birthDate:p.details.birthDate??"",passportCode:p.passportCode??"",pinyinOverride:p.pinyinOverride??"",suggestedPinyin:p.suggestedPinyin??""};
      return {...empty(),existing:p.key,passportCode:p.passportCode??"",pinyinOverride:p.pinyinOverride??"",suggestedPinyin:p.suggestedPinyin??""};
    }):blank());
  }
  async function save(addAnother=false,remove?:Entry){
    if(!roster||pending.current||roster.locked)return;
    pending.current=true;setBusy(true);setError("");setMessage("");
    const entry=remove?.id??(selection==="new"?undefined:selection);
    const players=draft.map(p=>p.existing?{existing:p.existing,pinyinOverride:p.pinyinOverride}:
      {firstName:p.firstName,lastName:p.lastName,gender:p.gender,birthDate:p.birthDate,reference:p.reference,passportCode:p.passportCode,pinyinOverride:p.pinyinOverride});
    try{
      const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({event,division:division.id,version:roster.version,entry:entry??undefined,action:remove?"remove-external":"save-external",players})});
      const data=await r.json();
      if(!r.ok){
        setError(data.error||"Couldn’t save this entry.");
        if(r.status===409)setReload(n=>n+1);
        return;
      }
      changed.current=true;
      const note=remove?"Entry removed.":entry?"Entry updated.":count===1?"Player added.":"Pair added.";
      if(startAdd&&!addAnother){onDone(note);return;}
      confirmRemove(undefined);setRoster(undefined);setDraft(blank());select(addAnother?"new":null);setReload(n=>n+1);setMessage(note);
    }catch{setError("Couldn’t confirm the save. Refresh the roster before trying again.");}
    finally{pending.current=false;setBusy(false);}
  }
  const editing=selection!==null&&selection!=="new";
  return <div className="es-reg-card es-fields">
    <h2>{division.name}</h2>
    <p>{roster?.privateList?"This list is private. You can add, edit or remove players now, without publishing the event page.":"Add, edit or remove players without publishing the event page."}</p>
    {message&&<p className="es-message" role="status">{message}</p>}
    {error&&<p role="alert" className="es-error">{error}</p>}
    {!roster&&!error&&<p role="status">Loading roster…</p>}
    {roster?.locked&&<p>Roster locked for Live. Entries can no longer be changed here.</p>}
    {roster&&selection===null&&<>
      {!roster.entries.length?<p>No entries yet.</p>:<ul className="es-entry-list">{roster.entries.map(e=><li key={e.id}>
        <strong>{e.label}</strong>{!roster.locked&&<span className="es-reg-actions">
          <button type="button" className="es-secondary" aria-label={"Edit "+e.label} onClick={()=>choose(e)}>Edit</button>
          <button type="button" className="es-back" aria-label={"Remove "+e.label} onClick={()=>confirmRemove(e)}>Remove</button>
        </span>}
      </li>)}</ul>}
      {removal&&<div className="es-confirm" role="group" aria-label="Confirm removal">
        <p>Remove {removal.label} from {division.name}?</p>
        <button type="button" className="es-secondary" disabled={busy} onClick={()=>confirmRemove(undefined)}>Keep entry</button>
        <button type="button" className="es-primary" disabled={busy} onClick={()=>void save(false,removal)}>Remove entry</button>
      </div>}
      {!roster.locked&&<button type="button" className="es-primary" onClick={()=>choose()}>Add {label}</button>}
    </>}
    {roster&&!roster.locked&&selection!==null&&<form className="es-fields" onSubmit={e=>{
      e.preventDefault();
      const submitter=(e.nativeEvent as SubmitEvent).submitter;
      void save(submitter?.getAttribute("value")==="another");
    }}>
      {draft.map((p,i)=><fieldset className="es-fields" key={i} disabled={busy}>
        {count===2&&<legend>Player {i+1}</legend>}
        {!!roster.players.length&&<label>Use an existing event player<select aria-label="Use an existing event player" value={p.existing} onChange={e=>{
          const existing=e.target.value,x=roster.players.find(player=>player.key===existing);
          change(i,{existing,pinyinOverride:x?.pinyinOverride??"",suggestedPinyin:x?.suggestedPinyin??""});
        }}>
          <option value="">Enter player details</option>
          {roster.players.map(x=><option value={x.key} key={x.key}>{x.displayName}{roster.players.some(q=>q.key!==x.key&&q.name===x.name)?" · "+(roster.players.filter(q=>q.name===x.name).findIndex(q=>q.key===x.key)+1):""}</option>)}
        </select></label>}
        {!p.existing&&<>
          <div className="es-pair">
            <label>First Name<input required maxLength={50} value={p.firstName} onChange={e=>change(i,{firstName:e.target.value,pinyinOverride:"",suggestedPinyin:""})}/></label>
            <label>Last Name<input required maxLength={50} value={p.lastName} onChange={e=>change(i,{lastName:e.target.value,pinyinOverride:"",suggestedPinyin:""})}/></label>
          </div>
          <div className="es-pair">
            <label>Gender<select aria-label="Gender" value={p.gender} onChange={e=>change(i,{gender:e.target.value})}>
              <option value="">Not supplied</option><option value="male">Male</option><option value="female">Female</option>
            </select></label>
            <label>Date of Birth <small>(optional and private)</small><input type="date" min="1900-01-01" value={p.birthDate} onChange={e=>change(i,{birthDate:e.target.value})}/></label>
          </div>
          {!editing&&<label>External Player ID <small>(optional)</small><input maxLength={48} value={p.reference} onChange={e=>change(i,{reference:e.target.value})}/></label>}
        </>}
        {isChineseName(p.existing?(roster.players.find(x=>x.key===p.existing)?.name??""):p.firstName+" "+p.lastName)&&
          <label>Pinyin spelling <small>(optional)</small>
            <input maxLength={120} value={p.pinyinOverride} placeholder={p.suggestedPinyin||"Automatic"} spellCheck={false} onChange={e=>change(i,{pinyinOverride:e.target.value})}/>
            <small>Leave blank to use automatic pinyin in brackets.</small>
          </label>}
        {!p.existing&&<label>Passport player ID <small>(optional, if they already entered this event online)</small>
          <input maxLength={64} value={p.passportCode} onChange={e=>change(i,{passportCode:e.target.value})}/>
        </label>}
      </fieldset>)}
      <div className="es-reg-actions">
        <button type="submit" className="es-primary" disabled={busy}>Save {editing?"changes":label}</button>
        {!editing&&<button type="submit" value="another" className="es-secondary" disabled={busy}>Save and add another</button>}
        <button type="button" className="es-back" disabled={busy} onClick={()=>{select(null);setError("");}}>Cancel edit</button>
      </div>
    </form>}
    <button type="button" className="es-secondary" disabled={busy} onClick={()=>changed.current?onDone("Roster updated."):onClose()}>Back to divisions</button>
  </div>;
}

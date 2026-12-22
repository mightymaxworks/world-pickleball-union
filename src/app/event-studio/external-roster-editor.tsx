"use client";
import {useScoringRosterLocale} from "./scoring-roster-locale";


import { rosterMatches, participantInitials } from "@/lib/entries/roster-search";
import { PassportSearch, type PassportChoice } from "./passport-search";
import { useEffect,useRef,useState } from "react";
import { isIndividualEntryKind } from "@/lib/events/competition";
import { isChineseName, type PlayerDetails } from "@/lib/entries/external-csv";

type PlayerName={key:string;name:string;displayName:string;pinyinOverride?:string;suggestedPinyin?:string};
type Entry={id:string;label:string;players:(PlayerName&{details?:PlayerDetails;passportCode?:string;fromPassport?:true})[]};
type Roster={version:string;locked:boolean;privateList?:boolean;entries:Entry[];players:PlayerName[]};
type Draft={firstName:string;lastName:string;gender:string;birthDate:string;reference:string;existing:string;passportCode:string;pinyinOverride:string;suggestedPinyin:string};
type Slot=Draft&{passport?:PassportChoice;search?:boolean};
const empty=():Slot=>({firstName:"",lastName:"",gender:"",birthDate:"",reference:"",existing:"",passportCode:"",pinyinOverride:"",suggestedPinyin:""});
const endpoint="/api/event-studio/entries";

export default function ExternalRosterEditor({event,division,startAdd,onDone,onClose,onImport}:{event:string;division:{id:string;name:string;kind:string};startAdd:boolean;onDone:(message:string)=>void;onClose:()=>void;onImport:()=>void}){
  const {t,locale,message:localMessage}=useScoringRosterLocale();
  const count=isIndividualEntryKind(division.kind)?1:2;
  const label=count===1?"player":"pair";
  const blank=()=>Array.from({length:count},empty);
  const [roster,setRoster]=useState<Roster>();
  const [filter,setFilter]=useState("");
  const [selection,select]=useState<string|null>(startAdd?"new":null);
  const [draft,setDraft]=useState<Slot[]>(blank);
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
  function change(i:number,value:Partial<Slot>){setDraft(old=>old.map((p,j)=>j===i?{...p,...value}:p));}
  function choose(entry?:Entry){
    select(entry?.id??"new");setMessage("");setError("");confirmRemove(undefined);
    setDraft(entry?entry.players.map(p=>{
      if(p.fromPassport&&p.passportCode)return {...empty(),existing:p.key,passport:{name:p.name,code:p.passportCode},pinyinOverride:p.pinyinOverride??"",suggestedPinyin:p.suggestedPinyin??""};
      if(p.details)return {...empty(),...p.details,gender:p.details.gender??"",birthDate:p.details.birthDate??"",passportCode:p.passportCode??"",pinyinOverride:p.pinyinOverride??"",suggestedPinyin:p.suggestedPinyin??""};
      return {...empty(),existing:p.key,passportCode:p.passportCode??"",pinyinOverride:p.pinyinOverride??"",suggestedPinyin:p.suggestedPinyin??""};
    }):blank());
  }
  async function save(addAnother=false,remove?:Entry){
    if(!roster||pending.current||roster.locked)return;
    pending.current=true;setBusy(true);setError("");setMessage("");
    const entry=remove?.id??(selection==="new"?undefined:selection);
    const players=draft.map(p=>p.existing?{existing:p.existing,pinyinOverride:p.pinyinOverride}:p.passport?{selectedPassportCode:p.passport.code,pinyinOverride:p.pinyinOverride}:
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
  const visible=roster?.entries.filter(e=>rosterMatches(filter,[e.label,...e.players.flatMap(p=>[p.name,p.displayName,p.passportCode??""])]))??[];
  return <div className="es-reg-card es-fields">
    <div className="es-participants-heading"><h2>{division.name}</h2>{roster&&<span className="es-participant-count">{locale==="zh-Hans"?`${roster.entries.length} ${count===1?"名球员":"对组合"}`:`${roster.entries.length} ${roster.entries.length===1?label:label+"s"}`}</span>}</div>
    <p>{roster?.privateList?t("This list is private. You can add, edit or remove players now, without publishing the event page."):t("Add, edit or remove players without publishing the event page.")}</p>
    {message&&<p className="es-message" role="status">{localMessage(message)}</p>}
    {error&&<p role="alert" className="es-error">{localMessage(error)}</p>}
    {!roster&&!error&&<p role="status">{t("Loading roster…")}</p>}
    {roster?.locked&&<p>{t("Roster locked for Live. Entries can no longer be changed here.")}</p>}
    {roster&&selection===null&&<>
      {!roster.locked&&<div className="es-participant-actions"><button type="button" className="es-primary" onClick={()=>{setFilter("");choose();}}>{locale==="zh-Hans"?(count===1?"添加球员":"添加双打组合"):"Add "+label}</button>
        <button type="button" className="es-secondary" onClick={onImport}>{t("Import Excel or CSV")}</button></div>}
      {!!roster.entries.length&&<div className="es-participant-search"><label>{t("Search participants")}<input type="search" maxLength={100} value={filter} placeholder={t("Name, pinyin or Passport ID")} onChange={e=>{setFilter(e.target.value);confirmRemove(undefined);}}/></label>
        {filter&&<button type="button" className="es-back" onClick={()=>setFilter("")}>{t("Clear search")}</button>}
        <p role="status">{locale==="zh-Hans"?`显示 ${visible.length} / ${roster.entries.length} 项报名`:`${visible.length} of ${roster.entries.length} ${roster.entries.length===1?"entry":"entries"}`}</p></div>}
      {!roster.entries.length?<p>{t("No entries yet.")}</p>:!visible.length?<p className="es-blank">{t("No matching participants. Try a different name or Passport ID.")}</p>:<ul className="es-entry-list es-participant-list">{visible.map(e=><li key={e.id}>
        <div className="es-participant-identity"><span className="es-participant-avatars" aria-hidden="true">{e.players.map(p=><span className="es-player-avatar" key={p.key}>{participantInitials(p.name)}</span>)}</span>
          <div><strong>{e.label}</strong><small>{e.players.every(p=>p.passportCode)?t("WPU Passport linked"):e.players.some(p=>p.passportCode)?t("Some players linked"):t("Not linked to a Passport")}</small></div></div>{!roster.locked&&<span className="es-reg-actions">
          <button type="button" className="es-secondary" aria-label={t("Edit")+" "+e.label} onClick={()=>choose(e)}>{t("Edit")}</button>
          <button type="button" className="es-back" aria-label={t("Remove")+" "+e.label} onClick={()=>confirmRemove(e)}>{t("Remove")}</button>
        </span>}
      </li>)}</ul>}
      {removal&&<div className="es-confirm" role="group" aria-label={t("Confirm removal")}>
        <p>{locale==="zh-Hans"?`从 ${division.name} 移除 ${removal.label}？`:`Remove ${removal.label} from ${division.name}?`}</p>
        <button type="button" className="es-secondary" disabled={busy} onClick={()=>confirmRemove(undefined)}>{t("Keep entry")}</button>
        <button type="button" className="es-primary" disabled={busy} onClick={()=>void save(false,removal)}>{t("Remove entry")}</button>
      </div>}
    </>}
    {roster&&!roster.locked&&selection!==null&&<form className="es-fields" onSubmit={e=>{
      e.preventDefault();
      const submitter=(e.nativeEvent as SubmitEvent).submitter;
      void save(submitter?.getAttribute("value")==="another");
    }}>
      {draft.map((p,i)=><fieldset className="es-fields" key={i} disabled={busy}>
        {count===2&&<legend>{locale==="zh-Hans"?`球员 ${i+1}`:`Player ${i+1}`}</legend>}
        {p.passport?<p><strong>{p.passport.name}</strong> {t("· WPU Passport")}</p>:
          <button type="button" className="es-secondary" onClick={()=>change(i,{search:!p.search})}>{p.search?t("Hide WPU search"):t("Search WPU players")}</button>}
        {p.passport&&<button type="button" className="es-back" onClick={()=>change(i,{...empty(),passport:undefined,search:true})}>{t("Change player")}</button>}
        {p.search&&!p.passport&&<PassportSearch event={event} division={division.id} onPick={passport=>change(i,{passport,existing:"",search:false,pinyinOverride:"",suggestedPinyin:""})}/>}
        {!p.passport&&!!roster.players.length&&<label>{t("Use an existing event player")}<select aria-label={t("Use an existing event player")} value={p.existing} onChange={e=>{
          const existing=e.target.value,x=roster.players.find(player=>player.key===existing);
          change(i,{existing,pinyinOverride:x?.pinyinOverride??"",suggestedPinyin:x?.suggestedPinyin??""});
        }}>
          <option value="">{t("Enter player details")}</option>
          {roster.players.map(x=><option value={x.key} key={x.key}>{x.displayName}{roster.players.some(q=>q.key!==x.key&&q.name===x.name)?" · "+(roster.players.filter(q=>q.name===x.name).findIndex(q=>q.key===x.key)+1):""}</option>)}
        </select></label>}
        {!p.existing&&!p.passport&&<>
          <p>{t("Or enter player details manually.")}</p>
          <div className="es-pair">
            <label>{t("First Name")}<input required maxLength={50} value={p.firstName} onChange={e=>change(i,{firstName:e.target.value,pinyinOverride:"",suggestedPinyin:""})}/></label>
            <label>{t("Last Name")}<input required maxLength={50} value={p.lastName} onChange={e=>change(i,{lastName:e.target.value,pinyinOverride:"",suggestedPinyin:""})}/></label>
          </div>
          <div className="es-pair">
            <label>{t("Gender")}<select aria-label={t("Gender")} value={p.gender} onChange={e=>change(i,{gender:e.target.value})}>
              <option value="">{t("Not supplied")}</option><option value="male">{t("Male")}</option><option value="female">{t("Female")}</option>
            </select></label>
            <label>{t("Date of Birth")} <small>{t("(optional and private)")}</small><input type="date" min="1900-01-01" value={p.birthDate} onChange={e=>change(i,{birthDate:e.target.value})}/></label>
          </div>
          {!editing&&<label>{t("External Player ID")} <small>{t("(optional)")}</small><input maxLength={48} value={p.reference} onChange={e=>change(i,{reference:e.target.value})}/></label>}
        </>}
        {isChineseName(p.passport?.name??(p.existing?(roster.players.find(x=>x.key===p.existing)?.name??""):p.firstName+" "+p.lastName))&&
          <label>{t("Pinyin spelling")} <small>{t("(optional)")}</small>
            <input maxLength={120} value={p.pinyinOverride} placeholder={p.suggestedPinyin||t("Automatic")} spellCheck={false} onChange={e=>change(i,{pinyinOverride:e.target.value})}/>
            <small>{t("Leave blank to use automatic pinyin in brackets.")}</small>
          </label>}
        {!p.existing&&!p.passport&&<label>{t("Passport player ID")} <small>{t("(optional, if they already entered this event online)")}</small>
          <input maxLength={64} value={p.passportCode} onChange={e=>change(i,{passportCode:e.target.value})}/>
        </label>}
      </fieldset>)}
      <div className="es-reg-actions">
        <button type="submit" className="es-primary" disabled={busy}>{locale==="zh-Hans"?(editing?"保存更改":count===1?"保存球员":"保存组合"):"Save "+(editing?"changes":label)}</button>
        {!editing&&<button type="submit" value="another" className="es-secondary" disabled={busy}>{t("Save and add another")}</button>}
        <button type="button" className="es-back" disabled={busy} onClick={()=>{select(null);setError("");}}>{t("Cancel edit")}</button>
      </div>
    </form>}
    <button type="button" className="es-secondary" disabled={busy} onClick={()=>changed.current?onDone("Roster updated."):onClose()}>{t("Back to divisions")}</button>
  </div>;
}



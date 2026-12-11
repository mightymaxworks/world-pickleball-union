"use client";
import { useEffect,useRef,useState } from "react";
import { saveListing } from "../../public-event-tools/actions";
import { EventImage } from "../../public-event-tools/event-image";
import { dateKey,eventTypes,externalLink,coverLimit } from "@/lib/public-events/model";
import { displayDate } from "@/lib/events/model";

type Row={id:string;revision:number;title:string;date:string;venue:string;kind:string;website:string;open:boolean;cover?:string};
type Preview={title:string;date:string;venue:string;type:string;open:boolean;url:string;image?:string};
export function ListingForm({row}:{row?:Row}){
  const ref=useRef<HTMLFormElement>(null), heading=useRef<HTMLHeadingElement>(null);
  const object=useRef<string>(undefined), [preview,setPreview]=useState<Preview>(), [issue,setIssue]=useState(""), [cancel,setCancel]=useState(false);
  useEffect(()=>()=>{if(object.current)URL.revokeObjectURL(object.current);},[]);
  useEffect(()=>{if(preview)heading.current?.focus();},[preview]);
  function showPreview(){
    const form=ref.current;
    if(!form?.reportValidity())return;
    const fields=new FormData(form);
    const t=(key:string)=>String(fields.get(key)??"").trim();
    const date=dateKey(t("date")), url=externalLink(t("website"));
    if(!t("title")||!t("venue")||!date||!url){setIssue("Enter the event name, date, venue and an HTTPS link.");return;}
    const file=fields.get("cover");
    if(object.current){URL.revokeObjectURL(object.current);object.current=undefined;}
    if(file instanceof File&&file.size){
      if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>coverLimit){setIssue("Choose a JPEG, PNG or WebP no larger than 700 KB.");return;}
      object.current=URL.createObjectURL(file);
    }
    setIssue("");
    setPreview({title:t("title"),date,venue:t("venue"),type:t("type"),open:fields.has("registration_open"),
      url,image:object.current||(fields.has("remove_cover")?undefined:row?.cover)});
  }
  return <form action={saveListing} className="wpe-form" ref={ref} onSubmit={event=>{
    if((event.nativeEvent as SubmitEvent).submitter?.getAttribute("value")==="cancel")return;
    if(!preview){event.preventDefault();showPreview();}
  }}>
    {row&&<><input type="hidden" name="id" value={row.id}/><input type="hidden" name="revision" value={row.revision}/></>}
    <div hidden={!!preview} className="wpe-form">
      <p className="wpe-progress">Step 1 of 2 · Event details</p>
      <label>Event name<input name="title" required maxLength={100} defaultValue={row?.title}/></label>
      <label>Start date<input type="date" name="date" required defaultValue={row?.date}/></label>
      <label>Venue and city<input name="venue" required maxLength={130} defaultValue={row?.venue}/></label>
      <label>Type<select name="type" defaultValue={row?.kind??"tournament"}>{eventTypes.map(t=><option key={t} value={t}>{t[0].toUpperCase()+t.slice(1)}</option>)}</select></label>
      <label>Official event or registration link<input name="website" type="url" placeholder="https://" required maxLength={500} defaultValue={row?.website}/></label>
      <label className="wpe-check"><input type="checkbox" name="registration_open" defaultChecked={row?.open}/> Registration is open</label>
      <label>Cover image (optional)<input name="cover" type="file" accept="image/jpeg,image/png,image/webp"/><span className="wpe-public-field-note">JPEG, PNG or WebP up to 700 KB. Otherwise we show the approved WPU logo.</span></label>
      {row?.cover&&<label className="wpe-check"><input type="checkbox" name="remove_cover"/> Use the WPU logo instead</label>}
      {issue&&<p role="alert">{issue}</p>}
      <div className="wpe-actions"><button type="button" className="wpe-button wpe-primary" onClick={showPreview}>Preview listing</button>
      {row&&<button type="button" className="wpe-button" onClick={()=>setCancel(true)}>Cancel listing</button>}</div>
      {cancel&&<div className="wpe-notice" role="group" aria-label="Confirm cancellation"><p>Cancel this listing and remove it from the calendar?</p><div className="wpe-actions"><button type="button" className="wpe-button" onClick={()=>setCancel(false)}>Keep listing</button><button className="wpe-button" name="action" value="cancel" formNoValidate>Confirm cancellation</button></div></div>}
    </div>
    {preview&&<div className="wpe-form wpe-review">
      <p className="wpe-progress">Step 2 of 2 · Preview</p>
      <h2 ref={heading} tabIndex={-1}>This is how your listing will look</h2>
      <article className="wpe-event"><EventImage src={preview.image}/><div className="wpe-card-body">
        <span className="wpe-tag">Community listing · independent organiser</span>
        <h3>{preview.title}</h3><p>{displayDate(preview.date)} · {preview.venue}</p>
        <p>{preview.type[0]?.toUpperCase()+preview.type.slice(1)}{preview.open?" · Registration open":""}</p>
        <p>Organiser’s website · {new URL(preview.url).hostname}</p>
      </div></article>
      <p>WPU will review your listing before it appears in Events.</p>
      <div className="wpe-actions"><button type="button" className="wpe-button" onClick={()=>setPreview(undefined)}>Edit details</button>
        <button className="wpe-button wpe-primary">{row?"Send changes for review":"Submit for review"}</button></div>
    </div>}
  </form>;
}

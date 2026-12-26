"use client";
import {useOperationsLocale} from "./operations-locale";

import {useState} from "react";
import type {eventScheduleBoard} from "@/lib/tournaments/service";
import type {CourtChange} from "@/lib/tournaments/court-board";
import WorkspacePanel from "./workspace-panel";

type Board=Awaited<ReturnType<typeof eventScheduleBoard>>;
type Input={date:string;courtId:string;time:string;minutes?:number;preview?:boolean;confirmed?:boolean;receipt?:string};
type Response={ok:true;preview?:CourtChange[];receipt?:string}|{ok:false;error:string;stale:boolean};
export default function SharedCourtPlacement({booking,board,activeDay,send,close,saved,refresh}:{
  booking:Board["matches"][number];board:Board;activeDay:string;send:(input:Input)=>Promise<Response>;
  close:()=>void;saved:(day:string)=>void;refresh:()=>void;
}){
  const {t,date:localDate,court,message}=useOperationsLocale();
  const days=[...new Set(board.windows.map(w=>w.date))].sort();
  const [date,setDate]=useState(days.includes(booking.time?booking.day:activeDay)?booking.time?booking.day:activeDay:days[0]??"");
  const [selected,setSelected]=useState(booking.courtId??"");
  const [time,setTime]=useState(booking.time??"");
  const [minutes,setMinutes]=useState(20);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [review,setReview]=useState<{input:Input;change:CourtChange;receipt:string}>();
  const courts=board.courts.filter(c=>board.windows.some(w=>w.date===date&&w.court===c.id));
  const courtId=courts.some(c=>c.id===selected)?selected:courts[0]?.id??"";
  const format=(slot:NonNullable<CourtChange["before"]>,fallback:string)=>localDate(slot.date??fallback)+" · "+slot.time+" · "+court(slot.court);
  return <WorkspacePanel title={t(booking.time?"Move match":"Assign match")} onClose={close} busy={busy}>
    <p><strong>{booking.divisionName}</strong> · {booking.title}</p>
    <form className="es-fields" onSubmit={async e=>{
      e.preventDefault();
      if(busy)return;
      const input={date,courtId,time,...(!booking.minutes?{minutes}:{})};
      setBusy(true);setError("");
      try{
        const result=await send(review?{...review.input,confirmed:true,receipt:review.receipt}:{...input,preview:true});
        if(!result.ok){setError(result.error);if(result.stale){setReview(undefined);refresh();}return;}
        if(review)saved(review.input.date);
        else if(result.preview?.[0]&&result.receipt)setReview({input,change:result.preview[0],receipt:result.receipt});
        else setError("No checked booking was returned. Try again.");
      }catch{setReview(undefined);setError("Couldn’t confirm the booking status. Refresh the schedule before trying again.");refresh();}
      finally{setBusy(false);}
    }}>
      {!review?<fieldset className="es-fields es-setup-fields" disabled={busy}>
        <label htmlFor="es-move-day">{t("Match day")}</label><select id="es-move-day" value={date} onChange={e=>setDate(e.target.value)}>
          {days.map(d=><option key={d} value={d}>{localDate(d)}</option>)}
        </select>
        <label htmlFor="es-move-court">{t("Venue court")}</label><select id="es-move-court" value={courtId} onChange={e=>setSelected(e.target.value)}>
          {courts.map(c=><option key={c.id} value={c.id}>{court(c.name)}</option>)}
        </select>
        <label>{t("Start time")}<input required type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
        {!booking.minutes&&<label>{t("Minutes per match slot")}<input required type="number" min={5} max={120} value={Number.isNaN(minutes)?"":minutes} onChange={e=>setMinutes(e.target.valueAsNumber)}/></label>}
      </fieldset>:<div className="es-court-change-review" role="region" aria-label={t("Review booking")}>
        <p>{t("Nothing has moved yet.")}</p>
        <p><strong>{t("Before")}</strong> {review.change.before?format(review.change.before,booking.day):t("Not assigned")}</p>
        <p><strong>{t("After")}</strong> {format(review.change.after,review.input.date)}</p>
        <button type="button" className="es-secondary" disabled={busy} onClick={()=>setReview(undefined)}>{t("Edit booking")}</button>
      </div>}
      {error&&<p className="es-error" role="alert">{message(error)}</p>}
      <button type="submit" className="es-primary" disabled={busy||!courtId||!date}>{t(review?"Confirm booking":"Preview booking")}</button>
    </form>
  </WorkspacePanel>;
}

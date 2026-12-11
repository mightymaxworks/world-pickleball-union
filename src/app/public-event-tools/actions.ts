"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { queryD1, batchD1 } from "@/lib/supporters-db";
import { caseIdPattern,signedInAccount } from "@/lib/control/http";
import { accessEmail,controlConfig } from "@/lib/control/access";
import { isEventSlug } from "@/lib/events/model";
import { coverFrom,coverLimit,dateKey,eventTypes,externalLink,field } from "@/lib/public-events/model";
import { editablePresentation,organiserScope,publicScope,staffScope } from "@/lib/public-events/service";

async function member() {
  const id=await signedInAccount().catch(()=>null);
  if(!id) return null;
  const [row]=await queryD1("SELECT 1 FROM wpu_auth_emails WHERE account_id=? AND verified_at IS NOT NULL LIMIT 1",[id]);
  return row?id:null;
}
const community="/events/submit";
const review="/control/public-events";
const notice=(path:string,key:string)=>redirect(path+(path.includes("?")?"&":"?")+"notice="+key);

export async function saveListing(form:FormData) {
  const account=await member();
  if(!account)redirect("/join?from=community-event");
  const id=field(form,"id",36), revision=Number(field(form,"revision",12));
  if(id&&!caseIdPattern.test(id))notice(community,"invalid");
  if(field(form,"action",12)==="cancel") {
    const rows=await queryD1(`UPDATE wpu_community_listings SET state='cancelled',revision=revision+1,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND owner=? AND revision=? AND state<>'cancelled' RETURNING id`,[id,account,revision]);
    notice(community,rows.length?"cancelled":"stale");
  }
  const title=field(form,"title",100), venue=field(form,"venue",130), date=dateKey(field(form,"date",10));
  const type=eventTypes.find(x=>x===field(form,"type",16)),link=externalLink(field(form,"website",500));
  if(!title||!venue||!date||!type||!link) return notice(community,"invalid");
  const upload=form.get("cover");
  const replaceCover=(upload instanceof File&&upload.size>0)||form.has("remove_cover");
  const cover=upload instanceof File&&upload.size>0&&upload.size<=coverLimit?coverFrom(new Uint8Array(await upload.arrayBuffer())):null;
  if(upload instanceof File&&upload.size>0&&!cover)return notice(community,"image");
  const values=[title,date,venue,type,link,form.has("registration_open")?1:0];
  const media=replaceCover?[cover]:[];
  const rows=id?await queryD1(`UPDATE wpu_community_listings SET title=?,event_date=?,venue=?,event_type=?,website=?,registration_open=?,
    state='pending',revision=revision+1,reviewer=NULL,review_note=NULL,updated_at=CURRENT_TIMESTAMP ${replaceCover?",cover=?":""}
    WHERE id=? AND owner=? AND revision=? AND state<>'cancelled' RETURNING id`,[...values,...media,id,account,revision]):
    await queryD1(`INSERT INTO wpu_community_listings(id,owner,title,event_date,venue,event_type,website,registration_open,state${replaceCover?",cover":""})
    VALUES(?,?,?,?,?,?,?,?,'pending'${replaceCover?",?":""}) RETURNING id`,[crypto.randomUUID(),account,...values,...media]);
  notice(community,rows.length?"submitted":"stale");
}

export async function applyOfficial(form:FormData) {
  const event=field(form,"event",82);
  const slug=isEventSlug(event)?event:"";
  const path="/officiating"+(slug?"?event="+slug:"");
  const account=await member();
  if(!account)redirect("/join?from=official-application"+(slug?"&event="+slug:""));
  const pathway=field(form,"pathway",16),role=field(form,"role",16),experience=field(form,"experience",1800);
  const task=field(form,"action",12);
  const application={sql:`INSERT INTO wpu_official_applications(account_id,pathway,requested_role,experience) VALUES(?,?,?,?)
    ON CONFLICT(account_id) DO UPDATE SET pathway=excluded.pathway,requested_role=excluded.requested_role,
    experience=excluded.experience,state='pending',reviewer=NULL,review_note=NULL,updated_at=CURRENT_TIMESTAMP
    WHERE wpu_official_applications.state='declined'`,params:[account,pathway,role,experience]};
  const interest={sql:`INSERT OR IGNORE INTO wpu_official_event_interest(event_id,account_id)
    SELECT e.id,? FROM wpu_studio_events e JOIN wpu_organisations o ON o.id=e.organisation_id
    JOIN wpu_public_event_presentation p ON p.event_id=e.id AND p.public_recruit=1
    WHERE e.slug=? AND ${publicScope} AND EXISTS(SELECT 1 FROM wpu_official_applications a WHERE a.account_id=?)`,params:[account,slug,account]};
  if(task==="apply") {
    if (!["new","accredited"].includes(pathway)||!["score-reporter","referee"].includes(role)
      ||(pathway==="accredited"&&!experience))notice(path,"invalid");
    await batchD1(slug?[application,interest]:[application]);
  } else if (task==="volunteer"&&slug) {
    await queryD1(interest.sql,interest.params);
  } else return notice(path,"invalid");
  notice(path,"saved");
}

export async function reviewSubmission(form:FormData) {
  const config=controlConfig();
  const email=config?accessEmail((await headers()).get("cf-access-jwt-assertion"),config,"page"):null;
  const account=email?await signedInAccount().catch(()=>null):null;
  if(!account||!email)redirect("/control");
  const target=field(form,"target",36), action=field(form,"action",20), note=field(form,"note",600);
  if(!caseIdPattern.test(target))notice(review,"invalid");
  let rows:unknown[]=[];
  if(action==="community-approve"||action==="community-decline"){
    rows=await queryD1(`UPDATE wpu_community_listings SET state=?,reviewer=?,review_note=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND revision=? AND state='pending' AND owner<>? AND ${staffScope} RETURNING id`,
      [action==="community-approve"?"approved":"declined",account,note,target,Number(field(form,"revision",12)),account,account,email]);
  } else if(["score-reporter","referee","official-decline"].includes(action)){
    const credential=action==="official-decline"?null:action;
    rows=await queryD1(`UPDATE wpu_official_applications SET state=?,credential=?,reviewer=?,review_note=?,updated_at=CURRENT_TIMESTAMP
      WHERE account_id=? AND state='pending' AND account_id<>? AND updated_at=? AND ${staffScope} RETURNING account_id`,
      [credential?"approved":"declined",credential,account,note,target,account,field(form,"updated",40),account,email]);
  }
  notice(review,rows.length?"reviewed":"stale");
}

type AiBindings={WPU_REHEARSAL_AI?:{run:(model:string, input:Record<string,unknown>)=>Promise<unknown>},
 WPU_REHEARSAL_RATE?:{limit:(input:{key:string})=>Promise<{success:boolean}>}};
export async function savePresentation(form:FormData) {
  const id=field(form,"id",36), path="/event-studio/public-page/"+id;
  if(!caseIdPattern.test(id))redirect("/event-studio");
  const account=await member();
  if(!account)redirect("/join?from=event-studio");
  const existing=await editablePresentation(account,id);
  if(!existing)redirect("/event-studio");
  const action=field(form,"action",12), rev=Number(field(form,"revision",12));
  if(Number(existing.revision??0)!==rev)notice(path,"stale");
  const scope=`SELECT e.id FROM wpu_studio_events e WHERE e.id=? AND ${organiserScope}`;
  if(action==="publish"){
    const rows=await queryD1(`UPDATE wpu_public_event_presentation SET public_cover=draft_cover,public_source=draft_source,
      public_revision=revision,actor=?
      WHERE event_id IN (${scope} AND e.published_json IS NOT NULL) AND revision=? RETURNING event_id`,[account,id,account,rev]);
    return notice(path,rows.length?"published":"stale");
  }
  if(!["save","generate","reset"].includes(action))return notice(path,"invalid");
  const image=form.get("cover"); let cover:string|null=null, source:string|null=null;
  if(action==="save" && image instanceof File && image.size){
    if(image.size>coverLimit)return notice(path,"image");
    cover=coverFrom(new Uint8Array(await image.arrayBuffer()));
    if(!cover)return notice(path,"image");
    source="upload";
  }
  if(action==="generate") {
    const env=(globalThis as unknown as Record<symbol,{env?:AiBindings}|undefined>)[Symbol.for("__cloudflare-context__")]?.env;
    if(!env?.WPU_REHEARSAL_AI||!env.WPU_REHEARSAL_RATE)return notice(path,"ai");
    const limit=await env.WPU_REHEARSAL_RATE.limit({key:"event-art:"+account}).catch(()=>({success:false}));
    if(!limit.success)return notice(path,"ai");
    const brief=field(form,"brief",280);
    const output=await env.WPU_REHEARSAL_AI.run("@cf/black-forest-labs/flux-1-schnell",{
      prompt:"Landscape pickleball tournament cover illustration. Court lines and perforated pickleball, editorial sporting artwork. No text, no logos, no claims. Art direction: "+brief,steps:4,
    }).catch(()=>null) as {image?:unknown}|null;
    if(typeof output?.image==="string"&&output.image.length<=Math.ceil(coverLimit/3)*4)
      cover=coverFrom(Buffer.from(output.image,"base64"));
    if(!cover)return notice(path,"ai");
    source="illustration";
  }
  const replace=cover!==null||action==="reset";
  const rows=await queryD1(`INSERT INTO wpu_public_event_presentation(event_id,actor,draft_cover,draft_source)
    SELECT e.id,?,?,? FROM wpu_studio_events e WHERE e.id=? AND ${organiserScope}
    ON CONFLICT(event_id) DO UPDATE SET actor=excluded.actor,
    draft_cover=CASE WHEN ? THEN excluded.draft_cover ELSE draft_cover END,
    draft_source=CASE WHEN ? THEN excluded.draft_source ELSE draft_source END,revision=revision+1
    WHERE revision=? RETURNING event_id`,[account,cover,source,id,account,replace?1:0,replace?1:0,rev]);
  notice(path,rows.length?"saved":"stale");
}

export async function setEventRecruitment(form:FormData) {
  const id=field(form,"id",36);
  if(!caseIdPattern.test(id))redirect("/event-studio");
  const path="/event-studio/officials/"+id, account=await member();
  if(!account)redirect("/join?from=event-studio");
  const action=field(form,"action",12);
  if(action!=="open"&&action!=="close")return notice(path,"invalid");
  const on=action==="open"?1:0;
  // Recruitment never updates a cover or its revision.
  const rows=await queryD1(`INSERT INTO wpu_public_event_presentation(event_id,actor,draft_recruit,public_recruit,revision)
    SELECT e.id,?,?,?,0 FROM wpu_studio_events e WHERE e.id=? AND ${organiserScope}
      AND (?=0 OR e.published_json IS NOT NULL)
    ON CONFLICT(event_id) DO UPDATE SET draft_recruit=excluded.draft_recruit,public_recruit=excluded.public_recruit
    WHERE public_recruit=? RETURNING event_id`,[account,on,on,id,account,on,action==="open"?0:1]);
  notice(path,rows.length?(on?"recruit-open":"recruit-closed"):"stale");
}

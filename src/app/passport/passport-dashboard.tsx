"use client";
import {usePassportLocale} from "./passport-locale";

import { WorkspaceNext } from "../workspace-ui/workspace";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Passport, PassportProfile } from "@/lib/passport/profile";
import {playerAppearancePath,type AvatarChoice,type PlayerAppearance} from "@/lib/passport/appearance-choice";
import PlayerAppearancePicker from "./player-appearance";
import SportingVisibilityControl from "./sporting-visibility-control";
import { regionLabel, residenceCountries } from "@/lib/passport/regions";

import { federationDirectory } from "@/lib/public-paths";
import AffiliationInvitations from "./affiliation-invitations";
import CompetitionRecord from "./competition-record";
import PlayerUpdatesShortcut from "./player-updates-shortcut";
import {RoleLanguage} from "../event-studio/role-locale";
import type {WaypointLocale} from "@/lib/waypoint/locale";
import {passportText} from "@/lib/waypoint/passport-messages";

const fields = ["name", "givenName", "familyName", "residenceCountry", "locality", "gender"] as const;
type Draft = Record<(typeof fields)[number], string>;
type State =
  | { kind: "loading" | "signed-out" | "error" | "unavailable" }
  | { kind: "ready"; passport: Passport };
type IconName = "id" | "lock" | "arrow" | "trophy" | "network" | "check" | "copy" | "close" | "logout";

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    id: <><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="11" r="1.5"/><path d="M6 16c0-2.4 5-2.4 5 0m3-6h4m-4 4h4"/></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></>,
    arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
    trophy: <><path d="M8 21h8m-4-5v5M7 4h10v6a5 5 0 0 1-10 0zM7 6H4v3a3 3 0 0 0 3 3m10-6h3v3a3 3 0 0 1-3 3"/></>,
    network: <><circle cx="12" cy="5" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M11 7 6 16m7-9 5 9M7 18h10"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    logout: <path d="M11 5H5v14h6m3-11 4 4-4 4m-4-4h11"/>,
  };
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function formatDate(value: string | null, locale:WaypointLocale) {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return "";
  const date = new Date(value.slice(0, 10) + "T00:00:00Z");
  return Number.isNaN(date.valueOf()) ? "" : new Intl.DateTimeFormat(locale==="zh-Hans"?"zh-CN":"en-GB", {
    year: "numeric", month: "short", day: "numeric", timeZone: "UTC",
  }).format(date);
}

function displayRegion(code:string|null,locale:WaypointLocale){
  const label=regionLabel(code);
  if(!label||locale==="en"||!code)return label;
  try{return new Intl.DisplayNames(["zh-CN"],{type:"region",fallback:"none"}).of(code)||label;}catch{return label;}
}

function initialDraft(profile: PassportProfile): Draft {
  return Object.fromEntries(fields.map(key => [key, profile[key] ?? ""])) as Draft;
}

function makePatch(draft: Draft, initial: Draft) {
  const changes: Partial<Draft> = {};
  for (const field of fields) {
    if (draft[field].trim() !== initial[field]) changes[field] = draft[field].trim();
  }
  if (changes.residenceCountry !== undefined) changes.locality = draft.locality.trim();
  return changes;
}

function Brand() {
  const {t}=usePassportLocale();
  return <Image src="/brand/wpu-logo-approved.png" alt={t("World Pickleball Union")} width={156} height={52} unoptimized />;
}

function Credential({ passport, titleId }: { passport: Passport; titleId: string }) {
  const {t,locale}=usePassportLocale();
  const active = passport.membershipStatus === "active";
  const memberSince = formatDate(passport.memberSince,locale);
  return (
    <div className="pp-credential">
      <div className="pp-court" aria-hidden="true"><span /></div>
      <div className="pp-credential-top">
        <Brand />
        <span className={active ? "pp-badge pp-badge-active" : "pp-badge"}>
          {active && <Icon name="check" />}{active ? t("Active member") : t("Membership inactive")}
        </span>
      </div>
      <div className="pp-credential-person">
        <div className="pp-credential-identity">
          <Image className="pp-credential-avatar" src={playerAppearancePath(passport.appearance,passport.playerCode)} width={128} height={128} alt="" unoptimized/>
          <div><p className="pp-eyebrow">{t("Global player passport")}</p>
          <h2 id={titleId}>{passport.name}</h2></div>
        </div>
      </div>
      <dl className="pp-credential-details">
        <div><dt>{t("Permanent Player ID")}</dt><dd className="pp-player-code">{passport.playerCode}</dd></div>
        {memberSince && <div><dt>{t("Member since")}</dt><dd>{memberSince}</dd></div>}
      </dl>
    </div>
  );
}

export default function PassportDashboard({showLocale=false}:{showLocale?:boolean}) {
  const {t,locale,message,ready,brand}=usePassportLocale();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<"profile" | "privacy" | "appearance" | "logout" | null>(null);
  const [notice, setNotice] = useState<{ area: "profile" | "privacy" | "appearance" | "logout"; text: string; error?: boolean } | null>(null);
  const [copyMessage, setCopyMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const firstField = useRef<HTMLInputElement>(null);
  const restoreEditFocus = useRef(false);
  const editing = draft !== null;
  useEffect(()=>{
    if(!ready)return;
    const previous=document.title,previousLang=document.documentElement.lang;
    const title=passportText(locale,"Player Passport")+" | "+(brand==="WPU"?passportText(locale,"World Pickleball Union"):brand);
    const synchronize=()=>{if(document.title!==title)document.title=title;};
    document.documentElement.lang=locale;synchronize();
    const observer=new MutationObserver(synchronize);
    observer.observe(document.head,{childList:true,subtree:true,characterData:true});
    return()=>{observer.disconnect();if(document.title===title)document.title=previous;if(document.documentElement.lang===locale)document.documentElement.lang=previousLang;};
  },[ready,locale,brand]);

  useEffect(() => {
    if (editing) firstField.current?.focus();
    else if (restoreEditFocus.current) {
      editButton.current?.focus();
      restoreEditFocus.current = false;
    }
  }, [editing]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/passport", { cache: "no-store", signal: controller.signal });
        let next: State;
        if (response.status === 401) next = { kind: "signed-out" };
        else if (response.status === 404) next = { kind: "unavailable" };
        else if (response.ok) next = { kind: "ready", passport: (await response.json()).passport as Passport };
        else next = { kind: "error" };
        if (!controller.signal.aborted) setState(next);
      } catch {
        if (!controller.signal.aborted) setState({ kind: "error" });
      }
    }
    void load();
    return () => controller.abort();
  }, [retry]);

  function signInRequired() {
    dialog.current?.close();
    setDraft(null);
    setState({ kind: "signed-out" });
  }

  async function update(area: "profile" | "privacy" | "appearance", changes: Partial<Draft> | { organiserDiscovery: boolean } | {avatarChoice:AvatarChoice} | Blob, photoSharing?:{public:boolean;key:string}) {
    setBusy(area);
    setNotice(null);
    try {
      const photo=changes instanceof Blob;
      const response = await fetch(photo?"/api/passport/photo":"/api/passport", {
        method: photo?"POST":"PATCH",
        headers: { "Content-Type": photo?"image/jpeg":"application/json",...(photo&&photoSharing?{"x-wpu-sporting-photo":(photoSharing.public?"public:":"private:")+photoSharing.key}:{}) },
        body: photo?changes:JSON.stringify(changes),
      });
      if (response.status === 401) { signInRequired(); return; }
      if (!response.ok) {
        const message = [400,409,413,415].includes(response.status) ? (await response.json()).error : null;
        throw new Error(message || "Your changes could not be saved. Please try again.");
      }
      const result = await response.json() as { profile?: PassportProfile; visibility?: Passport["visibility"];appearance?:PlayerAppearance };
      setState(current => current.kind === "ready" ? {
        kind: "ready",
        passport: area === "privacy" ? { ...current.passport, visibility: result.visibility??current.passport.visibility } : area==="appearance" ? {...current.passport,appearance:result.appearance??current.passport.appearance} : { ...current.passport, ...result.profile },
      } : current);
      if (area === "profile") setDraft(null);
      setNotice({ area, text: area === "privacy" ? "Your organiser search preference has been saved." : area==="appearance"?"Your player image has been saved.":"Your profile has been saved." });
    } catch (error) {
      setNotice({ area, text: error instanceof Error ? error.message : "Please try again.", error: true });
    } finally {
      setBusy(null);
    }
  }

  async function logout() {
    setBusy("logout");
    setNotice(null);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok && response.status !== 401) throw new Error();
      signInRequired();
      window.location.replace("/join");
    } catch {
      setNotice({ area: "logout", text: "Could not sign out. Please try again.", error: true });
    } finally {
      setBusy(null);
    }
  }

  async function copyCode(ownCode: string) {
    try {
      await navigator.clipboard.writeText(ownCode);
      setCopyMessage("Player ID copied.");
    } catch {
      setCopyMessage("Could not copy automatically. Select the ID on your card to copy it.");
    }
  }

  const passport = state.kind === "ready" ? state.passport : null;
  const editChanges = passport && draft ? makePatch(draft, initialDraft(passport)) : {};
  const setField = (field: keyof Draft, value: string) => setDraft(current => current ? {
    ...current, [field]: value,
    ...(field === "residenceCountry" && current.residenceCountry !== value ? { locality: "" } : {}),
  } : current);
  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (Object.keys(editChanges).length && !busy) void update("profile", editChanges);
  }
  const fieldNotice = (area: "profile" | "privacy" | "appearance" | "logout") =>
    notice?.area === area ? <p className={notice.error ? "pp-feedback pp-feedback-error" : "pp-feedback"} role={notice.error ? "alert" : "status"}>{message(notice.text)}</p> : null;

  return (
    <div className="pp-shell" lang={locale}>
      <header className="pp-topbar">
        <div className="pp-container pp-topbar-inner">
          <Link href="/" className="pp-brand-link"><Brand /></Link>
          {passport && <button type="button" className="pp-signout" disabled={busy !== null} onClick={() => void logout()}><Icon name="logout" />{busy === "logout" ? t("Signing out…") : t("Sign out")}</button>}
        </div>
      </header>
      <main className="pp-container pp-main">
        <div className="pp-heading">
          {showLocale&&<div style={{maxWidth:"18rem",marginBottom:"1rem"}}><RoleLanguage/></div>}
          <p className="pp-eyebrow"><span /> {t("WPU membership")}</p>
          <h1>{t("Player Passport")}</h1>
          <p className="pp-lede">{t("Your permanent WPU identity and sporting record.")}</p>
        </div>
        {fieldNotice("logout")}
        {state.kind === "loading" && <div className="pp-panel"><p role="status">{t("Loading your Passport…")}</p></div>}
        {state.kind === "signed-out" && <section className="pp-panel pp-entry"><Icon name="lock" /><h2>{t("Your Passport is private")}</h2><p>{t("Sign in with your WPU account to view your membership and manage your profile.")}</p><Link className="pp-button pp-primary" href="/join?mode=login">{t("Sign in to your Passport")} <Icon name="arrow" /></Link></section>}
        {state.kind === "error" && <section className="pp-panel pp-entry"><p role="alert">{t("Your Passport is temporarily unavailable.")}</p><button className="pp-button pp-primary" onClick={() => { setState({ kind: "loading" }); setRetry(count => count + 1); }}>{t("Try again")}</button></section>}
        {state.kind === "unavailable" && <section className="pp-panel pp-entry"><h2>{t("No Passport found")}</h2><p>{t("You’re signed in, but we couldn’t find a Passport for this account.")}</p><a className="pp-link" href="mailto:support@worldpickleball.world">{t("Contact WPU support")}</a></section>}
        {passport && <>
          <WorkspaceNext title={t("Your tournament entries")} detail={t("Check your partner, payment and confirmation in one place.")}
            action={<div className="pp-actions"><Link className="pp-button pp-primary" href="/passport/entries">{t("View my entries")}</Link><PlayerUpdatesShortcut/></div>} />
          <nav className="pp-nav" aria-label={t("Passport sections")}>
            <a href="#credential">{t("Credential")}</a><a href="#profile">{t("My profile")}</a>{passport.appearance&&<a href="#player-image">{t("Player image")}</a>}<a href="#visibility">{t("Profile visibility")}</a><a href="#sporting-record">{t("Sporting record")}</a>
          </nav>
          <div className="pp-grid">
            <div className="pp-stack">
              <section id="credential" className="pp-identity" aria-labelledby="pp-identity-title">
                <h2 id="pp-identity-title" className="pp-sr-only">{t("Digital membership credential")}</h2>
                <Credential passport={passport} titleId="pp-card-name" />
                <div className="pp-card-actions">
                  <button type="button" className="pp-button pp-primary" onClick={() => { setCopyMessage(""); dialog.current?.showModal(); }}><Icon name="id" /> {t("Show credential")}</button>
                  <button type="button" className="pp-button pp-secondary" onClick={() => void copyCode(passport.playerCode)}><Icon name="copy" /> {t("Copy Player ID")}</button>
                  <p className="pp-copy pp-feedback" role="status">{copyMessage?message(copyMessage):""}</p>
                </div>
              </section>

              {passport.appearance&&<><PlayerAppearancePicker key={passport.appearance.photoVersion??String(passport.appearance.avatarChoice)} appearance={passport.appearance} playerCode={passport.playerCode} busy={busy!==null} saving={busy==="appearance"} onSave={avatarChoice=>void update("appearance",{avatarChoice})} onPhoto={(photo,sharing)=>void update("appearance",photo,sharing)}/>
                {fieldNotice("appearance")}</>}

              <section className="pp-panel" id="profile" aria-labelledby="pp-profile-title">
                <div className="pp-section-title">
                  <div><p className="pp-eyebrow">{t("Private account details")}</p><h2 id="pp-profile-title">{t("My profile")}</h2></div>
                  {!draft && <button type="button" className="pp-button pp-secondary" ref={editButton} disabled={busy !== null} onClick={() => { restoreEditFocus.current = true; setDraft(initialDraft(passport)); setNotice(null); }}>{t("Edit profile")}</button>}
                </div>
                {draft ? (
                  <form className="pp-form" onSubmit={saveProfile}>
                    <fieldset disabled={busy !== null}>
                      <legend className="pp-sr-only">{t("Edit profile details")}</legend>
                      <label className="pp-span">{t("Display name")}<input ref={firstField} required maxLength={160} value={draft.name} onChange={e => setField("name", e.target.value)} /><span className="pp-help">{t("Shown on your credential. Your Player ID stays the same.")}</span></label>
                      <label>{t("Given name(s)")}<input autoComplete="given-name" maxLength={80} required={Boolean(passport.givenName || draft.givenName)} value={draft.givenName} onChange={e => setField("givenName", e.target.value)} /></label>
                      <label>{t("Family name")} <span className="pp-help">{t("(optional)")}</span><input autoComplete="family-name" maxLength={79} value={draft.familyName} onChange={e => setField("familyName", e.target.value)} /></label>
                      <label>{t("Country or territory of residence")}<select autoComplete="country" required={Boolean(passport.residenceCountry || draft.residenceCountry)} value={draft.residenceCountry} onChange={e => setField("residenceCountry", e.target.value)}>
                        <option value="">{t("Select a country or territory")}</option>
                        {passport.residenceCountry && !residenceCountries.some(c => c.code === passport.residenceCountry) && <option value={passport.residenceCountry}>{displayRegion(passport.residenceCountry,locale) || t("Not recorded")} {t("(existing)")}</option>}
                        {residenceCountries.map(country => <option key={country.code} value={country.code}>{displayRegion(country.code,locale)}</option>)}
                      </select></label>
                      <label>{t("City, town or locality")}<input autoComplete="address-level2" maxLength={120} required={Boolean(passport.locality || editChanges.residenceCountry || draft.locality)} value={draft.locality} onChange={e => setField("locality", e.target.value)} /></label>
                      <label>{t("Gender")}<select required={Boolean(passport.gender || draft.gender)} value={draft.gender} onChange={e => setField("gender", e.target.value)}>
                        <option value="">{t("Not recorded")}</option><option value="female">{t("Female")}</option><option value="male">{t("Male")}</option>
                      </select></label>
                    </fieldset>
                    {fieldNotice("profile")}
                    <div className="pp-actions">
                      <button type="submit" className="pp-button pp-primary" disabled={busy !== null || !Object.keys(editChanges).length}>{busy === "profile" ? t("Saving…") : t("Save changes")}</button>
                      <button type="button" className="pp-button pp-secondary" disabled={busy !== null} onClick={() => { setDraft(null); setNotice(null); }}>{t("Cancel")}</button>
                    </div>
                  </form>
                ) : <>
                  <dl className="pp-profile-data">
                    <div><dt>{t("Display name")}</dt><dd>{passport.name}</dd></div>
                    <div><dt>{t("Given name(s)")}</dt><dd>{passport.givenName || t("Not recorded")}</dd></div>
                    <div><dt>{t("Family name")}</dt><dd>{passport.familyName || t("Not recorded")}</dd></div>
                    <div><dt>{t("Country or territory of residence")}</dt><dd>{displayRegion(passport.residenceCountry,locale) || t("Not recorded")}</dd></div>
                    <div><dt>{t("City, town or locality")}</dt><dd>{passport.locality || t("Not recorded")}</dd></div>
                    <div><dt>{t("Gender")}</dt><dd>{passport.gender === "male" ? t("Male") : passport.gender === "female" ? t("Female") : t("Not recorded")}</dd></div>
                  </dl>
                  {fieldNotice("profile")}
                </>}
              </section>
            </div>

            <div className="pp-stack">
              <section className="pp-panel" id="sporting-record" aria-labelledby="pp-sport-title">
                <div className="pp-section-title"><div><p className="pp-eyebrow">{t("On court")}</p><h2 id="pp-sport-title">{t("Sporting record")}</h2></div><span className="pp-tile-icon"><Icon name="trophy" /></span></div>
                <div className="pp-record">
                  <h3>{t("Competition history")}</h3><Link className="pp-link" href="/passport/claim">{t("Claim a tournament result")}</Link><CompetitionRecord record={passport.sportingRecord}/>
                  <Link className="pp-link" href="/passport/entries">{t("My tournament entries")}</Link>
                </div>
                <div className="pp-record">
                  <h3>{t("Official rankings")}</h3><p>{t("WPU has not published official rankings yet.")}</p>
                </div>
                <Link className="pp-link" href="/events">{t("Explore the events calendar")} <Icon name="arrow" /></Link>
              </section>

              <section className="pp-panel" aria-labelledby="pp-official-title">
                <div className="pp-section-title"><div><p className="pp-eyebrow">{t("Match officials")}</p><h2 id="pp-official-title">{t("Officiating")}</h2></div></div>
                {passport.officiating&&<p>{passport.officiating.state==="approved"?
                  "WPU "+(passport.officiating.credential==="referee"?t("Referee"):t("Score Reporter")):
                  passport.officiating.state==="pending"?t("Application under review"):t("Application not approved")}</p>}
                <Link className="pp-link" href="/officiating">{passport.officiating?t("Official application and credentials"):t("Become a WPU Official")} <Icon name="arrow" /></Link>
              </section>

              <section className="pp-panel" aria-labelledby="pp-affiliation-title">
                <div className="pp-section-title"><div><p className="pp-eyebrow">{t("Your connections")}</p><h2 id="pp-affiliation-title">{t("Affiliations")}</h2></div><span className="pp-tile-icon"><Icon name="network" /></span></div>
                {!passport.affiliations.length ? <p>{t("No organisation affiliations are recorded on your Passport.")}</p> : (
                  <ul className="pp-affiliation-list">{passport.affiliations.map((item, index) => <li key={item.organisationId + "-" + index}>
                    <h3>{item.name}</h3><p>{t(item.type.replaceAll("_", " "))} · {t("Recorded status:")} {t(item.status)}</p>
                    {formatDate(item.validUntil,locale) && <p>{t("Valid until")} {formatDate(item.validUntil,locale)}</p>}
                  </li>)}</ul>
                )}
                <p className="pp-help">{t("Affiliation does not establish national representation or competition eligibility.")}</p>
                {passport.affiliationRequestsEnabled && <>
                  <Link className="pp-link" href={federationDirectory}>{t("Find your federation")} <Icon name="arrow" /></Link>
                  <AffiliationInvitations />
                </>}
              </section>

              <section className="pp-panel" aria-labelledby="pp-privacy-title">
                <div className="pp-section-title"><div><p className="pp-eyebrow">{t("You control your details")}</p><h2 id="pp-privacy-title">{t("Privacy & account")}</h2></div><span className="pp-tile-icon"><Icon name="lock" /></span></div>
                {passport.emailVerified && <p className="pp-verified"><Icon name="check" /> {t("Email verified")}</p>}
                <div id="visibility"><SportingVisibilityControl version={passport.appearance?.photoVersion}/></div>
                <p>{t("Authorised tournament administrators can look up your name and Passport ID when managing an event roster. Search never shows your contact details or date of birth.")}</p>
                {fieldNotice("privacy")}
                <Link className="pp-link" href="/membership/privacy">{t("Read the privacy notice")} <Icon name="arrow" /></Link>
              </section>
            </div>
          </div>

          <dialog ref={dialog} className="pp-dialog" aria-labelledby="pp-dialog-title">
            <div className="pp-dialog-inner">
              <div className="pp-section-title"><h2 id="pp-dialog-title">{t("Membership credential")}</h2><button type="button" className="pp-button pp-secondary" aria-label={t("Close credential")} onClick={() => dialog.current?.close()}><Icon name="close" /></button></div>
              <Credential passport={passport} titleId="pp-dialog-name" />
              <p className="pp-help">{t("Shows your WPU membership. This is not proof of identity or competition eligibility.")}</p>
            </div>
          </dialog>
        </>}
      </main>
    </div>
  );
}




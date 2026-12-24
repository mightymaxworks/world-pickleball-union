"use client";
import Link from "next/link";
import {usePassportLocale} from "../passport-locale";
export default function ClaimIntro(){
 const {t,locale}=usePassportLocale();
 return <section className="membership-intro" lang={locale}>
  <p className="membership-kicker">{t("WPU Player Passport")}</p>
  <h1>{t("Claim a tournament result")}</h1>
  <p>{t("Link verified results to your Passport without changing the official tournament record.")}</p>
  <Link className="membership-back" href="/passport">{t("← Player Passport")}</Link>
 </section>;
}

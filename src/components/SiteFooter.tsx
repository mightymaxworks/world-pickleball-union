"use client";

import {usePublicLocale} from "@/app/event-studio/public-locale";
import Link from "next/link";
import { joinWpu, playerSignIn } from "@/lib/public-paths";

export default function SiteFooter() {
  const {t}=usePublicLocale();
  return <footer className="public-site-footer">
    <div>
      <Link className="public-footer-brand" href="/">{t("World Pickleball Union")}</Link>
      <nav aria-label={t("Footer navigation")}>
        <Link href={joinWpu}>{t("Join WPU")}</Link><Link href={playerSignIn}>{t("Sign in")}</Link>
        <Link href="/events">{t("Events")}</Link><Link href="/events/submit">{t("Submit a community event")}</Link>
        <Link href="/governance">{t("Governance")}</Link><Link href="/standards">{t("Standards")}</Link>
        <Link href="/initiatives/global-marina">{t("Global Marina")}</Link><Link href="/brand">{t("Brand")}</Link>
        <Link href="/supporters">{t("Support Network")}</Link><Link href="/membership/privacy">{t("Privacy")}</Link>
        <a href="mailto:info@worldpickleball.world">{t("Contact WPU")}</a>
      </nav>
    </div>
  </footer>;
}

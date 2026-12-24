import type { Metadata } from "next";
import PassportDashboard from "./passport-dashboard";
import "./passport.css";
import {studioLocaleConfig} from "../event-studio/studio-brand";
import {StudioLocaleProvider} from "../event-studio/studio-locale";

export const metadata: Metadata = {
  title: "Player Passport",
  description: "Your private World Pickleball Union membership and sporting profile.",
  alternates: { canonical: "/passport" },
  robots: { index: false, follow: false },
};

export default function PassportPage() {
  const config=studioLocaleConfig();
  return <StudioLocaleProvider config={config}><PassportDashboard showLocale={!!config}/></StudioLocaleProvider>;
}


import {useRehearsalLocale} from "./rehearsal-locale";
const labels=["Check setup","See results","Check issues","Keep settings"] as const;

export default function RehearsalProgress({step}:{step:1|2|3|4}){
  const {t}=useRehearsalLocale();
  return <ol className="rh-guide-progress" aria-label={t("Rehearsal steps")}>
    {labels.map((label,index)=><li key={label} aria-current={step===index+1?"step":undefined}>
      <span aria-hidden="true">{index+1}</span>{t(label)}
    </li>)}
  </ol>;
}


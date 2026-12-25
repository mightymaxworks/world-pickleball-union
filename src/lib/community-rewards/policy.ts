// C12 isolated policy foundation. No database, official rankings, identity
// inference, payment provider, or production award capability.
export const competitionLevels = ["weekly", "monthly", "championship"] as const;
export type CompetitionLevel = typeof competitionLevels[number];
export type CompetitionRule = {
  feeMinor: number; participation: number; win: number;
  placements: readonly [number, number, number];
  // Null preserves the source template; a live programme must resolve this.
  maxScoredWins: number | null;
};
export type CommunityPolicy = {
  version: number; currency: string; welcomeWallet: number;
  levels: Record<CompetitionLevel, CompetitionRule>;
  newcomer: { firstVisitWallet: number; firstVisits: number; perVisitWallet: number };
  referral: { wallet: number; verifiedVisits: number };
  streaks: { fourWeeksWallet: number; eightWeeksWallet: number };
  rewards: { weeklyEntryDiscount: number; monthlyEntry: number; courtVoucher: number;
    coachingVoucher: number; championshipEntry: number };
};
const integer = (x: unknown, max = 1000000): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0 && x <= max;
const record = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
function readRule(x: unknown): CompetitionRule | null {
  if (!record(x)) return null;
  const {feeMinor,participation,win,placements,maxScoredWins} = x;
  if (!integer(feeMinor) || !integer(participation,10000) || !integer(win,10000) ||
      !Array.isArray(placements) || placements.length !== 3 ||
      !placements.every(v=>integer(v,10000)) ||
      placements[0]<placements[1] || placements[1]<placements[2] ||
      !(maxScoredWins===null || integer(maxScoredWins,100))) return null;
  return {feeMinor,participation,win,placements:[placements[0],placements[1],placements[2]],maxScoredWins};
}
export function parseCommunityPolicy(value: unknown): CommunityPolicy | null {
  if (!record(value)) return null;
  const {version,currency,welcomeWallet,levels,newcomer,referral,streaks,rewards}=value;
  if (!integer(version) || version===0 || typeof currency!=="string" || !/^[A-Z]{3}$/.test(currency) ||
      !integer(welcomeWallet,10000) || !record(levels) || !record(newcomer) || !record(referral) ||
      !record(streaks) || !record(rewards)) return null;
  const weekly=readRule(levels.weekly),monthly=readRule(levels.monthly),championship=readRule(levels.championship);
  if (!weekly || !monthly || !championship) return null;
  const {firstVisitWallet,firstVisits,perVisitWallet}=newcomer;
  const {wallet,verifiedVisits}=referral;
  const {fourWeeksWallet,eightWeeksWallet}=streaks;
  const {weeklyEntryDiscount,monthlyEntry,courtVoucher,coachingVoucher,championshipEntry}=rewards;
  if (!integer(firstVisitWallet,10000) || !integer(firstVisits,20) || !integer(perVisitWallet,10000) ||
      !integer(wallet,10000) || !integer(verifiedVisits,20) || verifiedVisits<2 ||
      !integer(fourWeeksWallet,10000) || !integer(eightWeeksWallet,10000) ||
      !integer(weeklyEntryDiscount,10000) || weeklyEntryDiscount===0 ||
      !integer(monthlyEntry,10000) || monthlyEntry===0 ||
      !integer(courtVoucher,10000) || courtVoucher===0 ||
      !integer(coachingVoucher,10000) || coachingVoucher===0 ||
      !integer(championshipEntry,10000) || championshipEntry===0) return null;
  return {version,currency,welcomeWallet,levels:{weekly,monthly,championship},
    newcomer:{firstVisitWallet,firstVisits,perVisitWallet},referral:{wallet,verifiedVisits},
    streaks:{fourWeeksWallet,eightWeeksWallet},
    rewards:{weeklyEntryDiscount,monthlyEntry,courtVoucher,coachingVoucher,championshipEntry}};
}
// Fresh copy on every call. CNY minor units (fen); points are integers and
// never money. Source template is not a live policy or a financial commitment.
export function metazoneTemplate(): CommunityPolicy {
  return {
    version:1,currency:"CNY",welcomeWallet:200,
    levels:{
      weekly:{feeMinor:1500,participation:10,win:5,placements:[30,20,15],maxScoredWins:null},
      monthly:{feeMinor:3000,participation:20,win:10,placements:[50,25,10],maxScoredWins:null},
      championship:{feeMinor:3000,participation:30,win:50,placements:[150,80,30],maxScoredWins:null},
    },
    newcomer:{firstVisitWallet:30,firstVisits:3,perVisitWallet:10},
    referral:{wallet:20,verifiedVisits:2},
    streaks:{fourWeeksWallet:20,eightWeeksWallet:40},
    rewards:{weeklyEntryDiscount:50,monthlyEntry:100,courtVoucher:150,coachingVoucher:200,championshipEntry:300},
  };
}
export function foundationReleaseIssues(policy: CommunityPolicy): string[] {
  const valid=parseCommunityPolicy(policy);
  if (!valid) return ["The points rules are invalid."];
  const issues=competitionLevels.filter(level=>valid.levels[level].maxScoredWins===null)
    .map(level=>`Set a match-win points limit for ${level} competitions.`);
  // Always block real activation at this phase: these gates require explicit
  // scope and terms plus durable award/reversal and redemption services.
  return [...issues,"Programme participation, ties, withdrawals and team rules need approval.",
    "Verify a separate community ledger and award correction path.",
    "Approve voucher terms, quotas, expiry and programme budget."];
}

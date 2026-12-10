export const rehearsalSteps=["draw","courts","score"] as const;
export type RehearsalStep=typeof rehearsalSteps[number];
export type Readiness={
  basis:Record<RehearsalStep,string>;
  checks:Record<RehearsalStep,boolean>;
  launchBasis:string;
  active:boolean;
  confirmed:boolean;
  blockers:string[];
};
export const rehearsalLabels={
  draw:"Review the practice draw",
  courts:"Review the practice court schedule",
  score:"Enter and check a practice score",
};

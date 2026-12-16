import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";

const node = process.execPath;
const localOptions = new Set(["WPU_SOLO_PORT", "WPU_SOLO_CHROMIUM"]);
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  localOptions.has(key) || (!key.startsWith("WPU_") && key !== "RESEND_API_KEY")));

env.NEXT_TELEMETRY_DISABLED = "1";

function run(label, command, args, overrides = {}) {
  console.log("\n" + label);
  const result = spawnSync(command, args, { stdio: "inherit", env: { ...env, ...overrides } });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(label + " failed (" + (result.signal ?? result.status) + ")");
}

const unitFiles = readdirSync("tests").filter(file => file.endsWith(".test.mjs")).sort().map(file => "tests/" + file);
run("Unit and service tests", node, ["--test", ...unitFiles]);
run("Production build", "npm", ["run", "build"]);

const browsers = [
  ["Organiser approval, mixed formats, referee, team and closeout", "--verify-public-rollout", {
    WPU_QA_ORGANISER_APPLICATIONS: "1",
    WPU_QA_ORGANISER_SIGNIN_BROWSER: "1",
    WPU_QA_TEAM_PHASE1_BROWSER: "1",
    WPU_QA_GUIDED_COURT_PLANNER: "1",
  }],
  ["Public events, registration and officiating", "--verify-public-rollout", { WPU_QA_ART_AI: "1" }],
  ["External roster, import and Passport claims", "--verify-external", { WPU_QA_EXTERNAL_BROWSER: "1" }],
  ["Captain permissions and shared courts", "--verify-tournament-day", { WPU_QA_GATE_B: "1", WPU_QA_REFEREE_RALLY: "1" }],
  ["Full event publication, corrections and closeout", "--verify-tournament-day", { WPU_QA_HARBOUR_STUDIO_BROWSER: "1" }],
  ["Scheduling, Go Live and score corrections", "--verify-manshi", { WPU_QA_MANSHI_BROWSER: "1", WPU_QA_LAUNCH: "1" }],
];

for (const [label, flag, options] of browsers) {
  run(label, node, ["scripts/wpu-solo-tournament.mjs", flag], { WPU_QA_NATIVE_D1: "1", ...options });
}
console.log("\nTournament test suite passed.");

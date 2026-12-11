export const joinWpu = "/get-involved";
export const playerRegistration = "/join";
export const playerSignIn = "/join?mode=login";
export const federationDirectory = "/federations";
export const organisationJoin = "/members";
export const organisationIntake = "/members#register";

export const hostTournament = "/events#host-a-tournament";
export const studioRegistration = "/join?from=event-studio";
export const workspaceSignIn = "/join?mode=login&from=workspaces";

export const publicNavigation = [
  {
    label: "Events",
    links: [
      ["Events calendar", "/events"],
      ["Host a tournament", hostTournament],
      ["Submit a community event", "/events/submit"],
    ],
  },
  {
    label: "Competitions",
    links: [
      ["Competition overview", "/competitions"],
      ["Become a WPU Official", "/officiating"],
      ["Competition pathways", "/competitions#ecosystem"],

      ["Standards & integrity", "/standards"],
    ],
  },
  {
    label: "Federations & Clubs",
    links: [
      ["Federations, associations & clubs", organisationJoin],
      ["Introduce your organisation", organisationIntake],
      ["National membership & representation", "/members#national-membership"],
      ["Membership framework", "/members#membership-framework"],
    ],
  },
  {
    label: "Development",
    links: [
      ["Development overview", "/development"],
      ["Development pathways", "/development#pathway"],
      ["Global Marina Initiative", "/initiatives/global-marina"],
    ],
  },
  {
    label: "About WPU",
    links: [
      ["About World Pickleball Union", "/about"],
      ["Governance", "/governance"],
      ["Standards & integrity", "/standards"],
      ["Global Support Network", "/supporters"],
      ["Brand & certification marks", "/brand"],
    ],
  },
] as const;

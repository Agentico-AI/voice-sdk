// A made-up venture for the demo. No real customer or founder data.
export const VENTURE = {
  id: "harbour-kite",
  name: "Harbour Kite Co",
  stage: "Idea stage",
  oneLine: "Harbour Kite Co: Gold Coast kite and kitesurf gear for weekend riders, with a cheeky gull mascot.",
};

export type PartStatus = "done" | "half" | "todo" | "none";

export const PARTS: { slug: string; title: string; sub: string; status: PartStatus; test?: boolean; group: "rocket" | "site" }[] = [
  { slug: "mission-brief", title: "Mission brief", sub: "Pitch written", status: "done", test: true, group: "rocket" },
  { slug: "crew", title: "Crew", sub: "Just you, confirmed", status: "done", group: "rocket" },
  { slug: "name", title: "Name", sub: "Checking, 1 of 4 done", status: "half", test: true, group: "rocket" },
  { slug: "brand", title: "Brand", sub: "Nothing uploaded yet", status: "todo", group: "rocket" },
  { slug: "domains", title: "Domains", sub: "1 domain", status: "done", test: true, group: "rocket" },
  { slug: "social-handles", title: "Social handles", sub: "6 handles checked, none open", status: "half", test: true, group: "rocket" },
  { slug: "marketing", title: "Marketing", sub: "Not started", status: "todo", test: true, group: "rocket" },
  { slug: "pitch-deck", title: "Pitch deck", sub: "Slides to present or send", status: "none", group: "rocket" },
  { slug: "accounts", title: "Accounts", sub: "None yet", status: "todo", group: "rocket" },
  { slug: "flight-plan", title: "Flight plan", sub: "No checklist yet", status: "todo", group: "site" },
  { slug: "budget", title: "Budget", sub: "Every step's costs", status: "none", group: "site" },
  { slug: "business-entity", title: "Business entity", sub: "Not linked yet", status: "todo", group: "site" },
];

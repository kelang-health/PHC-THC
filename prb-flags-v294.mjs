// Switches for the staged rollout. Turning one off brings back the earlier screen; nothing is deleted.
export const FLAGS=Object.freeze({
 phase1:true,   // home list, view switch, large text
 // The owner chose to keep the known menu bar (27 Dec 2026): overview, communities, houses, health, work.
 // While false, "follow" and "more" open from two buttons on the overview page. true = home, houses, health, follow, more.
 newBar:false,
 phase2:true,   // home visit, follow-up list, chair dashboard, data-quality queue
 phase3:true,   // field map, personal graphs, pin history
 // The owner is not sure about the new work map (27 Dec 2026). While false, every map button opens the map people already know.
 fieldMap:false,
 phase4:true,   // area analysis (officer accounts only)
 // The database part (supabase/proposed/) is NOT installed yet. Until an officer installs it and sets this
 // to true, screens use the functions that already exist and say plainly which numbers are not available.
 serverReady:false
});

// Switches for the staged rollout. Turning one off brings back the earlier screen; nothing is deleted.
export const FLAGS=Object.freeze({
 phase1:true,   // home list, five-button bar, view switch, large text
 phase2:true,   // home visit, follow-up list, chair dashboard, data-quality queue
 phase3:true,   // field map, personal graphs, LINE daily summary settings
 phase4:true,   // area analysis (officer accounts only)
 // The database part (supabase/proposed/) is NOT installed yet. Until an officer installs it and sets this
 // to true, screens use the functions that already exist and say plainly which numbers are not available.
 serverReady:false
});

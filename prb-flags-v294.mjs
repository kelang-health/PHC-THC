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
 // The database part was installed on 27 Dec 2026 (migrations 20261227074419, 20261227074634, 20261227074751).
 // false = screens go back to the functions of before and say plainly which numbers are not available.
 serverReady:true,
 // Appointments from JHCIS. Stays false until supabase/proposed/appointments-v308.sql is installed and the main machine sends them.
 appts:false,
 // Everybody in the house, with a label. The database part was installed on 2 Jan 2027 (migration 20270102122324). false = targets only, as before.
 people:true,
 // Survey of vulnerable groups. Needs migration 20270102132248. Undo: false here, then supabase/proposed/frail-v310-rollback.sql.
 frail:true
});

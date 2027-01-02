## Cloud v2.0.312 - 2027-01-02

- Survey of vulnerable groups: "ตั้งครรภ์" is one tap. No due date and no officer; what the house tells counts at once. Decided by the project owner.
- The group is now everybody told to be pregnant, not the third trimester of the PinHouse catalogue. It ends when the house says so, or 294 days after it was told.
- The group is switched on in production.
- Database: migration `20270102141250`, four functions replaced, nothing dropped; undo in `supabase/proposed/frail-v312-rollback.sql`.

## Cloud v2.0.311 - 2027-01-02

- Survey of vulnerable groups: a button "ตั้งครรภ์" for women of 10 to 49 (our own range). The volunteer writes down the due date of the pink book, an officer confirms it, and the server counts weeks 28 to 42; 14 days after the due date she leaves the list by herself.
- Pregnancy is no longer taken from JHCIS: ours gets it only after the birth, so a zero would be wrong. Physical disability and lung disease can be sent without it (`tools/frail-sync`, still not running).
- Groups that are asked at the houses show "–" until a house was surveyed, not zero.
- The button follows the switch of the group on the server (`private.prb_frail_groups_v310.enabled`). On 2 January 2027 somebody had switched "pregnant_t3" off in production; the release leaves that as it is.
- Database: migration `20270102135317`, additive columns; undo in `supabase/proposed/frail-v311-rollback.sql`.

## Cloud v2.0.310 - 2027-01-02

- New: survey of vulnerable groups, nine groups after the definitions of PinHouse (Chiang Mai Provincial Public Health Office). A button stands below the due work on the home page and on the house page. The volunteer answers for the whole house in one save.
- Community leaders and officers see numbers, names, a map and the progress. Volunteers see only the houses they care for. The server checks this; the map carries no names; opening a list of names is logged.
- Bedridden, dialysis and oxygen count only after an officer confirmed them. An assessment "bedridden" of the past year only raises the question. "Lives alone" follows the register until somebody asked at the house. Our own settings, not in the manual: a survey is valid for a year.
- Third trimester, physical disability and chronic lung disease come from JHCIS and show "–" until the main machine sends them (`tools/frail-sync`, not running yet). The tenth group, heart and stroke, is off. No level of urgency is shown, because the manual has none.
- Nothing is written back to JHCIS and nothing is sent by LINE. Appointments stay off (`appts:false`).
- Database: migration `20270102132248`, additive only; undo in `supabase/proposed/frail-v310-rollback.sql`, which keeps the answers.

## Cloud v2.0.309 - 2027-01-02

- House page: everybody of the register is listed. A green label "อยู่ในพื้นที่และเป้าหมายบริการ" stands under the targets (type 1 and 3, as before), a grey one "ไม่อยู่ในพื้นที่" under type 2 and 4. 3D pictures show the age group, the label, the warning and the two buttons; the words carry the meaning.
- People with the grey label are also found in the booking and in the name search of the health page. Booking or screening one of them first shows a warning and asks for "lives here for more than 6 months". Then the work goes on, and the person stands in the officers' list to be put right in JHCIS. Their bookings always wait for an officer.
- Who is a target, every total and every report are unchanged until the type is changed in JHCIS. Records of type 1 and 3 that JHCIS has closed are only counted, without names. Schools show nobody.
- A house without targets opens the same page instead of the short notice.
- Included but switched off, with nothing installed: appointments (`appts:false`).
- Database: migration `20270102122324`; the earlier texts of six functions are kept in `private.prb_backup_v309`; undo in `supabase/proposed/house-people-v309-rollback.sql`. Also brings in the file of migration `20261230042531`, installed earlier.

## Cloud v2.0.306 - 2026-12-29

- Screening targets count age on 1 January of the fiscal year, the way HDC does, with JHCIS as the only source of the people: diabetes and blood pressure from 35, the 9 domains from 60. The target no longer grows with birthdays during the year.
- Diabetes and blood pressure each have their own target. Somebody who already has one of them is still in the target of the other, so the NCD number on the pages went from 3,955 to 5,403 people on the day of the change; 5,103 of them were already screened. The number now agrees with the list of work.
- People who reach the age after 1 January are shown as counted next year and can still be examined; people whose birthday is still to come show the date.
- Progress page and results page say how many for each disease. Lists of findings to follow up hold the same people as before.
- Ready for two new fields from the sync program (first diagnosis before 1 October). Until they are sent, known patients are left out as before.
- Database: migrations `20261229020924` and `20261229020953`, additive; undo in `supabase/proposed/hdc-target-v306-rollback.sql`. No person or result was changed.

## Cloud v2.0.305 - 2026-12-28

- Maps: the plain blue pin (a new point from GPS) keeps its picture when the map's style sheet arrives after the first pin. Leaflet then worked out a wrong address for the picture and kept it. The same could happen in earlier versions.
- No count, right or database change.

## Cloud v2.0.304 - 2026-12-28

- Pin screen: when the map cannot be loaded it says so and offers "try again". GPS, adjust and save stay shut until the map is there, so no point is saved that nobody could look at. Before, the screen stayed on "loading house" with an empty map while save could still be pressed.
- House map and community map: "try again" too.
- A failed or hanging load (12 seconds) is no longer remembered. Before, every map stayed dead until the app was opened again, also after the network came back. Seven screens had their own copy of the loader; they share `map-library-v304.mjs` now.
- The map library is served from our own site (`vendor/leaflet-1.9.4`, unchanged files, BSD-2 licence); unpkg is the second address.
- Page tests draw the real map library, which also ends the two page errors in the phase 2 run.
- No count, right or database change.

## Cloud v2.0.303 - 2026-12-28

- Home visit: "cannot be reached / lives elsewhere / moved registration" is offered to officers only, who are the only ones with its form. For volunteers and community leaders it closed the sheet and reported nothing.
- "Not found today" is gone for every role. It was kept in the visit summary on that device only and told nobody. A person not met keeps the open work as before. An old mark left in an open visit is ignored and is not shown as saved.
- The button under each name now says what it does: "report a death" for volunteers and community leaders, "moved / death" for officers.
- Volunteer manual: the same, and the pin colours of the map in use.
- No count, right or database change.

## Cloud v2.0.302 - 2026-12-28

- House page: the words after each member's name count every kind of open work (diabetes and blood pressure, 9 domains, child growth and development, repeat measurements, follow-up and referral). They knew only diabetes and blood pressure before, so a person with other open work could read "no open work". The names now add up to the total below them.
- Opening a member names the open work and its due date. The words are asked for again after a save; work waiting to be sent stays open.
- When the list cannot be read the words say that other work is not known, not that there is none.
- No count, rule, right or database change.

## Cloud v2.0.301 - 2026-12-28

- Houses menu: tapping a house opens its page with the members first, then the visit button and the add-member box, then the map with buttons for the pin and directions. It used to open the GPS pin screen.
- The same page opened from search, the community menu or a task card has the new order too. Totals, timeline and notes are at the end.
- A house without a point is no longer described as having one.
- A house assigned a moment ago is looked up again before it is refused, and a failed look-up now says so.
- The add-member box waits for its part when a house is opened right after the app starts.
- No database change.

## Cloud v2.0.300 - 2026-12-27

- Overview groups and the lists of homebound, bedridden and disabled people: 3D pictures in the style of the task cards take the place of the plain symbols (`people-icons-3d.webp`, one file for all eleven). The pictures are decorative; the words still carry the meaning. No count, button, right or database change.

## Cloud v2.0.299 - 2026-12-27

- Overview, every role: the age groups, the dependent and disabled groups and the sick groups stand open again in one box under the tasks. They were behind "more information" (volunteers, community leaders) or in the "people" tab (officers). Ages and dependent groups open their lists as before; the sick groups show totals only, as before.
- A total the server did not send is a dash, not zero. The sick totals are asked for only when the box comes near the screen.
- "Open this house" pressed right after the page opens is no longer lost: it waits up to 4 seconds for the house window, then says so. No count, rule or database change.

## Cloud v2.0.298 - 2026-12-27

- PM2.5 card: when the ground station (Pollution Control Department) gives nothing, the GISTDA estimate and the Open-Meteo (CAMS) model are asked together, and the nearer one is shown. A backup figure is marked as an estimate; its source and time are in the card. Model figures are averaged over 24 hours, as the levels need.
- An earlier reading that is not older than 3 hours is kept when a round fails. "No recent data" appears only when every source has failed.
- One new address in the page's connect list: air-quality-api.open-meteo.com. Only the fixed point of the sub-district is sent. No database change.

## Cloud v2.0.297 - 2026-12-27

- Work page: the long "progress by type of work" box is now four short buttons with a picture, done / target / left and the share. For officers, and for the community leader in the community view, they stand in the volunteers' box in place of the job list: pressing one changes the volunteers below, and all totals show without choosing first. For volunteers, and the leader's other views, pressing one opens the list of work.
- The buttons count every house, also those without a volunteer, and say so. With a community chosen, they count the houses that have a volunteer there. A load that fails or a job without a target is said in words, never shown as zero.
- "Cases to follow up after screening" is now "at-risk screening results, to watch". No count, rule or database change.

## Cloud v2.0.296 - 2026-12-27

- Health page: the heading over the at-risk buttons and the list of 9-domain results now say "watch" (เฝ้าระวัง) instead of "follow up", in step with 2.0.295. Urgent results still say urgent. Words only; no rule, count or database change.

## Cloud v2.0.295 - 2026-12-27

- Results of the 9-domain screening of older people are now sorted, not followed up: normal, at risk (keep an eye on) or refer. A result the system did not mark urgent is no longer in any task count. "Refer" is only what the system already marked urgent; no health rule is new.
- Volunteers get a results page for the houses in their own care (diabetes and blood pressure, child growth and development, 9 domains). The community leader has the same page for the community and can switch to their own houses.
- The database part is installed (three additive migrations): overdue counts, one list for all jobs, data quality, status history of a follow-up, results by group, area analysis for officers. No existing table, right or row was changed. `serverReady:false` in `prb-flags-v294.mjs` brings back the screens of 2.0.294.
- Nothing is sent by itself: the Telegram summary is the same as before, and there is no LINE sending.

## Cloud v2.0.294 - 2026-12-27

- Overview page, under the task cards: a box with urgent tasks and tasks due today, and one list sorted by urgency. Dust, booking, the picture cards and the menu bar stay as they were.
- New pages "follow" and "more menus", opened from two buttons on the overview page. On a phone, changing the password is now under "more menus".
- Row of tools on top: sending state (online, sending, saved, waiting, failed), search, how-to, large text.
- Home visit one person at a time with a summary before leaving; personal history with graphs; pages for the community leader.
- The queue on the device is one shared module again (it was loaded under three version names); its format is unchanged.
- No database change. Overdue counts, results by group, data quality and area analysis need `supabase/proposed/`, which is not installed; their buttons stay hidden (`serverReady:false`). To go back to the earlier screens, set the phases in `prb-flags-v294.mjs` to false.

## Cloud v2.0.293 - 2026-12-26

- Volunteer table and LINE picture: "all jobs" now equals the jobs added up. Before, child jobs in "all jobs" used the older report rule while a single job used this quarter's field rule, so the two did not agree. The boxes at the top of the page keep the older rule, and both places say so.
- New short picture "only those below target": names those still to help and gives the rest as one number.
- One small request (kept 5 minutes) when the Work page opens for an admin or community leader; if it fails the table says so and offers to try again. No database change.

## Cloud v2.0.292 - 2026-12-26

- Signing out loads the page again, so nothing of the last account stays in the page for the next person on the same device. Before this, lists an admin had opened were still in the page, and could show for a moment, after a community leader signed in. A page that has shown one account never goes on to show another.
- Signing out without a network now also forgets the saved login.
- The admin button for member requests is removed for other roles; it was looked for under the wrong name. No database change.

## Cloud v2.0.291 - 2026-12-26

- Work page: the button to the results per volunteer is now the first thing on the page. In 2.0.290 it sat under the admin operations box, almost two screens down. No database change.

## Cloud v2.0.290 - 2026-12-26

- Picture for LINE: when the kind of picture is changed, the old picture and its share button disappear at once, so one with names cannot be sent by mistake while the new one is drawn. The icons are loaded once.
- Work page: a button at the top goes straight to the results per volunteer, which were several screens down on a phone. No database change.

## Cloud v2.0.289 - 2026-12-26

- Work page, results per volunteer: choose all jobs together or one job, and tap a level to see only that group. Four levels, the same as the Local report: up to 50%, over 50 to 80%, over 80 but under 90%, and 90% or more. Each has a colour, a mark and a word.
- A picture for LINE from that table, with names for a private chat or without names for a group. Admins pick a community; community leaders make it for their own community. The picture is made on the phone and nothing is stored.
- The community picture uses the same four levels instead of three.
- Migration 20261226002539: one read-only function with the numbers per volunteer and job, for admins and community leaders. It is asked only when one job is chosen. No target, result or permission is changed.

## Cloud v2.0.288 - 2026-12-25

- Houses, household detail, screening and the overview note use plain words instead of JHCIS register codes such as "type 2": a person named in the house register but not living there now reads as exactly that. Admin pages keep the codes. Wording only; counts, targets and the database are unchanged.

## Cloud v2.0.287 - 2026-12-25

- Fall re-assessment: when an answer from the last six months said the person fell and today's says they did not, the form shows the date and asks once more before saving.
- A walk at least one second slower than the first is pointed out in the result and in the community leader's list. The risk rule is unchanged. No database change.

## Cloud v2.0.286 - 2026-12-25

- Fall re-assessment: the tabs above are hidden while answering, and leaving with unsaved answers asks first.
- The re-assessment list can be searched by name or house number. A ticked person stays visible while searching.
- A community leader looking at their own houses sees how many people are left to visit; the community view still shows how many wait to be confirmed. No database change.

## Cloud v2.0.285 - 2026-12-25

- Fall-risk re-assessment for older people already flagged, as a trial in one community. The volunteer looking after the house, or the community leader, answers two questions with a walking timer from the follow-up list and sees the first result beside today's. The first result is never overwritten.
- A re-assessment does not close the follow-up. Community leaders and admins see who is still at risk and who is waiting to be confirmed, and can close several people at once, but not people they re-assessed themselves.
- Migration 20261225064223: a depression follow-up is no longer cancelled automatically when the answer is changed to normal; staff confirm it first, and an urgent one stays urgent.
- Migration 20261225084427: storage and functions for the re-assessment. No existing result or follow-up is changed.

## Cloud v2.0.284 - 2026-12-25

- A bright result card opens after every screening is saved: child weight and height, child development, diabetes and blood pressure, 2Q, and in the elderly 9-domain summary. It shows each result with an icon, a colour and a word, what to do next, and a short text to read out to the family. A picture without the name or any mental health result can be shared.
- Fixed: the earlier diabetes and blood pressure card was never shown after saving, told people already diagnosed that diabetes was suspected, and could drop the mental health advice. Limits match the saved result; no clinical threshold changes.
- Migration 20261225051822: a positive 2Q in the diabetes and blood pressure form now opens a follow-up for staff. Earlier screenings are not touched.

## Cloud v2.0.283 - 2026-12-25

- Child weight and height: a value that is very unlikely for the age, does not fit the height, looks typed in the wrong box, or changed sharply since the last measurement is not saved straight away. The form says why, and saves only after the person corrects it or confirms it was measured again. A confirmed value is saved as entered.
- Elderly basic check-up: weight, height, waist and BMI now ask for a second look, with the same limits as the diabetes and blood pressure form.
- Admin usage form: the three number boxes open the number keypad, like every other number box. No database change.

## Cloud database - 2026-12-25 (no app version change)

- Child nutrition: height and weight for age can now be read for ages 61-71 months. Cut-offs are read from the Department of Health 0-5 year charts (B.E. 2564), which run to 72 months; the imported table stopped at 60.
- Migration 20261225002043: adds the 44 reference rows and re-reads the 36 saved results of that age. Weight, height, age and date are unchanged. The earlier results are kept in private.growth_results_before_61_71m_v283.

## Cloud v2.0.282 - 2026-12-25

- LINE result picture for one community: any result with fewer than 5 people is shown as "fewer than 5", in every job. Where the total would give the number back, the next smallest group is shown as "5 or more". All-community pictures and progress pictures are unchanged. No database change.

## Cloud v2.0.281 - 2026-12-25

- LINE summary picture (admin only): a second kind of picture, "results", next to the progress picture, for all communities or one. Blood pressure and sugar by normal, at risk and suspected, with people already diagnosed shown apart; elderly 9 domains; child nutrition by type; child development.
- Groups are the results already saved with each screening. No new clinical threshold. In a single community, fewer than 5 people with a depression finding are not numbered.
- Migration 20261224235110: one read-only, admin-only function that returns counts only. The progress picture is unchanged.

## Cloud v2.0.280 - 2026-12-25

- Fixed: on iPhone, centred and right-aligned Thai text in the LINE summary picture ran past the edge. Large numbers no longer touch each other. No database change.

## Cloud v2.0.279 - 2026-12-25

- Community summary (admin only): a new button makes a colourful picture to send in LINE. Pick the job by icon: diabetes and blood pressure, child nutrition, child development, elderly 9 domains, home sugar or home blood pressure follow-up, or the four screenings together. Each job has its own name, icon and header colour.
- All communities side by side, or one chosen community.
- The picture holds totals only, with the period and the time of the data. No names, no new download from Supabase and no database change.

## Cloud v2.0.278 - 2026-12-24

- The check-up date in the diabetes and blood pressure form, and the measuring date in the follow-up form, read day, month, year in Thai on every device. The stored value and the calendar are unchanged. No database change.

## Cloud v2.0.277 - 2026-12-24

- Elderly 9-domain list (volunteers and community leaders): each person shows what comes first, such as the diabetes and blood pressure check, the basic health check, or that the 9 domains can start.
- A person with no finished domain reads "not started" instead of "screened 0/9".
- Follow-up window: says how many of the total are loaded, for example 200 of 320, from the summary the page already reads. No database change.

## Cloud v2.0.276 - 2026-12-24

- Fixed: opening a person who was already screened said they still needed screening, or offered the elderly 9-domain check again. The form now reads the real status and shows the date and the measured values; screening again is a separate button that asks first.
- Health page: the at-risk buttons show how many follow-ups are open. The elderly number comes from the summary already loaded; the blood pressure and sugar number asks for the total only, without names.
- Volunteers and community leaders see plain Thai words, Thai dates and quarters in the screening and follow-up windows. Admins keep the clinical short forms. No database change.

## Cloud v2.0.275 - 2026-12-24

- Health page for volunteers and community leaders: choose one of four jobs with the number of people left, then see its list (not done, done, all) with plain Thai words. An empty list says why and offers the whole community or a search of everyone. Admins keep the previous page.
- Fixed: opening or refreshing directly on the health page left every button dead and the list empty.
- The first view reads only the summary the overview already uses, no list. No database change.

## Cloud v2.0.274 - 2026-12-24

- The small text on the service booking button is light again on the green background; a general panel style was overriding it. No database change.

## Cloud v2.0.273 - 2026-12-24

- PM2.5 card at the top of the overview for ต.พระบาท: level by word, face and colour, one line of advice, and the five Thai levels on tap.
- The phone reads the Pollution Control Department station in พระบาท directly, with the GISTDA estimate as fallback. Data older than 3 hours is not shown. No Supabase traffic and no database change.
- The content security policy now allows those two addresses.

## Cloud v2.0.272 - 2026-12-23

- Appointments sent from Local appear to the volunteer with date, time, place and a call button; the answer (coming, wants another day, not reached) is recorded.
- The booking card shows how many appointments still have to be told and opens on that list.
- Migration 20261223160000. The person's phone is shown to the volunteer of the house once an appointment is set. No identity number is sent to Cloud.

## Cloud v2.0.271 - 2026-12-23

- The booking entry is now a large coloured card with a 3D icon.
- Booking is a survey of who wants which service: no date, time or place is shown. Staff check eligibility first and give the appointment later. Status words changed to match. No database change.

## Cloud v2.0.270 - 2026-12-23

- Service booking now starts from the person: search, press book, enter the phone, then pick one or more services that person may have, and confirm once. Only services on offer are listed; no reason is given for the others.
- Admins switch each service on or off for everyone, at once.
- One phone serves at most two people of the same house, counted as people over every waiting booking instead of per round.
- New functions `svc_booking_find_v270` and `svc_booking_book_v270` replace the round-first ones of v268.

## Cloud v2.0.269 - 2026-12-23

- The booking permission page now calls the community leader group "ประธาน อสม." like the rest of the system, not "เจ้าหน้าที่". No permission or database change.

## Cloud v2.0.268 - 2026-12-23

- Service queue booking by eligibility (FIT, HPV, hepatitis B/C, influenza vaccine). Volunteers search their own people and book with a phone number; one number serves at most two people of the same house, and staff can approve more with a reason. Staff confirm eligibility and record attendance.
- Admins switch the whole system on or off and set who is hidden, looks, books or manages, by role, community or person. It is off until an admin turns it on.
- Local sends only the round and person numbers. New private tables and functions `svc_*_v268`.

## Cloud v2.0.267 - 2026-12-23

- The field house list says again that its linked request and member count includes ones already checked; the words were lost in 2.0.134.
- Eight out-of-date tests updated to the current screens.

## Cloud v2.0.266 - 2026-12-23

- Work totals are now kept every day at 07:45 for each community, so the admin operations page shows a trend for the chosen community and for all four kinds of work. The community table gains a seven-day change column once seven days are recorded.

## Cloud v2.0.265 - 2026-12-23

- Admin operations page: completed work compared with yesterday and seven days ago, houses without coordinates with their list, and a system health section with database size and notification results. New read-only functions `admin_ops_extra_v239` and `admin_ops_houses_no_gps_v239`, admins only.

## Cloud v2.0.264 - 2026-12-23

- Admin operations page: a "needs attention today" list on top, results of the hourly security checks, accounts with no use for 30 days, and communities sorted by share completed. Work comes before sign-in statistics.
- The 00:05 and 07:30 report rounds no longer show "no result" after later runs prune them. New read-only functions `admin_ops_attention_v238` and `admin_ops_review_accounts_v238`, admins only.

## Cloud v2.0.263 - 2026-12-23

- Unfinished member requests whose birth date differs from JHCIS now say so. They were labelled "ready to link", but linking refuses them until the date is corrected.

## Cloud v2.0.262 - 2026-12-23

- The list of unfinished member requests shows why each one is waiting, from the last JHCIS check, and can be filtered by reason. New read-only function `admin_waiting_member_requests_v2262`, admins only.

## Cloud v2.0.261 - 2026-12-23

- Admins can open the member requests that were sent back for correction or are waiting for JHCIS: requester, community and days since it was sent, oldest first. Read only, loaded when opened.

## Cloud v2.0.260 - 2026-12-23

- The admin member-request card counts only requests waiting for a decision, the same list it opens. Requests sent back for correction or waiting for JHCIS are shown on a separate line.

## Cloud v2.0.259 - 2026-12-23

- Admin "งานวันนี้" tab is in three groups: waiting for approval, not done yet, and results to follow up. Zero counts shrink to one line, and the shortcuts, colour legend and long notes are gone. No extra requests.

## Cloud v2.0.258 - 2026-12-23

- The list of people without NCD screening has two headings: NCD targets (the number on the overview card) and people outside the target who still lack a diabetes or blood pressure check.

## Cloud v2.0.257 - 2026-12-23

- Child work cards on the volunteer and staff overview use the live child summary, so they agree with the list they open. The hourly snapshot counted finished work as open.

## Cloud v2.0.256 - 2026-12-23

- Staff overview uses the same single page as volunteers. The scope buttons sit at the top and now change the work cards as well as the follow-up counts; before, the cards always showed the staff member's own work.
- Work cards open the matching list in the chosen scope. Tabs remain for admins only.

## Cloud v2.0.255 - 2026-12-23

- Volunteer overview is one page without tabs: remaining work, finished work on one line, two large buttons, and one button for the rest (read only when opened). Admin and staff keep the tabs.
- The note comparing NCD counts is shown to admins only; it did not describe the staff and volunteer cards.

## Cloud v2.0.254 - 2026-12-23

- Overview is split into tabs: today, people, indicators and (admin only) usage. Child results, diagnosed counts, responsibility coverage and daily visits are read only when their tab is opened.
- NCD numbers say what they count: screening result at risk or above, target, screened, not yet screened.

## Cloud v2.0.253 - 2026-12-23

- Overview work tiles: small 3D pictures (one 32 KB file from GitHub Pages, loaded after the numbers).
- Highlight requests that are waiting; show tiles with nothing to do more quietly.
- Database: partial index for elderly observation results, so the admin work summary no longer scans the whole table.

## Cloud v2.0.252 - 2026-12-23

- Shorten the staff note under the house menu tabs.

## Cloud v2.0.251 - 2026-12-23

- Load config.js from one URL in every module, so a new release is not mixed with a cached older module list.
- Keep the staff house menu after signing in and after returning to the app.

## Cloud v2.0.250 - 2026-12-23

- Make the selected house tab scope label white; the 2.0.249 rule was overridden by the portal muted-text colour.

## Cloud v2.0.249 - 2026-12-23

- Fix unreadable scope label on the selected house menu tab.

## Cloud v2.0.248 - 2026-12-23

- Staff house menu: each tab says whether it counts own houses or the whole community, and shows the total own houses.
- Staff community page: the coordinate progress title now says it counts field-verified coordinates.

## Cloud v2.0.247 - 2026-12-23

- On phones, show each screening worklist row as a card so the action button is no longer hidden behind the sticky name column.
- Opening a health task card from the overview now scrolls to the list of people.

## v2.0.242 - 2026-12-21

- Display completed late child development follow-ups as green with a distinct timing label. Reporting and scoring are unchanged.

## Cloud v2.0.241 — Match child CARE counters to operational worklists

- Use one live authorized aggregate for the growth and development workload cards, with the same current-quarter qualification as their lists and no 100-row cap on totals.
- Refresh child counters after a confirmed online or queued save. Report unavailable rather than displaying a misleading zero if a query fails.
- Preserve official reporting and unrelated snapshots.

## Cloud v2.0.240 — Child field tracking by quarter

- The growth worklist opens measurements first and offers a separate shortcut to due development screening after verified growth. Valid same-quarter JHCIS measurements count as completed in this operational list.
- Keep already-due developmental milestones available through their original Bangkok quarter. Late completed field assessments are labeled and counted separately from timely completions.
- Add an operational child-list RPC reusing existing worklist scope. No changes to the original official or snapshot reporting definitions.

## Cloud v2.0.238 — Community NCD follow-up summaries

- Add separate DTX and Home BP views to the admin community summary, with the same community filter and aggregate Excel/PDF output.
- Count current open worklist targets screened during the chosen dates; count measurement records through the selected end date. Completed measurement recording does not mean staff closure. This is not a historical cohort or HDC KPI.
- Add one read-only, active-admin-only RPC. No synchronization, schedule, or person-level export changes.

## Cloud v2.0.224 — Community report date ranges

- Allow an inclusive date range or fiscal year for screening activity, comparing current targets with screenings in the selected period. Population and house figures remain current and are labeled accordingly.
- Use identical rows and period metadata for the screen, Excel, and PDF. Require an active admin.

## Cloud v2.0.223 — Load community reports independently

- Load the admin community summary from its own entry point so cached field-report modules do not hide the new panel. Avoid duplicate panels when both entry points are current.

## Cloud v2.0.222 — Admin community summaries

- Add aggregate reports for NCD, child development, elderly nine-domain screening, growth, service population by life stage, and house registrations, with community filters and weighted totals.
- Export the selected report to Excel or a Thai PDF with reporting period and data timestamps. Read existing screening/population snapshots; count current verified houses separately and disclose their timestamp.
- Enforce active-admin access in the UI and aggregate RPC. No person-level export, registry synchronization, or service-history changes. Separate school-only registrations from ordinary houses.
- Validation: local PostgreSQL fixtures cover permissions, missing communities, school houses and aggregate output; browser fixtures cover filters and Excel/PDF downloads.

## Cloud v2.0.196 — Reduce Home BP / DTX list traffic

- Search and page through 50 scoped cases at a time. Open a case to load its measurements.
- Update the case status in the current list after a successful save.

## Cloud v2.0.195 — Fetch only the visible elderly worklist page

- Filter incomplete elderly screenings on the server before paging, with the existing access and assignment rules.
- Use a green gradient on sign-in without downloading the decorative background photo.

## Cloud v2.0.194 — Keep autofilled fields green

- Match browser-filled inputs to the green sign-in theme.

## Cloud v2.0.193 — Green sign-in theme

- Tint the community photo green and use a pale green form with forest-green headings and controls.
- Improve Thai text contrast and readability across screen sizes.

## Cloud v2.0.192 — Reduce repeated elderly screening reads

- Reuse confirmed results while navigating the current screening form for up to two minutes.
- Fetch current results before the final summary, when the snapshot ages out, or when the server counts differ.
- Retry a failed read without resubmitting a saved screening.

## Cloud v2.0.191 — Retry summaries without replaying completed deliveries

- Retry noon/evening summaries at five-minute intervals within the existing 20-minute window; skip outbound HTTP after a recorded success.
- Preserve the existing NCD integrity guard, Edge Function claim and per-recipient deduplication.
- Move stale Telegram deliveries to an explicit failed/manual-review state with original state retained privately; do not replay uncertain deliveries.
- Verify retry, time-window, quarantine and permission behavior using a synthetic PostgreSQL fixture with stubbed HTTP.

## Cloud v2.0.190 — Keep the export picker readable on screen

- Fix oversized checkboxes and labels pushed to the right by portal-wide input styles.
- Keep the export heading/close control within the viewport and scroll the form body on smaller screens.
- Show successful exports in green; reserve the error treatment for failed validation or export.
- Export data, permissions and date filters are unchanged.

## Cloud v2.0.189 — Scoped exports and paginated care lists

- Choose export datasets, service dates and optional detailed fields before downloading Excel; only selected datasets are fetched. Current work items keep incomplete tasks independently of the service-date filter.
- Special-care lists join houses/persons on the server under caller RLS, search the full allowed scope and load 30 people per page.
- No population/target/history changes. Monthly Egress savings require measurement after release.

## Cloud v2.0.188 — Reduce repeated map data reads

- Cache display boundaries in memory for 10 minutes per signed-in account and exact query; simultaneous reads share one request. Failed requests remain retryable.
- Align portal household caching with the existing five-minute mobile household cache; existing write invalidation remains in place.
- Coordinate validation and save RPCs remain live. No data/schema changes.
- This reduces repeated requests; monthly Egress savings still require measurement after release.

## Cloud v2.0.151 — Elderly 9-domain fiscal-year status

- แยกสถานะคัดกรองผู้สูงอายุ 9 ด้านออกจากสถานะ NCD โดยใช้สถานะปีงบประมาณ: ยังไม่เริ่ม / ทำค้าง / ครบแล้ว พร้อมจำนวนด้านและวันที่ล่าสุด
- ผู้ที่ทำครบ 9/9 ด้านแล้วจะออกจากคิวงานผู้สูงอายุทันที และหน้าใช้งานแสดง “คัดกรองผู้สูงอายุ 9 ด้านครบแล้ว” แทนการชวนทำซ้ำ
- ผู้ที่ทำค้างยังอยู่ในคิวและกลับมาทำต่อจาก session เดิมได้; ผู้ที่ยังมี DM/HT ที่ต้องคัดกรองจะยังอยู่ในคิวเฉพาะงาน NCD ที่ค้าง
- ปรับแผนคัดกรองและ session ให้ยึดผลผู้สูงอายุในปีงบประมาณเดียวกัน ไม่สร้าง session ใหม่รายวันเมื่อมีผล complete/in_progress อยู่แล้ว
- Backfill ข้อมูลใช้งานจริงหลัง 1 ต.ค. 2569 โดยไม่ลบประวัติเดิม: พบครบ 9 ด้าน 104 ราย และทำค้าง 13 ราย; เก็บ session ซ้ำเดิมไว้เป็น audit trail

## Cloud v2.0.138 — GPS permission recovery

- ก่อนจับพิกัด ระบบตรวจสถานะสิทธิ์ Location ของเบราว์เซอร์; ถ้าถูกปฏิเสธจะไม่ปล่อยให้ผู้ใช้กดแล้วเงียบหรือเห็น error ที่ไม่บอกวิธีแก้
- เพิ่มหน้าต่าง “อนุญาตตำแหน่งเพื่อใช้ GPS” พร้อมวิธีเปิดสิทธิ์สำหรับ Android/Chrome, iPhone/iPad/Safari และเบราว์เซอร์ทั่วไป
- เพิ่มปุ่ม “ตรวจสอบ GPS อีกครั้ง”; หากเบราว์เซอร์อยู่สถานะพร้อมถามสิทธิ์ ระบบจะเรียก native permission prompt ตามปกติ และหากเคยปฏิเสธถาวรจะแนะนำให้เปิดสิทธิ์เว็บไซต์ก่อน
- ครอบคลุมแผนที่ชุมชน, บ้านของฉัน, เพิ่มบ้าน, โหมดออกพื้นที่ และการแก้พิกัดคำขอบ้านที่รอตรวจ
- แยกข้อความกรณีปฏิเสธสิทธิ์, ปิด/หา Location ไม่ได้ และ timeout ชัดเจนขึ้น โดยไม่เปลี่ยน schema, RLS, Auth, JHCIS หรือสิทธิ์ User/Staff/Admin

## Cloud v2.0.137 — Elderly 9-domain opt-in + disable 0–5 field screening

- ผู้สูงอายุทำ NCD ก่อนตามเดิม แต่หลัง NCD เสร็จระบบจะถามว่าจะทำคัดกรองผู้สูงอายุ 9 ด้านต่อหรือไม่
- เลือก “ทำ 9 ด้านต่อ” จึงค่อยสร้าง/เปิด session 9 ด้าน; หากเคยทำค้างไว้จะกลับไปทำต่อจากข้อมูลเดิม
- เลือก “พักไว้ก่อน · จบงาน NCD” จะปิดหน้าต่างและกลับรายการคัดกรองทันที ผล NCD ที่บันทึกแล้วคงอยู่ และกลับมาทำ 9 ด้านภายหลังได้
- ปิดกลุ่ม 0–5 ปีที่ target, plan และ target cache พร้อม backend trigger ป้องกันการสร้าง/อัปเดต child_0_5 session จาก cache หรือลิงก์เก่า
- ประวัติ 0–5 ปีเดิมไม่ถูกลบ และไม่มี JHCIS write-back

## Cloud v2.0.136 — Smart GPS field capture

- เปลี่ยนการจับพิกัดจากค่าครั้งเดียวเป็น Smart GPS แบบต่อเนื่องด้วย `watchPosition()` สูงสุดประมาณ 20 วินาที พร้อมช่วง warm-up ก่อนรับตำแหน่ง
- เลือกค่าที่ดีที่สุดจากกลุ่มพิกัดที่อยู่ใกล้กันแทนการเชื่อค่าครั้งแรก และตรวจทั้ง accuracy + ความนิ่งของตำแหน่ง; หากมือถือส่ง fix มาเพียงครั้งเดียว ระบบยอมรับได้เฉพาะกรณีแม่นมาก (≤8 ม.) หลังรออย่างน้อย 12 วินาที
- เป้าหมายความแม่นยำ ≤15 เมตร; GPS ต้องผ่าน quality gate ≤30 เมตรและมีตำแหน่งนิ่งก่อนจึงเปิดให้บันทึก
- ถ้า GPS ยังคลาด/ไม่นิ่ง ระบบไม่บันทึกโดยตรง และให้ผู้ใช้ “จับใหม่” หรือ “ปรับหมุดด้วยนิ้ว” บนแผนที่; การปรับหมุดถูกบันทึกเป็น source=map แยกจาก GPS
- ใช้ logic เดียวกันในหน้าแผนที่ชุมชน, บ้านของฉัน/เพิ่มบ้าน และโหมดออกพื้นที่ทีละบ้าน เพื่อไม่ให้แต่ละหน้าตัดสิน GPS ต่างกัน
- แสดง accuracy ระหว่างจับแบบต่อเนื่อง และเก็บ accuracy ของค่าที่เลือกจริงลง audit เดิมผ่าน `update_house_coordinates_v2132`
- ไม่เปลี่ยน schema, RLS, Auth, JHCIS หรือสิทธิ์ User/Staff/Admin

## Cloud v2.0.135 — Scoped special-care name lists

- การ์ด “พิการ / ติดบ้าน / ติดเตียง” ในหน้า Care Dashboard กดเปิดรายชื่อได้แล้ว
- USER เห็นเฉพาะประชาชนในบ้านที่ตนรับผิดชอบ; STAFF เห็นตาม scope ที่กำลังเลือก: ของฉัน / ราย อสม. / ชุมชนของฉัน
- ใช้ RLS เดิมของ houses และ health_persons เป็นด่านสิทธิ์ และกรองซ้ำตาม scope ฝั่ง UI เพื่อไม่เปิดข้อมูลข้ามสิทธิ์
- รายชื่อแสดงชื่อ บ้านเลขที่ หมู่ ชุมชน อายุ และวันที่ ADL ล่าสุดสำหรับกลุ่มติดบ้าน/ติดเตียง พร้อมค้นหาชื่อ/บ้านเมื่อรายการมาก
- โหลดรายชื่อเมื่อผู้ใช้กดการ์ดเท่านั้น ไม่เพิ่ม RPC/ตาราง/Schema และไม่กระทบ JHCIS

## Cloud v2.0.134 — Field-house history and verified-state repair

- หน้า “บ้านที่ อสม. เพิ่ม” แสดงทั้งรายการที่ยังรอ JHCIS และรายการที่ยืนยัน JHCIS แล้ว จึงไม่ทำให้ผู้ดูแลเข้าใจว่าบ้านหายหลังยืนยันทะเบียน
- แสดงจำนวนบ้านที่ อสม. เพิ่มทั้งหมด แยกรอยืนยันและยืนยันแล้ว พร้อมชื่อผู้เพิ่ม ชุมชน วันที่แจ้ง และสถานะที่อ่านเข้าใจง่าย
- บ้านที่ยืนยัน JHCIS แล้วไม่สามารถยกเลิกจากหน้าคำขอ แต่ยังคงเห็นเป็นประวัติในศูนย์ปฏิบัติการ
- เพิ่ม normalization เมื่อบ้าน field เปลี่ยนเป็น verified_jhcis: เปลี่ยน record_status เป็น “ยืนยัน JHCIS แล้ว” และเคลียร์ review flag เฉพาะเหตุผลเดิมที่เป็น “รอตรวจ/บันทึก JHCIS”; ปัญหาพิกัดหรือเหตุผลตรวจสอบอื่นยังคงไว้
- แก้ release metadata จากค่าค้าง v2.0.127 ให้ตรงกับ Cloud v2.0.134 และเพิ่ม cache-buster p=2174

## Cloud v2.0.127 — Staff quick-house in-app coordinate flow

- เมนู Staff > ชุมชน > ค้นหาบ้านด่วน เมื่อเลือกบ้านที่อยู่ในสิทธิ์แก้ไข ปุ่มดู/นำทางพิกัดจะเปิดหน้าพิกัดภายในแอปก่อน แทนการออกไป Google Maps ทันที
- Staff สามารถดูพิกัดเดิม ใช้ GPS ปรับพิกัดด้วยนิ้ว ตรวจขอบเขตชุมชน/ต.พระบาท และบันทึกจาก flow เดียวกับหน้าบ้าน
- บ้านชุมชนอื่นที่เป็นสิทธิ์ดูอย่างเดียวยังคงแก้พิกัดไม่ได้ และยังใช้มุมมองพิกัดแบบอ่านอย่างเดียว
- ไม่เปลี่ยน schema, RLS, Auth, JHCIS หรือข้อมูลบ้าน

## Cloud v2.0.126 — Supabase log pressure reduction

- เปลี่ยน LINE OAuth ให้สร้างคำขอ `line_oauth_start_v2012` เฉพาะเมื่อผู้ใช้กดปุ่ม LINE Login และ redirect ต่อทันทีในคลิกเดียว; ยกเลิกการ pre-generate/refresh คำขอเบื้องหลังเมื่อเปิดหน้า, pageshow หรือกลับมา foreground
- เพิ่ม profile cache ระดับ session 5 นาที เพื่อลด `GET /rest/v1/profiles` ซ้ำ โดยล้าง cache เมื่อ sign out หรือ profile ถูกแก้ไข; รวมทุกโมดูลให้ใช้ Shared Runtime URL รุ่นเดียวกันเพื่อลด module/client ซ้ำ; RLS/Auth ยังเป็นตัวบังคับสิทธิ์จริงเหมือนเดิม
- เพิ่ม cache ของ `report_snapshot_v2033` จาก 30 วินาทีเป็น 120 วินาที พร้อม invalidate เมื่อ Admin สั่ง refresh snapshot
- เพิ่ม LINE OAuth readiness cache 5 นาทีและไม่เรียก Edge Function เพียงเพราะปุ่มตั้งค่า Admin ถูก render
- เพิ่ม cache ศูนย์ปฏิบัติการ Admin จาก 15 วินาทีเป็น 60 วินาที และลดการตรวจสถานะคำขอ/notifications ในหน้า “บ้านของฉัน” จาก 1 นาทีเป็น 5 นาทีเมื่อกลับเข้าเมนู
- ไม่เปลี่ยน schema, RLS, Auth policy, JHCIS หรือข้อมูลผู้ใช้

## Cloud v2.0.116 — Admin portal performance fast path

- เปลี่ยนหน้า Admin ให้ใช้ `admin_community_fast_bundle_v2057` เป็นเส้นทางหลัก แทนการอ่าน `community_report_summary` โดยตรงตอนเปิดระบบ
- ย้ายการโหลด `volunteer_workload` ออกจาก critical path ของหน้าแรก: หน้าแรกอ่านเฉพาะจำนวน อสม. และโหลดรายละเอียด 275 แถวเมื่อเปิดเมนู “ทะเบียน อสม.” เท่านั้น
- คง fallback เดิมไว้เมื่อ Fast Bundle ใช้งานไม่ได้ เพื่อไม่ให้หน้า Admin ล้มเหลว
- ปรับ Report Refresh Queue ให้ไม่สร้าง snapshot ซ้ำ หากมี snapshot ใหม่ที่เริ่มหลังคำขอเปลี่ยนแปลงนั้นแล้ว โดยยังคงรอบตรวจทุก 5 นาที
- ไม่เปลี่ยน Auth, LINE, JHCIS, สิทธิ์ User/Staff หรือข้อมูลประชากร

## Cloud v2.0.81 — Clean municipal login redesign

- เปลี่ยนหน้า Login บน Cloud ตามภาพอ้างอิง: ส่วนหัวโลโก้เทศบาลและชื่อระบบ เวอร์ชันมุมขวา การ์ดต้อนรับสีขาว และแถบแนวคิดงานสุขภาพด้านล่าง
- ภาพอาคารเดิมเป็นภาพพื้นหลังตกแต่งเฉพาะหน้าเข้าสู่ระบบ ปรับท้องฟ้าและสีผ่าน CSS; ภาพไม่จำเป็นต่อการใช้งานฟอร์ม
- ถอน CSS Login v2.0.79/2.0.80 ที่ซ้อนกันออกจาก style.css แล้วแยกการจัดวางไว้ใน login-theme-v2081.css โดยไม่แก้รูปแบบหน้า Portal
- คงโลโก้เทศบาลของระบบเดิม รักษา DOM ฟอร์ม อสม./เจ้าหน้าที่/รหัสผ่าน และ LINE Login ทั้งสามช่องทางโดยไม่แก้ตัวจัดการ Auth
- ทดสอบเลย์เอาต์จริงทั้งมือถือและ PC ก่อนเผยแพร่ และยืนยันว่า Login ยังคงใช้งานได้เมื่อภาพตกแต่งไม่โหลด

## Cloud v2.0.80 — Unified responsive login overlay

- จัดหน้า Login ใหม่ตามภาพอ้างอิง: ภาพอาคารเป็นพื้นหลังเต็มหน้าจอ ไม่แสดงภาพเป็นแถบแยกใต้ฟอร์ม
- ผสานหัวระบบและฟอร์มเป็นการ์ดเดียวบนมือถือและเดสก์ท็อป แก้ความกว้างการ์ดบน PC
- ลดความสูงฟอร์มและจัดทางเลือก LINE สองปุ่มรองเป็นแถวเดียวบนมือถือ โดยรักษาทุกวิธีเข้าสู่ระบบและปุ่มช่วยเหลือ
- คงรูปที่ผู้ใช้ส่ง WebP 5.2 KB, มีพื้นหลังสำรองเมื่อรูปไม่โหลด และไม่แตะ Auth, LINE Login, MFA หรือ Supabase

## Cloud v2.0.79 — Branded municipal login background

- ปรับเฉพาะหน้า Login: ภาพอาคารจากไฟล์ที่ผู้ใช้ให้มา (WebP 5.2 KB) พร้อมพื้นหลังฟ้าพาสเทล การ์ดสีขาว และหัวระบบบนมือถือ
- คงฟอร์มจริง 2 โหมด (อสม./เจ้าหน้าที่), รหัสผ่าน/ปุ่มแสดงรหัส และ LINE Login เดิม ไม่สร้างปุ่มหรือเส้นทาง Auth ใหม่
- ภาพเป็น CSS decoration; กรณีภาพไม่โหลดหรือ Data Saver ยังมีพื้นหลังไล่สีและแบบฟอร์มใช้งานได้
- ไม่โหลดภาพพื้นหลังหลังเข้าสู่ระบบ และไม่แก้ Supabase, Auth, MFA, LINE, JHCIS หรือสิทธิ์ใด ๆ

## Cloud v2.0.78 — Community list paging, search, and natural sorting

- แบ่งหน้า Staff Community Workspace: อสม. 10 คน/หน้า, บ้านทั้งหมด/ไม่มี อสม./ต้องตรวจ 15 หลัง/หน้า
- ค้นหา อสม. ด้วยชื่อ–นามสกุล และบ้านด้วยบ้านเลขที่/HCODE พร้อมเรียงชื่อไทยหรือบ้านเลขที่แบบตัวเลขตามธรรมชาติ
- Render เฉพาะการ์ดหน้าปัจจุบัน เก็บเงื่อนไขค้นหาและหน้าเดิมเมื่อสลับเมนูและเปิด/ปิดรายละเอียดบ้าน
- รวมกับ Phase 3 population lazy RPC: ไม่เรียก RPC เพิ่มเมื่อกดถัดไปหรือค้นหา
- ไม่เปลี่ยนสิทธิ์ของ Staff/User, Auth, LINE Login, JHCIS หรือการมอบหมายบ้าน

## Cloud v2.0.77 — Phase 5 Training Completeness Dashboard

- เพิ่มหน้าสรุปประวัติการอบรมในเมนู “ผลงาน” แบบกดเปิดเพื่อโหลดเฉพาะเมื่อใช้งานจริง สำหรับ Admin, Staff และ User ตาม RLS เดิม
- แสดงจำนวน อสม. ที่มีข้อมูลอบรม จำนวนรายการ ชั่วโมงรวม และตารางแยกชุมชนตามสิทธิ์ของผู้ใช้ โดยไม่นับกิจกรรมที่ยกเลิก
- ดึงข้อมูล Cloud แบบอ่านอย่างเดียวจาก volunteers และ volunteer_training_history; ไม่แตะ Auth/LINE Login/JHCIS/การมอบหมายบ้าน
- ตรวจสอบข้อมูลต้นทาง Phase 5: Local มีผู้เข้าร่วมอบรม 71 รายการ Cloud มี 71 รายการ เทียบ PID และ event_id ตรงกัน; ข้อมูลบันทึกจริงมีเพียง 1 กิจกรรม
- เพิ่ม regression test ของ dashboard เพื่อยืนยันการรวมผล การไม่รั่วข้ามชุมชน การไม่นับกิจกรรมยกเลิก และไม่ใช้การดึงประวัติรายคนแบบ N+1
## Cloud v2.0.76 — Phase 4 Field Acceptance and Training Visibility

- ลดความสูง Bottom Navigation บนมือถือจาก 68px เป็น 60px พร้อมลด padding/icon เล็กน้อย เพื่อคืนพื้นที่เนื้อหาโดยยังคง Safe Area และปุ่ม 5 เมนู
- ทำให้ปุ่ม “ประวัติการอบรม” มองเห็นได้ชัดในหน้า “ผลงาน” ของ Staff/User และให้หน้า “บ้าน” ของ User ระบุ “โปรไฟล์ / การอบรม” ชัดเจนแม้หน้าจอ 390px
- ตรวจสอบฐานจริงว่าบัญชี User/Staff เชื่อม volunteer_pid ครบตามบัญชี active; ประวัติอบรมจะแสดงจาก volunteer_training_profile และแสดง “ยังไม่มีประวัติ” เมื่อไม่มีข้อมูลจริง
- เพิ่ม Phase 4 browser acceptance test ตรวจความสูงเมนู, overflow, 5 เมนู และ training shortcut ที่ 390px
- ยืนยัน JHCIS ยังคง read-only, ไม่แก้ Auth/LINE Login และไม่เปลี่ยน volunteer_pid
## Cloud v2.0.75 — Phase 3 Population Reconciliation and Mobile Validation

- ตรวจสอบข้อมูลบ้านไม่มี อสม. เทียบกับ JHCIS แบบอ่านอย่างเดียว โดยคงนิยามประชากรในงานบริการและไม่เปิดเผยข้อมูล Type 2/4 หรือผู้จำหน่ายเป็นประชากรปัจจุบัน
- ลด critical path หน้า “สรุปชุมชน”: โหลดบ้านก่อน และดึงจำนวนสมาชิกเมื่อเปิดเมนูบ้าน/บ้านไม่มี อสม./อสม. เท่านั้น
- ใช้ shared single-flight สำหรับจำนวนสมาชิก จำกัดการ render ซ้ำเมื่อกดเมนูเร็ว และแสดงสถานะกำลังโหลด/ข้อผิดพลาด
- แสดงคำอธิบายชัดเจนเมื่อสมาชิกในงานบริการเป็น 0 คน และแสดงข้อผิดพลาดหากโมดูลรายละเอียดบ้านยังไม่พร้อม
- เพิ่ม regression browser test สำหรับหน้าจอจำลอง 320–1024 px, เมนูครบตาม role, card list และ UI render benchmark
- คง Auth, LINE Login, JHCIS read-only และไม่แก้ไขการมอบหมายบ้านใน Cloud
## Cloud v2.0.74 — Phase 2 Mobile Community Completion

- ปรับ Bottom Navigation เป็นโครงสร้างเดียว ใช้ SVG icon จริง ชื่อสั้นบนมือถือ และรองรับ iPhone Safe Area
- เปลี่ยน “ตรวจข้อมูล” และ “ทะเบียน อสม.” ใน Community Workspace จากตารางเลื่อนแนวนอนเป็น Mobile Card List
- บ้านไม่มี อสม. ใช้ชุดข้อมูลบ้านเดียวกับบ้านปกติและผสานจำนวนสมาชิกจาก community_household_cards_v1841 ด้วย UUID ของบ้าน
- เพิ่มปุ่มเปิดบ้าน/สมาชิกจากการ์ดชุมชน โดยคงสิทธิ์ Staff/User และไม่เปลี่ยน volunteer_pid
- จำกัดชุมชนอื่นในหมู่เดียวกันเป็นดูอย่างเดียว และไม่เปิดรายละเอียดประชากรเกินสิทธิ์
- เพิ่ม community-workspace-v2074.mjs เป็น presentation helper เพื่อลดการซ้ำของ DOM/render logic
## Cloud v2.0.59 — Phase 2I Navigation & Session Resilience

- ผูกเมนู Portal กับ URL `?view=...`; การกดเมนูสร้าง browser history และ Back/Forward คืนหน้าที่ถูกต้องโดยไม่ reload ทั้งระบบ
- Refresh/BFCache คืนหน้าล่าสุดเฉพาะเมนูที่ role ปัจจุบันมีสิทธิ์; ถ้า URL ขอหน้าที่ไม่มีสิทธิ์จะกลับ `overview` และแก้ URL ให้ตรง
- Logout ล้าง navigation state กลับ `overview` เพื่อไม่พาสิทธิ์/หน้าจอของ session ก่อนหน้าไปยังการเข้าสู่ระบบครั้งถัดไป
- เพิ่ม shared single-flight session refresh และ proactive refresh เมื่อ token ใกล้หมดอายุ
- เมื่อ bootstrap โปรไฟล์พบ 401/JWT expiry จะ refresh session และ retry การเปิด Portal เพียง 1 ครั้ง; permission error จริงยังคงแสดง ACCESS ERROR
- รองรับ `TOKEN_REFRESHED`, `popstate` และ `pageshow` เพื่อให้ session/navigation เสถียรบน mobile browser และ browser Back/Forward cache

## Cloud v2.0.45 — Telegram Security & New House Alerts

- แจ้งผู้ดูแลผ่าน Telegram เมื่อมีการเพิ่มบ้านเลขที่ใหม่จากระบบภาคสนาม โดยส่งเฉพาะบ้านเลขที่ หมู่ และชุมชนสำหรับตรวจสอบ
- เปลี่ยนการเข้าสู่ระบบด้วยรหัสผ่านให้ผ่าน Edge Function ที่ไม่บันทึกรหัสผ่าน และแจ้ง Telegram เมื่อบัญชี Cloud กรอกรหัสผิดตั้งแต่ครั้งที่ 3 ภายใน 10 นาที
- เก็บตัวนับความปลอดภัยเป็น HMAC เท่านั้น ไม่เก็บชื่อเข้าสู่ระบบหรือ IP แบบอ่านกลับได้ และล้างตัวนับเมื่อเข้าสู่ระบบสำเร็จ

## Cloud v2.0.44 — Work Page Deferred Profile Assets

- ให้หน้า “ผลงาน” แสดง report snapshot และ assignment summary ก่อนข้อมูลโปรไฟล์ อสม. ที่ไม่จำเป็นต่อการตัดสินใจหลัก
- เลื่อน `volunteer_registry_profiles_v2` ออกจาก critical navigation path ของหน้า Work สำหรับ user/staff เมื่อยังไม่มี cache
- โหลดรูป อสม. จาก Storage เมื่อเปิดโปรไฟล์ หรือหลังหน้า Work ว่างจากงานหลักแล้ว; signed URL ยังคง cache 25 นาที
- ยกเลิก deferred profile/photo request อัตโนมัติเมื่อผู้ใช้ออกจากหน้า Work เพื่อลด request ที่ไม่จำเป็น
- จัด cache key ของ config/auth/LINE/app ให้เป็น release เดียวกันเพื่อลดการใช้โมดูลค้างจากรุ่นก่อน

## Cloud v2.0.43 — Household Residence & Member Workflow

- Staff เห็นปุ่มเพิ่มบ้านและใช้โควตาจาก `house_add_quota` ตามสิทธิ์จริง
- แยกสถานะสมาชิกบ้านเป็น ติดต่อไม่ได้ / ออกจากพื้นที่ / แจ้งย้ายทะเบียน โดยไม่ลบสมาชิกออกจากทะเบียนบ้านทันที
- เพิ่มสมาชิกใหม่ด้วยข้อมูลขั้นต่ำ CID 13 หลัก + ชื่อ + นามสกุล + วันเกิด พร้อมตรวจ checksum และป้องกันสร้างคนซ้ำ
- คำขอสมาชิกใหม่รอ Staff/Admin ตรวจ; เมื่อจับคู่ JHCIS สำเร็จจะแสดง `source_pcucode + PID` แทนการใช้ CID เป็นตัวระบุงานประจำ
- ใช้ migration `20260915060000_household_residence_member_v2043.sql`; JHCIS ยังคง read-only
- ปรับเลข Release หน้า Cloud และ cache key หลักเป็น v2.0.43

## Cloud v2.0.33 — Stabilization & Validation

- เตือนก่อนคัดกรองซ้ำ โดยแยกกรณีมีผลของวันนี้ และบันทึกเป็นประวัติรายการใหม่เสมอ
- Staff สลับดู “ของฉัน / ราย อสม. / ชุมชนของฉัน” โดยเซิร์ฟเวอร์ตรวจว่า อสม. อยู่ในชุมชนเดียวกัน
- แยกผู้รับผิดชอบ, Staff ดูแลแทน และคิวไม่ทราบชุมชนสำหรับ Admin พร้อมสาเหตุที่ตรวจสอบได้
- แบ่งรายการคัดกรองและรายการงานครั้งละ 50 ราย ยกเลิกคำขอเก่าเมื่อเปลี่ยนตัวกรอง และคง snapshot สำหรับ Dashboard
- เพิ่มดัชนีเฉพาะเส้นทางค้นหาชุมชนจากผล EXPLAIN โดยไม่เขียนกลับ JHCIS และไม่เปลี่ยนผู้รับผิดชอบอัตโนมัติ

## Cloud v2.0.31 — Fast report snapshots
- Dashboard และศูนย์ติดตามงานอ่านผลสรุปจาก snapshot ตามสิทธิ์ แทนการ `count/sum` สดทุกครั้ง
- สร้างข้อมูลรุ่นใหม่แล้วสลับใช้งานแบบ atomic จึงไม่มีช่วงตารางว่างระหว่างประมวลผล
- อัปเดตอัตโนมัติภายใน 5 นาทีเมื่อข้อมูลเปลี่ยน และประมวลผลเต็มเวลา 00:05 น. (เวลาไทย)
- เพิ่มปุ่มประมวลผลตัวเลขสรุปสำหรับ Admin พร้อมเวลาอ้างอิงบนหน้าจอ
- ใช้ Auth/PID/บ้านชุดเดิม, RLS แยกขอบเขต user/staff/admin และ JHCIS ยังเป็น read-only

## Cloud v2.0.30 — Concurrent field stability
- เป้าหมายคัดกรองภาคสนามอ่านจาก denormalized cache ผ่าน explicit-scope RPC แทน nested RLS view
- User bootstrap ลด request ที่ไม่จำเป็น และงานสุขภาพไม่โหลด Dashboard summary พร้อมรายชื่อ
- History/หลังบันทึกถูก stagger เพื่อลด concurrent spike; timeout ของ target RPC retry แบบ jitter จำกัดครั้ง
- Cloud sync และ Admin target changes refresh target cache อัตโนมัติ

## v2.0.29
- Warn before opening an NCD screening when the person already has a recorded screening date.
- Show the latest screening date in Thai format and ask whether the user wants to screen again.
- Cancelling the warning keeps the prior result intact and does not open a new NCD form; elderly same-day flow to 9 domains remains unaffected.

## v2.0.27
- Health now opens the precomputed target list by default on every entry; User/Staff cannot fall through to the unrestricted all-population filter.
- Care Dashboard age-group shortcuts use the Admin-enabled target worklist instead of bypassing target configuration.
- With default settings, people under 35 stay hidden until Admin explicitly enables their age group.

## v2.0.26
- Population target aligned to JHCIS typelive 1/3 + nation 99.
- Default field list uses precomputed age 35+ targets for fast mobile response.
- Admin can enable/disable 0-5, 6-14 and 15-34 target groups; age 35+ remains always enabled.
- Added slim target worklist to avoid heavy history joins on first load.

## v2.0.25
- กำหนดนิยามประชากร operational กลางของระบบเป็น JHCIS `person.typelive` = 1 หรือ 3 เท่านั้น
- ปรับ Health Worklist, NCD base eligibility, Field Work และ Screening Plan ให้ใช้ฐานประชากรเดียวกัน
- ล้าง Screening Plan ของ type อื่นและ pre-compute ใหม่เฉพาะ type 1/3; การตรวจสอบสถานะอยู่จริงยังเป็นชั้น review แยก
- ปรับ Local Health Sync ให้รอบถัดไปคงนิยาม type 1/3 และไม่เพิ่มเงื่อนไขสัญชาติ/หมู่บ้านเข้าในตัวหารประชากรโดยอัตโนมัติ

## v2.0.24
- ปรับหน้าคัดกรองผู้สูงอายุ 9 ด้านบน iPhone ให้ทุกส่วนอยู่ภายในกรอบจอ ไม่เกิด horizontal overflow
- เปลี่ยนปุ่มขั้นตอน 1–9 บนมือถือเป็น grid 5+4 พร้อมบังคับข้อความ กล่องคำถาม และปุ่ม ก่อนหน้า/ถัดไป ให้ย่อและขึ้นบรรทัดใน viewport
- ปรับหน้าเลือกประชากรคัดกรองให้โหลดรายชื่อเป้าหมายก่อน โดยไม่รอสรุป Dashboard และประวัติการคัดกรอง
- ย้ายข้อมูลสรุปและประวัติให้โหลดตามหลังแบบ background เพื่อลดเวลารอก่อนเริ่มงานภาคสนาม

## v2.0.23
- เพิ่ม Screening Plan แบบ pre-compute เพื่อเตรียมกลุ่มอายุและ route ของประชากรไว้ก่อนใช้งานภาคสนาม
- แตะรายชื่อแล้วเปิดแบบคัดกรองจาก worklist ที่เตรียมไว้ทันที โดยไม่สร้าง screening session เพียงเพราะเปิดดู
- สร้าง session แบบ lazy เฉพาะเมื่อเริ่มบันทึก Growth/DSPM/2Q/ผู้สูงอายุ 9 ด้าน และคง server validation ตอนบันทึก
- หลัง Health Sync จะ refresh แผนคัดกรองทั้งชุดหนึ่งครั้ง พร้อม index สำหรับ same-day NCD เพื่อรองรับผู้ใช้พร้อมกันจำนวนมาก

## v2.0.22
- จำกัดข้อความ/ปุ่มโหมดทดสอบและการรีเซ็ตรายบุคคลให้ Admin เท่านั้น ทั้ง UI และฐานข้อมูล
- แยก NCD save ออกจาก post-save dashboard refresh: บันทึกสำเร็จแล้วจะไม่แสดง timeout จากรายงานเป็นข้อผิดพลาดการบันทึก
- รีเฟรชรายชื่อ/ประวัติ/สรุปแบบเบื้องหลังทีละงาน ลด query พร้อมกันหลังบันทึก
- เพิ่มดัชนี health audit และ recent NCD สำหรับเส้นทางบันทึก/รีเฟรชที่พบบ่อย

## v2.0.21
- ซ่อม View health_person_worklist_active_v1847 ให้มี has_cvd/cvd_population_eligible และ reload PostgREST schema
- ปรับ Health worklist fallback ให้เลือกคอลัมน์ตาม View รุ่นจริง ไม่เกิด column does not exist ซ้ำ
- fallback เฉพาะ schema/relation errors เพื่อไม่ซ่อน network หรือ permission errors
- อัปเดต footer/version note ให้ตรงกับ Cloud รุ่นปัจจุบัน

## v2.0.20
- Add a single Staff-only performance scope selector: “ผลงานของฉัน” and “ผลงานชุมชน”.
- Synchronize the selected scope across health performance, field-work reporting, and the overview care dashboard.
- Keep User fixed to self scope and Admin fixed to all permitted areas; RLS permissions are unchanged.
- Remove the duplicate Staff scope selector inside the field-work reporting block.

## v2.0.19
- Move the health-area summary from the Health menu into the renamed “ผลงาน” menu.
- Make Health open directly at population selection and the screening worklist.
- After a successful NCD save, close the form, refresh the worklist, scroll to the remaining people, and focus the next screening action.
- Keep risk/urgent feedback visible above the worklist while avoiding a blocking post-save dialog during field work.

## v2.0.18
- Compact the mobile LINE login area so buttons stay balanced and labels do not wrap awkwardly.
- Shorten the three LINE choices to “เปิดแอป LINE”, “LINE ผ่านเว็บ”, and “LINE เดิม (LINE OA)”.
- Reduce duplicated guidance and spacing while preserving OAuth, web fallback, legacy LINE OA, and normal login behavior.
- Keep all three LINE methods available without changing authentication logic.

## v2.0.17
- Add an explicit “ใช้ระบบ LINE เดิม” option alongside LINE app and LINE web login.
- Preserve the existing LINE OA LOGIN-code flow as a user-selectable fallback, not only an automatic emergency fallback.
- Safely switch from prepared OAuth UI to the legacy LINE OA flow without leaving a stale OAuth browser state.
- Keep normal username/password login unchanged.

## v2.0.16
- Improve iOS Safari guidance when LINE Universal Link does not hand off to the LINE app.
- Make the web-login fallback more explicit: “ใช้ LINE ผ่านเว็บแทน (หากแอปไม่เปิด)”.
- Keep Android/PC flows and existing OAuth fallback behavior unchanged.

## v2.0.15
- Harden LINE Login across iOS, Android, LINE in-app browser, and common external/in-app browsers.
- Keep the primary user-tap authorization link for Universal Links / App Links; do not use JavaScript redirect for app handoff.
- Add a mobile "use LINE on the web" fallback using disable_auto_login=true for environments where app handoff or auto login fails.
- Detect common constrained in-app browsers and show Safari/Chrome guidance without blocking login.
- Recreate a fresh OAuth transaction after cancel, browser failure, expired browser state, or session-claim failure.
- Keep normal username/password login and LINE OA LOGIN-code fallback available.

## v2.0.14
- Improve smartphone LINE Login: pre-create the OAuth transaction, then let the user tap the LINE authorization link directly so iOS Universal Links / Android App Links can open the installed LINE app when supported.
- Remove JavaScript redirect to the LINE authorization URL from the normal login path.
- Keep PC LINE Login/QR, normal username/password login, and LINE OA device-code fallback unchanged.

## v2.0.13
- Add Admin LINE Login readiness/settings panel without exposing Channel Secret to the browser.
- Report presence-only status for LINE Login Channel ID/Secret and the callback URL.
- Keep normal login and LINE OA LOGIN-code fallback while one-tap OAuth is not configured.
- Allow the known production app origin to reach the fallback flow even before APP_BASE_URL is stored as an Edge Secret.

## v2.0.12
- Add one-tap LINE Login through LINE Login OAuth/OpenID Connect for users already linked to OSM-PHC.
- Keep Supabase Auth/profile as the authorization source; LINE identity only maps to an existing active user_line_links record.
- Use a short-lived state/nonce/browser-secret exchange; raw LINE user ID never returns to the browser.
- Keep the existing LINE OA LOGIN code flow as an automatic fallback until LINE Login channel credentials are configured.

## v2.0.11
- Restore defensive previous NCD screening fallback so JHCIS/J-Report previous measurements remain visible when the worklist projection is missing them.
- Keep the previous-body reuse action for height, weight and waist only; BP/glucose are never auto-reused.
- Move NCD save action to the physical end of the form (non-sticky) to stop covering mobile working space.
- Disable NCD save until all required measurement/behavior fields are complete; 2Q remains optional.


## v2.0.10
- Fix Operation Center panel scope: “ศูนย์ปฏิบัติการ” is now mounted inside the `ผลงาน/ติดตาม` (`work`) panel only.
- Prevent the Operation Center from leaking across overview/community/volunteer/health tabs by keeping it as a child of the hidden work panel.
- Refresh Operation Center actions when opening `ผลงาน/ติดตาม`; LINE-link guidance now points back to that menu.


## v2.0.9
- Final mobile UI polish before closing field-test phase: keep five bottom-nav labels readable without shrinking below the elder-friendly target.
- Render Field Work & Reporting tables as labeled cards on narrow screens while preserving desktop tables.
- Standardize user-facing LINE wording to “LINE OA ของหน่วยงาน”.
- Raise remaining small touch targets and make elderly 1–9 wizard tabs horizontally scrollable at 48px targets on narrow screens.


## v2.0.8
- Treat every OSM-PHC screening recorded before 2026-10-01 as test-mode work and exclude it from production performance after go-live.
- Show per-person test-reset controls across every age-screening route and the NCD form; preserve JHCIS/J-Report/3Doctor history.
- Archive reset test rows and audit every reset; add an Admin bulk reset preview/action before go-live only.
- Allow pre-go-live test NCD results to unlock same-day elderly 9-domain testing.

## v2.0.7
- Replace the generic elderly 9-domain Normal/Observation form with a mobile 1–9 Community Screening wizard for VHV/Staff/Admin.
- Derive risk server-side from Mini-Cog, TUG/fall history, nutrition, vision, Finger rub, 2Q plus, urinary, ADL and oral-health inputs; VHV no longer chooses risk status directly.
- Auto-create Staff/Admin follow-up for risk results, with red priority for the 2Q-plus suicide-risk item; screening notifications remain in-app and do not use Telegram.
- Preserve per-domain save/resume and a final 9-domain summary.

## v2.0.6
- DSPM remains a simple 5-domain preliminary screen for VHV; abnormal results create staff/admin follow-up automatically and appear in reporting.
- Added admin-controlled optional 15–34 screening campaign with start/end dates and NCD / mental-health toggles.
- Campaign work is excluded from primary Operational Task Completion. NCD campaign is limited to adults 18–34; mental-health 2Q is available 15–34.
## 2.0.5 - 2026-09-12
- Add appointment response controls for linked Admin/Staff/VHV accounts: accept, decline, acknowledge.
- Show the saved appointment response on the overview using the existing Supabase Auth/RLS scope.
- Complete messaging E2E workflow validation for LINE/Telegram transport and privacy guard.

## 2.0.4 - 2026-09-12
- Add version-locked Department of Health child growth/nutrition interpretation from the JHCIS/HDC operational reference tables.
- 0–5 years: W/A + H/A + W/H; 6–14 years: H/A + W/H using the DOH 6–19 B.E.2564 reference.
- Keep raw weight/height plus reference version and structured nutrition result for audit/history; do not replace the current DOH reference with BMI-for-age.
- Include interpreted growth fields in Cloud → Local Excel export.

## 2.0.3 - 2026-09-12
- Replace blocking native alerts after child growth/development saves with non-blocking auto-dismiss confirmation.
- Keep clinically relevant development result visible inline after save.
- Child nutrition remains raw-only until an approved growth reference dataset is installed.

# v2.0.2 — 2026-09-12

- Compact mobile bottom navigation into one 5-item row.
- Add one-tap copy button for `LINK XXXXXXXX` when linking LINE accounts.
- Keep the existing 10-minute account-link code lifetime and LINE Login 3-minute approval lifetime unchanged.

# Changelog

## 2.0.1 — 2026-09-12

- เพิ่มการเชื่อม LINE สำหรับบัญชี admin โดยใช้ workflow เดียวกับ user/staff
- เพิ่ม LINE Login แบบรหัสใช้ครั้งเดียว 3 นาที สำหรับบัญชีที่เชื่อม LINE OA ของหน่วยงาน ไว้แล้ว; Supabase Auth/RLS ยังคงเป็นแหล่งยืนยันตัวตนหลัก
- เพิ่ม LINE webhook รองรับ `LOGIN XXXXXXXX` และคง `LINK XXXXXXXX` สำหรับเชื่อมบัญชี
- เพิ่ม LINE dispatch worker อัตโนมัติทุก 5 นาที และ health check สำหรับ Channel access token/Webhook
- ไม่เก็บ LINE user ID ดิบใน browser และไม่ใช้ LINE user ID เป็นรหัสผ่าน

## 2.0.0 — 2026-09-12

- เพิ่ม Field Work & Reporting Center สำหรับ user / staff / admin พร้อม drill-down งานจากภาพรวม → ชุมชน → อสม. → รายบุคคล
- เพิ่ม Unified Work View ครอบคลุม Growth, Child Development, NCD และ Elderly 9 domains พร้อมสถานะ due / partial / complete
- แยก Operational Task Completion ออกจาก Follow-up Closure เพื่อไม่ลดคะแนน อสม. ที่พบความเสี่ยงมาก
- เพิ่มงานติดตาม open / in_progress / done พร้อม resolution note และ Audit log
- เพิ่มส่งออก Excel หลายชีตจาก Cloud ตามขอบเขตสิทธิ์ โดยไม่ส่งออก CID, HN, เบอร์โทร, ที่อยู่ หรือ LINE ID
- เพิ่ม export views สำหรับ Local Reporting เพื่อใช้ Cloud → Local รายงานโดยไม่เขียนกลับ JHCIS

## 1.9.0 — 2026-09-12

- เพิ่ม workflow “แจ้งเพิ่มสมาชิกบ้าน” พร้อม validation ฝั่ง browser + RPC, Thai CID checksum, masked display, encrypted storage, keyed hash, duplicate checks, Admin review และ audit trail
- เพิ่ม Notification Center กลาง และ Telegram Admin outbox; ไม่มี Bot Token/secret ใน frontend
- เพิ่ม LINE account linkage ด้วย one-time code, signed webhook, individual/broadcast queue, custom groups, appointment support และ delivery status
- เพิ่ม age-based screening route: 0–5 Growth + Development, 6–14 Growth, 15–34 reserved, 35–59 NCD, 60+ NCD ก่อน Elderly 9 domains
- เพิ่ม Growth history โดยเก็บค่าดิบก่อน; ยังไม่ตีความภาวะโภชนาการจนกว่าจะติดตั้ง reference tables ที่อนุมัติ
- เพิ่ม developmental screening 5 domains แบบ Normal / Observation / Not assessed และ follow-up เมื่อพบข้อสังเกต
- เพิ่ม Elderly 9-domain screening แบบ partial save / resume และ follow-up worklist
- เพิ่ม Admin Action Center summary สำหรับ member requests, LINE และ notifications
- รักษา JHCIS เป็น read-only source; pending member request ไม่ถูกนับใน population/KPI
- ปรับ Cloud UI version เป็น 1.9.0 และเพิ่ม mobile-first controls

### Required server configuration

- Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_IDS`, `APP_BASE_URL`
- LINE: `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN`, `APP_BASE_URL`
- Supabase Edge Functions use server-provided `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; service-role key must never be exposed in frontend
# 2026-10-06 — Elderly 9-domain basic health gate v2140

- ผู้สูงอายุที่มีทั้ง DM และ HT ต้องบันทึกส่วนสูง น้ำหนัก รอบเอว ความดัน ชีพจร อัตราหายใจ และอุณหภูมิที่วัดวันนี้ ก่อนเริ่มคัดกรอง 9 ด้าน
- แสดงค่าตรวจครั้งก่อนเพื่อเทียบเท่านั้น ไม่เติมแทนค่าปัจจุบันอัตโนมัติ และเตือนให้ทบทวนค่าผิดปกติก่อนยืนยัน
- ผู้ที่ไม่ได้มีทั้งสองโรคยังใช้ข้อมูลตรวจร่างกายจาก NCD Screening เดิมได้
- เพิ่ม RLS, RPC ที่ตรวจสิทธิ์ และ trigger ป้องกันการข้ามขั้นตอนจากหลายเครื่องหรือการเรียก API โดยตรง

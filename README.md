# ChronoDesk Pro v5.0
<p style = "red" > A Swiss-grid Hackathon Command Center, Multi-Phase Engine, Live Timetable & Always-On Desktop HUD built with HTML, CSS, and Vanilla JavaScript</p>

## Features Included
- **9 Live Clock Faces (`C`):** Swiss Chrono, Bauhaus Analog, Split-Flap, Telemetry Orbital, Liquid, Retro Flip, Zen, Nixie Glow, and Neon Pulse.
- **Timezone Switcher:** Local, IST (`Asia/Kolkata`), UTC, EST/EDT, and CET/CEST.
- **Sound Alerts:** Optional, longer and more audible bell-like chimes for schedule alerts and sprint completion, with compact controls, a louder 80% default volume, persistent volume, and a test preview that works while alerts are off.
- **Multi-Phase Hackathon Engine:** Step through Ideation, Core Build Sprint, Integration & QA, Submission Lock, and Pitch & Live Demo; edit each phase’s title, rule, and local-coach recommendations, saved with the current profile. The offline Local AI Phase Coach uses local phase, checklist, team, and schedule data; it does not call an AI service or send that data elsewhere.
- **Submission Readiness Gate:** Interactive deliverable checklist with live completion counter.
- **Team Track & Blocker Board:** Add tracks, cycle status (`Building`, `Testing`, `Blocked`, `Done`), and flag blockers.
- **Schedule Diagnostics:** Automatic detection of overlapping blocks and tight (<10 min) transition buffers.
- **GitHub & Commit Velocity Sync:** Compare a repository's latest 7-day commit count with the previous week, view a 14-day activity chart, and open recent commits. Public repositories work without credentials; private repositories require a GitHub token with read-only Contents access. The token is sent directly to GitHub and is never persisted.
- **Stage Mode (`S`) & Compact HUD (`W`):** High-contrast projector layout with live/up-next status, event progress, and a screen wake lock where supported. The lock is released while the app is hidden and reacquired when visible again; device power policies or manual locking may still override it. Also includes a compact bottom-right desktop HUD.
- **Spring-Following Pointer Accent:** A subtle cursor-following ring uses spring motion on mouse input and stays disabled on touch devices.
- **Cursor-Reactive Grid Background:** A subtle square grid spans the page and header; the hovered cell glows most brightly in the header, with a gentler glow across the page and a soft trail in blue, purple, green, and cyan. It adapts to both themes and does not intercept controls or scrolling.
- **Mobile Motion Glow Cursor:** Touch devices can enable an orientation-controlled glow with an explicit permission tap; touch remains available as a fallback, and sensor animation pauses when the page is hidden.
- **Scroll-Driven SVG Traces:** Mirrored progress lines draw in both page gutters as you scroll; hidden on mobile and for reduced-motion preferences.
- **Interactive 3D Wireframe:** Pointer position anywhere in the viewport rotates the glowing wireframe in the open top-right panel and as a subdued Stage Mode background; the dashboard panel hides on narrower screens.
- **Photo Schedule Extraction:** Run English OCR locally in the browser, review detected events, then add selected dates and events to the timetable. Dates without a time become all-day entries; the image itself is never uploaded.
- **`.ICS` Import & Export:** Import and export calendar events, including all-day dates, UTC or time-zone-based times, and duplicate-safe re-imports.
- **Unstop & MLH Gmail Export:** Use the optional Google Apps Script in `apps-script/UnstopMlhGmailExport.gs` to find registration emails, extract clear event names and dates, and update a Drive `.ics` file for ChronoDesk.
- **Profiles & Supabase Sync:** Keep separate browser-local profiles or sign in with GitHub through Supabase to sync timetable entries across devices, including realtime updates.
- **Hack workspace:** Open the **Hack** modal for registration-closing reminders, locally saved milestone plans, AI roadmaps, PDF rule extraction, private team workspaces, team roles, activity, progress, and member contribution records.
- **Installable PWA:** Install ChronoDesk from a supported browser and reopen the cached app shell when offline.

### Local profiles
Use the profile control in the top bar to create, edit, switch, or sign out of a local profile. Avatar images are center-cropped and resized in the browser; local profile photos, schedules, and preferences are stored in that browser's local storage. Existing ChronoDesk data is migrated into a default local profile.

Local profiles are only a convenience for separating workspaces on one browser. For authenticated access and timetable sync across devices, configure Supabase below. While signed in, the Supabase account profile syncs entries; switching to a different local profile pauses cloud sync for that profile. Preferences and avatars remain local.

### Progressive Web App
Serve ChronoDesk from HTTPS (GitHub Pages works) or `http://localhost`; opening `index.html` as a `file://` URL cannot install a service worker. On supported browsers, choose **Install app** when it appears. On iPhone or iPad, use Safari's **Share → Add to Home Screen**.

After the first successful online load, the service worker caches the app shell and same-origin assets for offline reopening. Locally stored profiles and plans remain available offline; Supabase sign-in, cloud sync, private teams, AI requests, and CDN-hosted tools such as PDF extraction still require a network connection.

### Hack workspace setup
Preparation plans are saved in the current browser profile. Registration reminders are added to the timetable and pinned radar; browser notifications require permission, and ChronoDesk must be open when the reminder is due.

Private teams and AI tools require a signed-in Supabase account. Apply `supabase/migrations/20261206120000_hack_workspace.sql` to the Supabase project (for example, link the project with the Supabase CLI and run `supabase db push`). The migration creates team tables, membership-based row-level security, expiring invite codes, and activity logging.

To enable AI Roadmap and PDF Rule Extractor, set `OPENAI_API_KEY` as a Supabase Edge Function secret, then deploy `supabase/functions/hack-ai` with `supabase functions deploy hack-ai`. The key stays server-side, and each signed-in user is limited to 20 AI requests per UTC day. PDFs are parsed in the browser; only extracted text is sent to OpenAI, and only after selecting **Extract rules with AI**. Verify extracted dates and requirements against the original rules document.


The script searches up to 730 days of mail from Unstop and MLH. It exports only emails with a recognizable event title and date; unclear matches are skipped and counted in the Apps Script execution log. Registration dates are represented as all-day events. It stores event titles, dates, source, and email subject in the calendar file, not the email body. ChronoDesk skips events already imported from the same calendar UID. Recurring calendar events are not expanded.


### <img src="https://img.shields.io/badge/TRY DEMO-link-red">  https://amitjustfiles11.github.io/CHRONODESK-PRO/ ✅
<p align="center">   <img src="https://commons.wikimedia.org/wiki/Special:Redirect/file/Clock.gif" width="180" alt="Animated Clock"> </p>

<h3 align="center">Keep your important event secure </h3>

<p align="center">
  A modern desktop-inspired  experience.
</p><p align="center">
  <img src="https://img.shields.io/badge/Status-Active-success">
  <img src="https://img.shields.io/badge/HTML-5-orange">
  <img src="https://img.shields.io/badge/CSS-3-blue">
  <img src="https://img.shields.io/badge/JavaScript-Vanilla-yellow">
</p>



# ChronoDesk Pro v4.0

A Swiss-grid Hackathon Command Center, Multi-Phase Engine, Live Timetable & Always-On Desktop HUD built with HTML, CSS, and Vanilla JavaScript.

## Features Included
- **4 Live Clock Faces (`C`):** Swiss Chrono, Bauhaus Analog, Split-Flap, and Telemetry Orbital.
- **Timezone Switcher:** Local, IST (`Asia/Kolkata`), UTC, EST/EDT, and CET/CEST.
- **Sound Alerts:** Optional, longer and more audible bell-like chimes for schedule alerts and sprint completion, with compact controls, a louder 80% default volume, persistent volume, and a test preview that works while alerts are off.
- **Multi-Phase Hackathon Engine:** Step through Ideation, Core Build Sprint, Integration & QA, Submission Lock, and Pitch & Live Demo with phase rules.
- **Submission Readiness Gate:** Interactive deliverable checklist with live completion counter.
- **Team Track & Blocker Board:** Add tracks, cycle status (`Building`, `Testing`, `Blocked`, `Done`), and flag blockers.
- **Schedule Diagnostics:** Automatic detection of overlapping blocks and tight (<10 min) transition buffers.
- **GitHub & Commit Velocity Sync:** Compare a repository's latest 7-day commit count with the previous week, view a 14-day activity chart, and open recent commits. Public repositories work without credentials; private repositories require a GitHub token with read-only Contents access. The token is sent directly to GitHub and is never persisted.
- **Stage Mode (`S`) & Compact HUD (`W`):** High-contrast projector layout with live/up-next status and event progress, plus a compact bottom-right desktop HUD.
- **Scroll-Driven SVG Traces:** Mirrored progress lines draw in both page gutters as you scroll; hidden on mobile and for reduced-motion preferences.
- **Interactive 3D Wireframe:** Pointer position anywhere in the viewport rotates the glowing wireframe in the open top-right panel and as a subdued Stage Mode background; the dashboard panel hides on narrower screens.
- **Photo Schedule Extraction:** Run English OCR locally in the browser, review detected events, then add selected dates and events to the timetable. Dates without a time become all-day entries; the image itself is never uploaded.
- **`.ICS` Import & Export:** Import and export calendar events, including all-day dates, UTC or time-zone-based times, and duplicate-safe re-imports.
- **Unstop & MLH Gmail Export:** Use the optional Google Apps Script in `apps-script/UnstopMlhGmailExport.gs` to find registration emails, extract clear event names and dates, and update a Drive `.ics` file for ChronoDesk.
- **Profiles & Supabase Sync:** Keep separate browser-local profiles or sign in with GitHub through Supabase to sync timetable entries across devices, including realtime updates.

### Local profiles
Use the profile control in the top bar to create, edit, switch, or sign out of a local profile. Avatar images are center-cropped and resized in the browser; local profile photos, schedules, and preferences are stored in that browser's local storage. Existing ChronoDesk data is migrated into a default local profile.

Local profiles are only a convenience for separating workspaces on one browser. For authenticated access and timetable sync across devices, configure Supabase below. While signed in, the Supabase account profile syncs entries; switching to a different local profile pauses cloud sync for that profile. Preferences and avatars remain local.

### Supabase authentication and timetable sync
1. `app.js` is configured with this project's URL and publishable key. If you use another Supabase project, replace both values with that project's URL and publishable/anon key. These browser values are public; never put a service-role key in the app.
2. In Supabase **Authentication → Sign In / Providers**, enable GitHub and enter the GitHub OAuth app's client ID and secret. In the GitHub OAuth app settings, set its **Authorization callback URL** to `https://emjceqwmugyxmvduwdjh.supabase.co/auth/v1/callback`. Add your deployed app URL (and local HTTP development URL, if used) to Supabase's **Authentication → URL Configuration** redirect allow list. For local testing, serve this folder over HTTP (for example, `python3 -m http.server 8000`) and allow `http://localhost:8000/**`; OAuth will not work when opening `index.html` directly as a `file://` URL.
3. Run this SQL in the Supabase SQL Editor:

   ```sql
   create table if not exists public.entries (
     id text primary key,
     user_id uuid not null references auth.users(id) on delete cascade,
     title text not null,
     category text not null default 'Personal',
     start_time timestamptz not null,
     end_time timestamptz not null,
     alert_minutes integer not null default 15,
     notes text not null default '',
     pinned boolean not null default false,
     done boolean not null default false,
     all_day boolean not null default false,
     all_day_date date
   );

   alter table public.entries enable row level security;

   create policy "Users can manage their own entries"
     on public.entries for all to authenticated
     using (auth.uid() = user_id)
     with check (auth.uid() = user_id);

   grant select, insert, update, delete on public.entries to authenticated;
   ```

4. In Supabase **Database → Publications**, enable `entries` for the `supabase_realtime` publication so open ChronoDesk tabs receive live changes.
5. Reload ChronoDesk and choose **Continue with GitHub** in the profile dialog. The first sign-in creates a local account profile: if Supabase already has entries, those replace the account profile's local schedule; otherwise the current local schedule is uploaded. Later changes, deletions, and realtime updates sync automatically. Signing out of Supabase leaves the local account profile and its cached data in this browser.

The Supabase URL and publishable/anon key are intended for browser use. Row-level security is essential: it ensures authenticated users can only read and modify rows whose `user_id` matches their Supabase account.

### Export Unstop and MLH registrations from Gmail
1. Open [script.google.com](https://script.google.com/) and create a project.
2. Copy the contents of `apps-script/UnstopMlhGmailExport.gs` into the project and save.
3. Run `exportUnstopMlhRegistrationsToChronoDesk` once. Review and approve the requested Gmail read and Google Drive file permissions.
4. Open the `ChronoDesk-Gmail-Registrations.ics` file created in Drive, download it, then use **Import .ICS** in ChronoDesk.
5. To refresh the Drive file automatically every six hours, run `installChronoDeskExportTrigger`. Run `removeChronoDeskExportTriggers` to stop automatic exports.

The script searches up to 730 days of mail from Unstop and MLH. It exports only emails with a recognizable event title and date; unclear matches are skipped and counted in the Apps Script execution log. Registration dates are represented as all-day events. It stores event titles, dates, source, and email subject in the calendar file, not the email body. ChronoDesk skips events already imported from the same calendar UID. Recurring calendar events are not expanded.

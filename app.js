const STORAGE_KEY = "chronodesk_pro_entries_v2";
const PREFS_KEY = "chronodesk_pro_prefs_v2";
const PROFILE_STATE_KEY = "chronodesk_pro_profiles_v1";
const SUPABASE_URL = "https://emjceqwmugyxmvduwdjh.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_7F2AYWxMNjonPlrW7CLg8Q_7L1KSKtJ";
const supabaseConfigured = Boolean(
  window.supabase?.createClient &&
  !SUPABASE_URL.includes("YOUR_PROJECT_ID") &&
  !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY")
);
const supabaseClient = supabaseConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const PHASES = [
  {
    name: "Ideation & Scope",
    rule: "Lock core problem statement, MVP scope, and system architecture before writing production code.",
    coachActions: [
      "Name the target user, core problem, and one measurable success signal.",
      "Keep the MVP to a single demoable path and record key architecture decisions."
    ]
  },
  {
    name: "Core Build Sprint",
    rule: "Ship working end-to-end flows in focused blocks; commit frequently and unblock dependencies early.",
    coachActions: [
      "Finish one end-to-end user flow before expanding the feature list.",
      "Keep work in small commits and make each active task’s owner explicit."
    ]
  },
  {
    name: "Integration & QA",
    rule: "Connect frontend, backend/AI, and edge cases; run smoke tests and stabilize demo environment.",
    coachActions: [
      "Run a smoke test across the full integrated flow, including one failure path.",
      "Verify the demo environment and retest after each integration fix."
    ]
  },
  {
    name: "Submission Lock",
    rule: "Verify repository access, live demo link, pitch deck, and submission form before freeze.",
    coachActions: [
      "Freeze feature work and verify the repository, demo, deck, and submission portal.",
      "Assign one person to complete and confirm the final submission."
    ]
  },
  {
    name: "Pitch & Live Demo",
    rule: "Rehearse concise 3-minute narrative, lead with live impact, and prepare Q&A answers.",
    coachActions: [
      "Rehearse the three-minute story and live demo from a clean start.",
      "Prepare concise answers for likely questions and a backup demo path."
    ]
  }
];

const DEFAULT_ENTRIES = [
  {
    id: "seed-1",
    title: "Hackathon Prototype Sprint & Architecture",
    category: "Hackathon",
    start: new Date(Date.now() - 20 * 60000).toISOString(),
    end: new Date(Date.now() + 70 * 60000).toISOString(),
    alertMinutes: 15,
    notes: "Finalize API endpoints and live demo flow",
    pinned: true,
    done: false
  },
  {
    id: "seed-2",
    title: "Graphs & Dynamic Programming Practice",
    category: "Coding / DSA",
    start: new Date(Date.now() + 2 * 3600000).toISOString(),
    end: new Date(Date.now() + 3.5 * 3600000).toISOString(),
    alertMinutes: 15,
    notes: "Solve 4 medium-hard problems",
    pinned: false,
    done: false
  },
  {
    id: "seed-3",
    title: "Final Pitch Deck & Submission Lock",
    category: "Deadline",
    start: new Date(Date.now() + 26 * 3600000).toISOString(),
    end: new Date(Date.now() + 27 * 3600000).toISOString(),
    alertMinutes: 60,
    notes: "Verify submission portal before deadline",
    pinned: true,
    done: false
  }
];

const DEFAULT_CHECKLIST = [
  { id: "c1", label: "Public/accessible GitHub repository & README", checked: true },
  { id: "c2", label: "Working live demo or local run instructions", checked: false },
  { id: "c3", label: "Pitch deck / architecture slide summary", checked: false },
  { id: "c4", label: "2–3 min demo walkthrough video / script", checked: false },
  { id: "c5", label: "Final submission form verified before lock", checked: false }
];

const DEFAULT_ROLES = [
  { id: "r1", owner: "Frontend & HUD", task: "Bento dashboard & live clock faces", state: "Building" },
  { id: "r2", owner: "Core Logic & AI", task: "Phase engine, conflict rules & alerts", state: "Testing" },
  { id: "r3", owner: "Pitch & Demo", task: "Slide deck & live walkthrough script", state: "Building" }
];

let profileState = loadProfileState();
let profiles = profileState.profiles;
let activeProfile = profiles.find((profile) => profile.id === profileState.activeId) || null;
let entries = loadEntries();
let prefs = loadPrefs();
let activeFilter = "all";
let searchQuery = "";
let phaseCoachAnalyzed = false;
let sprintSeconds = (prefs.sprintMinutes || 25) * 60;
let sprintRunning = false;
let sprintInterval = null;
let stageWakeLock = null;
let stageWakeLockRequestId = 0;
let stageWakeLockRequestPending = false;
let githubSyncController = null;
let supabaseUser = null;
let githubOAuthEnabled = null;
let supabaseChannel = null;
let cloudSyncQueue = Promise.resolve();
let lastSavedEntries = null;
let cloudProfileLoadId = null;
let cloudProfileReadyUserId = null;
let soundContext = null;
let soundUnavailableMessage = "";
let profileFormAvatar = "";
let profileFormTargetId = null;
let hackTeams = [];
let hackSelectedTeamId = "";
let hackLoadedUserId = null;
let hackTeamMembers = [];
let hackTeamTracks = [];
let hackTeamActivity = [];
let hackTeamContributions = [];
let hackContributionTotal = 0;
let hackPdfText = "";
let pdfJsPromise = null;
const notifiedKeys = new Set();

const el = (id) => document.getElementById(id);

function setClockSettingsOpen(open) {
  const settings = el("clockSettings");
  const toggle = el("clockSettingsToggle");
  const menu = el("clockSettingsMenu");
  settings.classList.toggle("is-open", open);
  toggle.setAttribute("aria-expanded", String(open));
  menu.setAttribute("aria-hidden", String(!open));
  menu.inert = !open;
}

function updateClockSettingsSummary() {
  const clockFace = el("clockFaceSelect");
  const timezone = el("tzSelect");
  const clockFaceLabel = clockFace.selectedOptions[0]?.textContent || "Swiss Chrono";
  const timezoneLabel = timezone.selectedOptions[0]?.textContent || "Local Time";
  el("clockSettingsSummary").textContent = `${clockFaceLabel} · ${timezoneLabel}`;
}

function profileStorageKey(key, profile = activeProfile) {
  if (!profile) throw new Error("Choose a local profile before saving ChronoDesk data.");
  return `${key}__${profile.id}`;
}

function loadProfileState() {
  const raw = localStorage.getItem(PROFILE_STATE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      const storedProfiles = Array.isArray(parsed.profiles) ? parsed.profiles : [];
      const validProfiles = storedProfiles
        .filter((profile) => profile && /^[a-zA-Z0-9_-]{1,80}$/.test(profile.id) && typeof profile.name === "string")
        .map((profile) => ({
          id: profile.id,
          name: profile.name.trim().slice(0, 40) || "My Profile",
          avatar: typeof profile.avatar === "string" && /^data:image\/(?:jpeg|png|webp);base64,/i.test(profile.avatar)
            ? profile.avatar
            : ""
        }));
      const activeId = validProfiles.some((profile) => profile.id === parsed.activeId) ? parsed.activeId : null;
      return { profiles: validProfiles, activeId };
    } catch (error) {
      console.error("Could not read ChronoDesk local profiles:", error);
      return { profiles: [], activeId: null };
    }
  }

  const legacyEntries = localStorage.getItem(STORAGE_KEY);
  const legacyPrefs = localStorage.getItem(PREFS_KEY);
  if (legacyEntries !== null || legacyPrefs !== null) {
    const profile = { id: "local-main", name: "My Profile", avatar: "" };
    if (legacyEntries !== null) localStorage.setItem(profileStorageKey(STORAGE_KEY, profile), legacyEntries);
    if (legacyPrefs !== null) localStorage.setItem(profileStorageKey(PREFS_KEY, profile), legacyPrefs);
    const migratedState = { profiles: [profile], activeId: profile.id };
    localStorage.setItem(PROFILE_STATE_KEY, JSON.stringify(migratedState));
    return migratedState;
  }
  return { profiles: [], activeId: null };
}

function saveProfileState() {
  profileState = { profiles, activeId: activeProfile?.id || null };
  localStorage.setItem(PROFILE_STATE_KEY, JSON.stringify(profileState));
}

function loadEntries() {
  if (!activeProfile) return [...DEFAULT_ENTRIES];
  try {
    const raw = localStorage.getItem(profileStorageKey(STORAGE_KEY));
    if (!raw) return [...DEFAULT_ENTRIES];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...DEFAULT_ENTRIES];
  } catch {
    return [...DEFAULT_ENTRIES];
  }
}

function saveEntries() {
  localStorage.setItem(profileStorageKey(STORAGE_KEY), JSON.stringify(entries));
  queueCloudEntrySync();
}

function isCloudProfileActive(user = supabaseUser) {
  return Boolean(user && activeProfile?.id === `supabase-${user.id}`);
}

function setCloudStatus(message) {
  el("cloudSyncStatus").textContent = message;
}

function setAuthStatus(message) {
  el("authStatus").textContent = message;
  setCloudStatus(message);
}

function setHackTab(tabName) {
  document.querySelectorAll("[data-hack-tab]").forEach((tab) => {
    const active = tab.dataset.hackTab === tabName;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll("[data-hack-panel]").forEach((panel) => {
    panel.classList.toggle("hidden", panel.dataset.hackPanel !== tabName);
  });
}

function openHackWorkspace() {
  el("hackBackdrop").classList.remove("hidden");
  el("appShell").inert = true;
  const today = getLocalDateKey(new Date());
  el("hackPrepDeadline").min = today;
  el("hackRoadmapDeadline").min = today;
  el("hackRegistrationDeadline").min = toLocalInputValue(new Date());
  setHackTab("plan");
  renderHackPlans();
  el("hackCloseBtn").focus();
  void loadHackTeams();
}

function closeHackWorkspace() {
  el("hackBackdrop").classList.add("hidden");
  el("appShell").inert = !el("profileGate").classList.contains("hidden");
  el("hackInviteCodeOutput").textContent = "";
  el("hackInviteOutput").classList.add("hidden");
  el("hackOpenBtn").focus();
}

function getHackPlans() {
  if (!Array.isArray(prefs.hackPlans)) prefs.hackPlans = [];
  return prefs.hackPlans;
}

function renderHackPlans() {
  const plans = getHackPlans();
  const list = el("hackPlanList");
  if (!plans.length) {
    list.innerHTML = `<p class="muted">No preparation plans yet. Create one above to get started.</p>`;
    return;
  }

  list.innerHTML = plans.map((plan) => {
    const milestones = Array.isArray(plan.milestones)
      ? plan.milestones.filter((item) => item && typeof item === "object")
      : [];
    const completeCount = milestones.filter((milestone) => milestone.done).length;
    return `
      <article class="hack-plan-card">
        <div class="hack-plan-head">
          <div>
            <h4>${escapeHtml(plan.title)}</h4>
            <span class="muted">Target ${new Date(plan.deadline).toLocaleDateString()} · ${escapeHtml(String(plan.hoursPerWeek))} hrs/week · ${completeCount}/${milestones.length} done</span>
          </div>
          <button type="button" class="btn btn-ghost compact-btn" data-plan-delete="${escapeHtml(plan.id)}">Delete</button>
        </div>
        <div class="hack-milestones">
          ${milestones.map((milestone) => `
            <label class="hack-milestone ${milestone.done ? "is-done" : ""}">
              <input type="checkbox" data-plan-id="${escapeHtml(plan.id)}" data-milestone-id="${escapeHtml(milestone.id)}" ${milestone.done ? "checked" : ""} />
              <span><strong>${escapeHtml(milestone.title)}</strong><small>${escapeHtml(milestone.description)}</small></span>
              <time>${new Date(milestone.due).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time>
            </label>
          `).join("")}
        </div>
      </article>
    `;
  }).join("");
}

function createHackPreparationPlan(eventName, deadlineValue, hoursPerWeek) {
  const deadline = new Date(`${deadlineValue}T23:59:00`);
  if (!Number.isFinite(deadline.getTime()) || deadline <= new Date()) {
    throw new Error("Choose a target date in the future.");
  }

  const start = Date.now();
  const duration = deadline.getTime() - start;
  const phases = [
    ["Research & scope", "Study the rules, validate the problem, and agree on a focused MVP."],
    ["Prototype the core", "Build the smallest end-to-end version and test it with realistic inputs."],
    ["Integrate & test", "Connect team components, fix edge cases, and rehearse the demo flow."],
    ["Polish & submit", "Finalize the pitch, verify requirements, and submit before the deadline."]
  ];
  const plan = {
    id: `hack-plan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: eventName,
    deadline: deadline.toISOString(),
    hoursPerWeek,
    milestones: phases.map(([title, description], index) => ({
      id: `milestone-${index + 1}`,
      title,
      description,
      due: new Date(start + (duration * (index + 1)) / phases.length).toISOString(),
      done: false
    }))
  };
  prefs.hackPlans = [plan, ...getHackPlans()];
  savePrefs();
  renderHackPlans();
}

function renderHackAiResult(target, result, kind) {
  if (!result || typeof result !== "object") throw new Error("The AI returned an empty result.");

  if (kind === "roadmap") {
    const milestones = Array.isArray(result.milestones) ? result.milestones.filter((item) => item && typeof item === "object") : [];
    target.innerHTML = `
      <h4>Roadmap</h4>
      <p>${escapeHtml(result.summary || "Roadmap generated.")}</p>
      ${milestones.map((milestone) => `
        <article class="hack-ai-milestone">
          <div><strong>${escapeHtml(milestone.title || "Milestone")}</strong><time>${escapeHtml(milestone.due || "")}</time></div>
          <ul>${(Array.isArray(milestone.tasks) ? milestone.tasks : []).map((task) => `<li>${escapeHtml(task)}</li>`).join("")}</ul>
        </article>
      `).join("")}
    `;
    return;
  }

  const listSection = (title, items) => `
    <section><h4>${title}</h4>
      ${Array.isArray(items) && items.length
        ? `<ul>${items.map((item) => `<li>${escapeHtml(typeof item === "string" ? item : item && typeof item === "object" ? `${item.date || ""} ${item.description || ""}` : String(item ?? ""))}</li>`).join("")}</ul>`
        : `<p class="muted">No details found.</p>`}
    </section>
  `;
  target.innerHTML = `
    <h4>${escapeHtml(result.eventName || "Extracted rules")}</h4>
    <p>${escapeHtml(result.summary || "")}</p>
    ${listSection("Eligibility", result.eligibility)}
    ${listSection("Important dates", result.importantDates)}
    ${listSection("Submission requirements", result.submissionRequirements)}
    ${listSection("Judging criteria", result.judgingCriteria)}
  `;
}

async function requestHackAi(kind, input, options = {}) {
  if (!supabaseClient || !supabaseUser) {
    throw new Error("Sign in with GitHub to use the AI tools.");
  }

  const { data, error } = await supabaseClient.functions.invoke("hack-ai", {
    body: { kind, input, ...options }
  });
  if (error) {
    let detail = error.message;
    if (error.context instanceof Response) {
      try {
        const responseBody = await error.context.json();
        detail = responseBody.error || detail;
      } catch {
        detail = error.message;
      }
    }
    throw new Error(detail);
  }
  return data?.result;
}

async function readHackRulesPdf() {
  const file = el("hackRulesPdf").files[0];
  if (!file) throw new Error("Choose a PDF file first.");
  if (file.size > 15 * 1024 * 1024) throw new Error("PDF files must be smaller than 15 MB.");

  if (!pdfJsPromise) pdfJsPromise = import("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs");
  let pdfjs;
  try {
    pdfjs = await pdfJsPromise;
  } catch (error) {
    pdfJsPromise = null;
    throw error;
  }
  pdfjs.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  if (pdf.numPages > 40) {
    await pdf.destroy();
    throw new Error("PDFs are limited to 40 pages. Split the document and try again.");
  }

  const pageText = [];
  let charCount = 0;
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages && charCount < 24000; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const text = textContent.items
        .map((item) => "str" in item ? item.str : "")
        .join(" ")
        .trim();
      if (text) {
        pageText.push(text);
        charCount += text.length;
      }
    }
  } finally {
    await pdf.destroy();
  }

  hackPdfText = pageText.join("\n\n").slice(0, 24000).trim();
  if (!hackPdfText) throw new Error("No selectable text was found. This may be a scanned PDF.");
  el("hackPdfPreview").textContent = hackPdfText.slice(0, 3500) + (hackPdfText.length > 3500 ? "\n\n…preview shortened…" : "");
  el("hackPdfPreview").classList.remove("hidden");
  el("hackExtractRulesBtn").classList.remove("hidden");
  return { pages: pdf.numPages, chars: hackPdfText.length };
}

function selectedHackTeam() {
  return hackTeams.find((team) => team.id === hackSelectedTeamId) || null;
}

function setHackTeamStatus(message, isError = false) {
  const status = el("hackTeamStatus");
  status.textContent = message;
  status.classList.toggle("is-error", isError);
}

function updateHackTeamControls() {
  const canUseCloud = Boolean(supabaseClient && supabaseUser && isCloudProfileActive());
  const hasTeam = Boolean(canUseCloud && selectedHackTeam());
  el("hackTeamCreateForm").querySelector("button").disabled = !canUseCloud;
  el("hackTeamJoinForm").querySelector("button").disabled = !canUseCloud;
  el("hackTeamSelect").disabled = !canUseCloud || hackTeams.length === 0;
  el("hackInviteCreateBtn").disabled = !hasTeam || selectedHackTeam().owner_id !== supabaseUser.id;
  el("hackTeamRoleForm").querySelectorAll("input, select, button").forEach((control) => {
    control.disabled = !hasTeam;
  });
  el("hackContributionForm").querySelectorAll("textarea, button").forEach((control) => {
    control.disabled = !hasTeam;
  });
}

function renderHackTeams() {
  const select = el("hackTeamSelect");
  const options = hackTeams.map((team) => `<option value="${escapeHtml(team.id)}">${escapeHtml(team.name)}</option>`).join("");
  select.innerHTML = `<option value="">Select a workspace</option>${options}`;
  select.value = hackSelectedTeamId;
  updateHackTeamControls();
}

function clearHackTeamData() {
  hackTeamMembers = [];
  hackTeamTracks = [];
  hackTeamActivity = [];
  hackTeamContributions = [];
  hackContributionTotal = 0;
  renderHackTeamData();
}

function renderHackTeamData() {
  el("hackMemberCount").textContent = String(hackTeamMembers.length);
  el("hackTrackCount").textContent = String(hackTeamTracks.length);
  el("hackDoneCount").textContent = String(hackTeamTracks.filter((track) => track.state === "Done").length);
  el("hackContributionCount").textContent = String(hackContributionTotal);

  const assigneeSelect = el("hackRoleAssignee");
  assigneeSelect.innerHTML = `<option value="">Unassigned</option>${hackTeamMembers.map((member) => `
    <option value="${escapeHtml(member.user_id)}">${escapeHtml(member.display_name)}</option>
  `).join("")}`;

  el("hackTeamRoleList").innerHTML = hackTeamTracks.length
    ? hackTeamTracks.map((track) => {
      const assignee = hackTeamMembers.find((member) => member.user_id === track.assigned_user_id);
      return `
        <article class="hack-team-role">
          <div class="hack-team-role-copy">
            <strong>${escapeHtml(track.role_name)}</strong>
            <p>${escapeHtml(track.focus)}</p>
            <small>${assignee ? `Assigned to ${escapeHtml(assignee.display_name)}` : "Unassigned"}</small>
          </div>
          <select class="control-select" data-track-state="${escapeHtml(track.id)}" aria-label="Status for ${escapeHtml(track.role_name)}">
            ${["Building", "Testing", "Blocked", "Done"].map((state) => `<option ${track.state === state ? "selected" : ""}>${state}</option>`).join("")}
          </select>
          <button type="button" class="btn btn-ghost compact-btn" data-track-delete="${escapeHtml(track.id)}" aria-label="Delete ${escapeHtml(track.role_name)} role">Delete</button>
        </article>
      `;
    }).join("")
    : `<p class="muted">No team roles yet. Add the first track for this workspace.</p>`;

  el("hackContributionList").innerHTML = hackTeamContributions.length
    ? hackTeamContributions.map((contribution) => {
      const member = hackTeamMembers.find((item) => item.user_id === contribution.user_id);
      return `
        <article class="hack-contribution">
          <strong>${escapeHtml(member?.display_name || "Team member")}</strong>
          <p>${escapeHtml(contribution.summary)}</p>
          <time>${new Date(contribution.created_at).toLocaleString()}</time>
        </article>
      `;
    }).join("")
    : `<p class="muted">No contributions logged yet.</p>`;

  el("hackActivityList").innerHTML = hackTeamActivity.length
    ? hackTeamActivity.map((activity) => `
      <article class="hack-activity">
        <p><strong>${escapeHtml(activity.actor_name)}</strong> ${escapeHtml(activity.action)}</p>
        <time>${new Date(activity.created_at).toLocaleString()}</time>
      </article>
    `).join("")
    : `<p class="muted">No team activity yet.</p>`;

  updateHackTeamControls();
}

async function loadHackTeams() {
  if (!supabaseClient || !supabaseUser) {
    hackTeams = [];
    hackSelectedTeamId = "";
    hackLoadedUserId = null;
    clearHackTeamData();
    renderHackTeams();
    el("hackInviteCodeOutput").textContent = "";
    el("hackInviteOutput").classList.add("hidden");
    setHackTeamStatus("Sign in with GitHub to create or join a private team.");
    return;
  }
  if (!isCloudProfileActive()) {
    hackTeams = [];
    hackSelectedTeamId = "";
    hackLoadedUserId = null;
    clearHackTeamData();
    renderHackTeams();
    el("hackInviteCodeOutput").textContent = "";
    el("hackInviteOutput").classList.add("hidden");
    setHackTeamStatus("Switch to your signed-in Supabase profile to access private teams.");
    return;
  }

  if (hackLoadedUserId !== supabaseUser.id) {
    hackLoadedUserId = supabaseUser.id;
    hackTeams = [];
    hackSelectedTeamId = "";
    clearHackTeamData();
    el("hackInviteCodeOutput").textContent = "";
    el("hackInviteOutput").classList.add("hidden");
  }

  const userId = supabaseUser.id;
  setHackTeamStatus("Loading private workspaces…");
  try {
    const { data, error } = await supabaseClient
      .from("hack_teams")
      .select("id, name, owner_id, created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    if (!supabaseUser || supabaseUser.id !== userId || !isCloudProfileActive()) return;

    const previousTeamId = hackSelectedTeamId;
    hackTeams = data || [];
    if (!hackTeams.some((team) => team.id === hackSelectedTeamId)) {
      hackSelectedTeamId = hackTeams[0]?.id || "";
    }
    if (previousTeamId !== hackSelectedTeamId) {
      clearHackTeamData();
      el("hackInviteCodeOutput").textContent = "";
      el("hackInviteOutput").classList.add("hidden");
    }
    renderHackTeams();
    if (!hackSelectedTeamId) {
      clearHackTeamData();
      setHackTeamStatus("No teams yet. Create a workspace or join with a private invite code.");
      return;
    }
    await loadHackTeamData();
  } catch (error) {
    if (!supabaseUser || supabaseUser.id !== userId || !isCloudProfileActive()) return;
    console.error("Could not load private Hack workspaces:", error);
    setHackTeamStatus(`Could not load private teams: ${error.message}. Apply the Hack workspace migration in Supabase.`, true);
  }
}

async function loadHackTeamData() {
  const teamId = hackSelectedTeamId;
  const userId = supabaseUser?.id;
  if (!teamId || !supabaseClient || !userId || !isCloudProfileActive()) return;

  setHackTeamStatus("Loading team progress…");
  try {
    const [membersResult, tracksResult, activityResult, contributionsResult] = await Promise.all([
      supabaseClient.from("hack_team_members")
        .select("team_id, user_id, role, display_name, joined_at")
        .eq("team_id", teamId)
        .order("joined_at", { ascending: true }),
      supabaseClient.from("hack_team_tracks")
        .select("id, team_id, role_name, focus, state, assigned_user_id, created_by, created_at, updated_at")
        .eq("team_id", teamId)
        .order("created_at", { ascending: true }),
      supabaseClient.from("hack_team_activity")
        .select("id, actor_name, action, details, created_at")
        .eq("team_id", teamId)
        .order("created_at", { ascending: false })
        .limit(25),
      supabaseClient.from("hack_team_contributions")
        .select("id, user_id, summary, created_at", { count: "exact" })
        .eq("team_id", teamId)
        .order("created_at", { ascending: false })
        .limit(30)
    ]);

    const resultError = [membersResult, tracksResult, activityResult, contributionsResult].find((result) => result.error)?.error;
    if (resultError) throw resultError;
    if (hackSelectedTeamId !== teamId || !supabaseUser || supabaseUser.id !== userId || !isCloudProfileActive()) return;

    hackTeamMembers = membersResult.data || [];
    hackTeamTracks = tracksResult.data || [];
    hackTeamActivity = activityResult.data || [];
    hackTeamContributions = contributionsResult.data || [];
    hackContributionTotal = contributionsResult.count ?? hackTeamContributions.length;
    renderHackTeamData();
    setHackTeamStatus("Private team workspace is up to date.");
  } catch (error) {
    if (!supabaseUser || supabaseUser.id !== userId || !isCloudProfileActive()) return;
    console.error("Could not load private team data:", error);
    setHackTeamStatus(`Could not load team data: ${error.message}`, true);
  }
}

async function createHackTeam(name) {
  if (!supabaseClient || !supabaseUser || !isCloudProfileActive()) {
    throw new Error("Sign in and activate your Supabase profile before creating a team.");
  }
  const { data, error } = await supabaseClient.rpc("create_hack_team", { p_name: name });
  if (error) throw error;
  hackSelectedTeamId = data;
  await loadHackTeams();
}

async function joinHackTeam(inviteCode) {
  if (!supabaseClient || !supabaseUser || !isCloudProfileActive()) {
    throw new Error("Sign in and activate your Supabase profile before joining a team.");
  }
  const { data, error } = await supabaseClient.rpc("join_hack_team", { p_invite_code: inviteCode });
  if (error) throw error;
  hackSelectedTeamId = data;
  await loadHackTeams();
}

async function createHackInvite() {
  const team = selectedHackTeam();
  if (!team || !supabaseClient || team.owner_id !== supabaseUser?.id) {
    throw new Error("Only the team owner can generate an invite code.");
  }
  const { data, error } = await supabaseClient.rpc("create_hack_invite", { p_team_id: team.id });
  if (error) throw error;
  el("hackInviteCodeOutput").textContent = data;
  el("hackInviteOutput").classList.remove("hidden");
}

function entryToSupabaseRow(entry, userId) {
  return {
    id: entry.id,
    user_id: userId,
    title: entry.title,
    category: entry.category,
    start_time: entry.start,
    end_time: entry.end,
    alert_minutes: entry.alertMinutes,
    notes: entry.notes || "",
    pinned: Boolean(entry.pinned),
    done: Boolean(entry.done),
    all_day: Boolean(entry.allDay),
    all_day_date: entry.allDay ? (entry.allDayDate || null) : null
  };
}

function entryFromSupabaseRow(row) {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    start: row.start_time,
    end: row.end_time,
    alertMinutes: row.alert_minutes,
    notes: row.notes || "",
    pinned: row.pinned,
    done: row.done,
    allDay: Boolean(row.all_day),
    ...(row.all_day && row.all_day_date ? { allDayDate: row.all_day_date } : {})
  };
}

function queueCloudEntrySync() {
  if (!supabaseClient || !isCloudProfileActive() || cloudProfileReadyUserId !== supabaseUser.id) return;

  const userId = supabaseUser.id;
  const currentEntries = entries.map((entry) => ({ ...entry }));
  setCloudStatus("Syncing timetable…");

  cloudSyncQueue = cloudSyncQueue.catch(() => {}).then(async () => {
    if (!isCloudProfileActive() || supabaseUser.id !== userId || cloudProfileReadyUserId !== userId) return;
    const previousEntries = lastSavedEntries || [];
    const currentById = new Map(currentEntries.map((entry) => [entry.id, entry]));
    const previousById = new Map(previousEntries.map((entry) => [entry.id, entry]));
    const changedRows = currentEntries
      .filter((entry) => JSON.stringify(entry) !== JSON.stringify(previousById.get(entry.id)))
      .map((entry) => entryToSupabaseRow(entry, userId));
    const deletedIds = previousEntries
      .filter((entry) => !currentById.has(entry.id))
      .map((entry) => entry.id);

    if (!changedRows.length && !deletedIds.length) {
      setCloudStatus("Cloud sync is up to date.");
      return;
    }
    if (changedRows.length) {
      const { error } = await supabaseClient.from("entries").upsert(changedRows, { onConflict: "id" });
      if (error) throw error;
    }
    if (deletedIds.length) {
      const { error } = await supabaseClient
        .from("entries")
        .delete()
        .eq("user_id", userId)
        .in("id", deletedIds);
      if (error) throw error;
    }
    if (isCloudProfileActive() && supabaseUser.id === userId) {
      lastSavedEntries = currentEntries;
      setCloudStatus("Cloud sync is up to date.");
    }
  }).catch((error) => {
    console.error("Supabase entry sync failed:", error);
    if (supabaseUser?.id === userId) setCloudStatus(`Cloud sync failed: ${error.message}`);
  });
}

async function fetchCloudEntries(userId) {
  const { data, error } = await supabaseClient
    .from("entries")
    .select("*")
    .order("start_time", { ascending: true });
  if (error) throw error;
  if (supabaseUser?.id !== userId || !isCloudProfileActive()) return;

  entries = data.map(entryFromSupabaseRow);
  localStorage.setItem(profileStorageKey(STORAGE_KEY), JSON.stringify(entries));
  lastSavedEntries = entries.map((entry) => ({ ...entry }));
  cloudProfileReadyUserId = userId;
  tick();
  setCloudStatus(`Loaded ${entries.length} cloud entr${entries.length === 1 ? "y" : "ies"}.`);
}

async function loadCloudEntries(userId) {
  const { data, error } = await supabaseClient
    .from("entries")
    .select("*")
    .order("start_time", { ascending: true });
  if (error) throw error;
  if (supabaseUser?.id !== userId || !isCloudProfileActive()) return;

  if (data.length) {
    entries = data.map(entryFromSupabaseRow);
    localStorage.setItem(profileStorageKey(STORAGE_KEY), JSON.stringify(entries));
    lastSavedEntries = entries.map((entry) => ({ ...entry }));
    cloudProfileReadyUserId = userId;
    tick();
    setCloudStatus(`Loaded ${entries.length} cloud entr${entries.length === 1 ? "y" : "ies"}.`);
    return;
  }

  localStorage.setItem(profileStorageKey(STORAGE_KEY), JSON.stringify(entries));
  lastSavedEntries = [];
  cloudProfileReadyUserId = userId;
  if (entries.length) {
    queueCloudEntrySync();
  } else {
    setCloudStatus("Cloud timetable is ready.");
  }
}

async function initializeCloudProfile(userId) {
  if (!supabaseClient || supabaseUser?.id !== userId || !isCloudProfileActive()) return;
  cloudProfileReadyUserId = null;
  subscribeRealtimeEntries(userId);
  try {
    await loadCloudEntries(userId);
  } catch (error) {
    console.error("Could not load Supabase entries:", error);
    if (supabaseUser?.id === userId) setCloudStatus(`Could not load cloud timetable: ${error.message}`);
  }
}

function subscribeRealtimeEntries(userId) {
  if (!supabaseClient) return;
  if (supabaseChannel) supabaseClient.removeChannel(supabaseChannel);
  supabaseChannel = supabaseClient
    .channel(`entries-live-${userId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "entries" }, () => {
      cloudSyncQueue.then(() => {
        if (supabaseUser?.id === userId && isCloudProfileActive()) return fetchCloudEntries(userId);
      }).catch((error) => {
        console.error("Supabase realtime refresh failed:", error);
        if (supabaseUser?.id === userId) setCloudStatus(`Cloud refresh failed: ${error.message}`);
      });
    })
    .subscribe((status, error) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.error("Supabase realtime subscription failed:", error);
        setCloudStatus("Cloud sync is active, but live updates could not connect.");
      }
    });
}

async function handleSupabaseSession(session) {
  const user = session?.user || null;
  if (!user) {
    supabaseUser = null;
    cloudProfileLoadId = null;
    cloudProfileReadyUserId = null;
    if (supabaseChannel) supabaseClient.removeChannel(supabaseChannel);
    supabaseChannel = null;
    renderProfileManager();
    setCloudStatus(!supabaseConfigured
      ? "Add your Supabase URL and anon key in app.js to enable cloud sync."
      : githubOAuthEnabled === false
        ? "GitHub OAuth is disabled in Supabase. Enable GitHub under Authentication → Sign In / Providers."
        : githubOAuthEnabled === null
          ? "Checking GitHub OAuth configuration…"
          : "Not connected to Supabase.");
    return;
  }
  if (supabaseUser?.id === user.id || cloudProfileLoadId === user.id) return;

  supabaseUser = user;
  updateAuthCluster();
  cloudProfileLoadId = user.id;
  cloudProfileReadyUserId = null;
  const previousEntries = entries.map((entry) => ({ ...entry }));
  const profileId = `supabase-${user.id}`;
  let cloudProfile = profiles.find((profile) => profile.id === profileId);
  if (!cloudProfile) {
    const metadataName = user.user_metadata?.full_name || user.user_metadata?.name;
    cloudProfile = {
      id: profileId,
      name: String(metadataName || user.email?.split("@")[0] || "Supabase account").trim().slice(0, 40),
      avatar: ""
    };
    profiles = [...profiles, cloudProfile];
  }

  try {
    if (activeProfile?.id !== profileId) {
      if (previousEntries.length && !localStorage.getItem(profileStorageKey(STORAGE_KEY, cloudProfile))) {
        localStorage.setItem(profileStorageKey(STORAGE_KEY, cloudProfile), JSON.stringify(previousEntries));
      }
      activateProfile(profileId);
    } else {
      void initializeCloudProfile(user.id);
    }
    saveProfileState();
    updateProfileButton();
    renderProfileManager();
  } catch (error) {
    console.error("Could not initialize Supabase account:", error);
    setCloudStatus(`Could not load cloud timetable: ${error.message}`);
  } finally {
    if (cloudProfileLoadId === user.id) cloudProfileLoadId = null;
  }
}

async function initializeSupabaseAuth() {
  if (!supabaseClient) {
    setCloudStatus("Add your Supabase URL and anon key in app.js to enable cloud sync.");
    renderProfileManager();
    return;
  }

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    queueMicrotask(() => handleSupabaseSession(session));
  });
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_ANON_KEY }
    });
    if (!response.ok) throw new Error(`Supabase returned HTTP ${response.status}.`);
    const settings = await response.json();
    githubOAuthEnabled = settings.external?.github === true;
  } catch (error) {
    console.error("Could not verify the Supabase GitHub provider:", error);
    githubOAuthEnabled = null;
  }
  if (!supabaseUser) {
    renderProfileManager();
    setCloudStatus(githubOAuthEnabled === false
      ? "GitHub OAuth is disabled in Supabase. Enable GitHub under Authentication → Sign In / Providers."
      : githubOAuthEnabled === null
        ? "Could not verify GitHub OAuth settings. Check the Supabase project and network."
        : "Not connected to Supabase.");
  }
  try {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    await handleSupabaseSession(data.session);
  } catch (error) {
    console.error("Could not read Supabase session:", error);
    setCloudStatus(`Could not check Supabase sign-in: ${error.message}`);
  }
}

async function signInWithGitHub() {
  if (!supabaseClient) {
    setCloudStatus("Add your Supabase URL and anon key in app.js to enable cloud sync.");
    return;
  }
  if (githubOAuthEnabled === false) {
    setAuthStatus("GitHub OAuth is disabled in Supabase. Enable it under Authentication → Sign In / Providers.");
    return;
  }
  if (!["http:", "https:"].includes(window.location.protocol)) {
    setAuthStatus("Open ChronoDesk from an HTTP(S) URL; GitHub OAuth cannot return to a file:// page.");
    return;
  }
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo: window.location.href.split("#")[0] }
  });
  if (error) {
    console.error("Supabase GitHub sign-in failed:", error);
    setAuthStatus(`Could not sign in: ${error.message}`);
  }
}

async function signOutSupabase() {
  if (!supabaseClient) return;
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    console.error("Supabase sign-out failed:", error);
    setAuthStatus(`Could not sign out: ${error.message}`);
  }
}

async function handleSupabaseAuthClick() {
  try {
    if (supabaseUser) {
      await signOutSupabase();
    } else {
      await signInWithGitHub();
    }
  } catch (error) {
    console.error("Supabase authentication failed:", error);
    setAuthStatus(`Authentication failed: ${error.message}`);
  }
}

function loadPrefs() {
  try {
    return JSON.parse(activeProfile ? localStorage.getItem(profileStorageKey(PREFS_KEY)) : null) || {
      theme: "daylight",
      clockFace: "chrono",
      timezone: "local",
      hudCompact: false,
      stageMode: false,
      sprintMinutes: 25,
      phaseIndex: 1,
      checklist: DEFAULT_CHECKLIST,
      roles: DEFAULT_ROLES
    };
  } catch {
    return {
      theme: "daylight",
      clockFace: "chrono",
      timezone: "local",
      hudCompact: false,
      stageMode: false,
      sprintMinutes: 25,
      phaseIndex: 1,
      checklist: DEFAULT_CHECKLIST,
      roles: DEFAULT_ROLES
    };
  }
}

function savePrefs() {
  localStorage.setItem(profileStorageKey(PREFS_KEY), JSON.stringify(prefs));
}

function applyPrefs() {
  if (!Array.isArray(prefs.checklist)) prefs.checklist = [...DEFAULT_CHECKLIST];
  if (!Array.isArray(prefs.roles)) prefs.roles = [...DEFAULT_ROLES];
  if (typeof prefs.phaseIndex !== "number") prefs.phaseIndex = 1;

  document.documentElement.setAttribute("data-theme", prefs.theme || "daylight");
  el("themeLabel").textContent = prefs.theme === "obsidian" ? "Atelier Daylight" : "Obsidian Studio";
  el("clockFaceSelect").value = prefs.clockFace || "chrono";
  el("tzSelect").value = prefs.timezone || "local";
  updateClockSettingsSummary();
  renderSoundToggle();
  setCompactHud(Boolean(prefs.hudCompact));
  setStageMode(Boolean(prefs.stageMode));
}

function initIntroParticleField(screen) {
  const canvas = el("introParticleCanvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The intro particle canvas is unavailable.");

  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  let dots = [];
  let width = 0;
  let height = 0;
  let radius = 150;
  let pointer = null;
  let frameId = 0;
  let lastFrameTime = 0;
  let active = true;

  function drawFrame(timestamp) {
    frameId = 0;
    if (!active || document.hidden) return;

    const deltaTime = lastFrameTime
      ? Math.min((timestamp - lastFrameTime) / 1000, 0.032)
      : 1 / 60;
    lastFrameTime = timestamp;
    context.clearRect(0, 0, width, height);
    context.fillStyle = "#d9c9aa";
    let moving = false;

    for (const dot of dots) {
      let targetX = dot.originX;
      let targetY = dot.originY;
      let influence = 0;

      if (!motionPreference.matches && pointer) {
        const dx = pointer.x - dot.originX;
        const dy = pointer.y - dot.originY;
        const distance = Math.hypot(dx, dy);
        if (distance < radius) {
          influence = (1 - distance / radius) ** 1.6;
          targetX += dx * influence * 0.76;
          targetY += dy * influence * 0.76;
        }
      }

      if (motionPreference.matches) {
        dot.x = dot.originX;
        dot.y = dot.originY;
        dot.velocityX = 0;
        dot.velocityY = 0;
      } else {
        dot.velocityX += (targetX - dot.x) * 52 * deltaTime;
        dot.velocityY += (targetY - dot.y) * 52 * deltaTime;
        const damping = Math.exp(-11 * deltaTime);
        dot.velocityX *= damping;
        dot.velocityY *= damping;
        dot.x += dot.velocityX * deltaTime;
        dot.y += dot.velocityY * deltaTime;
        if (
          Math.abs(targetX - dot.x) < 0.06 &&
          Math.abs(targetY - dot.y) < 0.06 &&
          Math.abs(dot.velocityX) < 0.06 &&
          Math.abs(dot.velocityY) < 0.06
        ) {
          dot.x = targetX;
          dot.y = targetY;
          dot.velocityX = 0;
          dot.velocityY = 0;
        } else {
          moving = true;
        }
      }

      context.globalAlpha = 0.2 + influence * 0.62;
      context.beginPath();
      context.arc(dot.x, dot.y, 1.2 + influence * 0.7, 0, Math.PI * 2);
      context.fill();
    }

    context.globalAlpha = 1;
    if (moving && !motionPreference.matches) frameId = window.requestAnimationFrame(drawFrame);
  }

  function scheduleFrame() {
    if (active && !document.hidden && !motionPreference.matches && !frameId) {
      frameId = window.requestAnimationFrame(drawFrame);
    }
  }

  function resize() {
    const bounds = screen.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const spacing = Math.max(30, Math.sqrt((width * height) / 1100));
    radius = Math.min(320, Math.max(160, Math.min(width, height) * 0.27));
    dots = [];
    for (let y = spacing / 2; y < height; y += spacing) {
      for (let x = spacing / 2; x < width; x += spacing) {
        dots.push({
          originX: x,
          originY: y,
          x,
          y,
          velocityX: 0,
          velocityY: 0
        });
      }
    }
    drawFrame(performance.now());
  }

  function handlePointerMove(event) {
    if (event.pointerType === "touch" || motionPreference.matches) return;
    const bounds = screen.getBoundingClientRect();
    pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    scheduleFrame();
  }

  function handlePointerLeave() {
    pointer = null;
    scheduleFrame();
  }

  function handleMotionPreferenceChange() {
    if (motionPreference.matches) {
      pointer = null;
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = 0;
      dots.forEach((dot) => {
        dot.x = dot.originX;
        dot.y = dot.originY;
        dot.velocityX = 0;
        dot.velocityY = 0;
      });
      drawFrame(performance.now());
    } else {
      scheduleFrame();
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = 0;
      lastFrameTime = 0;
    } else if (motionPreference.matches) {
      drawFrame(performance.now());
    } else {
      scheduleFrame();
    }
  }

  let resizeObserver = null;
  if ("ResizeObserver" in window) {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(screen);
  } else {
    window.addEventListener("resize", resize);
  }
  screen.addEventListener("pointermove", handlePointerMove, { passive: true });
  screen.addEventListener("pointerleave", handlePointerLeave);
  document.addEventListener("visibilitychange", handleVisibilityChange);
  motionPreference.addEventListener("change", handleMotionPreferenceChange);
  resize();

  return () => {
    active = false;
    if (frameId) window.cancelAnimationFrame(frameId);
    resizeObserver?.disconnect();
    window.removeEventListener("resize", resize);
    screen.removeEventListener("pointermove", handlePointerMove);
    screen.removeEventListener("pointerleave", handlePointerLeave);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    motionPreference.removeEventListener("change", handleMotionPreferenceChange);
  };
}

function initCinematicIntro() {
  const screen = el("introScreen");
  const button = el("enterExperienceBtn");
  const stopParticleField = initIntroParticleField(screen);
  let entering = false;
  let fallbackTimer;

  button.focus({ preventScroll: true });

  button.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    const bounds = button.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    const offsetX = (x / bounds.width - 0.5) * 7;
    const offsetY = (y / bounds.height - 0.5) * 7;
    button.style.setProperty("--light-x", `${(x / bounds.width) * 100}%`);
    button.style.setProperty("--light-y", `${(y / bounds.height) * 100}%`);
    button.style.setProperty("--mag-x", `${offsetX.toFixed(1)}px`);
    button.style.setProperty("--mag-y", `${offsetY.toFixed(1)}px`);
  });

  button.addEventListener("pointerleave", () => {
    button.style.setProperty("--light-x", "50%");
    button.style.setProperty("--light-y", "50%");
    button.style.setProperty("--mag-x", "0px");
    button.style.setProperty("--mag-y", "0px");
  });

  function finishIntro() {
    if (!entering) return;
    entering = false;
    window.clearTimeout(fallbackTimer);
    screen.classList.add("is-dismissed");
    screen.inert = true;
    screen.setAttribute("aria-hidden", "true");
    screen.removeAttribute("aria-busy");
    document.body.classList.remove("intro-active");

    const profileGate = el("profileGate");
    if (!profileGate.classList.contains("hidden")) {
      profileGate.inert = false;
      (activeProfile ? el("profileCloseBtn") : el("profileCreateBtn")).focus({ preventScroll: true });
      return;
    }

    const appShell = el("appShell");
    appShell.inert = false;
    appShell.setAttribute("tabindex", "-1");
    appShell.focus({ preventScroll: true });
  }

  button.addEventListener("click", () => {
    if (entering) return;
    entering = true;
    stopParticleField();
    button.disabled = true;
    const bounds = button.getBoundingClientRect();
    screen.style.setProperty("--portal-x", `${bounds.left + bounds.width / 2}px`);
    screen.style.setProperty("--portal-y", `${bounds.top + bounds.height / 2}px`);
    screen.setAttribute("aria-busy", "true");
    screen.classList.add("is-entering");
    screen.addEventListener("transitionend", (event) => {
      if (event.target === screen.querySelector(".intro-portal") && event.propertyName === "transform") {
        finishIntro();
      }
    });
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    fallbackTimer = window.setTimeout(finishIntro, reducedMotion ? 50 : 1300);
  });
}

function initScrollTrace() {
  const traces = Array.from(document.querySelectorAll(".scroll-trace"), (svg) => {
    const path = svg.querySelector(".scroll-trace-progress");
    const marker = svg.querySelector(".scroll-trace-marker");
    if (!path || !marker || typeof path.getTotalLength !== "function") return null;
    return { path, marker, pathLength: path.getTotalLength() };
  }).filter(Boolean);
  if (!traces.length) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let animationFrame = 0;

  function update() {
    animationFrame = 0;
    if (reducedMotion.matches) return;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
    traces.forEach(({ path, marker, pathLength }) => {
      const point = path.getPointAtLength(pathLength * progress);
      path.style.strokeDasharray = `${pathLength}`;
      path.style.strokeDashoffset = `${pathLength * (1 - progress)}`;
      marker.setAttribute("cx", point.x.toFixed(2));
      marker.setAttribute("cy", point.y.toFixed(2));
    });
  }

  function scheduleUpdate() {
    if (!animationFrame) animationFrame = window.requestAnimationFrame(update);
  }

  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", scheduleUpdate);
  if ("ResizeObserver" in window) {
    new ResizeObserver(scheduleUpdate).observe(el("appShell"));
  }
  reducedMotion.addEventListener("change", scheduleUpdate);
  update();
}

function initWireframe() {
  const widget = el("wireframeWidget");
  const canvas = el("wireframeCanvas");
  const context = canvas?.getContext("2d");
  const stageCanvas = el("stageWireframeCanvas");
  const stageContext = stageCanvas?.getContext("2d");
  const stageOverlay = el("stageOverlay");
  if (!widget || !canvas || !context || !stageCanvas || !stageContext || !stageOverlay) return;

  const goldenRatio = (1 + Math.sqrt(5)) / 2;
  const rawVertices = [
    [-1, goldenRatio, 0], [1, goldenRatio, 0], [-1, -goldenRatio, 0], [1, -goldenRatio, 0],
    [0, -1, goldenRatio], [0, 1, goldenRatio], [0, -1, -goldenRatio], [0, 1, -goldenRatio],
    [goldenRatio, 0, -1], [goldenRatio, 0, 1], [-goldenRatio, 0, -1], [-goldenRatio, 0, 1]
  ];
  const vertices = rawVertices.map((vertex) => {
    const length = Math.hypot(...vertex);
    return vertex.map((value) => value / length);
  });
  const edges = [];

  for (let first = 0; first < rawVertices.length; first += 1) {
    for (let second = first + 1; second < rawVertices.length; second += 1) {
      const distanceSquared = rawVertices[first].reduce(
        (sum, value, axis) => sum + (value - rawVertices[second][axis]) ** 2,
        0
      );
      if (distanceSquared < 4.01) edges.push([first, second]);
    }
  }

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const baseRotationX = -0.24;
  const baseRotationY = 0.42;
  let rotationX = baseRotationX;
  let rotationY = baseRotationY;
  let targetRotationX = baseRotationX;
  let targetRotationY = baseRotationY;
  let renderFrame = 0;
  let pointerInPage = false;
  let pointerClientX = 0;
  let pointerClientY = 0;

  function drawSurface(targetCanvas, targetContext, stageVisible) {
    const bounds = targetCanvas.getBoundingClientRect();
    const width = bounds.width;
    const height = bounds.height;
    if (!width || !height) return;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, targetCanvas === stageCanvas ? 1.5 : 2);
    const pixelWidth = Math.round(width * pixelRatio);
    const pixelHeight = Math.round(height * pixelRatio);
    if (targetCanvas.width !== pixelWidth || targetCanvas.height !== pixelHeight) {
      targetCanvas.width = pixelWidth;
      targetCanvas.height = pixelHeight;
    }
    targetContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    targetContext.clearRect(0, 0, width, height);

    const pointerX = pointerClientX - bounds.left;
    const pointerY = pointerClientY - bounds.top;
    const pointerOverSurface = pointerClientX >= bounds.left && pointerClientX <= bounds.right &&
      pointerClientY >= bounds.top && pointerClientY <= bounds.bottom;
    if (pointerInPage && (stageVisible || pointerOverSurface)) {
      const glow = targetContext.createRadialGradient(pointerX, pointerY, 0, pointerX, pointerY, width * 0.48);
      glow.addColorStop(0, "rgba(133, 77, 255, 0.13)");
      glow.addColorStop(1, "rgba(133, 77, 255, 0)");
      targetContext.fillStyle = glow;
      targetContext.fillRect(0, 0, width, height);
    }

    const cosineX = Math.cos(rotationX);
    const sineX = Math.sin(rotationX);
    const cosineY = Math.cos(rotationY);
    const sineY = Math.sin(rotationY);
    const centerX = width / 2;
    const centerY = height / 2;
    const scale = Math.min(width, height) * 0.36;
    const perspective = 4;
    const projected = vertices.map(([x, y, z]) => {
      const rotatedY = y * cosineX - z * sineX;
      const rotatedZ = y * sineX + z * cosineX;
      const rotatedX = x * cosineY + rotatedZ * sineY;
      const depth = -x * sineY + rotatedZ * cosineY;
      const factor = perspective / (perspective - depth * 0.55);
      return {
        x: centerX + rotatedX * scale * factor,
        y: centerY + rotatedY * scale * factor,
        depth
      };
    });

    const orderedEdges = edges
      .map(([first, second]) => ({
        start: projected[first],
        end: projected[second],
        depth: (projected[first].depth + projected[second].depth) / 2
      }))
      .sort((first, second) => first.depth - second.depth);

    orderedEdges.forEach(({ start, end, depth }) => {
      const intensity = Math.max(0, Math.min(1, (depth + 1) / 2));
      targetContext.beginPath();
      targetContext.moveTo(start.x, start.y);
      targetContext.lineTo(end.x, end.y);
      targetContext.strokeStyle = depth > 0
        ? `rgba(198, 139, 255, ${0.2 + intensity * 0.68})`
        : `rgba(78, 93, 212, ${0.1 + intensity * 0.35})`;
      targetContext.lineWidth = 0.65 + intensity * 0.8;
      targetContext.shadowColor = `rgba(151, 92, 255, ${0.15 + intensity * 0.4})`;
      targetContext.shadowBlur = 3 + intensity * 7;
      targetContext.stroke();
    });
    targetContext.shadowBlur = 0;

    projected
      .slice()
      .sort((first, second) => first.depth - second.depth)
      .forEach(({ x, y, depth }) => {
        const intensity = Math.max(0, Math.min(1, (depth + 1) / 2));
        targetContext.beginPath();
        targetContext.arc(x, y, 1.2 + intensity * 1.4, 0, Math.PI * 2);
        targetContext.fillStyle = `rgba(220, 184, 255, ${0.35 + intensity * 0.6})`;
        targetContext.shadowColor = "rgba(168, 102, 255, 0.9)";
        targetContext.shadowBlur = 5 + intensity * 8;
        targetContext.fill();
      });
    targetContext.shadowBlur = 0;
  }

  function render() {
    renderFrame = 0;
    const easing = reducedMotion.matches ? 1 : 0.12;
    rotationX += (targetRotationX - rotationX) * easing;
    rotationY += (targetRotationY - rotationY) * easing;
    const stageVisible = !stageOverlay.classList.contains("hidden");
    drawSurface(canvas, context, stageVisible);
    drawSurface(stageCanvas, stageContext, stageVisible);
    if (!reducedMotion.matches && (
      Math.abs(targetRotationX - rotationX) > 0.001 ||
      Math.abs(targetRotationY - rotationY) > 0.001
    )) {
      renderFrame = window.requestAnimationFrame(render);
    }
  }

  function scheduleRender() {
    if (!renderFrame) renderFrame = window.requestAnimationFrame(render);
  }

  function handlePointerMove(event) {
    if (event.pointerType === "touch") return;
    pointerInPage = true;
    pointerClientX = event.clientX;
    pointerClientY = event.clientY;
    const horizontal = event.clientX / window.innerWidth - 0.5;
    const vertical = event.clientY / window.innerHeight - 0.5;
    targetRotationY = baseRotationY + horizontal * 1.25;
    targetRotationX = baseRotationX - vertical * 0.9;
    scheduleRender();
  }

  window.addEventListener("pointermove", handlePointerMove, { passive: true });
  window.addEventListener("pointerout", (event) => {
    if (event.relatedTarget) return;
    pointerInPage = false;
    scheduleRender();
  });

  window.addEventListener("resize", scheduleRender);
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(scheduleRender);
    observer.observe(widget);
    observer.observe(stageOverlay);
  }
  scheduleRender();
}

function initSpringCursor() {
  const cursor = el("springCursor");
  if (!cursor) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const stiffness = 170;
  const damping = 10;
  const mass = 3.9;
  let x = 0;
  let y = 0;
  let velocityX = 0;
  let velocityY = 0;
  let targetX = 0;
  let targetY = 0;
  let frameId = 0;
  let lastFrameTime = 0;
  let initialized = false;

  function renderPosition() {
    cursor.style.setProperty("--cursor-x", `${x}px`);
    cursor.style.setProperty("--cursor-y", `${y}px`);
  }

  function animate(timestamp) {
    frameId = 0;
    const delta = Math.min((timestamp - (lastFrameTime || timestamp)) / 1000, 0.032);
    lastFrameTime = timestamp;

    velocityX += ((stiffness * (targetX - x) - damping * velocityX) / mass) * delta;
    velocityY += ((stiffness * (targetY - y) - damping * velocityY) / mass) * delta;
    x += velocityX * delta;
    y += velocityY * delta;
    renderPosition();

    if (Math.abs(targetX - x) > 0.1 || Math.abs(targetY - y) > 0.1 ||
        Math.abs(velocityX) > 0.1 || Math.abs(velocityY) > 0.1) {
      frameId = window.requestAnimationFrame(animate);
    } else {
      x = targetX;
      y = targetY;
      velocityX = 0;
      velocityY = 0;
      renderPosition();
      lastFrameTime = 0;
    }
  }

  function handlePointerMove(event) {
    if (event.pointerType !== "mouse") return;
    targetX = event.clientX;
    targetY = event.clientY;
    cursor.classList.add("is-visible");

    if (!initialized || reducedMotion.matches) {
      x = targetX;
      y = targetY;
      velocityX = 0;
      velocityY = 0;
      initialized = true;
      renderPosition();
      return;
    }

    if (!frameId) frameId = window.requestAnimationFrame(animate);
  }

  function handlePointerOut(event) {
    if (event.relatedTarget) return;
    cursor.classList.remove("is-visible");
    if (frameId) window.cancelAnimationFrame(frameId);
    frameId = 0;
    lastFrameTime = 0;
  }

  window.addEventListener("pointermove", handlePointerMove, { passive: true });
  window.addEventListener("pointerout", handlePointerOut);
}

function initCursorReactiveGrid() {
  const header = document.querySelector(".topbar");
  const motionButton = el("motionCursorEnableBtn");
  const motionStatus = el("motionCursorStatus");
  const surfaces = [
    { canvas: el("pageGridCanvas"), context: el("pageGridCanvas")?.getContext("2d"), fixed: true },
    { canvas: el("topbarGridCanvas"), context: el("topbarGridCanvas")?.getContext("2d"), fixed: false }
  ];
  if (!header || surfaces.some((surface) => !surface.canvas || !surface.context)) return;

  const cellSize = 18;
  const orbRadius = 9;
  const trailDuration = 520;
  const trail = [];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const coarsePointer = window.matchMedia("(hover: none) and (pointer: coarse)");
  const anyCoarsePointer = window.matchMedia("(any-pointer: coarse)");
  let viewportWidth = 0;
  let viewportHeight = 0;
  let scale = 1;
  let frameId = 0;
  let pointer = null;
  let previousPointer = null;
  let motionTarget = null;
  let motionBaseline = null;
  let motionRequested = false;
  let motionActive = false;
  let motionPermissionGranted = false;
  let motionPermissionDenied = false;
  let orientationListenerAttached = false;
  let sensorTimeout = 0;

  function isMobileInput() {
    return coarsePointer.matches || (
      window.innerWidth <= 760 &&
      (anyCoarsePointer.matches || Number(navigator.maxTouchPoints) > 0)
    );
  }

  function setMotionStatus(message, label, disabled = false) {
    if (!motionButton || !motionStatus) return;
    motionButton.textContent = label;
    motionButton.disabled = disabled;
    motionButton.setAttribute("aria-pressed", String(motionActive));
    motionStatus.textContent = message;
  }

  function centerInHeader() {
    const bounds = header.getBoundingClientRect();
    return {
      x: Math.max(orbRadius, Math.min(viewportWidth - orbRadius, bounds.left + bounds.width / 2)),
      y: Math.max(orbRadius, Math.min(viewportHeight - orbRadius, bounds.top + bounds.height / 2))
    };
  }

  function clearSensorTimeout() {
    if (!sensorTimeout) return;
    window.clearTimeout(sensorTimeout);
    sensorTimeout = 0;
  }

  function detachOrientationListener() {
    if (!orientationListenerAttached) return;
    window.removeEventListener("deviceorientation", handleDeviceOrientation);
    orientationListenerAttached = false;
  }

  function showTouchFallback(message) {
    motionRequested = false;
    motionActive = false;
    motionBaseline = null;
    motionTarget = null;
    clearSensorTimeout();
    detachOrientationListener();
    pointer = centerInHeader();
    previousPointer = null;
    setMotionStatus(message, motionPermissionDenied ? "Motion Denied" : "Retry Motion", motionPermissionDenied);
    scheduleRender();
  }

  function getPalette() {
    return document.documentElement.dataset.theme === "obsidian"
      ? ["#58a6ff", "#bc8cff", "#3fb950", "#39c5cf"]
      : ["#2f6feb", "#8250df", "#1a7f37", "#0891b2"];
  }

  function scheduleRender() {
    if (document.visibilityState === "hidden") return;
    if (frameId) return;
    if (reducedMotion.matches) {
      render(performance.now());
      return;
    }
    frameId = window.requestAnimationFrame(render);
  }

  function resize() {
    scale = Math.min(window.devicePixelRatio || 1, 2);
    viewportWidth = window.innerWidth;
    viewportHeight = window.innerHeight;
    const headerBounds = header.getBoundingClientRect();

    for (const surface of surfaces) {
      const bounds = surface.fixed
        ? { width: viewportWidth, height: viewportHeight }
        : headerBounds;
      surface.width = bounds.width;
      surface.height = bounds.height;
      surface.canvas.width = Math.max(1, Math.round(bounds.width * scale));
      surface.canvas.height = Math.max(1, Math.round(bounds.height * scale));
      surface.context.setTransform(scale, 0, 0, scale, 0, 0);
    }
    if (pointer) {
      pointer = {
        x: Math.max(orbRadius, Math.min(viewportWidth - orbRadius, pointer.x)),
        y: Math.max(orbRadius, Math.min(viewportHeight - orbRadius, pointer.y))
      };
    }
    scheduleRender();
  }

  function addTrailPoint(point, time) {
    if (!point) return;
    trail.push({ x: point.x, y: point.y, time });
    if (trail.length > 18) trail.splice(0, trail.length - 18);
  }

  function drawCell(surface, source, colors, strength) {
    const column = Math.floor(source.x / cellSize);
    const row = Math.floor(source.y / cellSize);
    if (column < 0 || row < 0 || column >= Math.ceil(surface.width / cellSize) ||
        row >= Math.ceil(surface.height / cellSize) || strength <= 0) return;

    const color = colors[(column * 7 + row * 13) % colors.length];
    surface.context.save();
    surface.context.globalAlpha = Math.min(1, strength);
    surface.context.shadowColor = color;
    surface.context.shadowBlur = surface.fixed
      ? Math.min(6, strength * 14)
      : Math.min(22, strength * 24);
    surface.context.fillStyle = color;
    surface.context.fillRect(
      column * cellSize + 1,
      row * cellSize + 1,
      cellSize - 2,
      cellSize - 2
    );
    surface.context.restore();
  }

  function drawMotionNeighbors(surface, source, colors, strength) {
    const column = Math.floor(source.x / cellSize);
    const row = Math.floor(source.y / cellSize);
    for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
      for (let columnOffset = -1; columnOffset <= 1; columnOffset += 1) {
        if (columnOffset === 0 && rowOffset === 0) continue;
        const distanceSquared = columnOffset ** 2 + rowOffset ** 2;
        const neighbor = {
          x: (column + columnOffset) * cellSize + cellSize / 2,
          y: (row + rowOffset) * cellSize + cellSize / 2
        };
        drawCell(surface, neighbor, colors, strength * (distanceSquared === 1 ? 0.22 : 0.11));
      }
    }
  }

  function drawMotionOrb(surface, source, colors) {
    if (source.x < 0 || source.y < 0 || source.x > surface.width || source.y > surface.height) return;
    const context = surface.context;
    const glow = context.createRadialGradient(source.x - 2, source.y - 2, 0, source.x, source.y, orbRadius);
    glow.addColorStop(0, "rgba(255, 255, 255, 0.92)");
    glow.addColorStop(0.35, `${colors[0]}dd`);
    glow.addColorStop(0.72, `${colors[1]}99`);
    glow.addColorStop(1, `${colors[1]}00`);
    context.save();
    context.shadowColor = colors[0];
    context.shadowBlur = 14;
    context.fillStyle = glow;
    context.beginPath();
    context.arc(source.x, source.y, orbRadius, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function advanceMotionPointer(time) {
    if (!motionActive || !motionTarget || !pointer) return false;
    const easing = reducedMotion.matches ? 1 : 0.18;
    const dx = motionTarget.x - pointer.x;
    const dy = motionTarget.y - pointer.y;
    if (Math.hypot(dx, dy) < 0.35) {
      pointer = { ...motionTarget };
      return false;
    }
    const next = { x: pointer.x + dx * easing, y: pointer.y + dy * easing };
    if (
      Math.floor(next.x / cellSize) !== Math.floor(pointer.x / cellSize) ||
      Math.floor(next.y / cellSize) !== Math.floor(pointer.y / cellSize)
    ) {
      addTrailPoint(pointer, time);
    }
    pointer = next;
    return !reducedMotion.matches && Math.hypot(motionTarget.x - pointer.x, motionTarget.y - pointer.y) >= 0.35;
  }

  function render(time) {
    frameId = 0;
    const colors = getPalette();
    const liveTrail = [];
    const motionAnimating = advanceMotionPointer(time);

    if (!reducedMotion.matches) {
      for (const point of trail) {
        const opacity = 1 - (time - point.time) / trailDuration;
        if (opacity > 0) liveTrail.push({ ...point, opacity });
      }
    }
    trail.splice(0, trail.length, ...liveTrail);

    const headerBounds = header.getBoundingClientRect();
    for (const surface of surfaces) {
      const bounds = surface.fixed
        ? { left: 0, top: 0, width: viewportWidth, height: viewportHeight }
        : headerBounds;
      const activeStrength = surface.fixed ? 0.26 : 1;
      const trailStrength = surface.fixed ? 0.05 : 0.2;
      const localize = (point) => ({ x: point.x - bounds.left, y: point.y - bounds.top });
      surface.context.clearRect(0, 0, surface.width, surface.height);

      for (const point of liveTrail) {
        drawCell(surface, localize(point), colors, point.opacity * trailStrength);
      }
      if (pointer) {
        const localPointer = localize(pointer);
        drawCell(surface, localPointer, colors, activeStrength);
        if (isMobileInput()) {
          drawMotionNeighbors(surface, localPointer, colors, activeStrength);
          drawMotionOrb(surface, localPointer, colors);
        }
      }
    }

    if ((trail.length && !reducedMotion.matches) || motionAnimating) {
      frameId = window.requestAnimationFrame(render);
    }
  }

  function updatePointer(event) {
    if (motionActive) return;
    const mobile = isMobileInput();
    if ((mobile && event.pointerType === "mouse") || (!mobile && event.pointerType === "touch")) return;
    const next = { x: event.clientX, y: event.clientY };
    const now = performance.now();
    const changedCell = previousPointer && (
      Math.floor(next.x / cellSize) !== Math.floor(previousPointer.x / cellSize) ||
      Math.floor(next.y / cellSize) !== Math.floor(previousPointer.y / cellSize)
    );
    if (changedCell) {
      addTrailPoint(previousPointer, now);
    }
    pointer = next;
    previousPointer = next;
    scheduleRender();
  }

  function endPointer(event) {
    if (motionActive) return;
    const mobile = isMobileInput();
    if (event?.type === "pointerup" && (!mobile || !["touch", "pen"].includes(event.pointerType))) return;
    if (event?.type !== "pointerup" && mobile && event.pointerType === "mouse") return;
    if (!mobile && event?.pointerType === "touch") return;
    addTrailPoint(previousPointer, performance.now());
    previousPointer = null;
    if (!mobile) pointer = null;
    scheduleRender();
  }

  function getScreenAngle() {
    const rawAngle = Number(window.screen?.orientation?.angle ?? window.orientation ?? 0);
    return ((Math.round(rawAngle / 90) * 90) % 360 + 360) % 360;
  }

  function applyDeadZone(value) {
    const deadZone = 2.5;
    return Math.sign(value) * Math.max(0, Math.abs(value) - deadZone);
  }

  function handleDeviceOrientation(event) {
    if (document.visibilityState === "hidden" || !Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
    clearSensorTimeout();

    const angle = getScreenAngle();
    if (!motionBaseline || motionBaseline.angle !== angle) {
      motionBaseline = { beta: event.beta, gamma: event.gamma, angle };
      motionActive = true;
      pointer = { x: viewportWidth / 2, y: viewportHeight / 2 };
      motionTarget = { ...pointer };
      previousPointer = null;
      setMotionStatus("Motion is active. Tilt your phone to move the glow.", "Disable Motion");
      scheduleRender();
      return;
    }

    let tiltX = applyDeadZone(event.gamma - motionBaseline.gamma);
    let tiltY = applyDeadZone(event.beta - motionBaseline.beta);
    if (angle === 90) [tiltX, tiltY] = [tiltY, -tiltX];
    else if (angle === 180) {
      tiltX = -tiltX;
      tiltY = -tiltY;
    } else if (angle === 270) [tiltX, tiltY] = [-tiltY, tiltX];

    const horizontalRange = Math.max(0, viewportWidth / 2 - orbRadius - 2);
    const verticalRange = Math.max(0, viewportHeight / 2 - orbRadius - 2);
    const normalizedX = Math.max(-1, Math.min(1, tiltX / 28));
    const normalizedY = Math.max(-1, Math.min(1, tiltY / 28));
    motionTarget = {
      x: viewportWidth / 2 + normalizedX * horizontalRange,
      y: viewportHeight / 2 + normalizedY * verticalRange
    };
    scheduleRender();
  }

  function startSensorTimeout() {
    clearSensorTimeout();
    sensorTimeout = window.setTimeout(() => {
      sensorTimeout = 0;
      if (motionActive || document.visibilityState === "hidden") return;
      showTouchFallback("No motion sensor data received. Touch the grid to move the glow.");
    }, 3000);
  }

  async function enableMotionCursor() {
    if (!isMobileInput() || !motionButton) return;
    if (motionActive) {
      motionActive = false;
      motionRequested = false;
      motionBaseline = null;
      motionTarget = null;
      clearSensorTimeout();
      detachOrientationListener();
      pointer = centerInHeader();
      previousPointer = null;
      setMotionStatus("Motion is off. Touch the grid to move the glow.", "Enable Motion");
      scheduleRender();
      return;
    }
    if (motionRequested || motionPermissionDenied) return;

    const OrientationEvent = window.DeviceOrientationEvent;
    if (!OrientationEvent || !window.isSecureContext) {
      setMotionStatus(
        window.isSecureContext
          ? "Motion sensors are unavailable. Touch the grid to move the glow."
          : "Motion requires a secure connection. Touch the grid to move the glow.",
        "Motion Unavailable",
        true
      );
      return;
    }

    motionRequested = true;
    setMotionStatus("Waiting for motion permission…", "Connecting…", true);
    try {
      if (!motionPermissionGranted && typeof OrientationEvent.requestPermission === "function") {
        const permission = await OrientationEvent.requestPermission();
        if (permission !== "granted") {
          motionPermissionDenied = true;
          showTouchFallback("Motion permission was denied. Touch the grid to move the glow.");
          return;
        }
      }

      motionPermissionGranted = true;
      if (document.visibilityState === "hidden") {
        setMotionStatus("Motion is ready and will connect when you return.", "Connecting…", true);
        return;
      }
      if (!orientationListenerAttached) {
        window.addEventListener("deviceorientation", handleDeviceOrientation, { passive: true });
        orientationListenerAttached = true;
      }
      setMotionStatus("Waiting for motion sensor data…", "Connecting…", true);
      startSensorTimeout();
    } catch (error) {
      motionPermissionDenied = true;
      const reason = error instanceof Error && error.name ? ` (${error.name})` : "";
      showTouchFallback(`Motion permission failed${reason}. Touch the grid to move the glow.`);
    }
  }

  function handleVisibilityChange() {
    if (document.visibilityState === "hidden") {
      motionActive = false;
      motionBaseline = null;
      motionTarget = null;
      clearSensorTimeout();
      detachOrientationListener();
      pointer = null;
      previousPointer = null;
      trail.length = 0;
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = 0;
      for (const surface of surfaces) {
        surface.context.clearRect(0, 0, surface.width, surface.height);
      }
      return;
    }

    if (isMobileInput() && motionRequested && motionPermissionGranted) {
      pointer = centerInHeader();
      if (!orientationListenerAttached) {
        window.addEventListener("deviceorientation", handleDeviceOrientation, { passive: true });
        orientationListenerAttached = true;
      }
      setMotionStatus("Reconnecting to the motion sensor…", "Connecting…", true);
      startSensorTimeout();
    } else if (isMobileInput()) {
      pointer = centerInHeader();
      scheduleRender();
    }
  }

  window.addEventListener("pointermove", updatePointer, { passive: true });
  window.addEventListener("pointerdown", updatePointer, { passive: true });
  window.addEventListener("pointerleave", endPointer, { passive: true });
  window.addEventListener("pointercancel", endPointer, { passive: true });
  window.addEventListener("pointerup", endPointer, { passive: true });
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("scroll", scheduleRender, { passive: true });
  document.addEventListener("visibilitychange", handleVisibilityChange);
  motionButton?.addEventListener("click", () => {
    void enableMotionCursor();
  });

  if ("ResizeObserver" in window) {
    new ResizeObserver(resize).observe(header);
  }
  new MutationObserver(scheduleRender).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"]
  });
  resize();
  if (isMobileInput()) {
    pointer = centerInHeader();
    setMotionStatus("Tilt to move the glow, or touch the grid.", "Enable Motion");
    scheduleRender();
  }
}

function profileInitials(name) {
  const parts = String(name || "My Profile").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0].toUpperCase()).join("") || "MP";
}

function renderProfileAvatar(target, profile) {
  target.replaceChildren();
  if (profile?.avatar) {
    const image = document.createElement("img");
    image.src = profile.avatar;
    image.alt = "";
    target.append(image);
    return;
  }
  const initials = document.createElement("span");
  initials.textContent = profileInitials(profile?.name);
  target.append(initials);
}

function updateProfileButton() {
  const name = activeProfile?.name || "Local profile";
  el("headerProfileName").textContent = name;
  el("profileMenuBtn").setAttribute("aria-label", `Manage profile: ${name}`);
  renderProfileAvatar(el("headerProfileAvatar"), activeProfile);
}

function updateAuthCluster() {
  const signedIn = Boolean(supabaseUser);
  const isHttpPage = ["http:", "https:"].includes(window.location.protocol);
  el("userBadge").textContent = "LIVE";
  el("userBadge").classList.toggle("hidden", !signedIn);
  el("userBadge").classList.toggle("is-live", signedIn);
  el("userBadge").title = signedIn && supabaseUser.email ? `Signed in as ${supabaseUser.email}` : "";
  el("githubLoginBtn").classList.toggle("hidden", signedIn);
  el("githubLoginBtn").disabled = !supabaseConfigured || githubOAuthEnabled === false;
  el("githubLoginBtn").title = githubOAuthEnabled === false
    ? "Enable GitHub under Supabase Authentication providers to sign in"
    : "Sign in with GitHub";
  el("logoutBtn").classList.toggle("hidden", !signedIn);
  if (signedIn) {
    el("authStatus").textContent = "";
  } else if (!isHttpPage) {
    el("authStatus").textContent = "OAuth needs an HTTP(S) page; this file is opened as file://.";
  } else if (githubOAuthEnabled === false) {
    el("authStatus").textContent = "Enable GitHub in your Supabase Auth provider settings.";
  } else if (githubOAuthEnabled === true) {
    el("authStatus").textContent = "";
  }
}

function renderProfileManager() {
  const list = el("profileList");
  list.replaceChildren();
  for (const profile of profiles) {
    const choice = document.createElement("button");
    choice.type = "button";
    choice.className = "profile-choice";
    choice.setAttribute("aria-label", `${profile.name}${profile.id === activeProfile?.id ? ", current profile" : ", switch to profile"}`);
    const avatar = document.createElement("span");
    avatar.className = "profile-avatar profile-avatar-small";
    avatar.setAttribute("aria-hidden", "true");
    renderProfileAvatar(avatar, profile);
    const copy = document.createElement("span");
    copy.className = "profile-choice-copy";
    const name = document.createElement("strong");
    name.textContent = profile.name;
    const detail = document.createElement("span");
    detail.textContent = profile.id.startsWith("supabase-")
      ? profile.id === `supabase-${supabaseUser?.id}`
        ? "Supabase account profile · timetable sync"
        : "Supabase account profile · local copy"
      : profile.id === activeProfile?.id
        ? "Current profile · saved on this browser"
        : "Saved on this browser";
    copy.append(name, detail);
    choice.append(avatar, copy);
    choice.addEventListener("click", () => {
      try {
        activateProfile(profile.id);
      } catch (error) {
        el("profileManagerStatus").textContent = `Could not switch profile: ${error.message}`;
      }
    });
    list.append(choice);
  }

  el("profileGateTitle").textContent = activeProfile ? "Local profiles" : "Welcome to ChronoDesk";
  el("profileGateIntro").textContent = activeProfile
    ? "Choose a local workspace or use GitHub to sync your timetable across devices."
    : "Create a local profile or sign in with GitHub to sync your timetable across devices.";
  el("profileEmpty").classList.toggle("hidden", profiles.length > 0);
  el("profileEditBtn").disabled = !activeProfile;
  el("profileSignOutBtn").classList.toggle("hidden", !activeProfile);
  el("profileCloseBtn").classList.toggle("hidden", !activeProfile);
  el("cloudAuthBtn").textContent = supabaseUser ? "Sign out of Supabase" : "Continue with GitHub";
  el("cloudAuthBtn").setAttribute("aria-label", supabaseUser ? "Sign out of Supabase" : "Sign in with GitHub using Supabase");
  el("cloudAuthBtn").disabled = !supabaseConfigured || githubOAuthEnabled === false;
  updateAuthCluster();
  if (supabaseUser && !isCloudProfileActive()) {
    setCloudStatus(`Connected as ${supabaseUser.email || "GitHub user"}; cloud sync is paused for this local profile.`);
  }
}

function openProfileManager() {
  renderProfileManager();
  el("profileForm").classList.add("hidden");
  el("profileManagerStatus").textContent = "";
  el("profileStatus").textContent = "";
  el("profileGate").classList.remove("hidden");
  const introActive = !el("introScreen").classList.contains("is-dismissed");
  el("profileGate").inert = introActive;
  el("appShell").inert = true;
  if (!introActive) {
    if (activeProfile) el("profileCloseBtn").focus();
    else el("profileCreateBtn").focus();
  }
}

function signOutLocalProfile() {
  const previousProfile = activeProfile;
  const previousState = profileState;
  activeProfile = null;
  lastSavedEntries = null;
  if (supabaseChannel) supabaseClient?.removeChannel(supabaseChannel);
  supabaseChannel = null;
  githubSyncController?.abort();
  githubSyncController = null;
  el("githubTokenInput").value = "";
  closePhotoPreview();
  try {
    saveProfileState();
  } catch (error) {
    activeProfile = previousProfile;
    profileState = previousState;
    el("profileManagerStatus").textContent = `Could not sign out: ${error.message}`;
    return;
  }
  updateProfileButton();
  renderProfileManager();
  el("profileManagerStatus").textContent = "Signed out of this local profile.";
  el("appShell").inert = true;
}

function closeProfileManager() {
  if (!activeProfile) return;
  el("profileGate").classList.add("hidden");
  el("profileGate").inert = true;
  el("appShell").inert = false;
  el("profileMenuBtn").focus();
}

function beginProfileForm(profile = null) {
  profileFormTargetId = profile?.id || null;
  profileFormAvatar = profile?.avatar || "";
  el("profileForm").reset();
  el("profileNameInput").value = profile?.name || "";
  el("profileAvatarInput").value = "";
  el("profileRemoveAvatarBtn").classList.toggle("hidden", !profileFormAvatar);
  el("profileSaveBtn").textContent = profile ? "Save changes" : "Create profile";
  el("profileStatus").textContent = "";
  renderProfileAvatar(el("profileAvatarPreview"), { name: profile?.name || "Your Name", avatar: profileFormAvatar });
  el("profileForm").classList.remove("hidden");
  el("profileNameInput").focus();
}

function createLocalProfileId() {
  let id;
  do {
    id = `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  } while (profiles.some((profile) => profile.id === id));
  return id;
}

function activateProfile(profileId) {
  const nextProfile = profiles.find((profile) => profile.id === profileId);
  if (!nextProfile) throw new Error("That profile is no longer available.");
  const previousProfile = activeProfile;
  const previousState = profileState;
  activeProfile = nextProfile;
  try {
    saveProfileState();
  } catch (error) {
    activeProfile = previousProfile;
    profileState = previousState;
    throw error;
  }

  clearInterval(sprintInterval);
  sprintInterval = null;
  sprintRunning = false;
  githubSyncController?.abort();
  githubSyncController = null;
  closePhotoPreview();
  notifiedKeys.clear();
  entries = loadEntries();
  lastSavedEntries = entries.map((entry) => ({ ...entry }));
  prefs = loadPrefs();
  activeFilter = "all";
  searchQuery = "";
  sprintSeconds = (prefs.sprintMinutes || 25) * 60;
  el("searchInput").value = "";
  el("githubRepoInput").value = prefs.githubRepo || "";
  el("githubTokenInput").value = "";
  el("githubSyncStatus").textContent = "";
  el("icsImportStatus").textContent = "Import an .ics calendar file, including the Gmail export from Drive.";
  el("icsInput").value = "";
  el("githubCurrentCount").textContent = "—";
  el("githubPreviousCount").textContent = "—";
  el("githubVelocity").textContent = "—";
  el("githubDailyAverage").textContent = "—";
  renderGithubActivity([], new Date());
  el("githubCommitList").innerHTML = `<div class="muted">Sync a repository to see recent commits.</div>`;
  el("githubSyncBtn").disabled = false;
  el("githubSyncBtn").textContent = "Sync commits";
  document.querySelectorAll("#filterTabs .seg-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.filter === "all");
  });
  updateProfileButton();
  applyPrefs();
  renderPhases();
  renderChecklist();
  renderRoles();
  renderSprint();
  tick();
  el("profileGate").classList.add("hidden");
  el("profileGate").inert = true;
  el("appShell").inert = false;
  el("profileMenuBtn").focus();
  if (isCloudProfileActive()) {
    void initializeCloudProfile(supabaseUser.id);
  } else {
    if (supabaseChannel) supabaseClient?.removeChannel(supabaseChannel);
    supabaseChannel = null;
    if (supabaseUser) setCloudStatus(`Connected as ${supabaseUser.email || "GitHub user"}; cloud sync is paused for this local profile.`);
  }
}

async function createAvatarData(file) {
  if (!file.type.match(/^image\/(?:png|jpeg|webp)$/i)) {
    throw new Error("Choose a PNG, JPEG, or WebP image.");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Avatar images must be smaller than 10 MB.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("This image could not be opened."));
      image.src = objectUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Avatar image processing is unavailable in this browser.");
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    context.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height
    );
    return canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function saveLocalProfile(event) {
  event.preventDefault();
  const name = el("profileNameInput").value.trim();
  if (!name) {
    el("profileStatus").textContent = "Enter a display name for this profile.";
    el("profileNameInput").focus();
    return;
  }

  if (profileFormTargetId) {
    const previousProfiles = profiles;
    const previousProfile = activeProfile;
    const updatedProfile = profiles.find((profile) => profile.id === profileFormTargetId);
    if (!updatedProfile) {
      el("profileStatus").textContent = "That profile could not be found.";
      return;
    }
    const nextProfile = { ...updatedProfile, name, avatar: profileFormAvatar };
    profiles = profiles.map((profile) => profile.id === nextProfile.id ? nextProfile : profile);
    if (activeProfile?.id === nextProfile.id) activeProfile = nextProfile;
    try {
      saveProfileState();
    } catch (error) {
      profiles = previousProfiles;
      activeProfile = previousProfile;
      el("profileStatus").textContent = `Could not save profile: ${error.message}`;
      return;
    }
    updateProfileButton();
    renderProfileManager();
    el("profileForm").classList.add("hidden");
    el("profileManagerStatus").textContent = "Profile updated.";
    return;
  }

  const previousProfiles = profiles;
  profiles = [...profiles, { id: createLocalProfileId(), name, avatar: profileFormAvatar }];
  try {
    activateProfile(profiles[profiles.length - 1].id);
  } catch (error) {
    profiles = previousProfiles;
    renderProfileManager();
    el("profileStatus").textContent = `Could not create profile: ${error.message}`;
  }
}

el("profileMenuBtn").addEventListener("click", openProfileManager);
el("cloudAuthBtn").addEventListener("click", handleSupabaseAuthClick);
el("githubLoginBtn").addEventListener("click", handleSupabaseAuthClick);
el("logoutBtn").addEventListener("click", handleSupabaseAuthClick);
el("profileCreateBtn").addEventListener("click", () => beginProfileForm());
el("profileEditBtn").addEventListener("click", () => {
  if (activeProfile) beginProfileForm(activeProfile);
});
el("profileCloseBtn").addEventListener("click", closeProfileManager);
el("profileSignOutBtn").addEventListener("click", signOutLocalProfile);
el("profileCancelFormBtn").addEventListener("click", () => {
  el("profileForm").classList.add("hidden");
  el("profileStatus").textContent = "";
});
el("profileForm").addEventListener("submit", saveLocalProfile);
el("profileNameInput").addEventListener("input", () => {
  if (!profileFormAvatar) {
    renderProfileAvatar(el("profileAvatarPreview"), { name: el("profileNameInput").value || "Your Name" });
  }
});
el("profileAvatarInput").addEventListener("change", async (event) => {
  const input = event.currentTarget;
  const file = input.files?.[0];
  if (!file) return;
  el("profileStatus").textContent = "Preparing avatar…";
  try {
    profileFormAvatar = await createAvatarData(file);
    el("profileRemoveAvatarBtn").classList.remove("hidden");
    renderProfileAvatar(el("profileAvatarPreview"), {
      name: el("profileNameInput").value || "Your Name",
      avatar: profileFormAvatar
    });
    el("profileStatus").textContent = "Avatar ready. It stays in this browser.";
  } catch (error) {
    el("profileStatus").textContent = error.message;
  } finally {
    input.value = "";
  }
});
el("profileRemoveAvatarBtn").addEventListener("click", () => {
  profileFormAvatar = "";
  el("profileRemoveAvatarBtn").classList.add("hidden");
  renderProfileAvatar(el("profileAvatarPreview"), { name: el("profileNameInput").value || "Your Name" });
  el("profileStatus").textContent = "Avatar removed. Save to apply the change.";
});

function renderSoundToggle() {
  const button = el("soundToggleBtn");
  const icon = el("soundToggleIcon");
  const label = el("soundToggleText");
  const enabled = Boolean(prefs.soundEnabled);
  const volume = getSoundVolume();
  el("soundVolumeInput").value = String(volume);
  el("soundVolumeValue").textContent = `${volume}%`;
  el("soundVolumeInput").disabled = Boolean(soundUnavailableMessage);
  el("soundTestBtn").disabled = Boolean(soundUnavailableMessage);
  if (soundUnavailableMessage) {
    icon.textContent = "!";
    label.textContent = "Sound unavailable";
    button.setAttribute("aria-label", "Sound unavailable");
    button.title = soundUnavailableMessage;
    button.disabled = true;
    button.setAttribute("aria-pressed", "false");
    return;
  }
  icon.textContent = "♫";
  label.textContent = enabled ? "Sound On" : "Sound Off";
  button.setAttribute("aria-label", enabled ? "Mute sounds" : "Enable sounds");
  button.title = enabled ? "Mute schedule and sprint sounds" : "Enable schedule and sprint sounds";
  button.disabled = false;
  button.setAttribute("aria-pressed", String(enabled));
}

function getSoundVolume() {
  const storedVolume = Number(prefs.soundVolume ?? 80);
  return Math.min(100, Math.max(10, Number.isFinite(storedVolume) ? Math.round(storedVolume / 5) * 5 : 80));
}

async function playAlertSound(kind, previewWhileMuted = false) {
  if ((!prefs.soundEnabled && !previewWhileMuted) || soundUnavailableMessage) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error("This browser does not support audio alerts.");
    if (!soundContext) soundContext = new AudioContextClass();
    if (soundContext.state === "suspended") await soundContext.resume();
    if (!prefs.soundEnabled && !previewWhileMuted) return;

    const patterns = {
      test: { notes: [659.25, 830.61, 987.77, 1174.66], spacing: 0.38, duration: 1.7 },
      event: { notes: [587.33, 783.99], spacing: 0.38, duration: 1.5 },
      sprint: { notes: [523.25, 659.25, 783.99, 1046.5], spacing: 0.34, duration: 1.55 }
    };
    const pattern = patterns[kind] || patterns.event;
    const volume = Math.sqrt(getSoundVolume() / 100);
    const partials = [
      { ratio: 1, gain: 0.42, decay: 1 },
      { ratio: 2.76, gain: 0.09, decay: 0.62 },
      { ratio: 5.4, gain: 0.025, decay: 0.38 }
    ];
    pattern.notes.forEach((frequency, index) => {
      const startAt = soundContext.currentTime + 0.02 + index * pattern.spacing;
      for (const partial of partials) {
        const oscillator = soundContext.createOscillator();
        const gain = soundContext.createGain();
        oscillator.type = "sine";
        const partialFrequency = frequency * partial.ratio;
        oscillator.frequency.setValueAtTime(partialFrequency * 1.006, startAt);
        oscillator.frequency.exponentialRampToValueAtTime(partialFrequency, startAt + 0.035);
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.linearRampToValueAtTime(volume * partial.gain, startAt + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + pattern.duration * partial.decay);
        oscillator.connect(gain);
        gain.connect(soundContext.destination);
        oscillator.start(startAt);
        oscillator.stop(startAt + pattern.duration * partial.decay + 0.02);
      }
    });
  } catch (error) {
    soundUnavailableMessage = error?.message || "Audio alerts are unavailable.";
    prefs.soundEnabled = false;
    savePrefs();
    renderSoundToggle();
    console.error("Could not play ChronoDesk sound:", error);
  }
}

function setSoundEnabled(enabled) {
  prefs.soundEnabled = enabled;
  savePrefs();
  renderSoundToggle();
  if (enabled) void playAlertSound("test");
}

function setCompactHud(compact) {
  prefs.hudCompact = compact;
  if (activeProfile) savePrefs();
  el("mainDashboard").classList.toggle("hidden", compact);
  el("compactHud").classList.toggle("hidden", !compact);
}

function setStageWakeStatus(message, state) {
  const status = el("stageWakeStatus");
  status.textContent = message;
  status.dataset.state = state;
}

async function requestStageWakeLock() {
  if (!prefs.stageMode) return;
  if (document.visibilityState !== "visible") {
    setStageWakeStatus("Paused while the app is hidden; it will resume when visible.", "paused");
    return;
  }
  if (stageWakeLock && !stageWakeLock.released) {
    setStageWakeStatus("LIVE", "active");
    return;
  }
  if (stageWakeLockRequestPending) return;
  if (!navigator.wakeLock?.request) {
    setStageWakeStatus("Screen sleep prevention is not supported by this browser.", "warning");
    return;
  }

  const requestId = ++stageWakeLockRequestId;
  stageWakeLockRequestPending = true;
  setStageWakeStatus("Requesting screen wake lock…", "pending");
  try {
    const wakeLock = await navigator.wakeLock.request("screen");
    if (requestId !== stageWakeLockRequestId || !prefs.stageMode || document.visibilityState !== "visible") {
      await wakeLock.release();
      return;
    }

    stageWakeLock = wakeLock;
    wakeLock.addEventListener("release", () => {
      const wasCurrentWakeLock = stageWakeLock === wakeLock;
      if (wasCurrentWakeLock) stageWakeLock = null;
      if (wasCurrentWakeLock && prefs.stageMode && document.visibilityState === "visible") {
        setStageWakeStatus("The browser or device released the wake lock; the screen may sleep.", "warning");
      }
    }, { once: true });
    setStageWakeStatus("LIVE", "active");
  } catch (error) {
    if (requestId === stageWakeLockRequestId && prefs.stageMode) {
      const detail = error instanceof Error && error.message ? ` ${error.message}` : "";
      setStageWakeStatus(`Could not keep the screen awake.${detail}`, "warning");
    }
  } finally {
    if (requestId === stageWakeLockRequestId) stageWakeLockRequestPending = false;
  }
}

async function releaseStageWakeLock() {
  stageWakeLockRequestId += 1;
  stageWakeLockRequestPending = false;
  const wakeLock = stageWakeLock;
  stageWakeLock = null;
  if (!wakeLock || wakeLock.released) return;

  try {
    await wakeLock.release();
  } catch (error) {
    const detail = error instanceof Error && error.message ? ` ${error.message}` : "";
    setStageWakeStatus(`Could not release the screen wake lock.${detail}`, "warning");
  }
}

function handleStageModeVisibilityChange() {
  if (!prefs.stageMode) return;
  if (document.visibilityState === "visible") {
    void requestStageWakeLock();
  } else {
    setStageWakeStatus("Paused while the app is hidden; it will resume when visible.", "paused");
    void releaseStageWakeLock();
  }
}

function setStageMode(enabled) {
  const overlay = el("stageOverlay");
  const wasEnabled = !overlay.classList.contains("hidden");
  prefs.stageMode = enabled;
  if (activeProfile) savePrefs();
  overlay.classList.toggle("hidden", !enabled);
  if (enabled) {
    void requestStageWakeLock();
  } else {
    setStageWakeStatus("Screen may sleep while Stage Mode is off.", "inactive");
    void releaseStageWakeLock();
  }
  if (enabled && el("introScreen").classList.contains("is-dismissed")) {
    requestAnimationFrame(() => el("exitStageBtn").focus({ preventScroll: true }));
  } else if (wasEnabled && overlay.contains(document.activeElement)) {
    el("stageModeBtn").focus({ preventScroll: true });
  }
}

function pad2(n) {
  return String(Math.max(0, Math.floor(n))).padStart(2, "0");
}

function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${pad2(hrs)}h ${pad2(mins)}m ${pad2(secs)}s`;
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`;
}

function getTzParts(now) {
  const opts = prefs.timezone && prefs.timezone !== "local" ? { timeZone: prefs.timezone } : {};
  const parts = new Intl.DateTimeFormat("en-GB", {
    ...opts,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).formatToParts(now);

  const h = Number(parts.find((p) => p.type === "hour")?.value || 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value || 0);
  const s = Number(parts.find((p) => p.type === "second")?.value || 0);

  const dateStr = new Intl.DateTimeFormat(undefined, {
    ...opts,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(now).toUpperCase();

  return { h, m, s, dateStr };
}

function formatInSelectedTz(dateObj) {
  const opts = prefs.timezone && prefs.timezone !== "local" ? { timeZone: prefs.timezone } : {};
  return new Date(dateObj).toLocaleString(undefined, {
    ...opts,
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function toLocalInputValue(dateObj) {
  const d = new Date(dateObj);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

function getLocalDateKey(dateObj) {
  const date = new Date(dateObj);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function localDateFromKey(dateKey, dayOffset = 0) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day + dayOffset);
}

function formatAllDayDate(item) {
  const dateKey = item.allDayDate || getLocalDateKey(item.start);
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function renderClock(now) {
  const { h, m, s, dateStr } = getTzParts(now);
  const tzLabel = prefs.timezone && prefs.timezone !== "local" ? ` • ${prefs.timezone}` : "";
  el("dateReadout").textContent = `${dateStr}${tzLabel}`;
  el("stageDate").textContent = `${dateStr}${tzLabel}`;
  el("stageTimeLabel").textContent = prefs.timezone && prefs.timezone !== "local"
    ? `LIVE TIME · ${prefs.timezone}`
    : "LIVE LOCAL TIME";

  const timeStr = `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  el("hudClock").textContent = timeStr;
  el("stageClock").textContent = timeStr;

  const face = prefs.clockFace || "chrono";
  const stage = el("clockStage");

  if (face === "liquid") {
    stage.innerHTML = `
      <div class="liquid-clock" role="img" aria-label="Liquid Clock ${timeStr}">
        <div class="liquid-vessel">
          <span class="liquid-wave liquid-wave-one" style="--phase:${-s}s"></span>
          <span class="liquid-wave liquid-wave-two" style="--phase:${-s - 2}s"></span>
          <span class="liquid-readout">${timeStr}</span>
        </div>
        <span class="liquid-caption">LIQUID TIME</span>
      </div>`;
  } else if (face === "retro") {
    stage.innerHTML = `
      <div class="retro-flip-group" role="img" aria-label="Retro Flip ${timeStr}">
        <span class="retro-flip-unit">${pad2(h)}</span><span class="retro-flip-separator">:</span>
        <span class="retro-flip-unit">${pad2(m)}</span><span class="retro-flip-separator">:</span>
        <span class="retro-flip-unit">${pad2(s)}</span>
      </div>`;
  } else if (face === "zen") {
    const hourDeg = (h % 12) * 30 + m * 0.5;
    const minuteDeg = m * 6 + s * 0.1;
    stage.innerHTML = `
      <div class="zen-display" role="img" aria-label="Zen Clock ${timeStr}">
        <div class="zen-clock" style="--hour-angle:${hourDeg}deg;--minute-angle:${minuteDeg}deg">
          <span class="zen-hand zen-hour-hand"></span>
          <span class="zen-hand zen-minute-hand"></span>
          <span class="zen-center"></span>
        </div>
        <span class="zen-time">${pad2(h)}:${pad2(m)}</span>
      </div>`;
  } else if (face === "nixie") {
    const digitGroups = [pad2(h), pad2(m), pad2(s)];
    stage.innerHTML = `
      <div class="nixie-clock" role="img" aria-label="Nixie Glow ${timeStr}">
        ${digitGroups.map((group, index) => `
          ${index ? '<span class="nixie-colon">:</span>' : ""}
          <span class="nixie-pair">${group.split("").map((digit) => `<span class="nixie-tube">${digit}</span>`).join("")}</span>
        `).join("")}
      </div>`;
  } else if (face === "neon") {
    stage.innerHTML = `
      <div class="neon-clock" role="img" aria-label="Neon Pulse ${timeStr}">
        <span class="neon-time">${timeStr}</span>
        <span class="neon-caption">CHRONO / LIVE</span>
      </div>`;
  } else if (face === "flip") {
    stage.innerHTML = `<div class="flip-group"><span class="flip-unit">${pad2(h)}</span><span>:</span><span class="flip-unit">${pad2(m)}</span><span>:</span><span class="flip-unit">${pad2(s)}</span></div>`;
  } else if (face === "orbital") {
    const dayPct = Math.round(((h * 3600 + m * 60 + s) / 86400) * 100);
    const deg = (s / 60) * 360;
    stage.innerHTML = `<div class="orbital-wrap"><div class="orbital-ring" style="--deg:${deg}deg"><div class="orbital-inner">${pad2(s)}s</div></div><div><div class="chrono-time">${timeStr}</div><div class="muted">${dayPct}% of day elapsed</div></div></div>`;
  } else if (face === "analog") {
    const secDeg = s * 6;
    const minDeg = m * 6 + s * 0.1;
    const hrDeg = (h % 12) * 30 + m * 0.5;
    stage.innerHTML = `
      <svg width="96" height="96" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" stroke-width="2" opacity="0.35" />
        <line x1="50" y1="50" x2="50" y2="24" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" transform="rotate(${hrDeg} 50 50)" />
        <line x1="50" y1="50" x2="50" y2="14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" transform="rotate(${minDeg} 50 50)" />
        <line x1="50" y1="50" x2="50" y2="10" stroke="#FF4D1C" stroke-width="1.5" transform="rotate(${secDeg} 50 50)" />
        <circle cx="50" cy="50" r="3" fill="currentColor" />
      </svg>`;
  } else {
    stage.innerHTML = `<div class="chrono-time">${timeStr}</div>`;
  }
}

function evaluateTimeline(now) {
  const t = now.getTime();
  const sorted = [...entries].sort((a, b) => new Date(a.start) - new Date(b.start));

  const live = sorted.find((e) => !e.done && new Date(e.start).getTime() <= t && new Date(e.end).getTime() > t);
  const upcoming = sorted.find((e) => !e.done && new Date(e.start).getTime() > t);

  const badge = el("spotlightBadge");
  if (live) {
    const startMs = new Date(live.start).getTime();
    const endMs = new Date(live.end).getTime();
    const pct = Math.min(100, Math.max(0, ((t - startMs) / Math.max(1, endMs - startMs)) * 100));
    const rem = formatDuration(endMs - t);
    badge.textContent = "LIVE NOW";
    badge.classList.add("live");
    el("spotlightTitle").textContent = live.title;
    el("spotlightCountdown").textContent = `${rem} left`;
    el("spotlightProgress").style.width = `${pct.toFixed(1)}%`;
    el("hudTask").textContent = live.title;
    el("hudCountdown").textContent = rem;
    el("stageSpotlight").textContent = live.title;
    el("stageCountdown").textContent = `${rem} REMAINING`;
    el("stageStatus").textContent = "LIVE NOW";
    el("stageStatus").className = "stage-status live";
    el("stageEventMeta").textContent = live.allDay
      ? `${live.category || "Event"} • ALL DAY • ${formatAllDayDate(live)}`
      : `${live.category || "Event"} • ${formatInSelectedTz(live.start)} – ${formatInSelectedTz(live.end)}`;
    el("stageProgressTrack").classList.remove("hidden");
    el("stageProgressTrack").setAttribute("aria-valuenow", String(Math.round(pct)));
    el("stageProgressTrack").setAttribute("aria-valuetext", `${Math.round(pct)}% elapsed`);
    el("stageProgress").style.width = `${pct.toFixed(1)}%`;
  } else if (upcoming) {
    const startMs = new Date(upcoming.start).getTime();
    const rem = formatDuration(startMs - t);
    badge.textContent = "NEXT UP";
    badge.classList.remove("live");
    el("spotlightTitle").textContent = upcoming.title;
    el("spotlightCountdown").textContent = `Starts in ${rem}`;
    el("spotlightProgress").style.width = "0%";
    el("hudTask").textContent = `Next: ${upcoming.title}`;
    el("hudCountdown").textContent = rem;
    el("stageSpotlight").textContent = upcoming.title;
    el("stageCountdown").textContent = `STARTS IN ${rem}`;
    el("stageStatus").textContent = "UP NEXT";
    el("stageStatus").className = "stage-status upcoming";
    el("stageEventMeta").textContent = upcoming.allDay
      ? `${upcoming.category || "Event"} • ALL DAY • ${formatAllDayDate(upcoming)}`
      : `${upcoming.category || "Event"} • ${formatInSelectedTz(upcoming.start)} – ${formatInSelectedTz(upcoming.end)}`;
    el("stageProgressTrack").classList.add("hidden");
    el("stageProgress").style.width = "0%";
  } else {
    badge.textContent = "STANDBY";
    badge.classList.remove("live");
    el("spotlightTitle").textContent = "All scheduled blocks complete or none queued";
    el("spotlightCountdown").textContent = "--:--:--";
    el("spotlightProgress").style.width = "0%";
    el("hudTask").textContent = "Standby";
    el("hudCountdown").textContent = "--:--";
    el("stageSpotlight").textContent = "All Scheduled Blocks Complete";
    el("stageCountdown").textContent = "STANDBY";
    el("stageStatus").textContent = "STANDBY";
    el("stageStatus").className = "stage-status standby";
    el("stageEventMeta").textContent = "No upcoming events";
    el("stageProgressTrack").classList.add("hidden");
    el("stageProgress").style.width = "0%";
  }

  for (const item of entries) {
    if (item.done || item.allDay) continue;
    const alertMs = (Number(item.alertMinutes) || 0) * 60000;
    const fireAt = new Date(item.start).getTime() - alertMs;
    const key = `${item.id}-${item.alertMinutes}`;
    if (t >= fireAt && t <= fireAt + 5000 && !notifiedKeys.has(key)) {
      notifiedKeys.add(key);
      void playAlertSound("event");
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification("ChronoDesk Alert", { body: item.title });
      }
    }
  }
}

function renderRadar(now) {
  const t = now.getTime();
  const pinned = entries
    .filter((e) => e.pinned && !e.done)
    .sort((a, b) => new Date(a.start) - new Date(b.start));

  el("radarCount").textContent = `${pinned.length} PINNED`;
  const grid = el("radarGrid");

  if (!pinned.length) {
    grid.innerHTML = `<div class="muted">No pinned hackathons or deadlines. Pin any entry to monitor live countdowns here.</div>`;
    return;
  }

  grid.innerHTML = pinned.map((item) => {
    const targetMs = new Date(item.start).getTime();
    const diff = targetMs - t;
    const isUrgent = diff > 0 && diff <= 3600000;
    const label = diff > 0 ? formatDuration(diff) : "STARTED / DUE";
    return `
      <div class="radar-item ${isUrgent ? "urgent" : ""}">
        <div class="eyebrow">${escapeHtml(item.category)}</div>
        <div class="task-title">${escapeHtml(item.title)}</div>
        <div class="radar-countdown">${label}</div>
      </div>
    `;
  }).join("");
}

function getPhaseDefinitions() {
  const savedPhases = Array.isArray(prefs.phases) ? prefs.phases : [];
  return PHASES.map((phase, index) => {
    const saved = savedPhases[index];
    const savedCoachActions = Array.isArray(saved?.coachActions)
      ? saved.coachActions.filter((action) => typeof action === "string" && action.trim()).slice(0, 5)
      : [];
    return {
      ...phase,
      name: typeof saved?.name === "string" && saved.name.trim() ? saved.name.trim() : phase.name,
      rule: typeof saved?.rule === "string" && saved.rule.trim() ? saved.rule.trim() : phase.rule,
      coachActions: savedCoachActions.length ? savedCoachActions : phase.coachActions
    };
  });
}

function renderPhases() {
  const phases = getPhaseDefinitions();
  const idx = Math.max(0, Math.min(phases.length - 1, prefs.phaseIndex || 0));
  const current = phases[idx];
  el("phaseStepper").innerHTML = phases.map((p, i) => `
    <button type="button" class="phase-step ${i === idx ? "active" : ""} ${i < idx ? "done" : ""}" onclick="setPhase(${i})">
      <div class="phase-step-num">PHASE 0${i + 1}</div>
      <div class="phase-step-name">${escapeHtml(p.name)}</div>
    </button>
  `).join("");

  el("phaseRuleBox").innerHTML = `<strong>Active Stage — ${escapeHtml(current.name)}:</strong> ${escapeHtml(current.rule)}`;
  el("stagePhase").textContent = `PHASE 0${idx + 1} // ${current.name.toUpperCase()}`;
  if (phaseCoachAnalyzed) renderLocalPhaseCoach();
}

function setPhaseEditorOpen(open) {
  const editor = el("phaseEditor");
  const editButton = el("editPhaseBtn");
  const wasOpen = editButton.getAttribute("aria-expanded") === "true";
  editor.classList.toggle("hidden", !open);
  editButton.setAttribute("aria-expanded", String(open));
  editButton.textContent = open ? "Close editor" : "Edit phase";
  if (open) {
    const phases = getPhaseDefinitions();
    const idx = Math.max(0, Math.min(phases.length - 1, prefs.phaseIndex || 0));
    el("phaseNameInput").value = phases[idx].name;
    el("phaseRuleInput").value = phases[idx].rule;
    el("phaseCoachActionsInput").value = phases[idx].coachActions.join("\n");
    el("phaseNameInput").focus();
  } else if (wasOpen) {
    editButton.focus();
  }
}

function renderLocalPhaseCoach() {
  phaseCoachAnalyzed = true;
  const phases = getPhaseDefinitions();
  const phaseIndex = Math.max(0, Math.min(phases.length - 1, prefs.phaseIndex || 0));
  const phase = phases[phaseIndex];
  const checklist = Array.isArray(prefs.checklist) ? prefs.checklist : [];
  const roles = Array.isArray(prefs.roles) ? prefs.roles : [];
  const completedCount = checklist.filter((item) => item.checked).length;
  const pendingItems = checklist.filter((item) => !item.checked);
  const blockedRoles = roles.filter((role) => role.state === "Blocked");
  const now = Date.now();
  const schedule = entries
    .filter((entry) => !entry.done)
    .map((entry) => ({
      entry,
      start: new Date(entry.start).getTime(),
      end: new Date(entry.end).getTime()
    }))
    .filter((item) => Number.isFinite(item.start) && Number.isFinite(item.end) && item.end > now)
    .sort((a, b) => a.start - b.start);
  const activeBlocks = schedule.filter((item) => item.start <= now);
  const nextBlock = schedule.find((item) => item.start > now);
  const recommendations = [];

  blockedRoles.slice(0, 2).forEach((role) => {
    recommendations.push(`Unblock ${role.owner}: ${role.task}.`);
  });
  if (blockedRoles.length > 2) {
    recommendations.push(`${blockedRoles.length - 2} more team track(s) are marked blocked.`);
  }

  if (pendingItems.length) {
    recommendations.push(`Next deliverable to verify: ${pendingItems[0].label}.`);
  } else if (checklist.length) {
    recommendations.push("All submission checklist items are marked ready; verify the links and files before handoff.");
  }

  if (activeBlocks.length > 1) {
    recommendations.push(`${activeBlocks.length} schedule blocks are active at once; resolve the overlap before focusing.`);
  } else if (activeBlocks.length === 1) {
    recommendations.push(`Focus now: ${activeBlocks[0].entry.title}.`);
  } else if (nextBlock) {
    const startsAt = nextBlock.entry.allDay
      ? formatAllDayDate(nextBlock.entry)
      : formatInSelectedTz(nextBlock.entry.start);
    recommendations.push(`Upcoming work block: ${nextBlock.entry.title} (${startsAt}).`);
  } else {
    recommendations.push("No active or upcoming work block is scheduled; add a focused block to your timetable.");
  }

  recommendations.push(...phase.coachActions);
  el("phaseCoachOutput").innerHTML = `
    <div class="phase-coach-summary">
      <strong>Phase 0${phaseIndex + 1} · ${escapeHtml(phase.name)}</strong>
      <span>${completedCount}/${checklist.length} deliverables ready · ${blockedRoles.length} team blockers</span>
    </div>
    <ul class="phase-coach-list">${recommendations.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
  `;
  el("phaseCoachRefreshBtn").textContent = "Refresh analysis";
}

window.setPhase = (idx) => {
  if (el("editPhaseBtn").getAttribute("aria-expanded") === "true") setPhaseEditorOpen(false);
  prefs.phaseIndex = idx;
  savePrefs();
  renderPhases();
};

function renderChecklist() {
  const list = prefs.checklist || [];
  const doneCount = list.filter((i) => i.checked).length;
  el("readinessScore").textContent = `${doneCount}/${list.length} READY`;

  el("checklistItems").innerHTML = list.map((item) => `
    <label class="check-row ${item.checked ? "checked" : ""}">
      <div style="display:flex;align-items:center;gap:8px;">
        <input type="checkbox" ${item.checked ? "checked" : ""} onchange="toggleCheck('${item.id}')" />
        <span>${escapeHtml(item.label)}</span>
      </div>
      <button type="button" class="icon-btn" onclick="removeCheck('${item.id}')" aria-label="Remove item">&times;</button>
    </label>
  `).join("");
  if (phaseCoachAnalyzed) renderLocalPhaseCoach();
}

window.toggleCheck = (id) => {
  prefs.checklist = prefs.checklist.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i));
  savePrefs();
  renderChecklist();
};

window.removeCheck = (id) => {
  prefs.checklist = prefs.checklist.filter((i) => i.id !== id);
  savePrefs();
  renderChecklist();
};

function renderRoles() {
  const roles = prefs.roles || [];
  el("teamGrid").innerHTML = roles.map((r) => {
    const cls = r.state === "Blocked" ? "blocked" : r.state === "Done" ? "done" : "";
    return `
      <div class="team-card-item">
        <div class="team-top">
          <strong>${escapeHtml(r.owner)}</strong>
          <span class="state-tag ${cls}">${escapeHtml(r.state)}</span>
        </div>
        <div class="muted">${escapeHtml(r.task)}</div>
        <div style="display:flex;gap:6px;margin-top:4px;">
          <button type="button" class="btn btn-ghost compact-btn" onclick="cycleRoleState('${r.id}')">Cycle Status</button>
          <button type="button" class="btn btn-ghost compact-btn" onclick="deleteRole('${r.id}')">Del</button>
        </div>
      </div>
    `;
  }).join("");
  if (phaseCoachAnalyzed) renderLocalPhaseCoach();
}

window.cycleRoleState = (id) => {
  const order = ["Building", "Testing", "Blocked", "Done"];
  prefs.roles = prefs.roles.map((r) => {
    if (r.id !== id) return r;
    const next = order[(order.indexOf(r.state) + 1) % order.length];
    return { ...r, state: next };
  });
  savePrefs();
  renderRoles();
};

window.deleteRole = (id) => {
  prefs.roles = prefs.roles.filter((r) => r.id !== id);
  savePrefs();
  renderRoles();
};

function renderDiagnostics() {
  const sorted = [...entries]
    .filter((e) => !e.done)
    .sort((a, b) => new Date(a.start) - new Date(b.start));

  const issues = [];
  for (let i = 0; i < sorted.length; i++) {
    const currStart = new Date(sorted[i].start).getTime();
    const currEnd = new Date(sorted[i].end).getTime();
    for (let j = i + 1; j < sorted.length; j++) {
      const nextStart = new Date(sorted[j].start).getTime();
      const nextEnd = new Date(sorted[j].end).getTime();
      if (currStart < nextEnd && nextStart < currEnd) {
        issues.push({ warn: true, text: `Overlap: "${sorted[i].title}" and "${sorted[j].title}".` });
      }
    }
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    const currEnd = new Date(sorted[i].end).getTime();
    const nextStart = new Date(sorted[i + 1].start).getTime();
    if (currEnd <= nextStart && nextStart - currEnd < 10 * 60000) {
      issues.push({ warn: false, text: `Tight gap (<10m) before "${sorted[i + 1].title}".` });
    }
  }

  el("conflictCount").textContent = `${issues.length} ISSUES`;
  if (!issues.length) {
    el("diagList").innerHTML = `<div class="diag-item">No overlaps or tight transition gaps detected.</div>`;
    return;
  }

  el("diagList").innerHTML = issues.map((iss) => `
    <div class="diag-item ${iss.warn ? "warn" : ""}">${escapeHtml(iss.text)}</div>
  `).join("");
}

function renderTasks(now) {
  const t = now.getTime();
  const q = searchQuery.trim().toLowerCase();

  const filtered = [...entries]
    .sort((a, b) => new Date(a.start) - new Date(b.start))
    .filter((item) => {
      if (activeFilter === "active" && (item.done || new Date(item.end).getTime() < t)) return false;
      if (activeFilter === "done" && !item.done) return false;
      if (!q) return true;
      return item.title.toLowerCase().includes(q) || item.category.toLowerCase().includes(q) || (item.notes || "").toLowerCase().includes(q);
    });

  const list = el("taskList");
  if (!filtered.length) {
    list.innerHTML = `<div class="muted">No matching timetable entries found.</div>`;
    return;
  }

  list.innerHTML = filtered.map((item) => {
    const startMs = new Date(item.start).getTime();
    const endMs = new Date(item.end).getTime();
    const isLive = !item.done && startMs <= t && endMs > t;
    return `
      <div class="task-row ${item.done ? "done" : ""}">
        <div class="task-main">
          <input type="checkbox" ${item.done ? "checked" : ""} onchange="toggleDone('${item.id}')" aria-label="Mark complete" />
          <div>
            <div class="task-title">${escapeHtml(item.title)} ${isLive ? '<span class="status-badge live">LIVE</span>' : ""}</div>
            <div class="task-meta">${escapeHtml(item.category)} • ${item.allDay ? `All day · ${formatAllDayDate(item)}` : `${formatInSelectedTz(item.start)} – ${formatInSelectedTz(item.end)}`}</div>
            ${item.notes ? `<div class="task-meta">${escapeHtml(item.notes)}</div>` : ""}
          </div>
        </div>
        <div class="task-actions">
          <button type="button" class="btn btn-ghost compact-btn pin-toggle-btn ${item.pinned ? "is-pinned" : ""}" data-pin-id="${escapeHtml(item.id)}" aria-label="${item.pinned ? "Unpin" : "Pin"} ${escapeHtml(item.title)}" aria-pressed="${Boolean(item.pinned)}" title="${item.pinned ? "Remove from" : "Add to"} Hackathon &amp; Critical Deadline Radar">${item.pinned ? "Unpin" : "Pin"}</button>
          <button type="button" class="btn btn-ghost compact-btn" onclick="openEditModal('${item.id}')">Edit</button>
          <button type="button" class="btn btn-ghost compact-btn" onclick="deleteEntry('${item.id}')">Del</button>
        </div>
      </div>
    `;
  }).join("");
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

let ocrScriptPromise = null;
let photoOcrWorker = null;
let photoOcrRunId = 0;
let photoPreviewUrl = null;
let photoCandidates = [];

function loadOcrEngine() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!ocrScriptPromise) {
    ocrScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      script.onload = () => {
        if (window.Tesseract) resolve(window.Tesseract);
        else reject(new Error("OCR engine failed to initialize."));
      };
      script.onerror = () => {
        ocrScriptPromise = null;
        reject(new Error("Could not load the OCR engine. Check your internet connection and try again."));
      };
      document.head.appendChild(script);
    });
  }
  return ocrScriptPromise;
}

function datePartsToKey(year, month, day) {
  const y = year == null ? new Date().getFullYear() : Number(year);
  const fullYear = y < 100 ? 2000 + y : y;
  const date = new Date(fullYear, Number(month) - 1, Number(day));
  if (date.getFullYear() !== fullYear || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) return null;
  return `${fullYear}-${String(Number(month)).padStart(2, "0")}-${String(Number(day)).padStart(2, "0")}`;
}

function findOcrDate(line) {
  let match = line.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (match) return { dateKey: datePartsToKey(match[1], match[2], match[3]), index: match.index, length: match[0].length };

  match = line.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/);
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const month = first > 12 ? second : second > 12 ? first : second;
    const day = first > 12 ? first : second > 12 ? second : first;
    return { dateKey: datePartsToKey(match[3], month, day), index: match.index, length: match[0].length };
  }

  const monthPattern = "(January|February|March|April|May|June|July|August|September|October|November|December|Jan\\.?|Feb\\.?|Mar\\.?|Apr\\.?|Jun\\.?|Jul\\.?|Aug\\.?|Sep\\.?|Sept\\.?|Oct\\.?|Nov\\.?|Dec\\.?)";
  match = line.match(new RegExp(`\\b${monthPattern}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, "i"));
  if (match) {
    const month = new Date(`${match[1]} 1, 2000`).getMonth() + 1;
    return { dateKey: datePartsToKey(match[3], month, match[2]), index: match.index, length: match[0].length };
  }
  match = line.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${monthPattern}(?:,?\\s+(\\d{4}))?\\b`, "i"));
  if (match) {
    const monthText = match[2];
    const month = new Date(`${monthText} 1, 2000`).getMonth() + 1;
    return { dateKey: datePartsToKey(match[3], month, match[1]), index: match.index, length: match[0].length };
  }
  return null;
}

function extractOcrTimes(text) {
  const times = [];
  const ranges = [];
  const pattern = /\b(\d{1,2})(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)?\b/gi;
  for (const match of text.matchAll(pattern)) {
    let hour = Number(match[1]);
    const minute = Number(match[2] || 0);
    const meridiem = (match[3] || "").toLowerCase().replaceAll(".", "");
    if (!match[2] && !meridiem) continue;
    if (hour > 23 || (meridiem && (hour < 1 || hour > 12))) continue;
    if (meridiem === "pm" && hour !== 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    times.push({ hour, minute });
    ranges.push([match.index, match.index + match[0].length]);
  }
  let title = text;
  for (const [start, end] of ranges.reverse()) title = `${title.slice(0, start)} ${title.slice(end)}`;
  return { times, title: title.replace(/\b(?:to|until)\b/gi, " ").replace(/[-–—|•]+/g, " ").replace(/\s+/g, " ").trim() };
}

function createPhotoCandidate(title, dateKey, times, index) {
  const cleanTitle = title.replace(/^[\s:;,.\-–—|•]+|[\s:;,.\-–—|•]+$/g, "").trim();
  if (cleanTitle.length < 2 || /^(schedule|agenda|event schedule|events?|program|programme|date)$/i.test(cleanTitle)) return null;
  const allDay = !times.length;
  const start = localDateFromKey(dateKey);
  let end;
  if (allDay) {
    end = localDateFromKey(dateKey, 1);
  } else {
    start.setHours(times[0].hour, times[0].minute, 0, 0);
    if (times[1]) {
      end = localDateFromKey(dateKey);
      end.setHours(times[1].hour, times[1].minute, 0, 0);
      if (end <= start) end.setDate(end.getDate() + 1);
    } else {
      end = new Date(start.getTime() + 60 * 60 * 1000);
    }
  }
  return {
    id: `photo-${Date.now()}-${index}`,
    title: cleanTitle,
    category: "Personal",
    start: start.toISOString(),
    end: end.toISOString(),
    alertMinutes: 0,
    notes: "",
    pinned: false,
    done: false,
    allDay,
    ...(allDay ? { allDayDate: dateKey } : {}),
    selected: true
  };
}

function extractScheduleCandidates(text) {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const found = [];
  let activeDate = null;
  const addCandidate = (title, dateKey, times) => {
    const candidate = createPhotoCandidate(title, dateKey, times, found.length);
    if (!candidate) return;
    if (found.some((item) => item.title.toLowerCase() === candidate.title.toLowerCase() && item.start === candidate.start)) return;
    found.push(candidate);
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const dateMatch = findOcrDate(line);
    if (dateMatch?.dateKey) activeDate = dateMatch.dateKey;
    const dateKey = dateMatch?.dateKey || activeDate;
    if (!dateKey) continue;

    let withoutDate = line;
    if (dateMatch?.dateKey) {
      withoutDate = `${line.slice(0, dateMatch.index)} ${line.slice(dateMatch.index + dateMatch.length)}`;
      withoutDate = withoutDate.replace(/\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b,?/gi, "");
    }
    const { times, title } = extractOcrTimes(withoutDate);

    if (dateMatch?.dateKey) {
      if (title) {
        addCandidate(title, dateKey, times);
      } else {
        const nextLine = lines[i + 1];
        let usedNextLine = false;
        if (nextLine && !findOcrDate(nextLine)) {
          const nextTimes = extractOcrTimes(nextLine);
          if (nextTimes.title) {
            addCandidate(nextTimes.title, dateKey, nextTimes.times);
            i++;
            usedNextLine = true;
          }
        }
        if (!usedNextLine && i > 0 && !findOcrDate(lines[i - 1])) {
          const previous = extractOcrTimes(lines[i - 1]);
          if (previous.title) addCandidate(previous.title, dateKey, previous.times);
        }
      }
    } else if (times.length && title) {
      addCandidate(title, dateKey, times);
    }
  }
  return found;
}

function renderPhotoCandidates() {
  const list = el("photoCandidateList");
  list.innerHTML = photoCandidates.map((item, index) => `
    <label class="photo-candidate">
      <input type="checkbox" data-photo-index="${index}" ${item.selected ? "checked" : ""} />
      <span>
        <strong>${escapeHtml(item.title)}</strong>
        <span class="muted">${item.allDay ? `All day · ${formatAllDayDate(item)}` : `${formatInSelectedTz(item.start)} – ${formatInSelectedTz(item.end)}`}</span>
      </span>
    </label>
  `).join("");
  const selectedCount = photoCandidates.filter((item) => item.selected).length;
  el("addPhotoEntriesBtn").disabled = selectedCount === 0;
  el("addPhotoEntriesBtn").textContent = `Add ${selectedCount} selected event${selectedCount === 1 ? "" : "s"}`;
}

function closePhotoPreview() {
  photoOcrRunId++;
  if (photoOcrWorker) {
    const worker = photoOcrWorker;
    photoOcrWorker = null;
    worker.terminate().catch((error) => console.error("Could not stop OCR worker:", error));
  }
  if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
  photoPreviewUrl = null;
  photoCandidates = [];
  el("photoInput").value = "";
  el("photoInput").disabled = false;
  el("photoPreviewImage").removeAttribute("src");
  el("photoPreviewImage").classList.add("hidden");
  el("photoCandidateList").innerHTML = "";
  el("photoOcrText").textContent = "";
  el("photoOcrDetails").classList.add("hidden");
  el("photoImportPreview").classList.add("hidden");
}

async function processSchedulePhoto(file) {
  const runId = ++photoOcrRunId;
  if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
  photoPreviewUrl = URL.createObjectURL(file);
  const previewImage = el("photoPreviewImage");
  previewImage.src = photoPreviewUrl;
  previewImage.classList.remove("hidden");
  el("photoImportPreview").classList.remove("hidden");
  photoCandidates = [];
  el("photoCandidateList").innerHTML = "";
  el("photoOcrDetails").classList.add("hidden");
  el("addPhotoEntriesBtn").disabled = true;
  el("photoImportStatus").textContent = "Loading local OCR engine…";
  el("photoInput").disabled = true;

  let worker = null;
  try {
    const tesseract = await loadOcrEngine();
    if (runId !== photoOcrRunId) return;
    worker = await tesseract.createWorker("eng", 1, {
      logger: (message) => {
        if (runId !== photoOcrRunId) return;
        if (message.status === "recognizing text") {
          el("photoImportStatus").textContent = `Reading photo… ${Math.round((message.progress || 0) * 100)}%`;
        } else if (message.status) {
          el("photoImportStatus").textContent = `${message.status}…`;
        }
      }
    });
    photoOcrWorker = worker;
    if (runId !== photoOcrRunId) return;
    const result = await worker.recognize(file);
    if (runId !== photoOcrRunId) return;
    const recognizedText = result.data.text || "";
    el("photoOcrText").textContent = recognizedText || "No text was recognized.";
    el("photoOcrDetails").classList.remove("hidden");
    photoCandidates = extractScheduleCandidates(recognizedText);
    renderPhotoCandidates();
    el("photoImportStatus").textContent = photoCandidates.length
      ? `Found ${photoCandidates.length} candidate event${photoCandidates.length === 1 ? "" : "s"}. Review and add the selected events.`
      : "No date-and-event pairs were detected. Review the recognized text or try a clearer photo.";
  } catch (error) {
    if (runId === photoOcrRunId) {
      el("photoImportStatus").textContent = `Photo extraction failed: ${error?.message || String(error)}`;
    }
  } finally {
    if (worker && photoOcrWorker === worker) {
      photoOcrWorker = null;
      try {
        await worker.terminate();
      } catch (error) {
        console.error("Could not stop OCR worker:", error);
      }
    }
    if (runId === photoOcrRunId) {
      el("photoInput").disabled = false;
      el("photoInput").value = "";
    }
  }
}

function normalizeGithubRepo(value) {
  const repoInput = value.trim();
  let repoPath = repoInput;
  if (/^https?:\/\//i.test(repoInput)) {
    try {
      const repoUrl = new URL(repoInput);
      if (repoUrl.hostname.toLowerCase() !== "github.com") return null;
      repoPath = repoUrl.pathname.replace(/^\/|\/$/g, "");
    } catch {
      return null;
    }
  }
  repoPath = repoPath.replace(/\.git$/i, "");
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repoPath) ? repoPath : null;
}

async function fetchGithubCommits(repo, token, signal) {
  const [owner, name] = repo.split("/");
  const now = new Date();
  const from = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const commits = [];
  let truncated = false;
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28"
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  for (let page = 1; page <= 10; page++) {
    const url = new URL(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commits`);
    url.searchParams.set("since", from.toISOString());
    url.searchParams.set("until", now.toISOString());
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(page));

    const response = await fetch(url, { headers, signal });
    if (!response.ok) {
      let detail = "";
      try {
        const body = await response.json();
        detail = body.message || "";
      } catch {
        detail = "";
      }
      if (response.status === 401) throw new Error("GitHub rejected the token. Check it and try again.");
      if (response.status === 403) throw new Error(detail || "GitHub denied access or the API rate limit was reached.");
      if (response.status === 404) throw new Error("Repository not found or the token cannot access it.");
      throw new Error(detail || `GitHub returned HTTP ${response.status}.`);
    }
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error("GitHub returned an unexpected commit list.");
    commits.push(...batch);
    if (batch.length < 100) break;
    if (page === 10) truncated = true;
  }
  return { commits, now, from, truncated };
}

function renderGithubActivity(commits, now) {
  const countsByDay = new Map();
  for (const commit of commits) {
    const dateValue = commit.commit?.author?.date || commit.commit?.committer?.date;
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) continue;
    const key = date.toISOString().slice(0, 10);
    countsByDay.set(key, (countsByDay.get(key) || 0) + 1);
  }

  const days = [];
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  for (let offset = 13; offset >= 0; offset--) {
    const day = new Date(today.getTime() - offset * 24 * 60 * 60 * 1000);
    const key = day.toISOString().slice(0, 10);
    days.push({ key, count: countsByDay.get(key) || 0, label: `${day.getUTCMonth() + 1}/${day.getUTCDate()}` });
  }

  const maxCount = Math.max(1, ...days.map((day) => day.count));
  el("githubActivityChart").innerHTML = days.map((day) => {
    const height = Math.max(3, (day.count / maxCount) * 58);
    return `<div class="github-day" title="${day.label}: ${day.count} commits">
      <span class="github-day-count">${day.count}</span>
      <div class="github-day-bar" style="height:${height}px"></div>
      <span class="github-day-label">${day.label}</span>
    </div>`;
  }).join("");
}

function renderRecentGithubCommits(commits) {
  const recent = commits.slice(0, 5);
  if (!recent.length) {
    el("githubCommitList").innerHTML = `<div class="muted">No commits found in the last 14 days.</div>`;
    return;
  }
  el("githubCommitList").innerHTML = recent.map((commit) => {
    const message = (commit.commit?.message || "Untitled commit").split(/\r?\n/, 1)[0].slice(0, 140);
    const date = commit.commit?.author?.date || commit.commit?.committer?.date;
    const url = (() => {
      try {
        const parsed = new URL(commit.html_url);
        return parsed.origin === "https://github.com" ? parsed.href : "";
      } catch {
        return "";
      }
    })();
    const display = `${message} (${String(commit.sha || "").slice(0, 7)})`;
    const dateLabel = date && !Number.isNaN(new Date(date).getTime())
      ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(date))
      : "Unknown date";
    return `<div class="github-commit">
      ${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(message)}">${escapeHtml(display)}</a>` : `<span>${escapeHtml(display)}</span>`}
      <time>${escapeHtml(dateLabel)}</time>
    </div>`;
  }).join("");
}

function renderGithubSync(result) {
  const { commits, now } = result;
  const currentStart = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const previousStart = now.getTime() - 14 * 24 * 60 * 60 * 1000;
  const validCommits = commits.map((commit) => {
    const value = commit.commit?.author?.date || commit.commit?.committer?.date;
    return { commit, timestamp: new Date(value).getTime() };
  }).filter((item) => Number.isFinite(item.timestamp));
  const currentCount = validCommits.filter((item) => item.timestamp >= currentStart).length;
  const previousCount = validCommits.filter((item) => item.timestamp >= previousStart && item.timestamp < currentStart).length;
  const velocity = previousCount === 0
    ? (currentCount === 0 ? "0%" : "New")
    : `${currentCount >= previousCount ? "+" : ""}${Math.round(((currentCount - previousCount) / previousCount) * 100)}%`;

  el("githubCurrentCount").textContent = String(currentCount);
  el("githubPreviousCount").textContent = String(previousCount);
  el("githubVelocity").textContent = velocity;
  el("githubDailyAverage").textContent = (currentCount / 7).toFixed(2);
  renderGithubActivity(commits, now);
  renderRecentGithubCommits(commits);
  el("githubSyncStatus").textContent = `Synced ${new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(now)}${result.truncated ? " • Showing first 1,000 commits" : ""}`;
}

function toIcsUtc(isoStr) {
  return new Date(isoStr).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

function toIcsDate(dateKey) {
  return dateKey.replaceAll("-", "");
}

function escapeIcsText(value) {
  return String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function exportIcs() {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ChronoDesk Pro//EN",
    "CALSCALE:GREGORIAN"
  ];
  for (const item of entries) {
    const uid = item.importUid || `${item.id}@chronodesk.local`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${escapeIcsText(uid)}`,
      `DTSTAMP:${toIcsUtc(new Date().toISOString())}`,
      item.allDay
        ? `DTSTART;VALUE=DATE:${toIcsDate(item.allDayDate || getLocalDateKey(item.start))}`
        : `DTSTART:${toIcsUtc(item.start)}`,
      item.allDay
        ? `DTEND;VALUE=DATE:${toIcsDate(getLocalDateKey(item.end))}`
        : `DTEND:${toIcsUtc(item.end)}`,
      `SUMMARY:${escapeIcsText(item.title)}`,
      `DESCRIPTION:${escapeIcsText(item.notes || item.category)}`,
      `CATEGORIES:${escapeIcsText(item.category || "Event")}`,
      `X-CHRONODESK-ALERT-MINUTES:${Number(item.alertMinutes) || 0}`,
      ...(item.done ? ["STATUS:COMPLETED"] : []),
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  const blob = new Blob([lines.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "chronodesk-pro.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function unfoldIcsLines(text) {
  const lines = String(text).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const unfolded = [];
  for (const line of lines) {
    if (/^[ \t]/.test(line) && unfolded.length) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function parseIcsProperty(line) {
  const separator = line.indexOf(":");
  if (separator <= 0) return null;
  const [name, ...rawParams] = line.slice(0, separator).split(";");
  const params = {};
  for (const rawParam of rawParams) {
    const equals = rawParam.indexOf("=");
    if (equals < 0) continue;
    const key = rawParam.slice(0, equals).toUpperCase();
    params[key] = rawParam.slice(equals + 1).replace(/^"|"$/g, "");
  }
  return { name: name.toUpperCase(), params, value: line.slice(separator + 1) };
}

function unescapeIcsText(value) {
  return String(value || "")
    .replace(/\\([nN,;\\])/g, (_, character) => {
      if (character.toLowerCase() === "n") return "\n";
      return character;
    });
}

function icsDateKey(value) {
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (!match) throw new Error(`Unsupported calendar date: ${value}`);
  const key = `${match[1]}-${match[2]}-${match[3]}`;
  const date = localDateFromKey(key);
  if (getLocalDateKey(date) !== key) throw new Error(`Invalid calendar date: ${value}`);
  return key;
}

function dateInIcsTimezone(year, month, day, hour, minute, second, timezone) {
  let timestamp = Date.UTC(year, month - 1, day, hour, minute, second);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });
  const target = Date.UTC(year, month - 1, day, hour, minute, second);
  for (let attempt = 0; attempt < 3; attempt++) {
    const values = Object.fromEntries(formatter.formatToParts(new Date(timestamp)).map((part) => [part.type, Number(part.value)]));
    const represented = Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute, values.second);
    timestamp += target - represented;
  }
  return new Date(timestamp);
}

function parseIcsDate(property) {
  if (!property) return null;
  const value = property.value.trim();
  if (property.params.VALUE?.toUpperCase() === "DATE" || /^\d{8}$/.test(value)) {
    return { allDay: true, dateKey: icsDateKey(value), date: null };
  }

  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(value);
  if (!match) throw new Error(`Unsupported calendar date/time: ${value}`);
  const [, yearText, monthText, dayText, hourText, minuteText, secondText = "00", utcMarker] = match;
  const parts = [Number(yearText), Number(monthText), Number(dayText), Number(hourText), Number(minuteText), Number(secondText)];
  const [year, month, day, hour, minute, second] = parts;
  const checkDate = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    checkDate.getUTCFullYear() !== year || checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day || checkDate.getUTCHours() !== hour ||
    checkDate.getUTCMinutes() !== minute || checkDate.getUTCSeconds() !== second
  ) {
    throw new Error(`Invalid calendar date/time: ${value}`);
  }
  const date = utcMarker
    ? new Date(Date.UTC(year, month - 1, day, hour, minute, second))
    : property.params.TZID
      ? dateInIcsTimezone(year, month, day, hour, minute, second, property.params.TZID)
      : new Date(year, month - 1, day, hour, minute, second);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid calendar date/time: ${value}`);
  return { allDay: false, dateKey: null, date };
}

function parseIcsCalendar(text) {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error("This file is not a valid .ics calendar.");
  const events = [];
  let current = null;
  for (const line of unfoldIcsLines(text)) {
    const upperLine = line.toUpperCase();
    if (upperLine === "BEGIN:VEVENT") {
      current = {};
      continue;
    }
    if (upperLine === "END:VEVENT") {
      if (current) events.push(current);
      current = null;
      continue;
    }
    if (!current) continue;
    const property = parseIcsProperty(line);
    if (property) current[property.name] = property;
  }

  return events.map((event) => {
    const title = unescapeIcsText(event.SUMMARY?.value).trim();
    const start = parseIcsDate(event.DTSTART);
    if (!title || !start) return null;
    const end = parseIcsDate(event.DTEND);
    const allDay = start.allDay;
    if (end && end.allDay !== allDay) throw new Error(`The event "${title}" mixes all-day and timed dates.`);

    let startDate;
    let endDate;
    let allDayDate;
    if (allDay) {
      allDayDate = start.dateKey;
      startDate = localDateFromKey(start.dateKey);
      endDate = localDateFromKey(end?.dateKey || start.dateKey, end ? 0 : 1);
    } else {
      startDate = start.date;
      endDate = end?.date || new Date(start.date.getTime() + 60 * 60 * 1000);
    }
    if (endDate <= startDate) throw new Error(`The event "${title}" has an end before its start.`);

    const uid = unescapeIcsText(event.UID?.value).trim();
    const categories = unescapeIcsText(event.CATEGORIES?.value).split(",")[0].trim();
    const alertValue = Number(event["X-CHRONODESK-ALERT-MINUTES"]?.value);
    return {
      importUid: uid,
      title,
      category: categories || "Imported",
      notes: unescapeIcsText(event.DESCRIPTION?.value).trim(),
      start: startDate.toISOString(),
      end: endDate.toISOString(),
      allDay,
      ...(allDay ? { allDayDate } : {}),
      alertMinutes: Number.isFinite(alertValue) ? Math.max(0, alertValue) : (allDay ? 0 : 15),
      done: event.STATUS?.value.toUpperCase() === "COMPLETED",
      pinned: false
    };
  }).filter(Boolean);
}

function stableIcsImportUid(item) {
  const identity = [item.title, item.start, item.end, item.category, item.notes].join("\u0000");
  let first = 2166136261;
  let second = 2246822519;
  for (let index = 0; index < identity.length; index++) {
    const character = identity.charCodeAt(index);
    first = Math.imul(first ^ character, 16777619);
    second = Math.imul(second ^ character, 3266489917);
  }
  return `chronodesk-generated-${(first >>> 0).toString(16)}${(second >>> 0).toString(16)}`;
}

function importIcsEvents(importedEvents) {
  const knownUids = new Set();
  for (const item of entries) {
    if (item.importUid) knownUids.add(item.importUid);
    knownUids.add(`${item.id}@chronodesk.local`);
  }
  const addedEntries = [];
  let duplicates = 0;
  for (const [index, item] of importedEvents.entries()) {
    const uid = item.importUid || stableIcsImportUid(item);
    if (knownUids.has(uid)) {
      duplicates++;
      continue;
    }
    knownUids.add(uid);
    addedEntries.push({ ...item, id: `ics-${Date.now()}-${index}`, importUid: uid });
  }
  entries = [...entries, ...addedEntries];
  if (addedEntries.length) {
    saveEntries();
    tick();
  }
  return { added: addedEntries.length, duplicates };
}

window.toggleDone = (id) => {
  entries = entries.map((e) => (e.id === id ? { ...e, done: !e.done } : e));
  saveEntries();
  tick();
};

window.togglePinned = (id) => {
  entries = entries.map((e) => (e.id === id ? { ...e, pinned: !e.pinned } : e));
  saveEntries();
  tick();
};

window.deleteEntry = (id) => {
  entries = entries.filter((e) => e.id !== id);
  saveEntries();
  tick();
};

function updateTaskDateLabels() {
  const allDay = el("taskAllDay").checked;
  for (const input of [el("taskStart"), el("taskEnd")]) {
    if (allDay && input.type !== "date") {
      input.value = input.value.slice(0, 10);
      input.type = "date";
    } else if (!allDay && input.type !== "datetime-local") {
      input.value = input.value ? `${input.value}T00:00` : "";
      input.type = "datetime-local";
    }
  }
  el("taskStartLabel").textContent = allDay ? "Start Date" : "Start Date & Time";
  el("taskEndLabel").textContent = allDay ? "End Date (inclusive)" : "End Date & Time";
}

window.openEditModal = (id) => {
  const item = entries.find((e) => e.id === id);
  if (!item) return;
  el("modalTitle").textContent = "Edit Timetable Entry";
  el("taskId").value = item.id;
  el("taskTitle").value = item.title;
  el("taskCategory").value = item.category;
  el("taskAlert").value = String(item.alertMinutes ?? 15);
  el("taskStart").value = toLocalInputValue(item.start);
  const allDay = Boolean(item.allDay);
  const endDate = allDay ? localDateFromKey(getLocalDateKey(item.end), -1) : new Date(item.end);
  el("taskEnd").value = toLocalInputValue(endDate);
  el("taskNotes").value = item.notes || "";
  el("taskPinned").checked = Boolean(item.pinned);
  el("taskAllDay").checked = allDay;
  updateTaskDateLabels();
  el("modalBackdrop").classList.remove("hidden");
  el("taskTitle").focus();
  ensureNotificationPermission();
};

function openNewModal(preset) {
  const now = new Date();
  const durationMin = preset === "hackathon" ? 90 : preset === "dsa" ? 60 : preset === "submission" ? 30 : 60;
  const end = new Date(now.getTime() + durationMin * 60000);

  el("modalTitle").textContent = "New Timetable / Event Entry";
  el("taskId").value = "";
  el("taskTitle").value =
    preset === "hackathon" ? "Hackathon Sprint Session" :
    preset === "dsa" ? "DSA Problem Set" :
    preset === "submission" ? "Project Submission & QA" : "";
  el("taskCategory").value =
    preset === "hackathon" ? "Hackathon" :
    preset === "dsa" ? "Coding / DSA" :
    preset === "submission" ? "Deadline" : "Hackathon";
  el("taskAlert").value = "15";
  el("taskStart").value = toLocalInputValue(now);
  el("taskEnd").value = toLocalInputValue(end);
  el("taskNotes").value = "";
  el("taskPinned").checked = preset === "hackathon" || preset === "submission";
  el("taskAllDay").checked = false;
  updateTaskDateLabels();
  el("modalBackdrop").classList.remove("hidden");
  el("taskTitle").focus();
  ensureNotificationPermission();
}

function closeModal() {
  el("modalBackdrop").classList.add("hidden");
}

function ensureNotificationPermission() {
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }
}

function renderSprint() {
  const selectedMinutes = Number(prefs.sprintMinutes) || 25;
  const presetChips = Array.from(document.querySelectorAll(".preset-row .chip:not(#sprintCustomPreset)"));
  const selectedPreset = presetChips.find((chip) => Number(chip.dataset.minutes) === selectedMinutes);
  const customChip = el("sprintCustomPreset");
  customChip.dataset.minutes = String(selectedMinutes);
  customChip.textContent = `${selectedMinutes}m Custom`;
  customChip.classList.toggle("hidden", Boolean(selectedPreset));
  presetChips.forEach((chip) => chip.classList.toggle("active", chip === selectedPreset));
  customChip.classList.toggle("active", !selectedPreset);

  el("sprintDisplay").textContent = `${pad2(Math.floor(sprintSeconds / 60))}:${pad2(sprintSeconds % 60)}`;
  el("sprintStatus").textContent = sprintRunning ? "RUNNING" : "READY";
  el("sprintToggleBtn").textContent = sprintRunning ? "Pause" : "Start Sprint";
}

function setSprintDuration(minutes) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) {
    throw new RangeError("Choose a timer duration from 1 to 240 whole minutes.");
  }
  clearInterval(sprintInterval);
  sprintInterval = null;
  sprintRunning = false;
  prefs.sprintMinutes = minutes;
  sprintSeconds = minutes * 60;
  savePrefs();
  renderSprint();
}

function setSprintEditorOpen(open) {
  const editor = el("sprintDurationEditor");
  const editButton = el("sprintEditBtn");
  const wasOpen = editButton.getAttribute("aria-expanded") === "true";
  editor.classList.toggle("hidden", !open);
  editButton.setAttribute("aria-expanded", String(open));
  if (open) {
    el("sprintDurationInput").value = String(Number(prefs.sprintMinutes) || 25);
    el("sprintDurationInput").focus();
  } else if (wasOpen) {
    editButton.focus();
  }
}

function toggleSprint() {
  if (sprintRunning) {
    clearInterval(sprintInterval);
    sprintRunning = false;
  } else {
    sprintRunning = true;
    sprintInterval = setInterval(() => {
      if (sprintSeconds > 0) {
        sprintSeconds -= 1;
        renderSprint();
      } else {
        clearInterval(sprintInterval);
        sprintRunning = false;
        renderSprint();
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("ChronoDesk Sprint Complete", { body: "Your focus block is finished." });
        }
        void playAlertSound("sprint");
        document.title = "Sprint complete — ChronoDesk Pro";
        setTimeout(() => { document.title = "ChronoDesk Pro — Hackathon, Event & Timetable Command Center"; }, 5000);
      }
    }, 1000);
  }
  renderSprint();
}

function tick() {
  const now = new Date();
  renderClock(now);
  evaluateTimeline(now);
  renderRadar(now);
  renderDiagnostics();
  renderTasks(now);
}

// Event Listeners
el("hackOpenBtn").addEventListener("click", openHackWorkspace);
el("hackCloseBtn").addEventListener("click", closeHackWorkspace);
el("hackBackdrop").addEventListener("click", (event) => {
  if (event.target === el("hackBackdrop")) closeHackWorkspace();
});

document.querySelectorAll("[data-hack-tab]").forEach((tab) => {
  tab.addEventListener("click", () => setHackTab(tab.dataset.hackTab));
});

el("hackRegistrationForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const eventName = el("hackRegistrationName").value.trim();
  const closesAt = new Date(el("hackRegistrationDeadline").value);
  const alertMinutes = Number(el("hackRegistrationAlert").value);
  const reminderAt = closesAt.getTime() - alertMinutes * 60000;
  const status = el("hackRegistrationStatus");
  if (!eventName || !Number.isFinite(closesAt.getTime()) || closesAt <= new Date() || reminderAt <= Date.now()) {
    status.textContent = "Choose a future closing time with enough lead time for the selected reminder.";
    status.classList.add("is-error");
    return;
  }

  const start = closesAt;
  entries = [...entries, {
    id: `registration-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: `Registration closes: ${eventName}`,
    category: "Deadline",
    start: start.toISOString(),
    end: new Date(start.getTime() + 5 * 60000).toISOString(),
    alertMinutes,
    notes: "Registration closing reminder generated in Hack workspace.",
    pinned: true,
    done: false,
    allDay: false
  }];
  saveEntries();
  tick();
  ensureNotificationPermission();
  el("hackRegistrationForm").reset();
  el("hackRegistrationAlert").value = "60";
  status.textContent = "Reminder added to your timetable and pinned radar. Keep ChronoDesk open and allow notifications.";
  status.classList.remove("is-error");
});

el("hackPrepForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const status = el("hackPrepStatus");
  try {
    const hours = Number(el("hackPrepHours").value);
    createHackPreparationPlan(el("hackPrepName").value.trim(), el("hackPrepDeadline").value, hours);
    el("hackPrepForm").reset();
    el("hackPrepHours").value = "10";
    status.textContent = "Preparation plan created.";
    status.classList.remove("is-error");
  } catch (error) {
    status.textContent = error.message;
    status.classList.add("is-error");
  }
});

el("hackPlanList").addEventListener("change", (event) => {
  if (!(event.target instanceof HTMLInputElement) || !event.target.matches("[data-plan-id]")) return;
  const plan = getHackPlans().find((item) => item.id === event.target.dataset.planId);
  const milestone = plan?.milestones.find((item) => item.id === event.target.dataset.milestoneId);
  if (!milestone) return;
  milestone.done = event.target.checked;
  savePrefs();
  renderHackPlans();
});

el("hackPlanList").addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const deleteButton = event.target.closest("[data-plan-delete]");
  if (!deleteButton) return;
  prefs.hackPlans = getHackPlans().filter((plan) => plan.id !== deleteButton.dataset.planDelete);
  savePrefs();
  renderHackPlans();
});

el("hackRoadmapForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = el("hackRoadmapSubmit");
  const status = el("hackRoadmapStatus");
  button.disabled = true;
  button.textContent = "Generating…";
  status.textContent = "Creating your roadmap with OpenAI…";
  status.classList.remove("is-error");
  el("hackRoadmapOutput").replaceChildren();
  try {
    const result = await requestHackAi("roadmap", el("hackRoadmapPrompt").value.trim(), {
      deadline: el("hackRoadmapDeadline").value,
      hoursPerWeek: Number(el("hackRoadmapHours").value)
    });
    renderHackAiResult(el("hackRoadmapOutput"), result, "roadmap");
    status.textContent = "Roadmap generated. Review the milestones and adapt them to your team.";
  } catch (error) {
    console.error("Could not generate the Hack roadmap:", error);
    status.textContent = error.message;
    status.classList.add("is-error");
  } finally {
    button.disabled = false;
    button.textContent = "Generate AI roadmap";
  }
});

el("hackReadPdfBtn").addEventListener("click", async () => {
  const button = el("hackReadPdfBtn");
  const status = el("hackRulesStatus");
  button.disabled = true;
  status.textContent = "Reading PDF text in this browser…";
  status.classList.remove("is-error");
  el("hackExtractRulesBtn").classList.add("hidden");
  el("hackPdfPreview").classList.add("hidden");
  try {
    const result = await readHackRulesPdf();
    status.textContent = `Read ${result.pages} page${result.pages === 1 ? "" : "s"} (${result.chars.toLocaleString()} characters). The PDF itself remains in your browser.`;
  } catch (error) {
    console.error("Could not read the competition PDF:", error);
    hackPdfText = "";
    status.textContent = error.message;
    status.classList.add("is-error");
  } finally {
    button.disabled = false;
  }
});

el("hackExtractRulesBtn").addEventListener("click", async () => {
  const button = el("hackExtractRulesBtn");
  const status = el("hackRulesStatus");
  if (!hackPdfText) {
    status.textContent = "Read a PDF before extracting rules.";
    status.classList.add("is-error");
    return;
  }
  button.disabled = true;
  status.textContent = "Sending extracted text to OpenAI for rule structuring…";
  status.classList.remove("is-error");
  el("hackRulesOutput").replaceChildren();
  try {
    const result = await requestHackAi("pdf-rules", hackPdfText);
    renderHackAiResult(el("hackRulesOutput"), result, "pdf-rules");
    status.textContent = "Competition rules extracted. Verify every date and requirement against the original PDF.";
  } catch (error) {
    console.error("Could not extract PDF rules:", error);
    status.textContent = error.message;
    status.classList.add("is-error");
  } finally {
    button.disabled = false;
  }
});

el("hackTeamCreateForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = el("hackTeamName").value.trim();
  try {
    await createHackTeam(name);
    el("hackTeamCreateForm").reset();
    setHackTeamStatus("Private team created.");
  } catch (error) {
    console.error("Could not create a private team:", error);
    setHackTeamStatus(`Could not create team: ${error.message}`, true);
  }
});

el("hackTeamJoinForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const inviteCode = el("hackTeamInviteCode").value.trim();
  try {
    await joinHackTeam(inviteCode);
    el("hackTeamJoinForm").reset();
    setHackTeamStatus("Joined the private team.");
  } catch (error) {
    console.error("Could not join a private team:", error);
    setHackTeamStatus(`Could not join team: ${error.message}`, true);
  }
});

el("hackTeamSelect").addEventListener("change", () => {
  hackSelectedTeamId = el("hackTeamSelect").value;
  clearHackTeamData();
  el("hackInviteCodeOutput").textContent = "";
  el("hackInviteOutput").classList.add("hidden");
  renderHackTeams();
  if (hackSelectedTeamId) {
    void loadHackTeamData();
  } else {
    setHackTeamStatus("No team selected.");
  }
});

el("hackTeamRefreshBtn").addEventListener("click", () => void loadHackTeams());
el("hackInviteCreateBtn").addEventListener("click", async () => {
  try {
    await createHackInvite();
    setHackTeamStatus("Invite code generated. It expires in 7 days and can be used up to 10 times.");
  } catch (error) {
    console.error("Could not generate a team invite:", error);
    setHackTeamStatus(`Could not generate invite: ${error.message}`, true);
  }
});

el("hackInviteCopyBtn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(el("hackInviteCodeOutput").textContent);
    setHackTeamStatus("Invite code copied to clipboard.");
  } catch (error) {
    console.error("Could not copy the team invite code:", error);
    setHackTeamStatus("Could not copy the invite code. Select and copy it manually.", true);
  }
});

el("hackTeamRoleForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const team = selectedHackTeam();
  if (!team || !supabaseClient || !supabaseUser) return;
  const roleName = el("hackRoleName").value.trim();
  const focus = el("hackRoleFocus").value.trim();
  try {
    const { error } = await supabaseClient.from("hack_team_tracks").insert({
      team_id: team.id,
      role_name: roleName,
      focus,
      state: el("hackRoleState").value,
      assigned_user_id: el("hackRoleAssignee").value || null,
      created_by: supabaseUser.id
    });
    if (error) throw error;
    el("hackTeamRoleForm").reset();
    await loadHackTeamData();
  } catch (error) {
    console.error("Could not add a team role:", error);
    setHackTeamStatus(`Could not add team role: ${error.message}`, true);
  }
});

el("hackTeamRoleList").addEventListener("change", async (event) => {
  if (!(event.target instanceof HTMLSelectElement)) return;
  const trackId = event.target.dataset.trackState;
  const team = selectedHackTeam();
  if (!trackId || !team || !supabaseClient) return;
  try {
    const { error } = await supabaseClient.from("hack_team_tracks")
      .update({ state: event.target.value, updated_at: new Date().toISOString() })
      .eq("team_id", team.id)
      .eq("id", trackId);
    if (error) throw error;
    await loadHackTeamData();
  } catch (error) {
    console.error("Could not update a team role:", error);
    setHackTeamStatus(`Could not update role status: ${error.message}`, true);
  }
});

el("hackTeamRoleList").addEventListener("click", async (event) => {
  if (!(event.target instanceof Element)) return;
  const deleteButton = event.target.closest("[data-track-delete]");
  const team = selectedHackTeam();
  if (!deleteButton || !team || !supabaseClient) return;
  try {
    const { error } = await supabaseClient.from("hack_team_tracks")
      .delete()
      .eq("team_id", team.id)
      .eq("id", deleteButton.dataset.trackDelete);
    if (error) throw error;
    await loadHackTeamData();
  } catch (error) {
    console.error("Could not remove a team role:", error);
    setHackTeamStatus(`Could not remove team role: ${error.message}`, true);
  }
});

el("hackContributionForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const team = selectedHackTeam();
  if (!team || !supabaseClient || !supabaseUser) return;
  try {
    const { error } = await supabaseClient.from("hack_team_contributions").insert({
      team_id: team.id,
      user_id: supabaseUser.id,
      summary: el("hackContributionSummary").value.trim()
    });
    if (error) throw error;
    el("hackContributionForm").reset();
    await loadHackTeamData();
  } catch (error) {
    console.error("Could not log a team contribution:", error);
    setHackTeamStatus(`Could not log contribution: ${error.message}`, true);
  }
});

el("themeToggleBtn").addEventListener("click", () => {
  prefs.theme = prefs.theme === "obsidian" ? "daylight" : "obsidian";
  savePrefs();
  applyPrefs();
});

el("soundToggleBtn").addEventListener("click", () => setSoundEnabled(!prefs.soundEnabled));
el("soundVolumeInput").addEventListener("input", (e) => {
  prefs.soundVolume = Number(e.target.value);
  savePrefs();
  renderSoundToggle();
});
el("soundTestBtn").addEventListener("click", () => void playAlertSound("test", true));

el("clockFaceSelect").addEventListener("change", (e) => {
  prefs.clockFace = e.target.value;
  savePrefs();
  updateClockSettingsSummary();
  tick();
});

el("tzSelect").addEventListener("change", (e) => {
  prefs.timezone = e.target.value;
  savePrefs();
  updateClockSettingsSummary();
  tick();
});

el("clockSettingsToggle").addEventListener("click", () => {
  setClockSettingsOpen(el("clockSettingsToggle").getAttribute("aria-expanded") !== "true");
});

document.addEventListener("click", (e) => {
  if (!el("clockSettings").contains(e.target)) setClockSettingsOpen(false);
});

el("stageModeBtn").addEventListener("click", () => setStageMode(true));
el("exitStageBtn").addEventListener("click", () => setStageMode(false));
document.addEventListener("visibilitychange", handleStageModeVisibilityChange);
window.addEventListener("pagehide", () => {
  if (!prefs.stageMode) return;
  setStageWakeStatus("Paused while the app is hidden; it will resume when visible.", "paused");
  void releaseStageWakeLock();
});
window.addEventListener("pageshow", () => {
  if (prefs.stageMode && document.visibilityState === "visible") void requestStageWakeLock();
});

el("prevPhaseBtn").addEventListener("click", () => setPhase(Math.max(0, (prefs.phaseIndex || 0) - 1)));
el("nextPhaseBtn").addEventListener("click", () => setPhase(Math.min(PHASES.length - 1, (prefs.phaseIndex || 0) + 1)));
el("phaseCoachRefreshBtn").addEventListener("click", renderLocalPhaseCoach);
el("editPhaseBtn").addEventListener("click", () => {
  const isOpen = el("editPhaseBtn").getAttribute("aria-expanded") === "true";
  setPhaseEditorOpen(!isOpen);
});
el("phaseEditCancelBtn").addEventListener("click", () => setPhaseEditorOpen(false));
["phaseNameInput", "phaseRuleInput", "phaseCoachActionsInput"].forEach((id) => {
  el(id).addEventListener("input", (event) => event.currentTarget.setCustomValidity(""));
});
el("phaseEditor").addEventListener("submit", (event) => {
  event.preventDefault();
  const nameInput = el("phaseNameInput");
  const ruleInput = el("phaseRuleInput");
  const actionsInput = el("phaseCoachActionsInput");
  const name = nameInput.value.trim();
  const rule = ruleInput.value.trim();
  const coachActions = actionsInput.value.split(/\r?\n/).map((action) => action.trim()).filter(Boolean);

  nameInput.setCustomValidity(name ? "" : "Enter a phase title.");
  ruleInput.setCustomValidity(rule ? "" : "Enter the phase rule.");
  actionsInput.setCustomValidity(
    coachActions.length === 0 ? "Enter at least one coach recommendation."
      : coachActions.length > 5 ? "Use no more than five coach recommendations."
        : ""
  );
  const invalidInput = [nameInput, ruleInput, actionsInput].find((input) => !input.checkValidity());
  if (invalidInput) {
    invalidInput.reportValidity();
    return;
  }

  const phases = getPhaseDefinitions();
  const idx = Math.max(0, Math.min(phases.length - 1, prefs.phaseIndex || 0));
  phases[idx] = { ...phases[idx], name, rule, coachActions };
  prefs.phases = phases;
  savePrefs();
  setPhaseEditorOpen(false);
  renderPhases();
});

el("addChecklistBtn").addEventListener("click", () => {
  const val = el("newChecklistInput").value.trim();
  if (!val) return;
  prefs.checklist.push({ id: `c-${Date.now()}`, label: val, checked: false });
  el("newChecklistInput").value = "";
  savePrefs();
  renderChecklist();
});

el("newChecklistInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    el("addChecklistBtn").click();
  }
});

el("roleForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const owner = el("roleNameInput").value.trim();
  const task = el("roleTaskInput").value.trim();
  const state = el("roleStateSelect").value;
  if (!owner || !task) return;
  prefs.roles.push({ id: `r-${Date.now()}`, owner, task, state });
  el("roleNameInput").value = "";
  el("roleTaskInput").value = "";
  savePrefs();
  renderRoles();
});

el("widgetToggleBtn").addEventListener("click", () => setCompactHud(true));
el("hudExpandBtn").addEventListener("click", () => setCompactHud(false));
el("hudAddBtn").addEventListener("click", () => openNewModal());

el("openModalBtn").addEventListener("click", () => openNewModal());
el("closeModalBtn").addEventListener("click", closeModal);
el("cancelModalBtn").addEventListener("click", closeModal);
el("modalBackdrop").addEventListener("click", (e) => {
  if (e.target === el("modalBackdrop")) closeModal();
});

el("taskForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const id = el("taskId").value || `task-${Date.now()}`;
  const allDay = el("taskAllDay").checked;
  const startDateValue = el("taskStart").value;
  const endDateValue = el("taskEnd").value;
  const start = allDay ? localDateFromKey(startDateValue.slice(0, 10)) : new Date(startDateValue);
  const end = allDay ? localDateFromKey(endDateValue.slice(0, 10), 1) : new Date(endDateValue);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    el("taskEnd").setCustomValidity(allDay ? "End date must be on or after the start date." : "End time must be after the start time.");
    el("taskEnd").reportValidity();
    el("taskEnd").addEventListener("input", () => el("taskEnd").setCustomValidity(""), { once: true });
    return;
  }
  el("taskEnd").setCustomValidity("");
  const payload = {
    id,
    title: el("taskTitle").value.trim(),
    category: el("taskCategory").value,
    alertMinutes: Number(el("taskAlert").value),
    start: start.toISOString(),
    end: end.toISOString(),
    notes: el("taskNotes").value.trim(),
    pinned: el("taskPinned").checked,
    allDay,
    ...(allDay ? { allDayDate: startDateValue.slice(0, 10) } : {}),
    done: entries.find((x) => x.id === id)?.done || false
  };
  const exists = entries.some((x) => x.id === id);
  entries = exists ? entries.map((x) => (x.id === id ? payload : x)) : [...entries, payload];
  saveEntries();
  closeModal();
  tick();
});

el("taskList").addEventListener("click", (e) => {
  if (!(e.target instanceof Element)) return;
  const pinButton = e.target.closest("[data-pin-id]");
  if (pinButton) window.togglePinned(pinButton.dataset.pinId);
});

el("taskAllDay").addEventListener("change", updateTaskDateLabels);

document.querySelectorAll(".template-btn").forEach((btn) => {
  btn.addEventListener("click", () => openNewModal(btn.dataset.preset));
});

document.querySelectorAll("#filterTabs .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#filterTabs .seg-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeFilter = btn.dataset.filter;
    tick();
  });
});

el("searchInput").addEventListener("input", (e) => {
  searchQuery = e.target.value;
  tick();
});

document.querySelectorAll(".preset-row .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const mins = Number(chip.dataset.minutes);
    setSprintDuration(mins);
    setSprintEditorOpen(false);
  });
});

el("sprintEditBtn").addEventListener("click", () => {
  const isOpen = el("sprintEditBtn").getAttribute("aria-expanded") === "true";
  setSprintEditorOpen(!isOpen);
});
el("sprintEditCancelBtn").addEventListener("click", () => setSprintEditorOpen(false));
el("sprintDurationInput").addEventListener("input", (event) => {
  event.currentTarget.setCustomValidity("");
});
el("sprintDurationEditor").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = el("sprintDurationInput");
  try {
    setSprintDuration(Number(input.value));
    setSprintEditorOpen(false);
  } catch (error) {
    input.setCustomValidity(error.message);
    input.reportValidity();
  }
});

el("sprintToggleBtn").addEventListener("click", toggleSprint);
el("sprintResetBtn").addEventListener("click", () => {
  clearInterval(sprintInterval);
  sprintInterval = null;
  sprintRunning = false;
  sprintSeconds = (prefs.sprintMinutes || 25) * 60;
  renderSprint();
});

el("exportIcsBtn").addEventListener("click", exportIcs);

el("icsInput").addEventListener("change", async (event) => {
  const input = event.currentTarget;
  const file = input.files?.[0];
  if (!file) return;
  const importingProfileId = activeProfile?.id;
  const status = el("icsImportStatus");
  if (file.size > 10 * 1024 * 1024) {
    status.textContent = "This calendar file is larger than 10 MB. Choose a smaller .ics file.";
    input.value = "";
    return;
  }
  if (!file.name.toLowerCase().endsWith(".ics") && file.type !== "text/calendar") {
    status.textContent = "Choose a valid .ics calendar file.";
    input.value = "";
    return;
  }
  status.textContent = "Reading calendar events…";
  try {
    const importedEvents = parseIcsCalendar(await file.text());
    if (activeProfile?.id !== importingProfileId) return;
    if (!importedEvents.length) {
      status.textContent = "No events with a title and start date were found in this calendar.";
      return;
    }
    const result = importIcsEvents(importedEvents);
    const duplicateMessage = result.duplicates
      ? ` Skipped ${result.duplicates} duplicate${result.duplicates === 1 ? "" : "s"}.`
      : "";
    status.textContent = result.added
      ? `Imported ${result.added} event${result.added === 1 ? "" : "s"}.${duplicateMessage}`
      : `All ${result.duplicates} event${result.duplicates === 1 ? "" : "s"} already exist.${duplicateMessage}`;
  } catch (error) {
    console.error("Calendar import failed:", error);
    status.textContent = error instanceof Error ? `Could not import calendar: ${error.message}` : "Could not import this calendar file.";
  } finally {
    input.value = "";
  }
});

el("photoInput").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  el("photoImportPreview").classList.remove("hidden");
  if (!file.type.startsWith("image/")) {
    el("photoImportStatus").textContent = "Choose an image file to extract schedule events.";
    e.target.value = "";
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    el("photoImportStatus").textContent = "This image is larger than 20 MB. Choose a smaller photo.";
    e.target.value = "";
    return;
  }
  processSchedulePhoto(file);
});

el("photoCandidateList").addEventListener("change", (e) => {
  const checkbox = e.target.closest("input[data-photo-index]");
  if (!checkbox) return;
  const candidate = photoCandidates[Number(checkbox.dataset.photoIndex)];
  if (!candidate) return;
  candidate.selected = checkbox.checked;
  renderPhotoCandidates();
});

el("addPhotoEntriesBtn").addEventListener("click", () => {
  const selected = photoCandidates.filter((item) => item.selected);
  if (!selected.length) return;
  const addedEntries = selected.map(({ selected: _selected, ...item }) => item);
  entries = [...entries, ...addedEntries];
  saveEntries();
  tick();
  el("photoImportStatus").textContent = `Added ${addedEntries.length} event${addedEntries.length === 1 ? "" : "s"} to your schedule.`;
  photoCandidates = [];
  el("photoCandidateList").innerHTML = "";
  el("addPhotoEntriesBtn").disabled = true;
  el("addPhotoEntriesBtn").textContent = "Events added";
  el("photoInput").value = "";
});

el("cancelPhotoImportBtn").addEventListener("click", closePhotoPreview);

el("githubRepoInput").value = prefs.githubRepo || "";
el("githubRepoInput").addEventListener("input", () => el("githubRepoInput").setCustomValidity(""));
el("githubSyncForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const repo = normalizeGithubRepo(el("githubRepoInput").value);
  if (!repo) {
    el("githubRepoInput").setCustomValidity("Enter owner/repository or a GitHub repository URL.");
    el("githubRepoInput").reportValidity();
    el("githubSyncStatus").textContent = "Enter a valid GitHub repository.";
    return;
  }
  el("githubRepoInput").setCustomValidity("");
  prefs.githubRepo = repo;
  savePrefs();

  const button = el("githubSyncBtn");
  button.disabled = true;
  button.textContent = "Syncing…";
  el("githubSyncStatus").textContent = `Syncing ${repo}…`;
  const syncingProfileId = activeProfile?.id;
  const controller = new AbortController();
  githubSyncController = controller;
  const timeoutId = setTimeout(() => controller.abort(), 20000);
  let token = el("githubTokenInput").value.trim();
  try {
    const result = await fetchGithubCommits(repo, token, controller.signal);
    if (activeProfile?.id === syncingProfileId) renderGithubSync(result);
  } catch (error) {
    const message = error.name === "AbortError" ? "GitHub request timed out. Try again." : error.message;
    if (activeProfile?.id === syncingProfileId) el("githubSyncStatus").textContent = `Sync failed: ${message}`;
  } finally {
    token = "";
    clearTimeout(timeoutId);
    if (activeProfile?.id === syncingProfileId) el("githubTokenInput").value = "";
    if (githubSyncController === controller) {
      githubSyncController = null;
      button.disabled = false;
      button.textContent = "Sync commits";
    }
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && el("clockSettingsToggle").getAttribute("aria-expanded") === "true") {
    setClockSettingsOpen(false);
    el("clockSettingsToggle").focus();
    return;
  }
  if (e.key === "Escape" && !el("hackBackdrop").classList.contains("hidden")) {
    closeHackWorkspace();
    return;
  }
  if (!el("profileGate").classList.contains("hidden")) {
    if (e.key === "Escape" && activeProfile) closeProfileManager();
    return;
  }
  if (e.key === "Escape" && !el("modalBackdrop").classList.contains("hidden")) {
    closeModal();
    return;
  }
  if (e.key === "Escape" && !el("stageOverlay").classList.contains("hidden")) {
    setStageMode(false);
    return;
  }
  if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
  const key = e.key.toLowerCase();
  if (key === "n") openNewModal();
  if (key === "t") el("themeToggleBtn").click();
  if (key === "w") setCompactHud(!prefs.hudCompact);
  if (key === "s") setStageMode(!prefs.stageMode);
  if (key === "c") {
    const faces = ["chrono", "analog", "flip", "orbital", "liquid", "retro", "zen", "nixie", "neon"];
    const next = faces[(faces.indexOf(prefs.clockFace || "chrono") + 1) % faces.length];
    prefs.clockFace = next;
    savePrefs();
    applyPrefs();
    tick();
  }
});

let deferredInstallPrompt = null;
const installAppButton = el("installAppBtn");
const networkStatus = el("networkStatus");

function updateNetworkStatus() {
  if (navigator.onLine) {
    networkStatus.textContent = "";
    networkStatus.classList.add("hidden");
    return;
  }
  networkStatus.textContent = "OFFLINE · Local data only";
  networkStatus.classList.remove("hidden");
}

window.addEventListener("online", updateNetworkStatus);
window.addEventListener("offline", updateNetworkStatus);
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installAppButton.classList.remove("hidden");
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  installAppButton.classList.add("hidden");
});
installAppButton.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  const installPrompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  installAppButton.classList.add("hidden");
  await installPrompt.prompt();
  await installPrompt.userChoice;
});

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !["http:", "https:"].includes(window.location.protocol)) return;
  try {
    await navigator.serviceWorker.register("./service-worker.js");
  } catch (error) {
    console.error("Could not register the ChronoDesk service worker:", error);
  }
}

initCinematicIntro();
applyPrefs();
renderPhases();
renderChecklist();
renderRoles();
renderLocalPhaseCoach();
renderSprint();
tick();
updateProfileButton();
renderProfileManager();
if (!activeProfile) openProfileManager();
initScrollTrace();
initWireframe();
initSpringCursor();
initCursorReactiveGrid();
setInterval(tick, 1000);
initializeSupabaseAuth();
updateNetworkStatus();
void registerServiceWorker();

const CHRONODESK_EXPORT_FILE = "ChronoDesk-Gmail-Registrations.ics";
const CHRONODESK_LOOKBACK_DAYS = 730;
const CHRONODESK_MAX_THREADS_PER_QUERY = 500;
const CHRONODESK_GMAIL_QUERIES = [
  `newer_than:${CHRONODESK_LOOKBACK_DAYS}d from:unstop.com {registration registered confirmation confirmed}`,
  `newer_than:${CHRONODESK_LOOKBACK_DAYS}d from:mlh.io {registration registered confirmation confirmed hackathon}`
];

function exportUnstopMlhRegistrationsToChronoDesk() {
  const messagesById = new Map();
  for (const query of CHRONODESK_GMAIL_QUERIES) {
    const threads = GmailApp.search(query, 0, CHRONODESK_MAX_THREADS_PER_QUERY);
    for (const thread of threads) {
      for (const message of thread.getMessages()) {
        const sender = message.getFrom().toLowerCase();
        if (!sender.includes("unstop.com") && !sender.includes("mlh.io")) continue;
        messagesById.set(message.getId(), message);
      }
    }
  }

  const events = [];
  let skipped = 0;
  for (const message of messagesById.values()) {
    const sender = message.getFrom().toLowerCase();
    const source = sender.includes("unstop.com") ? "Unstop" : "MLH";
    const subject = message.getSubject() || "";
    const body = message.getPlainBody().slice(0, 60000);
    const title = extractRegistrationTitle_(subject, body);
    const dateRange = extractEventDateRange_(subject, body, source);
    if (!title || !dateRange) {
      skipped++;
      continue;
    }
    events.push({
      uid: `gmail-${message.getId()}@chronodesk-pro`,
      title: title.slice(0, 180),
      source,
      subject,
      start: dateRange.start,
      end: dateRange.end
    });
  }

  if (!events.length) {
    const message = `No dated Unstop or MLH registrations found. Skipped ${skipped} matching email(s) without a clear event title/date.`;
    console.log(message);
    return message;
  }

  events.sort((left, right) => left.start.getTime() - right.start.getTime());
  const contents = buildChronoDeskCalendar_(events);
  const file = saveChronoDeskCalendar_(contents);
  const message = `Exported ${events.length} registration(s); skipped ${skipped}. Drive file: ${file.getUrl()}`;
  console.log(message);
  return message;
}

function installChronoDeskExportTrigger() {
  removeChronoDeskExportTriggers();
  ScriptApp.newTrigger("exportUnstopMlhRegistrationsToChronoDesk")
    .timeBased()
    .everyHours(6)
    .create();
  const message = "Installed a six-hour Gmail registration export trigger.";
  console.log(message);
  return message;
}

function removeChronoDeskExportTriggers() {
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() === "exportUnstopMlhRegistrationsToChronoDesk") {
      ScriptApp.deleteTrigger(trigger);
    }
  }
}

function extractRegistrationTitle_(subject, body) {
  const labeledTitle = body.match(/^\s*(?:event|hackathon|challenge|competition)\s*(?:name|title)?\s*[:\-–]\s*(.{3,180})\s*$/im);
  if (labeledTitle) return cleanEventTitle_(labeledTitle[1]);

  const title = cleanEventTitle_(subject
    .replace(/^(?:re|fwd|fw)\s*:\s*/i, "")
    .replace(/^(?:unstop|mlh)\s*[|:–-]\s*/i, "")
    .replace(/^(?:you(?:'re| are) registered(?: for)?|registration(?: successful| confirmed| complete| received)?(?: for)?|your registration (?:is )?(?:confirmed|successful)(?: for)?)\s*[:|–-]?\s*/i, ""));
  if (/^(registration|confirmation|hackathon registration|you are registered|thank you)$/i.test(title)) return "";
  return title;
}

function cleanEventTitle_(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .replace(/^[\s"'“”]+|[\s"'“”]+$/g, "")
    .replace(/\s*[|–—-]\s*(?:registration|confirmation|registered).*/i, "")
    .trim();
}

function extractEventDateRange_(subject, body, source) {
  const lines = body.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const hasDate = (line) =>
    /\b(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|[A-Za-z]{3,9}\s+\d{1,2}(?:st|nd|rd|th)?[,]?\s+\d{4})\b/i.test(line) ||
    /\b[A-Za-z]{3,9}\s+\d{1,2}(?:st|nd|rd|th)?\s*(?:-|–|—|to|through)\s*(?:[A-Za-z]{3,9}\s+)?\d{1,2}(?:st|nd|rd|th)?[,]?\s*\d{4}\b/i.test(line);
  const eventDateLabel = /\b(?:event|hackathon|challenge|competition)\s*(?:start\s*)?(?:date|dates|period|schedule)\b|\b(?:start|end)\s+date\b|\bdate\s+of\s+(?:the\s+)?(?:event|hackathon)\b|\bsave\s+the\s+date\b/i;
  let relevantText = lines.filter((line) => eventDateLabel.test(line) && hasDate(line)).join("\n");
  if (!relevantText) {
    relevantText = lines.filter((line) => /^(?:dates?|when|schedule)\s*[:–-]/i.test(line) && hasDate(line)).join("\n");
  }
  if (!relevantText && hasDate(subject)) relevantText = subject;
  if (!relevantText) return null;

  const dates = extractCalendarDates_(relevantText, source);
  if (!dates.length) return null;
  dates.sort((left, right) => left.getTime() - right.getTime());
  return { start: dates[0], end: dates[dates.length - 1] };
}

function extractCalendarDates_(text, source) {
  const monthNames = "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";
  const monthIndex = {
    jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
    may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8,
    september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
  };
  const dates = [];
  const addDate = (year, month, day) => {
    const date = new Date(Date.UTC(year, month, day));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month && date.getUTCDate() === day) dates.push(date);
  };

  const rangePattern = new RegExp(`\\b(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|–|—|to|through)\\s*(?:(${monthNames})\\s+)?(\\d{1,2})(?:st|nd|rd|th)?[,]?\\s*(\\d{4})\\b`, "gi");
  for (const match of text.matchAll(rangePattern)) {
    const startMonth = monthIndex[match[1].toLowerCase()];
    const endMonth = match[3] ? monthIndex[match[3].toLowerCase()] : startMonth;
    const year = Number(match[5]);
    addDate(year, startMonth, Number(match[2]));
    addDate(endMonth < startMonth ? year + 1 : year, endMonth, Number(match[4]));
  }

  const isoPattern = /\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/g;
  for (const match of text.matchAll(isoPattern)) {
    addDate(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }

  const numericPattern = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g;
  for (const match of text.matchAll(numericPattern)) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const year = Number(match[3]);
    const dayFirst = source === "Unstop" || first > 12;
    addDate(year, (dayFirst ? second : first) - 1, dayFirst ? first : second);
  }

  const monthFirstPattern = new RegExp(`\\b(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?[,]?\\s+(\\d{4})\\b`, "gi");
  for (const match of text.matchAll(monthFirstPattern)) {
    addDate(Number(match[3]), monthIndex[match[1].toLowerCase()], Number(match[2]));
  }

  const dayFirstPattern = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNames})[,]?\\s+(\\d{4})\\b`, "gi");
  for (const match of text.matchAll(dayFirstPattern)) {
    addDate(Number(match[3]), monthIndex[match[2].toLowerCase()], Number(match[1]));
  }

  return [...new Map(dates.map((date) => [date.toISOString(), date])).values()];
}

function buildChronoDeskCalendar_(events) {
  const timestamp = Utilities.formatDate(new Date(), "UTC", "yyyyMMdd'T'HHmmss'Z'");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ChronoDesk Pro//Unstop MLH Gmail Export//EN",
    "CALSCALE:GREGORIAN"
  ];
  for (const event of events) {
    const exclusiveEnd = new Date(event.end.getTime() + 24 * 60 * 60 * 1000);
    const description = `Registration email from ${event.source}: ${event.subject}`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.uid}`,
      `DTSTAMP:${timestamp}`,
      `DTSTART;VALUE=DATE:${Utilities.formatDate(event.start, "UTC", "yyyyMMdd")}`,
      `DTEND;VALUE=DATE:${Utilities.formatDate(exclusiveEnd, "UTC", "yyyyMMdd")}`,
      `SUMMARY:${escapeIcsText_(event.title)}`,
      `DESCRIPTION:${escapeIcsText_(description)}`,
      "CATEGORIES:HACKATHON",
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine_).join("\r\n") + "\r\n";
}

function escapeIcsText_(value) {
  return String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function foldIcsLine_(line) {
  let folded = "";
  let current = "";
  let bytes = 0;
  for (const character of line) {
    const characterBytes = Utilities.newBlob(character).getBytes().length;
    if (bytes + characterBytes > 73) {
      folded += `${current}\r\n `;
      current = "";
      bytes = 1;
    }
    current += character;
    bytes += characterBytes;
  }
  return folded + current;
}

function saveChronoDeskCalendar_(contents) {
  const files = DriveApp.getFilesByName(CHRONODESK_EXPORT_FILE);
  if (files.hasNext()) {
    const file = files.next();
    file.setContent(contents);
    return file;
  }
  return DriveApp.createFile(CHRONODESK_EXPORT_FILE, contents, MimeType.PLAIN_TEXT);
}

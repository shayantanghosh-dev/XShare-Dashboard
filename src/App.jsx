import { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, CartesianGrid,
} from "recharts";
import { downloadCsv } from "./lib/exportCsv.js";
import { safeUrl } from "./lib/safeUrl.js";
import {
  LayoutDashboard, Trophy, Briefcase, Building2, GraduationCap, BarChart3,
  Bookmark, User, FileText, Target, CheckCircle2, Search, RefreshCw, Download,
  Globe, MapPin, Home, Users, Clock, Building, Star, Zap, ExternalLink, Award,
} from "lucide-react";
import { supabase } from "./supabase.js";
import "./App.css";
import { useAuth } from "./auth/useAuth.js";
import { useSavedItems, savedKey } from "./lib/useSavedItems.js";
import { createDemoWorkspace, sampleOpportunities } from "./demo/workspace.js";
import { PipelineView } from "./demo/PipelineView.jsx";
import { ProfileView } from "./features/profile/ProfileView.jsx";

// Heavy views (pdf.js, @react-pdf) are code-split so they don't bloat initial load.
const ResumeBuilderView = lazy(() => import("./features/resume/ResumeBuilderView.jsx").then(m => ({ default: m.ResumeBuilderView })));
const AtsCheckerView = lazy(() => import("./features/ats/AtsCheckerView.jsx").then(m => ({ default: m.AtsCheckerView })));

/* ─── CONSTANTS ─────────────────────────────────────────────── */

const TAG_COLORS = [
  "#2563eb","#7c3aed","#059669","#ea580c",
  "#db2777","#0891b2","#d97706","#4f46e5",
];
const INTERN_COLORS = [
  "#059669","#2563eb","#0891b2","#7c3aed",
  "#0d9488","#4f46e5","#db2777","#d97706",
];
const SCHOLAR_COLORS = [
  "#d97706","#2563eb","#059669","#7c3aed",
  "#0891b2","#db2777","#ea580c","#4f46e5",
];

const NAV_ITEMS = [
  { id:"dashboard", Icon: LayoutDashboard, label:"Overview" },
  { id:"analytics", Icon: BarChart3, label:"Analytics" },
  { id:"jobs",         Icon: Building2,       label:"Jobs"         },
  { id:"internships",  Icon: Briefcase,       label:"Internships"  },
  { id:"hackathons",   Icon: Trophy,          label:"Hackathons"   },
  { id:"scholarships", Icon: GraduationCap,   label:"Scholarships" },
  { id:"resume",       Icon: FileText,        label:"Resume"       },
  { id:"ats",          Icon: Target,          label:"ATS Checker"  },
  { id:"saved",        Icon: Bookmark,        label:"Saved"        },
];

const HACK_SOURCE = {
  unstop:      { label:"unstop.com",      color:"#2563eb", bg:"rgba(37,99,235,0.08)",   border:"rgba(37,99,235,0.20)"  },
  devpost:     { label:"devpost.com",     color:"#0891b2", bg:"rgba(8,145,178,0.08)",   border:"rgba(8,145,178,0.20)"  },
  devfolio:    { label:"devfolio.co",     color:"#059669", bg:"rgba(5,150,105,0.08)",   border:"rgba(5,150,105,0.20)"  },
  hackerearth: { label:"hackerearth.com", color:"#7c3aed", bg:"rgba(124,58,237,0.08)",  border:"rgba(124,58,237,0.20)" },
};

const INTERN_SOURCE = {
  unstop:      { label:"unstop.com",      color:"#d97706", bg:"rgba(217,119,6,0.08)",   border:"rgba(217,119,6,0.20)"  },
  internshala: { label:"internshala.com", color:"#059669", bg:"rgba(5,150,105,0.08)",   border:"rgba(5,150,105,0.20)"  },
  linkedin:    { label:"linkedin.com",    color:"#2563eb", bg:"rgba(37,99,235,0.08)",   border:"rgba(37,99,235,0.20)"  },
};

const SCHOLAR_MODE = {
  "Live":        { color:"#059669", bg:"rgba(5,150,105,0.08)",   border:"rgba(5,150,105,0.20)"   },
  "Upcoming":    { color:"#d97706", bg:"rgba(217,119,6,0.08)",   border:"rgba(217,119,6,0.20)"   },
  "Always Open": { color:"#7c3aed", bg:"rgba(124,58,237,0.08)",  border:"rgba(124,58,237,0.20)"  },
};

const JOB_SOURCE = {
  linkedin: { label:"linkedin.com", color:"#2563eb", bg:"rgba(37,99,235,0.08)",   border:"rgba(37,99,235,0.20)"  },
  indeed:   { label:"indeed.com",   color:"#4f46e5", bg:"rgba(79,70,229,0.08)",   border:"rgba(79,70,229,0.20)"  },
  naukri:   { label:"naukri.com",   color:"#ea580c", bg:"rgba(234,88,12,0.08)",   border:"rgba(234,88,12,0.20)"  },
};

const JOB_COLORS = [
  "#2563eb","#7c3aed","#059669","#ea580c",
  "#db2777","#0891b2","#d97706","#0d9488",
];

/* ─── UTILS ─────────────────────────────────────────────────── */

function parseDaysLeft(str) {
  if (!str || str === "Unknown") return null;
  if (str === "Ended")           return -1;
  if (str === "Ends today")      return 0;
  const m = str.match(/^(\d+)/);
  return m ? parseInt(m[1]) : null;
}

// FIX 4: timezone-safe day diff — compare date-only in local time
// Old version: new Date(dateStr) parses as UTC midnight, causing off-by-one near midnight in IST (+5:30)
function daysUntilDate(dateStr) {
  if (!dateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr + "T00:00:00"); // local midnight
  return Math.floor((target - today) / 86400000);
}

function stripRupee(str) {
  if (!str) return 0;
  const noCash = ["prizes available","see hackerearth","certificates/others"];
  if (noCash.some(s => str.toLowerCase().includes(s))) return 0;
  return parseInt(str.replace(/[^\d]/g, "")) || 0;
}

function hasCashPrize(prize) {
  return /[$£€₹0-9]/.test(prize) && stripRupee(prize) > 0;
}

function parseStipendNum(str) {
  if (!str) return 0;
  if (str.toLowerCase().includes("unpaid")) return 0;
  return parseInt(str.replace(/[^\d]/g, "")) || 0;
}

function hasCashStipend(stipend) {
  return parseStipendNum(stipend) > 0;
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric" });
}

/* ─── JOB DATA NORMALIZATION ────────────────────────────────────
   Different scrapers (LinkedIn, Indeed, Naukri) store fields with
   different shapes — location often arrives as a JSON object, some
   fields use camelCase vs snake_case, skills can be CSV or array.
   We normalize once at load-time so the table, filters, search,
   sort, export and analytics all see clean string fields.
─────────────────────────────────────────────────────────────── */

// Parses either JSON or a Python dict-repr string (Indeed scraper stores
// locations as str(dict) → single quotes, True/False/None). Returns null on failure.
function parseObjectLiteral(str) {
  try { return JSON.parse(str); } catch { /* try python */ }
  try {
    const js = str
      .replace(/\bTrue\b/g, "true")
      .replace(/\bFalse\b/g, "false")
      .replace(/\bNone\b/g, "null")
      .replace(/'/g, '"');
    return JSON.parse(js);
  } catch { return null; }
}

function extractLocationString(loc) {
  if (loc === null || loc === undefined || loc === "") return "";
  if (typeof loc === "number" || typeof loc === "boolean") return String(loc);
  if (typeof loc === "string") {
    const trimmed = loc.trim();
    if (!trimmed) return "";
    // String that's actually a dict/list literal — try JSON then Python-repr
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) ||
        (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      const parsed = parseObjectLiteral(trimmed);
      if (parsed !== null && parsed !== undefined) return extractLocationString(parsed);
      // Couldn't parse — strip braces/quotes so the user at least sees readable text
      return trimmed.replace(/^[{[]|[}\]]$/g, "").replace(/['"]/g, "").trim();
    }
    return trimmed;
  }
  if (Array.isArray(loc)) {
    return loc.map(extractLocationString).filter(Boolean).join(", ");
  }
  if (typeof loc === "object") {
    // Pre-formatted label fields — use directly
    if (loc.formatted_address) return String(loc.formatted_address);
    if (loc.display_name)      return String(loc.display_name);
    if (loc.formatted)         return String(loc.formatted);
    if (loc.name)              return String(loc.name);
    if (loc.label)             return String(loc.label);
    if (loc.text)              return String(loc.text);
    if (loc.address)           return extractLocationString(loc.address);

    // Compose from known geographic fields. Indeed shape uses admin1Code (state),
    // admin3Code (city code), countryName, etc. When city is already a real name,
    // skip the city-code (admin3Code = "BOM" alongside "Mumbai" is redundant).
    const trim = v => (typeof v === "string" ? v.trim() : "");
    const cityVal = trim(loc.city);
    const hasCity = cityVal && !/^\d+$/.test(cityVal);
    const candidates = hasCity
      ? [loc.city, loc.region, loc.state, loc.admin1Code, loc.country, loc.countryName]
      : [loc.locality, loc.town, loc.area, loc.admin3Code, loc.district, loc.region, loc.state, loc.admin1Code, loc.country, loc.countryName];

    const parts = [];
    const seen  = new Set();
    for (const c of candidates) {
      const v = trim(c);
      if (!v || v.length > 60) continue;
      if (/^\d+$/.test(v)) continue;          // skip raw numeric codes like '1269843'
      const key = v.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      parts.push(v);
      if (parts.length === 3) break;
    }
    return parts.join(", ");
  }
  return String(loc);
}

function normalizeJobString(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") {
    const trimmed = v.trim();
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) ||
        (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      const parsed = parseObjectLiteral(trimmed);
      if (parsed !== null && parsed !== undefined) return extractLocationString(parsed);
      return trimmed;
    }
    return trimmed;
  }
  if (typeof v === "object") return extractLocationString(v);
  return String(v);
}

function normalizeJobSkills(s) {
  if (!s) return [];
  if (Array.isArray(s)) {
    return s.map(x => typeof x === "string" ? x.trim() : (x?.name || x?.label || "")).filter(Boolean);
  }
  if (typeof s === "string") {
    const t = s.trim();
    if (t.startsWith("[")) {
      const arr = parseObjectLiteral(t);
      if (Array.isArray(arr)) return normalizeJobSkills(arr);
    }
    return t.split(/[,;|\n]/).map(x => x.trim().replace(/^['"]|['"]$/g, "")).filter(Boolean);
  }
  return [];
}

function pickFirst(obj, ...keys) {
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== "") return obj[k];
  }
  return undefined;
}

function normalizeJob(j) {
  if (!j || typeof j !== "object") return j;

  const rawEmpType  = pickFirst(j, "employment_type", "employmentType", "job_type", "jobType");
  const rawIsRemote = pickFirst(j, "is_remote", "isRemote", "remote");

  // work_mode (new column): "Remote" | "Hybrid" | "On-site"
  // Fall back to deriving from is_remote / work_type for rows scraped before the upgrade
  const rawWorkMode = normalizeJobString(pickFirst(j, "work_mode", "workMode"));
  const rawWorkType = normalizeJobString(pickFirst(j, "work_type", "workType", "workplace_type", "workplaceType"));
  const workMode = rawWorkMode || (
    Boolean(rawIsRemote) || /remote/i.test(rawWorkType) ? "Remote" :
    /hybrid/i.test(rawWorkType) ? "Hybrid" : "On-site"
  );
  const isRemote = workMode === "Remote" || workMode === "Hybrid";

  // matched_roles is a text[] column from Supabase; normalise to a clean array
  const rawRoles = j.matched_roles;
  const matchedRoles = Array.isArray(rawRoles)
    ? rawRoles.filter(Boolean)
    : typeof rawRoles === "string" && rawRoles.trim()
      ? [rawRoles.trim()]
      : [];

  // benefits is a text[] column
  const rawBenefits = j.benefits;
  const benefits = Array.isArray(rawBenefits)
    ? rawBenefits.filter(Boolean)
    : typeof rawBenefits === "string" && rawBenefits.trim()
      ? rawBenefits.split(",").map(s => s.trim()).filter(Boolean)
      : [];

  return {
    ...j,
    title:             normalizeJobString(pickFirst(j, "title", "job_title", "jobTitle")),
    company:           normalizeJobString(pickFirst(j, "company", "company_name", "companyName", "employer", "employerName")),
    location:          extractLocationString(j.location ?? j.job_location ?? j.locations),
    work_mode:         workMode,
    work_type:         rawWorkType,   // kept for backward compat
    is_remote:         isRemote,
    employment_type:   normalizeJobString(rawEmpType),
    experience_level:  normalizeJobString(pickFirst(j, "experience_level", "experienceLevel", "experience", "seniority", "seniorityLevel", "careerLevel")),
    salary:            normalizeJobString(pickFirst(j, "salary", "salary_range", "salaryRange", "compensation", "pay")),
    applicants:        normalizeJobString(pickFirst(j, "applicants", "applicant_count", "applicantsCount", "num_applicants", "applicantCount", "numberOfApplicants")),
    posted_at:         normalizeJobString(pickFirst(j, "date_posted", "posted_at", "postedAt", "posted_date", "postedDate", "posted", "datePosted", "listedAt")),
    days_left:         normalizeJobString(pickFirst(j, "days_left", "daysLeft", "deadline", "expires_in")),
    // full description (new column); fall back to tagline for old rows
    description:       normalizeJobString(pickFirst(j, "description", "tagline", "job_description", "jobDescription", "summary")),
    skills:            normalizeJobSkills(pickFirst(j, "skills", "skill_tags", "tags", "required_skills")),
    matched_roles:     matchedRoles,
    source:            j.source || j.platform || "",
    url:               j.url || j.job_url || j.apply_url || "",
    scraped_at:        j.scraped_at || j.scrapedAt || j.created_at || null,
    // ── New LinkedIn fields ────────────────────────────────────────────────
    company_url:       normalizeJobString(j.company_url || ""),
    recruiter_name:    normalizeJobString(j.recruiter_name || ""),
    recruiter_url:     normalizeJobString(j.recruiter_url || ""),
    sector:            normalizeJobString(j.sector || ""),
    apply_type:        normalizeJobString(j.apply_type || ""),
    // ── New Indeed fields ─────────────────────────────────────────────────
    company_logo:      normalizeJobString(j.company_logo || ""),
    company_rating:    j.company_rating != null ? parseFloat(j.company_rating) : null,
    company_industry:  normalizeJobString(j.company_industry || j.sector || ""),
    company_size:      normalizeJobString(j.company_size || ""),
    company_website:   normalizeJobString(j.company_website || ""),
    benefits:          benefits,
    degree_required:   normalizeJobString(j.degree_required || ""),
  };
}

/* ─── SHARED SMALL COMPONENTS ───────────────────────────────── */

function ModeBadge({ isOnline, location }) {
  const label = isOnline ? "Online" : (location && location !== "Online" ? location : "Offline");
  return (
    <span className={`badge badge-${isOnline ? "online" : "offline"}`}>
      {isOnline ? <Globe size={11} /> : <MapPin size={11} />} {label}
    </span>
  );
}

function RemoteBadge({ isRemote, location }) {
  return (
    <span className={`badge ${isRemote ? "badge-remote" : "badge-onsite"}`}>
      {isRemote ? <><Home size={11} /> Remote</> : <><MapPin size={11} /> {location || "On-site"}</>}
    </span>
  );
}

function ScholarModeBadge({ mode }) {
  const c = SCHOLAR_MODE[mode] || { color:"#64748b", bg:"rgba(127,154,181,0.1)", border:"rgba(127,154,181,0.25)" };
  return (
    <span className="source-chip" style={{ color:c.color, background:c.bg, border:`1px solid ${c.border}` }}>
      {mode}
    </span>
  );
}

function HackLogo() {
  return <div className="hack-logo-placeholder"><Trophy size={20} /></div>;
}

function CompanyLogo({ company, logoUrl }) {
  if (logoUrl) {
    return (
      <div className="company-logo-placeholder">
        <img
          src={safeUrl(logoUrl)}
          alt={company || ""}
          className="company-logo-img"
          onError={e => { e.target.style.display = "none"; e.target.nextSibling.style.display = "flex"; }}
        />
        <span style={{ display:"none" }}><Building2 size={16} /></span>
      </div>
    );
  }
  return <div className="company-logo-placeholder"><Building2 size={16} /></div>;
}

function ScholarLogo({ logoUrl }) {
  if (logoUrl && logoUrl !== "N/A") {
    return (
      <div className="scholar-logo-wrap">
        <img src={safeUrl(logoUrl)} alt="" className="scholar-logo-img" onError={e => { e.target.style.display="none"; e.target.nextSibling.style.display="flex"; }} />
        <div className="scholar-logo-fallback" style={{display:"none"}}><GraduationCap size={18} /></div>
      </div>
    );
  }
  return <div className="scholar-logo-wrap scholar-logo-fallback"><GraduationCap size={18} /></div>;
}

function SourceChip({ source, cfg }) {
  const c = cfg[source] || { label: source || "unknown", color:"#64748b", bg:"rgba(127,154,181,0.1)", border:"rgba(127,154,181,0.25)" };
  return (
    <span className="source-chip" style={{ color:c.color, background:c.bg, border:`1px solid ${c.border}` }}>
      {c.label}
    </span>
  );
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color:p.color }}>
          {p.name}: <b style={{ color:"#e2e8f0" }}>{p.value}</b>
        </div>
      ))}
    </div>
  );
}

function DatesCell({ dates, daysLeft: str }) {
  const d   = parseDaysLeft(str);
  const cls = d === null ? "deadline-normal" : d < 0 ? "deadline-expired" : d === 0 ? "deadline-today" : d <= 7 ? "deadline-urgent" : "deadline-normal";
  const lbl = d === null ? null : d < 0 ? "Expired" : d === 0 ? "TODAY" : str;
  return (
    <div>
      <div style={{ fontSize:12, color:"var(--text2)", marginBottom:3 }}>{dates || "—"}</div>
      {lbl && <span className={`deadline ${cls}`}>{lbl}</span>}
    </div>
  );
}

// FIX 1: ScholarDeadlineCell now receives `mode` and handles Upcoming scholarships correctly.
// Upcoming last_date is a tentative opening date, NOT a deadline — never show "Expired" for it.
function ScholarDeadlineCell({ lastDate, mode }) {
  const formatted = formatDate(lastDate);

  if (mode === "Upcoming") {
    if (!lastDate) return <span style={{ fontSize:12, color:"var(--text2)" }}>TBA</span>;
    return (
      <div>
        <div style={{ fontSize:12, color:"var(--text2)", marginBottom:3 }}>{formatted}</div>
        <span className="deadline deadline-normal">Tentative</span>
      </div>
    );
  }

  if (mode === "Always Open") {
    return <span style={{ fontSize:12, color:"var(--text2)" }}>Always Open</span>;
  }

  const d = daysUntilDate(lastDate);
  if (d === null) return <span style={{ fontSize:12, color:"var(--text2)" }}>—</span>;
  const cls   = d < 0 ? "deadline-expired" : d === 0 ? "deadline-today" : d <= 7 ? "deadline-urgent" : "deadline-normal";
  const label = d < 0 ? "Expired" : d === 0 ? "TODAY" : `${d}d left`;
  return (
    <div>
      <div style={{ fontSize:12, color:"var(--text2)", marginBottom:3 }}>{formatted}</div>
      <span className={`deadline ${cls}`}>{label}</span>
    </div>
  );
}

function StipendCell({ stipend }) {
  if (!stipend || stipend.toLowerCase().includes("unpaid"))
    return <span className="stipend-nil">Unpaid / TBD</span>;
  return <span className="stipend-cash">{stipend}</span>;
}

/* ─── HACKATHON TABLE ───────────────────────────────────────── */

function HackathonTable({ data, saved, toggleSaved }) {

  if (!data.length)
    return <div className="state-empty"><div className="state-icon">◎</div><p>No hackathons match your filters.</p></div>;

  return (
    <table>
      <thead>
        <tr>{["Hackathon","Location","Dates","Prize","Themes",""].map((h,i) => <th key={i}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {data.map(h => (
          <tr key={h.id}>
            <td>
              <div className="hack-cell">
                <HackLogo title={h.title} />
                <div>
                  <div className="hack-title">{h.title}</div>
                  {h.tagline && <div className="hack-org">{h.tagline}</div>}
                  {h.participants && h.participants !== "0" && (
                    <div className="hack-org" style={{ color:"var(--text3)" }}><Users size={11} /> {h.participants} participants</div>
                  )}
                  <div className="hack-meta-row">
                    <SourceChip source={h.source} cfg={HACK_SOURCE} />
                    {safeUrl(h.url) && <a href={safeUrl(h.url)} target="_blank" rel="noreferrer" className="hack-link">View ↗</a>}
                  </div>
                </div>
              </div>
            </td>
            <td><ModeBadge isOnline={h.isOnline} location={h.location} /></td>
            <td><DatesCell dates={h.dates} daysLeft={h.daysLeft} /></td>
            <td>
              {hasCashPrize(h.prize)
                ? <span className="prize-cash">{h.prize}</span>
                : <span className="prize-cert"><Award size={12} /> {h.prize || "—"}</span>
              }
            </td>
            <td>
              <div className="tags-wrap">
                {(h.themes || []).slice(0,2).map((t,i) => <span key={i} className="tag">{t}</span>)}
              </div>
            </td>
            <td>
              <button className={`save-btn${saved.has(savedKey("hackathon", h.id)) ? " saved" : ""}`} aria-label={saved.has(savedKey("hackathon", h.id)) ? "Remove bookmark" : "Save opportunity"} aria-pressed={saved.has(savedKey("hackathon", h.id))} onClick={() => toggleSaved("hackathon", h.id)}>
                <Bookmark size={15} fill={saved.has(savedKey("hackathon", h.id)) ? "currentColor" : "none"} />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ─── INTERNSHIP TABLE ──────────────────────────────────────── */

function InternshipTable({ data, saved, toggleSaved }) {

  if (!data.length)
    return <div className="state-empty"><div className="state-icon">◎</div><p>No internships match your filters.</p></div>;

  return (
    <table className="intern-table">
      <thead>
        <tr>{["Internship","Company","Location","Dates","Stipend","Skills",""].map((h,i) => <th key={i}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {data.map(item => (
          <tr key={item.id}>
            <td>
              <div className="intern-cell">
                <div>
                  <div className="intern-title">{item.title}</div>
                  {item.tagline  && <div className="intern-sub">{item.tagline}</div>}
                  {item.duration && <div className="intern-sub intern-duration"><Clock size={11} /> {item.duration}</div>}
                  <div className="intern-meta-row">
                    <SourceChip source={item.source} cfg={INTERN_SOURCE} />
                    {safeUrl(item.url) && <a href={safeUrl(item.url)} target="_blank" rel="noreferrer" className="hack-link">Apply ↗</a>}
                  </div>
                </div>
              </div>
            </td>
            <td>
              <div className="company-cell">
                <CompanyLogo company={item.company} title={item.title} />
                <div className="company-name">{item.company || "—"}</div>
              </div>
            </td>
            <td>
              <RemoteBadge isRemote={item.isRemote} location={item.location} />
              {item.applicants && item.applicants !== "0" && (
                <div className="applicants-count"><Users size={11} /> {item.applicants}</div>
              )}
            </td>
            <td><DatesCell dates={item.dates} daysLeft={item.daysLeft} /></td>
            <td><StipendCell stipend={item.stipend} /></td>
            <td>
              <div className="tags-wrap">
                {(item.skills || []).slice(0,3).map((s,i) => <span key={i} className="tag">{s}</span>)}
                {(item.skills || []).length > 3 && (
                  <span className="tag tag-more">+{item.skills.length - 3}</span>
                )}
              </div>
            </td>
            <td>
              <button className={`save-btn${saved.has(savedKey("internship", item.id)) ? " saved" : ""}`} aria-label={saved.has(savedKey("internship", item.id)) ? "Remove bookmark" : "Save opportunity"} aria-pressed={saved.has(savedKey("internship", item.id))} onClick={() => toggleSaved("internship", item.id)}>
                <Bookmark size={15} fill={saved.has(savedKey("internship", item.id)) ? "currentColor" : "none"} />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ─── SCHOLARSHIP TABLE ─────────────────────────────────────── */

function ScholarshipTable({ data, saved, toggleSaved }) {

  if (!data.length)
    return <div className="state-empty"><div className="state-icon">◎</div><p>No scholarships match your filters.</p></div>;

  return (
    <table className="scholar-table">
      <thead>
        <tr>{["Scholarship","Provider","Eligibility","Amount","Deadline",""].map((h,i) => <th key={i}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {data.map(s => (
          <tr key={s.id}>
            <td>
              <div className="hack-cell">
                <ScholarLogo name={s.name} logoUrl={s.logo_url} />
                <div>
                  <div className="hack-title">{s.name}</div>
                  {s.category && s.category !== "N/A" && (
                    <div className="hack-org" style={{ color:"var(--text3)" }}>{s.category}</div>
                  )}
                  <div className="hack-meta-row">
                    <ScholarModeBadge mode={s.mode} />
                    {safeUrl(s.detail_url) && (
                      <a href={safeUrl(s.detail_url)} target="_blank" rel="noreferrer" className="hack-link">Apply ↗</a>
                    )}
                  </div>
                </div>
              </div>
            </td>
            <td>
              <div className="scholar-provider">
                {s.provider && s.provider !== "N/A" ? s.provider : "—"}
              </div>
            </td>
            <td>
              <div className="scholar-eligibility">
                {s.eligibility && s.eligibility !== "N/A" ? s.eligibility : "—"}
              </div>
            </td>
            <td>
              {s.amount && s.amount !== "N/A"
                ? <span className="stipend-cash">{s.amount}</span>
                : <span className="stipend-nil">See details</span>
              }
            </td>
            {/* FIX 1: pass mode so Upcoming shows "Tentative" not "Expired" */}
            <td><ScholarDeadlineCell lastDate={s.last_date} mode={s.mode} /></td>
            <td>
              <button className={`save-btn${saved.has(savedKey("scholarship", s.id)) ? " saved" : ""}`} aria-label={saved.has(savedKey("scholarship", s.id)) ? "Remove bookmark" : "Save opportunity"} aria-pressed={saved.has(savedKey("scholarship", s.id))} onClick={() => toggleSaved("scholarship", s.id)}>
                <Bookmark size={15} fill={saved.has(savedKey("scholarship", s.id)) ? "currentColor" : "none"} />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ─── JOB TABLE ─────────────────────────────────────────────── */

function SalaryCell({ salary }) {
  if (!salary || salary === "Not disclosed") return <span className="stipend-nil">Not disclosed</span>;
  return <span className="stipend-cash" style={{ fontSize:12 }}>{salary}</span>;
}

function WorkModeBadge({ workMode }) {
  if (!workMode || workMode === "On-site") return <span className="badge badge-onsite">◎ On-site</span>;
  if (workMode === "Remote")               return <span className="badge badge-remote">⌂ Remote</span>;
  if (workMode === "Hybrid")               return <span className="badge badge-hybrid">⇌ Hybrid</span>;
  return <span className="badge badge-onsite">◎ {workMode}</span>;
}

function CompanyRating({ rating }) {
  if (!rating) return null;
  const stars = Math.round(rating * 2) / 2;
  return <span className="company-rating"><Star size={10} fill="currentColor" /> {stars.toFixed(1)}</span>;
}

function ApplyTypeBadge({ applyType }) {
  if (!applyType) return null;
  const isEasy = applyType.toUpperCase().includes("EASY");
  return (
    <span className={`apply-type-badge ${isEasy ? "apply-easy" : "apply-ext"}`}>
      {isEasy ? <><Zap size={10} /> Easy Apply</> : <><ExternalLink size={10} /> External</>}
    </span>
  );
}

function JobDaysLeft({ daysLeft, postedAt }) {
  if (!daysLeft || daysLeft === "Unknown") {
    return <div style={{ fontSize:11, color:"var(--text3)" }}>{postedAt || "—"}</div>;
  }
  const closed = daysLeft === "Likely closed";
  return (
    <div>
      <div style={{ fontSize:11, color:"var(--text3)", marginBottom:3 }}>{postedAt || "—"}</div>
      <span className={`deadline ${closed ? "deadline-expired" : "deadline-normal"}`}>{daysLeft}</span>
    </div>
  );
}

function JobTable({ data, saved, toggleSaved }) {

  if (!data.length)
    return <div className="state-empty"><div className="state-icon">◎</div><p>No jobs match your filters.</p></div>;

  return (
    <table className="job-table">
      <thead>
        <tr>{["Job & Company","Location / Mode","Requirements","Salary & Benefits","Posted","Applicants",""].map((h,i) => <th key={i}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {data.map(job => (
          <tr key={job.id}>

            {/* ── Col 1: Job + company block ── */}
            <td>
              <div className="job-cell">
                <CompanyLogo company={job.company} title={job.title} logoUrl={job.company_logo} />
                <div className="job-cell-text">
                  <div className="job-title">{job.title}</div>

                  {/* Company name + rating */}
                  <div className="job-company-row">
                    {job.company_url
                      ? <a href={safeUrl(job.company_url)} target="_blank" rel="noreferrer" className="job-company-link">{job.company || "—"}</a>
                      : <span className="job-company">{job.company || "—"}</span>
                    }
                    <CompanyRating rating={job.company_rating} />
                  </div>

                  {/* Sector / industry */}
                  {(job.sector || job.company_industry) && (
                    <div className="job-sector">{job.sector || job.company_industry}</div>
                  )}

                  {/* Skills */}
                  {(job.skills || []).length > 0 && (
                    <div className="tags-wrap" style={{ marginTop:4 }}>
                      {job.skills.slice(0, 3).map((s, i) => <span key={i} className="tag">{s}</span>)}
                      {job.skills.length > 3 && <span className="tag tag-more">+{job.skills.length - 3}</span>}
                    </div>
                  )}

                  {/* Meta row */}
                  <div className="hack-meta-row">
                    <SourceChip source={job.source} cfg={JOB_SOURCE} />
                    {job.source === "linkedin" && (job.matched_roles || []).slice(0, 2).map((r, i) => (
                      <span key={i} className="role-chip">{r}</span>
                    ))}
                    {job.apply_type && <ApplyTypeBadge applyType={job.apply_type} />}
                    {job.url && <a href={safeUrl(job.url)} target="_blank" rel="noreferrer" className="hack-link">Apply ↗</a>}
                  </div>

                  {/* Recruiter (LinkedIn) */}
                  {job.recruiter_name && (
                    <div className="job-recruiter">
                      {job.recruiter_url
                        ? <a href={safeUrl(job.recruiter_url)} target="_blank" rel="noreferrer" className="job-recruiter-link"><User size={11} /> {job.recruiter_name}</a>
                        : <span><User size={11} /> {job.recruiter_name}</span>
                      }
                    </div>
                  )}
                </div>
              </div>
            </td>

            {/* ── Col 2: Location + work mode ── */}
            <td>
              <WorkModeBadge workMode={job.work_mode} />
              {job.location && job.location !== "Not specified" && (
                <div className="job-meta-line" style={{ marginTop:4 }}><MapPin size={11} /> {job.location}</div>
              )}
              {job.company_size && (
                <div className="job-meta-line"><Building size={11} /> {job.company_size}</div>
              )}
            </td>

            {/* ── Col 3: Employment type + experience + degree ── */}
            <td>
              {job.employment_type && (
                <span className="job-emp-badge">{job.employment_type}</span>
              )}
              {job.experience_level && (
                <div className="job-meta-line" style={{ marginTop:4 }}><Target size={11} /> {job.experience_level}</div>
              )}
              {job.degree_required && (
                <div className="job-degree"><GraduationCap size={11} /> {job.degree_required}</div>
              )}
            </td>

            {/* ── Col 4: Salary + benefits ── */}
            <td>
              <SalaryCell salary={job.salary} />
              {(job.benefits || []).length > 0 && (
                <div className="job-benefits">
                  {job.benefits.slice(0, 2).map((b, i) => <span key={i} className="benefit-chip">{b}</span>)}
                  {job.benefits.length > 2 && (
                    <span className="benefit-chip benefit-more">+{job.benefits.length - 2}</span>
                  )}
                </div>
              )}
            </td>

            {/* ── Col 5: Posted date ── */}
            <td><JobDaysLeft daysLeft={job.days_left} postedAt={job.posted_at} /></td>

            {/* ── Col 6: Applicants ── */}
            <td>
              {job.applicants && job.applicants !== "Not disclosed"
                ? <span className="applicants-count"><Users size={11} /> {job.applicants}</span>
                : <span className="stipend-nil">—</span>
              }
            </td>

            {/* ── Col 7: Save ── */}
            <td>
              <button className={`save-btn${saved.has(savedKey("job", job.id)) ? " saved" : ""}`} aria-label={saved.has(savedKey("job", job.id)) ? "Remove bookmark" : "Save opportunity"} aria-pressed={saved.has(savedKey("job", job.id))} onClick={() => toggleSaved("job", job.id)}>
                <Bookmark size={15} fill={saved.has(savedKey("job", job.id)) ? "currentColor" : "none"} />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ─── JOB FILTER BAR ────────────────────────────────────────── */

function JobFilterBar({ search, setSearch, workTypeFilter, setWorkTypeFilter, sourceFilter, setSourceFilter, empTypeFilter, setEmpTypeFilter, sortBy, setSortBy, count }) {
  const hasFilter = search || workTypeFilter !== "all" || sourceFilter !== "all" || empTypeFilter !== "all";
  return (
    <div className="filter-bar">
      <div className="search-wrap">
        <Search className="search-icon" size={15} />
        <input className="search-input" placeholder="Search jobs, companies, skills, sector..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      <select className="filter-select" value={workTypeFilter} onChange={e => setWorkTypeFilter(e.target.value)}>
        <option value="all">All Modes</option>
        <option value="remote">Remote</option>
        <option value="hybrid">Hybrid</option>
        <option value="onsite">On-site</option>
      </select>
      <select className="filter-select" value={empTypeFilter} onChange={e => setEmpTypeFilter(e.target.value)}>
        <option value="all">All Types</option>
        <option value="full-time">Full-time</option>
        <option value="part-time">Part-time</option>
        <option value="contract">Contract</option>
        <option value="internship">Internship</option>
      </select>
      <select className="filter-select" value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}>
        <option value="all">All Sources</option>
        <option value="linkedin">LinkedIn</option>
        <option value="indeed">Indeed</option>
        <option value="naukri">Naukri</option>
      </select>
      <select className="filter-select" value={sortBy} onChange={e => setSortBy(e.target.value)}>
        <option value="newest">Newest First</option>
        <option value="applicants">Most Applicants</option>
        <option value="salary">Salary (High→Low)</option>
      </select>
      {hasFilter && (
        <button className="btn btn-ghost" onClick={() => { setSearch(""); setWorkTypeFilter("all"); setSourceFilter("all"); setEmpTypeFilter("all"); setSortBy("newest"); }}>
          ✕ Clear
        </button>
      )}
      <span className="result-count">{count} results</span>
    </div>
  );
}

/* ─── HACKATHON FILTER BAR ──────────────────────────────────── */

function HackFilterBar({ search, setSearch, modeFilter, setModeFilter, sourceFilter, setSourceFilter, sortBy, setSortBy, count }) {
  const hasFilter = search || modeFilter !== "all" || sourceFilter !== "all";
  return (
    <div className="filter-bar">
      <div className="search-wrap">
        <Search className="search-icon" size={15} />
        <input className="search-input" placeholder="Search hackathons, themes, taglines..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      <select className="filter-select" value={modeFilter} onChange={e => setModeFilter(e.target.value)}>
        <option value="all">All Modes</option>
        <option value="online">Online</option>
        <option value="offline">Offline</option>
      </select>
      <select className="filter-select" value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}>
        <option value="all">All Sources</option>
        <option value="unstop">Unstop</option>
        <option value="devpost">Devpost</option>
        <option value="devfolio">Devfolio</option>
        <option value="hackerearth">HackerEarth</option>
      </select>
      <select className="filter-select" value={sortBy} onChange={e => setSortBy(e.target.value)}>
        <option value="newest">Newest</option>
        <option value="deadline">By Deadline</option>
        <option value="prize">By Prize</option>
        <option value="participants">By Participants</option>
      </select>
      {hasFilter && (
        // FIX 3a: also reset sortBy on clear
        <button className="btn btn-ghost" onClick={() => { setSearch(""); setModeFilter("all"); setSourceFilter("all"); setSortBy("newest"); }}>
          ✕ Clear
        </button>
      )}
      <span className="result-count">{count} results</span>
    </div>
  );
}

/* ─── INTERNSHIP FILTER BAR ─────────────────────────────────── */

function InternFilterBar({ search, setSearch, modeFilter, setModeFilter, domainFilter, setDomainFilter, sourceFilter, setSourceFilter, sortBy, setSortBy, domains, count }) {
  const hasFilter = search || modeFilter !== "all" || sourceFilter !== "all" || domainFilter !== "all";
  return (
    <div className="filter-bar">
      <div className="search-wrap">
        <Search className="search-icon" size={15} />
        <input className="search-input" placeholder="Search internships, companies, skills..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      <select className="filter-select" value={modeFilter} onChange={e => setModeFilter(e.target.value)}>
        <option value="all">All Modes</option>
        <option value="remote">Remote</option>
        <option value="onsite">On-site</option>
      </select>
      {domains.length > 0 && (
        <select className="filter-select" value={domainFilter} onChange={e => setDomainFilter(e.target.value)}>
          <option value="all">All Domains</option>
          {domains.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
      )}
      <select className="filter-select" value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}>
        <option value="all">All Sources</option>
        <option value="unstop">Unstop</option>
        <option value="internshala">Internshala</option>
        <option value="linkedin">LinkedIn</option>
      </select>
      <select className="filter-select" value={sortBy} onChange={e => setSortBy(e.target.value)}>
        <option value="newest">Newest</option>
        <option value="deadline">By Deadline</option>
        <option value="stipend">By Stipend</option>
        <option value="applicants">By Applicants</option>
      </select>
      {hasFilter && (
        // FIX 3b: also reset sortBy on clear
        <button className="btn btn-ghost" onClick={() => { setSearch(""); setModeFilter("all"); setSourceFilter("all"); setDomainFilter("all"); setSortBy("newest"); }}>
          ✕ Clear
        </button>
      )}
      <span className="result-count">{count} results</span>
    </div>
  );
}

/* ─── SCHOLARSHIP FILTER BAR ────────────────────────────────── */

function ScholarFilterBar({ search, setSearch, modeFilter, setModeFilter, categoryFilter, setCategoryFilter, sortBy, setSortBy, categories, count }) {
  const hasFilter = search || modeFilter !== "all" || categoryFilter !== "all";
  return (
    <div className="filter-bar">
      <div className="search-wrap">
        <Search className="search-icon" size={15} />
        <input className="search-input" placeholder="Search scholarships, providers, eligibility..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      <select className="filter-select" value={modeFilter} onChange={e => setModeFilter(e.target.value)}>
        <option value="all">All Status</option>
        <option value="Live">Live</option>
        <option value="Upcoming">Upcoming</option>
        <option value="Always Open">Always Open</option>
      </select>
      {categories.length > 0 && (
        <select className="filter-select" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}>
          <option value="all">All Categories</option>
          {categories.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      )}
      <select className="filter-select" value={sortBy} onChange={e => setSortBy(e.target.value)}>
        <option value="newest">Newest</option>
        <option value="deadline">By Deadline</option>
        <option value="amount">By Amount</option>
      </select>
      {hasFilter && (
        // FIX 3c: also reset sortBy on clear
        <button className="btn btn-ghost" onClick={() => { setSearch(""); setModeFilter("all"); setCategoryFilter("all"); setSortBy("newest"); }}>
          ✕ Clear
        </button>
      )}
      <span className="result-count">{count} results</span>
    </div>
  );
}

/* ─── DASHBOARD VIEW ────────────────────────────────────────── */

function DashboardView({ hackathons, internships, scholarships, jobs, saved, setView }) {
  const totalH = hackathons.length;
  const totalI = internships.length;
  const totalS = scholarships.length;
  const totalJ = jobs.length;

  const liveH     = hackathons.filter(h => { const d = parseDaysLeft(h.daysLeft); return d !== null && d >= 0; }).length;
  const remoteI   = internships.filter(i => i.isRemote).length;
  const liveS     = scholarships.filter(s => s.mode === "Live").length;
  const remoteJ   = jobs.filter(j => j.is_remote).length;

  const recentH = [...hackathons].sort((a,b) => new Date(b.created_at) - new Date(a.created_at)).slice(0,5);
  const recentI = [...internships].sort((a,b) => new Date(b.created_at) - new Date(a.created_at)).slice(0,5);
  const recentJ = [...jobs].sort((a,b) => new Date(b.scraped_at) - new Date(a.scraped_at)).slice(0,5);
  const urgentS = [...scholarships]
    .filter(s => s.mode === "Live" && (() => { const d = daysUntilDate(s.last_date); return d !== null && d >= 0 && d <= 30; })())
    .sort((a,b) => daysUntilDate(a.last_date) - daysUntilDate(b.last_date))
    .slice(0,5);

  return (
    <>
      {/* Stats */}
      <div className="stats-grid stats-grid-6" >
        {[
          { Icon: Trophy,        value:totalH,  label:"Hackathons",   sub:`${liveH} active`,   color:"#2563eb" },
          { Icon: Briefcase,     value:totalI,  label:"Internships",  sub:`${remoteI} remote`, color:"#059669" },
          { Icon: Building2,     value:totalJ,  label:"Jobs",         sub:`${remoteJ} remote`, color:"#4f46e5" },
          { Icon: GraduationCap, value:totalS,  label:"Scholarships", sub:`${liveS} live`,     color:"#d97706" },
          { Icon: CheckCircle2,  value:liveH,   label:"Live Hacks",   sub:"open to apply",     color:"#16a34a" },
          { Icon: Bookmark,      value:saved.size,label:"Saved",      sub:"bookmarked",        color:"#db2777" },
        ].map((s,i) => (
          <div key={i} className="stat-card">
            <div className="stat-card-bar" style={{ background:`linear-gradient(90deg, ${s.color}, transparent)` }} />
            <s.Icon className="stat-icon" size={22} style={{ color:s.color }} />
            <div className="stat-value" style={{ color:s.color }}>{s.value}</div>
            <div className="stat-label">{s.label}</div>
            <div className="stat-sub">{s.sub}</div>
          </div>
        ))}
      </div>

      {/* Recent rows */}
      <div className="charts-row overview-activity-grid">

        {/* Recent hackathons */}
        <div className="activity-card recent-card">
          <div className="activity-header">
            <span className="chart-title" style={{margin:0}}>Recent Hackathons</span>
            <button className="btn-view-all" onClick={() => setView("hackathons")}>View all</button>
          </div>
          <div className="activity-list">
            {recentH.map(h => (
              <div key={h.id} className="activity-item">
                <div className="activity-dot" style={{ background:"#2563eb" }} />
                <div className="activity-content">
                  <div className="activity-title">{h.title}</div>
                  <div className="activity-meta">{HACK_SOURCE[h.source]?.label || h.source}</div>
                </div>
                {safeUrl(h.url) && <a href={safeUrl(h.url)} target="_blank" rel="noopener noreferrer" className="activity-link" aria-label={`Open ${h.title || h.name} in a new tab`}>View <span aria-hidden="true">↗</span></a>}
              </div>
            ))}
          </div>
        </div>

        {/* Recent internships */}
        <div className="activity-card recent-card">
          <div className="activity-header">
            <span className="chart-title" style={{margin:0}}>Recent Internships</span>
            <button className="btn-view-all" onClick={() => setView("internships")}>View all</button>
          </div>
          <div className="activity-list">
            {recentI.map(i => (
              <div key={i.id} className="activity-item">
                <div className="activity-dot" style={{ background:"#059669" }} />
                <div className="activity-content">
                  <div className="activity-title">{i.title}</div>
                  <div className="activity-meta">{i.company || "—"}</div>
                </div>
                {safeUrl(i.url) && <a href={safeUrl(i.url)} target="_blank" rel="noopener noreferrer" className="activity-link" aria-label={`Open ${i.title || i.name} in a new tab`}>View <span aria-hidden="true">↗</span></a>}
              </div>
            ))}
          </div>
        </div>

        {/* Recent jobs */}
        <div className="activity-card recent-card">
          <div className="activity-header">
            <span className="chart-title" style={{margin:0}}>Recent Jobs</span>
            <button className="btn-view-all" onClick={() => setView("jobs")}>View all</button>
          </div>
          <div className="activity-list">
            {recentJ.length === 0
              ? <div style={{ color:"var(--text3)", fontSize:12, padding:"8px 0" }}>No jobs scraped yet.</div>
              : recentJ.map(j => (
                <div key={j.id} className="activity-item">
                  <div className="activity-dot" style={{ background:"#4f46e5" }} />
                  <div className="activity-content">
                    <div className="activity-title">{j.title}</div>
                    <div className="activity-meta">{j.company || "—"} · {JOB_SOURCE[j.source]?.label || j.source}</div>
                  </div>
                  {safeUrl(j.url) && <a href={safeUrl(j.url)} target="_blank" rel="noopener noreferrer" className="activity-link" aria-label={`Open ${j.title || j.name} in a new tab`}>View <span aria-hidden="true">↗</span></a>}
                </div>
              ))
            }
          </div>
        </div>

        {/* Urgent scholarships */}
        <div className="activity-card recent-card">
          <div className="activity-header">
            <span className="chart-title" style={{margin:0}}>Closing Soon</span>
            <button className="btn-view-all" onClick={() => setView("scholarships")}>View all</button>
          </div>
          <div className="activity-list">
            {urgentS.length === 0
              ? <div style={{ color:"var(--text3)", fontSize:12, padding:"8px 0" }}>No scholarships closing within 30 days.</div>
              : urgentS.map(s => {
                  const d = daysUntilDate(s.last_date);
                  return (
                    <div key={s.id} className="activity-item">
                      <div className="activity-dot" style={{ background: d <= 7 ? "#dc2626" : "#d97706" }} />
                      <div className="activity-content">
                        <div className="activity-title">{s.name}</div>
                        <div className="activity-meta">{d === 0 ? "TODAY" : `${d}d left`} · {formatDate(s.last_date)}</div>
                      </div>
                      {safeUrl(s.detail_url) && <a href={safeUrl(s.detail_url)} target="_blank" rel="noopener noreferrer" className="activity-link" aria-label={`Open ${s.title || s.name} in a new tab`}>View <span aria-hidden="true">↗</span></a>}
                    </div>
                  );
                })
            }
          </div>
        </div>

      </div>
    </>
  );
}

/* ─── ANALYTICS VIEW ────────────────────────────────────────── */

function AnalyticsView({ hackathons, internships, scholarships, jobs }) {
  const [tab, setTab] = useState("hackathons");

  /* hackathon analytics */
  const themeCounts = {};
  hackathons.forEach(h => (h.themes || []).forEach(t => { if (t) themeCounts[t] = (themeCounts[t] || 0) + 1; }));
  const themeList = Object.entries(themeCounts).sort((a,b)=>b[1]-a[1]).slice(0,8);
  const maxTheme  = themeList[0]?.[1] || 1;
  const prizePie  = [
    { name:"Cash prize", value: hackathons.filter(h => hasCashPrize(h.prize)).length },
    { name:"Cert/other", value: hackathons.filter(h => !hasCashPrize(h.prize)).length },
  ];
  const upcomingH = [...hackathons]
    .filter(h => { const d = parseDaysLeft(h.daysLeft); return d !== null && d >= 0 && d <= 60; })
    .sort((a,b) => parseDaysLeft(a.daysLeft) - parseDaysLeft(b.daysLeft))
    .slice(0,6);

  /* internship analytics */
  const skillCounts = {};
  internships.forEach(i => (i.skills || []).forEach(s => { if (s) skillCounts[s] = (skillCounts[s] || 0) + 1; }));
  const skillList  = Object.entries(skillCounts).sort((a,b)=>b[1]-a[1]).slice(0,8);
  const maxSkill   = skillList[0]?.[1] || 1;
  const stipendPie = [
    { name:"≥₹20k/mo", value: internships.filter(i=>parseStipendNum(i.stipend)>=20000).length },
    { name:"₹10k–20k", value: internships.filter(i=>parseStipendNum(i.stipend)>=10000&&parseStipendNum(i.stipend)<20000).length },
    { name:"<₹10k",    value: internships.filter(i=>parseStipendNum(i.stipend)>0&&parseStipendNum(i.stipend)<10000).length },
    { name:"Unpaid",   value: internships.filter(i=>!hasCashStipend(i.stipend)).length },
  ];
  const upcomingI = [...internships]
    .filter(i => { const d = parseDaysLeft(i.daysLeft); return d !== null && d >= 0 && d <= 60; })
    .sort((a,b) => parseDaysLeft(a.daysLeft) - parseDaysLeft(b.daysLeft))
    .slice(0,6);

  /* scholarship analytics */
  const catCounts = {};
  scholarships.forEach(s => { if (s.category && s.category !== "N/A") catCounts[s.category] = (catCounts[s.category] || 0) + 1; });
  const catList  = Object.entries(catCounts).sort((a,b)=>b[1]-a[1]).slice(0,8);
  const maxCat   = catList[0]?.[1] || 1;
  const modePie  = [
    { name:"Live",        value: scholarships.filter(s=>s.mode==="Live").length },
    { name:"Upcoming",    value: scholarships.filter(s=>s.mode==="Upcoming").length },
    { name:"Always Open", value: scholarships.filter(s=>s.mode==="Always Open").length },
  ];
  // Only include Live scholarships in the deadline view
  const urgentScholar = [...scholarships]
    .filter(s => s.mode === "Live" && (() => { const d = daysUntilDate(s.last_date); return d !== null && d >= 0 && d <= 60; })())
    .sort((a,b) => daysUntilDate(a.last_date) - daysUntilDate(b.last_date))
    .slice(0,6);

  /* job analytics */
  const jobSkillCounts = {};
  jobs.forEach(j => (j.skills || []).forEach(s => { if (s) jobSkillCounts[s] = (jobSkillCounts[s] || 0) + 1; }));
  const jobSkillList = Object.entries(jobSkillCounts).sort((a,b)=>b[1]-a[1]).slice(0,8);
  const maxJobSkill  = jobSkillList[0]?.[1] || 1;
  const jobSourcePie = Object.entries(
    jobs.reduce((acc,j) => { acc[j.source]=(acc[j.source]||0)+1; return acc; }, {})
  ).map(([name,value])=>({name:JOB_SOURCE[name]?.label||name, value}));
  const jobWorkPie = [
    { name:"Remote",  value: jobs.filter(j=>j.is_remote).length },
    { name:"Hybrid",  value: jobs.filter(j=>(j.work_type||"").toLowerCase()==="hybrid").length },
    { name:"On-site", value: jobs.filter(j=>!j.is_remote&&(j.work_type||"").toLowerCase()!=="hybrid").length },
  ];

  return (
    <>
      <div className="analytics-tabs">
        <button className={`analytics-tab${tab==="hackathons"?" active":""}`} onClick={() => setTab("hackathons")}>Hackathons</button>
        <button className={`analytics-tab${tab==="internships"?" active":""}`} onClick={() => setTab("internships")}>Internships</button>
        <button className={`analytics-tab${tab==="jobs"?" active":""}`} onClick={() => setTab("jobs")}>Jobs</button>
        <button className={`analytics-tab${tab==="scholarships"?" active":""}`} onClick={() => setTab("scholarships")}>Scholarships</button>
      </div>

      {tab === "hackathons" && (
        <>
          <div className="analytics-grid">
            <div className="card" style={{padding:20}}>
              <div className="chart-title">Theme Breakdown</div>
              {themeList.map(([name,value],i) => (
                <div key={i} className="tag-bar-row">
                  <div className="tag-bar-meta"><span>{name}</span><span style={{color:TAG_COLORS[i%TAG_COLORS.length]}}>{value}</span></div>
                  <div className="tag-bar-track"><div className="tag-bar-fill" style={{width:`${(value/maxTheme)*100}%`,background:TAG_COLORS[i%TAG_COLORS.length]}} /></div>
                </div>
              ))}
            </div>
            <div className="card" style={{padding:20}}>
              <div className="chart-title">Prize Distribution</div>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={prizePie} cx="50%" cy="50%" outerRadius={80} dataKey="value" nameKey="name"
                    label={({name,value})=>`${name}: ${value}`} labelLine={{stroke:"#e2e8f0"}}>
                    {["#16a34a","#cbd5e1"].map((c,i) => <Cell key={i} fill={c} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card" style={{padding:20}}>
            <div className="chart-title">Hackathon Deadlines · Next 60 Days</div>
            <div className="deadline-cards-grid">
              {upcomingH.map(h => {
                const d = parseDaysLeft(h.daysLeft);
                const urg = d <= 3 ? "#dc2626" : d <= 7 ? "#ea580c" : "#64748b";
                return (
                  <div key={h.id} className="deadline-item-card">
                    <div className="deadline-item-title">{h.title}</div>
                    <div className="deadline-item-org">{HACK_SOURCE[h.source]?.label || h.source || "—"}</div>
                    <div className="deadline-item-date" style={{color:urg}}>{d===0?"TODAY":`${d}d left`} · {h.dates||"—"}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {tab === "internships" && (
        <>
          <div className="analytics-grid">
            <div className="card" style={{padding:20}}>
              <div className="chart-title">Top Skills in Demand</div>
              {skillList.map(([name,value],i) => (
                <div key={i} className="tag-bar-row">
                  <div className="tag-bar-meta"><span>{name}</span><span style={{color:INTERN_COLORS[i%INTERN_COLORS.length]}}>{value}</span></div>
                  <div className="tag-bar-track"><div className="tag-bar-fill" style={{width:`${(value/maxSkill)*100}%`,background:INTERN_COLORS[i%INTERN_COLORS.length]}} /></div>
                </div>
              ))}
            </div>
            <div className="card" style={{padding:20}}>
              <div className="chart-title">Stipend Distribution</div>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={stipendPie} cx="50%" cy="50%" outerRadius={80} dataKey="value" nameKey="name"
                    label={({name,value})=>`${name}: ${value}`} labelLine={{stroke:"#e2e8f0"}}>
                    {["#059669","#16a34a","#d97706","#cbd5e1"].map((c,i) => <Cell key={i} fill={c} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card" style={{padding:20}}>
            <div className="chart-title">Internship Deadlines · Next 60 Days</div>
            <div className="deadline-cards-grid">
              {upcomingI.map(i => {
                const d = parseDaysLeft(i.daysLeft);
                const urg = d <= 3 ? "#dc2626" : d <= 7 ? "#ea580c" : "#64748b";
                return (
                  <div key={i.id} className="deadline-item-card">
                    <div className="deadline-item-title">{i.title}</div>
                    <div className="deadline-item-org">{i.company || "—"}</div>
                    <div className="deadline-item-date" style={{color:urg}}>{d===0?"TODAY":`${d}d left`} · {i.dates||"—"}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {tab === "jobs" && (
        <>
          <div className="analytics-grid">
            <div className="card" style={{padding:20}}>
              <div className="chart-title">Top Skills in Demand</div>
              {jobSkillList.length === 0
                ? <div style={{color:"var(--text3)",fontSize:12}}>Skills will appear once job descriptions are enriched.</div>
                : jobSkillList.map(([name,value],i) => (
                  <div key={i} className="tag-bar-row">
                    <div className="tag-bar-meta"><span>{name}</span><span style={{color:JOB_COLORS[i%JOB_COLORS.length]}}>{value}</span></div>
                    <div className="tag-bar-track"><div className="tag-bar-fill" style={{width:`${(value/maxJobSkill)*100}%`,background:JOB_COLORS[i%JOB_COLORS.length]}} /></div>
                  </div>
                ))
              }
            </div>
            <div className="card" style={{padding:20}}>
              <div className="chart-title">Work Mode Distribution</div>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={jobWorkPie} cx="50%" cy="50%" outerRadius={80} dataKey="value" nameKey="name"
                    label={({name,value})=>`${name}: ${value}`} labelLine={{stroke:"#e2e8f0"}}>
                    {["#2563eb","#7c3aed","#cbd5e1"].map((c,i) => <Cell key={i} fill={c} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card" style={{padding:20}}>
            <div className="chart-title">Jobs by Source</div>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={jobSourcePie} margin={{top:4,right:16,bottom:4,left:0}}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e6eaf0" />
                <XAxis dataKey="name" tick={{fill:"#64748b",fontSize:11}} axisLine={false} tickLine={false} />
                <YAxis tick={{fill:"#64748b",fontSize:11}} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="value" fill="#2563eb" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}

      {tab === "scholarships" && (
        <>
          <div className="analytics-grid">
            <div className="card" style={{padding:20}}>
              <div className="chart-title">Category Breakdown</div>
              {catList.map(([name,value],i) => (
                <div key={i} className="tag-bar-row">
                  <div className="tag-bar-meta"><span>{name}</span><span style={{color:SCHOLAR_COLORS[i%SCHOLAR_COLORS.length]}}>{value}</span></div>
                  <div className="tag-bar-track"><div className="tag-bar-fill" style={{width:`${(value/maxCat)*100}%`,background:SCHOLAR_COLORS[i%SCHOLAR_COLORS.length]}} /></div>
                </div>
              ))}
            </div>
            <div className="card" style={{padding:20}}>
              <div className="chart-title">Status Distribution</div>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={modePie} cx="50%" cy="50%" outerRadius={80} dataKey="value" nameKey="name"
                    label={({name,value})=>`${name}: ${value}`} labelLine={{stroke:"#e2e8f0"}}>
                    {["#16a34a","#d97706","#7c3aed"].map((c,i) => <Cell key={i} fill={c} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card" style={{padding:20}}>
            <div className="chart-title">Scholarship Deadlines · Next 60 Days (Live only)</div>
            <div className="deadline-cards-grid">
              {urgentScholar.length === 0
                ? <div style={{color:"var(--text3)",fontSize:12}}>No live scholarships closing in the next 60 days.</div>
                : urgentScholar.map(s => {
                    const d = daysUntilDate(s.last_date);
                    const urg = d <= 3 ? "#dc2626" : d <= 7 ? "#ea580c" : "#64748b";
                    return (
                      <div key={s.id} className="deadline-item-card">
                        <div className="deadline-item-title">{s.name}</div>
                        <div className="deadline-item-org">{s.provider && s.provider !== "N/A" ? s.provider : "—"}</div>
                        <div className="deadline-item-date" style={{color:urg}}>{d===0?"TODAY":`${d}d left`} · {formatDate(s.last_date)}</div>
                      </div>
                    );
                  })
              }
            </div>
          </div>
        </>
      )}
    </>
  );
}

/* ─── SAVED VIEW ────────────────────────────────────────────── */

function SavedView({ hackathons, internships, scholarships, jobs, saved, toggleSaved }) {
  const [tab, setTab] = useState("hackathons");
  const savedHacks    = hackathons.filter(h => saved.has(savedKey("hackathon", h.id)));
  const savedInterns  = internships.filter(i => saved.has(savedKey("internship", i.id)));
  const savedScholars = scholarships.filter(s => saved.has(savedKey("scholarship", s.id)));
  const savedJobs     = jobs.filter(j => saved.has(savedKey("job", j.id)));

  return (
    <div>
      <div className="analytics-tabs" style={{marginBottom:16}}>
        <button className={`analytics-tab${tab==="hackathons"?" active":""}`} onClick={() => setTab("hackathons")}>
          Hackathons {savedHacks.length > 0 && <span className="tab-count">{savedHacks.length}</span>}
        </button>
        <button className={`analytics-tab${tab==="internships"?" active":""}`} onClick={() => setTab("internships")}>
          Internships {savedInterns.length > 0 && <span className="tab-count">{savedInterns.length}</span>}
        </button>
        <button className={`analytics-tab${tab==="jobs"?" active":""}`} onClick={() => setTab("jobs")}>
          Jobs {savedJobs.length > 0 && <span className="tab-count">{savedJobs.length}</span>}
        </button>
        <button className={`analytics-tab${tab==="scholarships"?" active":""}`} onClick={() => setTab("scholarships")}>
          Scholarships {savedScholars.length > 0 && <span className="tab-count">{savedScholars.length}</span>}
        </button>
      </div>

      {tab === "hackathons" && (
        <div className="table-wrap">
          {savedHacks.length === 0
            ? <div className="state-empty"><div className="state-icon">◇</div><p>No saved hackathons.</p></div>
            : <HackathonTable data={savedHacks} saved={saved} toggleSaved={toggleSaved} />}
        </div>
      )}
      {tab === "internships" && (
        <div className="table-wrap intern-table-wrap">
          {savedInterns.length === 0
            ? <div className="state-empty"><div className="state-icon">◇</div><p>No saved internships.</p></div>
            : <InternshipTable data={savedInterns} saved={saved} toggleSaved={toggleSaved} />}
        </div>
      )}
      {tab === "jobs" && (
        <div className="table-wrap job-table-wrap">
          {savedJobs.length === 0
            ? <div className="state-empty"><div className="state-icon">◇</div><p>No saved jobs. Click ☆ to bookmark one.</p></div>
            : <JobTable data={savedJobs} saved={saved} toggleSaved={toggleSaved} />}
        </div>
      )}
      {tab === "scholarships" && (
        <div className="table-wrap scholar-table-wrap">
          {savedScholars.length === 0
            ? <div className="state-empty"><div className="state-icon">◇</div><p>No saved scholarships. Click ☆ to bookmark one.</p></div>
            : <ScholarshipTable data={savedScholars} saved={saved} toggleSaved={toggleSaved} />}
        </div>
      )}
    </div>
  );
}

/* ─── ROOT APP ──────────────────────────────────────────────── */

export default function App({ demo = false, onExitDemo }) {
  const [sample] = useState(() => demo ? sampleOpportunities() : null);
  const [demoStore] = useState(() => demo ? createDemoWorkspace() : null);

  const [hackathons,   setHackathons]   = useState(() => sample?.hackathons || []);
  const [internships,  setInternships]  = useState(() => sample?.internships || []);
  const [scholarships, setScholarships] = useState(() => sample?.scholarships || []);
  const [jobs,         setJobs]         = useState(() => (sample?.jobs || []).map(normalizeJob));
  const [fetchError, setFetchError] = useState("");
  const [loading,      setLoading]      = useState(!demo);
  const [view,         setView]         = useState("dashboard");
  const [lastSync,     setLastSync]     = useState(demo ? "Sample" : "—");

  const { user, signOut } = useAuth();
  const { saved, toggleSaved, ready: savedReady, importLegacy } = useSavedItems(user, demo);
  const accountInitial = (demo ? "S" : user?.email || "?").trim().charAt(0).toUpperCase() || "?";

  /* ── Hackathon filters ── */
  const [hackSearch,  setHackSearch]  = useState("");
  const [hackMode,    setHackMode]    = useState("all");
  const [hackSource,  setHackSource]  = useState("all");
  const [hackSort,    setHackSort]    = useState("newest");

  /* ── Internship filters ── */
  const [internSearch,  setInternSearch]  = useState("");
  const [internMode,    setInternMode]    = useState("all");
  const [internDomain,  setInternDomain]  = useState("all");
  const [internSource,  setInternSource]  = useState("all");
  const [internSort,    setInternSort]    = useState("newest");

  /* ── Scholarship filters ── */
  const [scholarSearch,   setScholarSearch]   = useState("");
  const [scholarMode,     setScholarMode]     = useState("all");
  const [scholarCategory, setScholarCategory] = useState("all");
  // FIX 6: default to "newest" not "deadline" — avoids null/past dates sorting to top on first load
  const [scholarSort,     setScholarSort]     = useState("newest");

  /* ── Job filters ── */
  const [jobSearch,      setJobSearch]      = useState("");
  const [jobWorkType,    setJobWorkType]    = useState("all");
  const [jobSource,      setJobSource]      = useState("all");
  const [jobEmpType,     setJobEmpType]     = useState("all");
  const [jobSort,        setJobSort]        = useState("newest");


  // One-time migration of legacy localStorage bookmarks → typed saved_items.
  const migratedRef = useRef(false);
  useEffect(() => {
    if (demo || !savedReady || migratedRef.current) return;
    let raw;
    try { raw = localStorage.getItem("xshare_saved"); } catch { raw = null; }
    if (!raw) { migratedRef.current = true; return; }
    // Need the data loaded to map bare ids back to their item type.
    if (!hackathons.length && !internships.length && !jobs.length && !scholarships.length) return;
    let ids;
    try { ids = new Set(JSON.parse(raw)); } catch { ids = null; }
    migratedRef.current = true;
    localStorage.removeItem("xshare_saved");
    if (!ids || !ids.size) return;
    const pairs = [];
    const groups = [["hackathon", hackathons], ["internship", internships], ["job", jobs], ["scholarship", scholarships]];
    for (const [type, arr] of groups)
      for (const it of arr)
        if (ids.has(it.id)) pairs.push([type, it.id]);
    if (pairs.length) importLegacy(pairs);
  }, [demo, savedReady, hackathons, internships, jobs, scholarships, importLegacy]);

  const fetchData = useCallback(async () => {
    if (demo) {
      setLastSync("Sample");
      setJobs(sample.jobs.map(normalizeJob));
      return;
    }
    setLoading(true);
    setFetchError("");
    try {

    // Supabase/PostgREST caps every query at 1000 rows by default.
    // Paginate until we have everything.
    async function fetchAll(table, orderCol) {
      const PAGE = 1000;
      let all = [], from = 0;
      while (true) {
        const { data, error } = await supabase
          .from(table)
          .select("*")
          .order(orderCol, { ascending: false })
          .order("id", { ascending: true })
          .range(from, from + PAGE - 1);
        if (error) throw new Error(`Unable to load ${table}`);
        all = all.concat(data);
        if (data.length < PAGE) break;
        from += PAGE;
      }
      return all;
    }

    const [hacks, interns, scholars, jobList] = await Promise.all([
      fetchAll("hackathons",  "created_at"),
      fetchAll("internships", "created_at"),
      fetchAll("scholarships","scraped_at"),
      fetchAll("jobs",        "scraped_at"),
    ]);

    setHackathons(hacks);
    setInternships(interns);
    setScholarships(scholars);
    // Normalize jobs so location/skills/types are clean strings regardless of
    // which scraper (LinkedIn / Indeed / Naukri) produced the row.
    setJobs((jobList || []).map(normalizeJob));
    setLastSync(new Date().toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"}));
    } catch {
      setFetchError("Could not refresh opportunities. Check your connection and database permissions, then retry.");
    } finally { setLoading(false); }
  }, [demo, sample]);

  useEffect(() => {
    if (demo) return;
    const timer = window.setTimeout(fetchData, 0);
    return () => window.clearTimeout(timer);
  }, [demo, fetchData]);

  /* ── Filtered hackathons ── */
  const filteredHacks = useMemo(() => {
    let data = [...hackathons];
    if (hackSearch) {
      const q = hackSearch.toLowerCase();
      data = data.filter(h =>
        h.title?.toLowerCase().includes(q) ||
        h.tagline?.toLowerCase().includes(q) ||
        (h.themes || []).some(t => t.toLowerCase().includes(q))
      );
    }
    if (hackMode !== "all")   data = data.filter(h => h.isOnline === (hackMode === "online"));
    if (hackSource !== "all") data = data.filter(h => h.source === hackSource);
    if (hackSort === "newest")       data.sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
    if (hackSort === "deadline")     data.sort((a,b) => (parseDaysLeft(a.daysLeft)??9999) - (parseDaysLeft(b.daysLeft)??9999));
    if (hackSort === "prize")        data.sort((a,b) => stripRupee(b.prize) - stripRupee(a.prize));
    if (hackSort === "participants") data.sort((a,b) => parseInt((b.participants||"0").replace(/,/g,"")) - parseInt((a.participants||"0").replace(/,/g,"")));
    return data;
  }, [hackathons, hackSearch, hackMode, hackSource, hackSort]);

  /* ── Filtered internships ── */
  const filteredInterns = useMemo(() => {
    let data = [...internships];
    if (internSearch) {
      const q = internSearch.toLowerCase();
      data = data.filter(i =>
        i.title?.toLowerCase().includes(q) ||
        i.company?.toLowerCase().includes(q) ||
        i.tagline?.toLowerCase().includes(q) ||
        (i.skills || []).some(s => s.toLowerCase().includes(q)) ||
        i.domain?.toLowerCase().includes(q)
      );
    }
    if (internMode !== "all")   data = data.filter(i => i.isRemote === (internMode === "remote"));
    if (internDomain !== "all") data = data.filter(i => i.domain === internDomain);
    if (internSource !== "all") data = data.filter(i => i.source === internSource);
    if (internSort === "newest")     data.sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
    if (internSort === "deadline")   data.sort((a,b) => (parseDaysLeft(a.daysLeft)??9999) - (parseDaysLeft(b.daysLeft)??9999));
    if (internSort === "stipend")    data.sort((a,b) => parseStipendNum(b.stipend) - parseStipendNum(a.stipend));
    if (internSort === "applicants") data.sort((a,b) => parseInt((b.applicants||"0").replace(/,/g,"")) - parseInt((a.applicants||"0").replace(/,/g,"")));
    return data;
  }, [internships, internSearch, internMode, internDomain, internSource, internSort]);

  /* ── Filtered scholarships ── */
  const filteredScholars = useMemo(() => {
    let data = [...scholarships];
    if (scholarSearch) {
      const q = scholarSearch.toLowerCase();
      data = data.filter(s =>
        s.name?.toLowerCase().includes(q) ||
        s.provider?.toLowerCase().includes(q) ||
        s.eligibility?.toLowerCase().includes(q) ||
        s.category?.toLowerCase().includes(q)
      );
    }
    if (scholarMode !== "all")     data = data.filter(s => s.mode === scholarMode);
    if (scholarCategory !== "all") data = data.filter(s => s.category === scholarCategory);
    if (scholarSort === "newest")   data.sort((a,b) => new Date(b.scraped_at) - new Date(a.scraped_at));
    if (scholarSort === "deadline") data.sort((a,b) => (daysUntilDate(a.last_date)??9999) - (daysUntilDate(b.last_date)??9999));
    if (scholarSort === "amount")   data.sort((a,b) => stripRupee(b.amount) - stripRupee(a.amount));
    return data;
  }, [scholarships, scholarSearch, scholarMode, scholarCategory, scholarSort]);

  const domains = useMemo(() => {
    const set = new Set(internships.map(i => i.domain).filter(Boolean));
    return [...set].sort();
  }, [internships]);

  /* ── Filtered jobs ── */
  const filteredJobs = useMemo(() => {
    let data = [...jobs];
    if (jobSearch) {
      const q = jobSearch.toLowerCase();
      data = data.filter(j =>
        (j.title            || "").toLowerCase().includes(q) ||
        (j.company          || "").toLowerCase().includes(q) ||
        (j.location         || "").toLowerCase().includes(q) ||
        (j.description      || "").toLowerCase().includes(q) ||
        (j.sector           || "").toLowerCase().includes(q) ||
        (j.company_industry || "").toLowerCase().includes(q) ||
        (j.degree_required  || "").toLowerCase().includes(q) ||
        (j.skills || []).some(s => (s || "").toLowerCase().includes(q))
      );
    }
    if (jobWorkType === "remote")  data = data.filter(j => j.work_mode === "Remote");
    if (jobWorkType === "hybrid")  data = data.filter(j => j.work_mode === "Hybrid");
    if (jobWorkType === "onsite")  data = data.filter(j => j.work_mode === "On-site" || (!j.work_mode && !j.is_remote));
    if (jobSource !== "all")       data = data.filter(j => j.source === jobSource);
    if (jobEmpType !== "all") {
      const target = jobEmpType.replace(/[^a-z0-9]/g, "");
      data = data.filter(j => (j.employment_type || "").toLowerCase().replace(/[^a-z0-9]/g, "").includes(target));
    }
    if (jobSort === "newest")     data.sort((a,b) => new Date(b.scraped_at) - new Date(a.scraped_at));
    if (jobSort === "applicants") data.sort((a,b) => parseInt(String(b.applicants||"0").replace(/[^\d]/g,"")||"0") - parseInt(String(a.applicants||"0").replace(/[^\d]/g,"")||"0"));
    if (jobSort === "salary")     data.sort((a,b) => stripRupee(b.salary) - stripRupee(a.salary));
    return data;
  }, [jobs, jobSearch, jobWorkType, jobSource, jobEmpType, jobSort]);

  const scholarCategories = useMemo(() => {
    const set = new Set(scholarships.map(s => s.category).filter(v => v && v !== "N/A"));
    return [...set].sort();
  }, [scholarships]);

  /* ── Export ── */
  function exportCsv() {
    if (view === "jobs") {
      const rows = filteredJobs.map(j => ({
        Title:             j.title,
        Company:           j.company,
        "Company Rating":  j.company_rating || "",
        "Company Size":    j.company_size || "",
        "Company Industry":j.company_industry || j.sector || "",
        "Company Website": j.company_website || "",
        Location:          j.location,
        "Work Mode":       j.work_mode || "",
        Remote:            j.is_remote ? "Yes" : "No",
        "Employment Type": j.employment_type,
        "Experience Level":j.experience_level,
        "Degree Required": j.degree_required || "",
        Salary:            j.salary,
        Benefits:          (j.benefits || []).join(", "),
        Applicants:        j.applicants,
        "Apply Type":      j.apply_type || "",
        "Recruiter":       j.recruiter_name || "",
        "Posted At":       j.posted_at,
        Source:            j.source,
        URL:               j.url,
        "Company URL":     j.company_url || "",
        "Recruiter URL":   j.recruiter_url || "",
        "Scraped On":      j.scraped_at ? new Date(j.scraped_at).toLocaleDateString("en-IN") : "",
      }));
      downloadCsv(rows, `${demo ? "SAMPLE_" : ""}jobs_${new Date().toISOString().slice(0,10)}.csv`);
    } else if (view === "internships") {
      const rows = filteredInterns.map(i => ({
        Title:i.title, Company:i.company, Domain:i.domain, Tagline:i.tagline,
        Dates:i.dates, "Days Left":i.daysLeft, Stipend:i.stipend, Duration:i.duration,
        Location:i.location, Remote:i.isRemote?"Yes":"No",
        Skills:(i.skills||[]).join(", "), Applicants:i.applicants,
        Source:i.source, URL:i.url,
        "Scraped On":i.created_at?new Date(i.created_at).toLocaleDateString("en-IN"):"",
      }));
      downloadCsv(rows, `${demo ? "SAMPLE_" : ""}internships_${new Date().toISOString().slice(0,10)}.csv`);
    } else if (view === "scholarships") {
      const rows = filteredScholars.map(s => ({
        Name:s.name, Provider:s.provider, Eligibility:s.eligibility,
        Amount:s.amount, "Last Date":s.last_date, Category:s.category,
        Mode:s.mode, "Detail URL":s.detail_url,
        "Scraped On":s.scraped_at?new Date(s.scraped_at).toLocaleDateString("en-IN"):"",
      }));
      downloadCsv(rows, `${demo ? "SAMPLE_" : ""}scholarships_${new Date().toISOString().slice(0,10)}.csv`);
    } else {
      const rows = filteredHacks.map(h => ({
        Title:h.title, Tagline:h.tagline, Dates:h.dates, "Days Left":h.daysLeft,
        Prize:h.prize, Participants:h.participants, Location:h.location,
        Online:h.isOnline?"Yes":"No", Themes:(h.themes||[]).join(", "),
        Source:h.source, URL:h.url,
        "Scraped On":h.created_at?new Date(h.created_at).toLocaleDateString("en-IN"):"",
      }));
      downloadCsv(rows, `${demo ? "SAMPLE_" : ""}hackathons_${new Date().toISOString().slice(0,10)}.csv`);
    }
  }

  const viewTitles = {
    dashboard:"Overview", analytics:"Analytics", pipeline:"Ingestion Pipeline",
    hackathons:"All Hackathons",
    internships:"All Internships", jobs:"All Jobs",
    scholarships:"All Scholarships",
    saved:"Saved",
    profile:"Profile",        resume:"Resume Builder",   ats:"ATS Checker",
  };
  const viewSubs = {
    dashboard:"Opportunity overview", analytics:"Opportunity trends", pipeline:"Reproducible offline validation report",
    hackathons:   `Showing ${filteredHacks.length} of ${hackathons.length} hackathons.`,
    internships:  `Showing ${filteredInterns.length} of ${internships.length} internships.`,
    jobs:         `Showing ${filteredJobs.length} of ${jobs.length} jobs.`,
    scholarships: `Showing ${filteredScholars.length} of ${scholarships.length} scholarships.`,
    saved:        `${saved.size} item${saved.size!==1?"s":""} bookmarked.`,
    profile:      "Set up the profile that powers your resume builder.",
    resume:       "Build an ATS-friendly resume and export it as a clean, parseable PDF.",
    ats:          "Score a resume against ATS rules — upload one or check a built resume.",
  };

  return (
    <div className="app-root">

      {/* ── SIDEBAR ── */}
      <aside className="sidebar">
        <div className="sidebar-logo">
          <h2><span className="brand">XShare</span></h2>
          <div className="sync-line"><span className="sync-dot" />Refreshed · {lastSync}</div>
        </div>
        <nav className="sidebar-nav">
          {[...NAV_ITEMS, { id:"pipeline", Icon: CheckCircle2, label:"Pipeline" }].map(n => (
            <button
              key={n.id}
              className={`nav-btn${view===n.id?" active":""}`}
              aria-current={view===n.id ? "page" : undefined}
              onClick={() => setView(n.id)}
            >
              <n.Icon className="nav-icon" size={18} strokeWidth={2} />
              {n.label}
              {n.id==="saved" && saved.size>0 && (
                <span className="saved-badge">{saved.size}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button className="account-signout" onClick={demo ? onExitDemo : signOut} style={{ fontSize:12, color:"var(--text3)", fontFamily:"'Inter',sans-serif", fontWeight:600, background:"none", border:"none", cursor:"pointer", padding:"4px 0" }}>
            {demo ? "Exit sample workspace" : "Sign out"}
          </button>
        </div>
      </aside>

      {/* ── MAIN ── */}
      <main className="main">

        {demo && <div className="sample-banner" role="status"><strong>Sample workspace</strong><span>Fictional opportunities and simulated source labels. Changes are local to this session; no database writes.</span><button onClick={onExitDemo}>Exit sample</button></div>}
        <div className="page-header">
          <div>
            <h1>{viewTitles[view]}</h1>
            <p>{viewSubs[view]}</p>
          </div>
          <div className="header-actions">
            {!["profile", "resume", "ats", "pipeline"].includes(view) && (
              <>
                <button className="btn btn-ghost" onClick={fetchData} disabled={loading}>
                  {loading ? <><RefreshCw size={14} /> Syncing…</> : <><RefreshCw size={14} /> Refresh</>}
                </button>
                {["jobs", "internships", "hackathons", "scholarships"].includes(view) && <button className="btn btn-export" onClick={exportCsv} disabled={loading}><Download size={14} /> Export CSV</button>}
              </>
            )}
            <button
              className={`profile-circle-btn${view === "profile" ? " active" : ""}`}
              onClick={() => setView("profile")}
              title={demo ? "Sample profile" : user?.email}
              aria-label="Open profile"
            >
              {accountInitial}
            </button>
          </div>
        </div>

        {fetchError && <p className="sample-banner" role="alert">{fetchError}</p>}
        {loading && <p role="status">Loading opportunities…</p>}
        {!demo && !loading && !fetchError && view === "dashboard" && !hackathons.length && !internships.length && !jobs.length && !scholarships.length && <div className="sample-banner">No opportunities have been ingested yet. The pipeline view explains the offline validation workflow.</div>}
        {view === "pipeline" && <PipelineView />}
        {view==="dashboard" && <DashboardView {...{hackathons, internships, scholarships, jobs, saved, setView}} />}
        {view==="analytics" && <AnalyticsView {...{hackathons, internships, scholarships, jobs}} />}
        {view==="hackathons"   && <HackFilterBar   search={hackSearch}   setSearch={setHackSearch}   modeFilter={hackMode}     setModeFilter={setHackMode}     sourceFilter={hackSource}      setSourceFilter={setHackSource}      sortBy={hackSort}      setSortBy={setHackSort}      count={filteredHacks.length} />}
        {view==="internships"  && <InternFilterBar  search={internSearch} setSearch={setInternSearch} modeFilter={internMode}   setModeFilter={setInternMode}   domainFilter={internDomain}    setDomainFilter={setInternDomain}    sourceFilter={internSource}    setSourceFilter={setInternSource}    sortBy={internSort}    setSortBy={setInternSort}    domains={domains}    count={filteredInterns.length} />}
        {view==="jobs"         && <JobFilterBar     search={jobSearch}    setSearch={setJobSearch}    workTypeFilter={jobWorkType} setWorkTypeFilter={setJobWorkType} sourceFilter={jobSource}     setSourceFilter={setJobSource}       empTypeFilter={jobEmpType} setEmpTypeFilter={setJobEmpType}    sortBy={jobSort}       setSortBy={setJobSort}       count={filteredJobs.length} />}
        {view==="scholarships" && <ScholarFilterBar search={scholarSearch} setSearch={setScholarSearch} modeFilter={scholarMode} setModeFilter={setScholarMode} categoryFilter={scholarCategory} setCategoryFilter={setScholarCategory} sortBy={scholarSort} setSortBy={setScholarSort} categories={scholarCategories} count={filteredScholars.length} />}

        {view==="hackathons"   && <div className="table-wrap"><HackathonTable data={filteredHacks} saved={saved} toggleSaved={toggleSaved} /></div>}
        {view==="internships"  && <div className="table-wrap intern-table-wrap"><InternshipTable data={filteredInterns} saved={saved} toggleSaved={toggleSaved} /></div>}
        {view==="jobs"         && <div className="table-wrap job-table-wrap"><JobTable data={filteredJobs} saved={saved} toggleSaved={toggleSaved} /></div>}
        {view==="scholarships" && <div className="table-wrap scholar-table-wrap"><ScholarshipTable data={filteredScholars} saved={saved} toggleSaved={toggleSaved} /></div>}
        {view==="saved"        && <SavedView        hackathons={hackathons} internships={internships} scholarships={scholarships} jobs={jobs} saved={saved} toggleSaved={toggleSaved} />}
        {view==="profile"      && <ProfileView demoStore={demoStore} />}
        {view==="resume"       && <Suspense fallback={<div className="feature-loading">Loading…</div>}><ResumeBuilderView demoStore={demoStore} /></Suspense>}
        {view==="ats"          && <Suspense fallback={<div className="feature-loading">Loading…</div>}><AtsCheckerView demoStore={demoStore} /></Suspense>}

      </main>
    </div>
  );
}
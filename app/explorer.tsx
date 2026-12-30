"use client";
import { useImperativeHandle, useEffect, useState, useRef } from "react";
import {
  ArrowUpRight,
  Bookmark,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  SlidersHorizontal,
  MapPin,
  Search,
  X,
  Columns2,
  Maximize2,
  Minimize2,
  UserRoundPen,
  ArrowLeft,
  Sparkles,
} from "lucide-react";
import { blank, evaluate, normalize, parseJobs, tags, Profile } from "./match";
import "./explorer.css";
import {
  interpret,
  visibleJobs,
  Control,
  empty,
  portalRequest,
} from "./commands";

type Props = {
  control: React.RefObject<Control | null>;
  open: boolean;
  turns: {
    answer: string;
    topic: string;
    skills?: string[];
    question: string;
  }[];
  draft: { current: string };
  chatId: number;
  focus: number;
  close: () => void;
  submit: (q: string, profile?: boolean) => void;
  upload: () => void;
  busy: boolean;
};
type Ranked = ReturnType<typeof evaluate>;
function Score({ job }: { job: Ranked }) {
  return job.score === null ? (
    <span className="unknown">Unscored</span>
  ) : (
    <div className="score" title="Match on available profile criteria">
      <strong>{job.score}%</strong>
      <span>
        {job.evidence.length} {job.evidence.length === 1 ? "factor" : "factors"}
      </span>
    </div>
  );
}
function breakdown(j: Ranked) {
  return j.evidence.length ? (
    <>
      {j.evidence.map((e) => (
        <div className="factor" key={e.name}>
          <b>
            {e.name} · {Math.round((e.weight * 100) / j.total)}% weight
          </b>
          {e.detail}
        </div>
      ))}
    </>
  ) : (
    <p>No comparable fields. Add preferences or search with your resume.</p>
  );
}
function SkillList({ job: j }: { job: Ranked }) {
  return j.skills.length ? (
    <div className="chips">
      {j.skills.map((s) => (
        <span
          key={s}
          className={
            j.matched.includes(s) ? "yes" : j.missing.includes(s) ? "gap" : ""
          }
        >
          {j.matched.includes(s) && <Check size={12} />}
          {s}
        </span>
      ))}
    </div>
  ) : (
    <p>Skills not listed</p>
  );
}
function link(j: Ranked) {
  return (
    <a href={j.url} target="_blank" rel="noreferrer">
      View job <ArrowUpRight size={15} />
    </a>
  );
}
export default function Explorer({
  control,
  open,
  turns,
  draft,
  chatId,
  focus,
  close,
  submit,
  upload,
  busy,
}: Props) {
  const key = "compass-explorer-" + chatId;
  const resume =
    [...turns]
      .reverse()
      .find((t) => t.skills?.length)
      ?.skills?.join(", ") || "";
  const [initial] = useState(() =>
    JSON.parse((chatId ? localStorage.getItem(key) : draft.current) || "{}"),
  );
  const [profile, update] = useState<Profile>({
    ...blank,
    ...initial.profile,
    skills:
      resume && initial.resume !== resume
        ? resume
        : (initial.profile?.skills ?? resume),
  });
  const [pins, save] = useState<string[]>(initial.pins || []);
  const [chosen, pick] = useState<string[]>([]);
  const [saved, only] = useState(false);
  const [filters, showFilters] = useState(false);
  const [editing, edit] = useState(false);
  const [comparing, compare] = useState(false);
  const [wide, expand] = useState(false);
  const [search, query] = useState("");
  const [order, sort] = useState("Best match");
  const [scope, choose] = useState(focus);
  const [minimum, limit] = useState(0);
  const [fields, select] = useState({ location: "", mode: "", experience: "" });
  const [term, type] = useState("");
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const value = JSON.stringify({ pins, profile, resume });
    if (!chatId && !open) return;
    if (chatId) localStorage.setItem(key, value);
    else draft.current = value;
  }, [pins, profile, key, chatId, resume, draft]);
  const previousResume = useRef(resume);
  useEffect(() => {
    if (resume && resume !== previousResume.current)
      update((p) => ({ ...p, skills: resume }));
    previousResume.current = resume;
  }, [resume]);
  useEffect(() => {
    choose(focus);
    compare(false);
    only(false);
    clear();
    pick([]);
    sort("Best match");
    const modifier = portalRequest(turns[focus]?.question || "")?.filter;
    if (modifier) {
      const batch = batches.find((b) => b.i === focus);
      const ranked = batch?.jobs.map((j) => evaluate(j, profile)) || [];
      const action = interpret(modifier, ranked, [], empty(), []);
      if (action) select(action.view.fields);
    }
  }, [focus]);
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [scope, saved, search, order, minimum, fields, comparing]);
  const batches = turns
    .map((t, i) => ({
      i,
      label: t.question,
      jobs: t.topic === "Jobs" ? parseJobs(t.answer) : [],
    }))
    .filter((b) => b.jobs.length)
    .reverse();
  const all = new Map<string, Ranked>();
  for (const batch of batches)
    for (const job of batch.jobs) {
      const prev = all.get(job.url);
      if (!prev) all.set(job.url, evaluate(job, profile));
      else
        all.set(
          job.url,
          evaluate(
            {
              ...prev,
              mode: prev.mode || job.mode,
              company: prev.company || job.company,
              skills: prev.skills.length ? prev.skills : job.skills,
              experience: prev.experience || job.experience,
              location: prev.location || job.location,
            },
            profile,
          ),
        );
    }
  const group = batches.find((b) => b.i === scope);
  const base = Array.from(all.values()).filter(
    (j) => !group || group.jobs.some((v) => v.url === j.url),
  );
  const bookmarks = Array.from(all.values()).filter((j) =>
    pins.includes(j.url),
  );
  const rows = saved ? bookmarks : base;
  const keys = ["location", "mode", "experience"] as const;
  const active = keys.filter((k) => fields[k]).length + Number(minimum > 0);
  const state = { fields, search, minimum, order, saved };
  const results = visibleJobs(rows, state);
  const [detail, highlight] = useState("");
  const [revision, bump] = useState(0);
  useImperativeHandle(control, () => ({
    run(text) {
      const action = interpret(text, base, bookmarks, state, chosen);
      if (!action) return;
      const v = action.view;
      select(v.fields);
      query(v.search);
      limit(v.minimum);
      sort(v.order);
      only(v.saved);
      compare(!!action.compare);
      pick(action.compare || []);
      highlight(action.detail || "");
      bump((n) => n + 1);
      edit(false);
      showFilters(false);
      if (action.bookmark && !pins.includes(action.bookmark))
        save([...pins, action.bookmark]);
      return action.answer;
    },
  }));
  useEffect(() => {
    if (!open || !revision || !list.current) return;
    const node = list.current.querySelector<HTMLElement>(".spotlight");
    if (node) {
      const details = node.querySelector("details");
      if (details) details.open = true;
      node.scrollIntoView({ block: "nearest" });
    } else list.current.scrollTop = 0;
  }, [revision, open]);
  if (!open) return null;
  const selected = chosen
    .map((u) => all.get(u))
    .filter((j): j is Ranked => !!j);
  function clear() {
    highlight("");
    select({ location: "", mode: "", experience: "" });
    limit(0);
    query("");
  }
  function toggle(items: string[], url: string) {
    return items.includes(url)
      ? items.filter((u) => u !== url)
      : [...items, url];
  }
  function set(field: keyof Profile, value: string) {
    update({ ...profile, [field]: value });
  }
  const expanded = wide || comparing;
  const jobSearch = (
    <form
      className="remoteSearch"
      onSubmit={(e) => {
        e.preventDefault();
        if (term.trim()) {
          submit("Find jobs for " + term.trim());
          type("");
        }
      }}
    >
      <input
        aria-label="Portal keyword"
        placeholder="Search Alumnx Jobs, e.g. Python"
        maxLength={90}
        value={term}
        onChange={(e) => type(e.target.value)}
      />
      <button disabled={busy || !term.trim()} aria-label="Search portal">
        <Search size={18} />
      </button>
    </form>
  );
  return (
    <div
      className={"explorer" + (expanded ? " expanded" : "")}
      role="region"
      aria-label="Job explorer"
    >
      <div className="explorerHead">
        <span>
          <BriefcaseBusiness size={20} />
        </span>
        <h2>Job explorer</h2>
        {!comparing && (
          <button
            className="size"
            onClick={() => expand(!wide)}
            aria-label={wide ? "Shrink explorer" : "Expand explorer"}
          >
            {wide ? <Minimize2 /> : <Maximize2 />}
          </button>
        )}
        <button onClick={close} aria-label="Close job explorer">
          <X />
        </button>
      </div>
      {comparing ? (
        <>
          <button className="return" onClick={() => compare(false)}>
            <ArrowLeft size={17} />
            Back to results
          </button>
          <div className="matrix">
            <table>
              <caption>Compare {selected.length} jobs</caption>
              <thead>
                <tr>
                  {selected.map((j) => (
                    <th key={j.url}>
                      {j.title}
                      <p>{j.company}</p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  "Match",
                  "Location",
                  "Work mode",
                  "Experience",
                  "Listed skills",
                  "Skills outside your profile",
                  "Score breakdown",
                  "Apply",
                ].map((name, i) => (
                  <tr key={name}>
                    {selected.map((j) => (
                      <td key={j.url}>
                        <small>{name}</small>
                        {
                          [
                            <Score key="score" job={j} />,
                            j.location || "Not listed",
                            j.mode || "Not listed",
                            j.experience || "Not listed",
                            <SkillList key="skills" job={j} />,
                            j.skills.length && profile.skills.trim()
                              ? j.missing.join(", ") ||
                                "All listed skills matched"
                              : "Cannot assess",
                            breakdown(j),
                            link(j),
                          ][i]
                        }
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <div className="exploreBody" ref={list}>
            <div className="settings">
              {jobSearch}
              <button
                className="profileEdit"
                onClick={() => edit(!editing)}
                aria-expanded={editing}
              >
                <UserRoundPen size={17} />
                {profile.skills.trim()
                  ? tags(profile.skills).length + " profile skills"
                  : "Personalize matches"}
                <ChevronDown size={16} />
              </button>
              {editing && (
                <div className="preferences">
                  <label>
                    Skills, separated by commas
                    <textarea
                      value={profile.skills}
                      onChange={(e) => set("skills", e.target.value)}
                      placeholder="Python, SQL, FastAPI"
                    />
                  </label>
                  <div className="pairs">
                    <label>
                      Target role
                      <input
                        value={profile.role}
                        onChange={(e) => set("role", e.target.value)}
                        placeholder="AI Engineer"
                      />
                    </label>
                    <label>
                      Preferred location
                      <input
                        value={profile.city}
                        onChange={(e) => set("city", e.target.value)}
                        placeholder="Hyderabad"
                      />
                    </label>
                    <label>
                      Years of experience
                      <input
                        type="number"
                        min={0}
                        max={80}
                        value={profile.years}
                        onChange={(e) =>
                          set(
                            "years",
                            e.target.value === ""
                              ? ""
                              : String(Math.max(0, Number(e.target.value))),
                          )
                        }
                      />
                    </label>
                    <label>
                      Preferred mode
                      <select
                        value={profile.mode}
                        onChange={(e) => set("mode", e.target.value)}
                      >
                        <option value="">Any</option>
                        {["remote", "hybrid", "office"].map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <button disabled={busy} onClick={upload}>
                    Upload resume
                  </button>
                  <p>
                    Scores update locally. Searching with skills sends only your
                    skills list to Alumnx Jobs.
                  </p>
                  <button
                    className="primary"
                    disabled={
                      busy ||
                      !profile.skills.trim() ||
                      profile.skills.length > 1100
                    }
                    onClick={() => {
                      edit(false);
                      submit("Find jobs for " + profile.skills.trim(), true);
                    }}
                  >
                    Search with these skills
                  </button>
                </div>
              )}
              {all.size > 0 && (
                <>
                  <div className="tabs">
                    <button
                      aria-pressed={!saved}
                      onClick={() => {
                        only(false);
                        clear();
                      }}
                    >
                      Results
                    </button>
                    <button
                      aria-pressed={saved}
                      onClick={() => {
                        only(true);
                        clear();
                      }}
                    >
                      <Bookmark size={14} />
                      Saved ({pins.length})
                    </button>
                  </div>
                  {!saved && batches.length > 1 && (
                    <select
                      aria-label="Search history"
                      value={scope}
                      onChange={(e) => {
                        choose(Number(e.target.value));
                        clear();
                      }}
                    >
                      <option value={-1}>All searches in this chat</option>
                      {batches.map((b) => (
                        <option key={b.i} value={b.i}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="localSearch">
                    <input
                      type="search"
                      aria-label="Filter these jobs"
                      placeholder="Filter titles, skills or cities"
                      value={search}
                      onChange={(e) => query(e.target.value)}
                    />
                    <button
                      aria-expanded={filters}
                      onClick={() => showFilters(!filters)}
                    >
                      <SlidersHorizontal size={16} />
                      Filters {active || ""}
                    </button>
                  </div>
                  {filters && (
                    <div className="pairs filterFields">
                      {keys.map((k) => (
                        <label key={k}>
                          {k === "mode" ? "Work mode" : k}
                          <select
                            value={fields[k]}
                            onChange={(e) =>
                              select({ ...fields, [k]: e.target.value })
                            }
                          >
                            <option value="">Any</option>
                            {Array.from(
                              new Set(
                                [
                                  ...rows.map((j) => j[k]),
                                  fields[k],
                                  k === "experience" ? "Entry level" : "",
                                ].filter(Boolean),
                              ),
                            )
                              .sort()
                              .map((v) => (
                                <option key={v}>{v}</option>
                              ))}
                          </select>
                        </label>
                      ))}
                      <label>
                        Minimum match · {minimum}%
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={minimum}
                          onChange={(e) => limit(Number(e.target.value))}
                        />
                      </label>
                      <button onClick={clear}>Reset filters</button>
                    </div>
                  )}
                  {(active > 0 || search) && (
                    <div className="applied">
                      {[
                        fields.location,
                        fields.mode,
                        fields.experience,
                        search,
                        minimum ? minimum + "% minimum" : "",
                      ]
                        .filter(Boolean)
                        .map((f, i) => (
                          <span key={i}>{f}</span>
                        ))}
                      <button onClick={clear}>Clear filters</button>
                    </div>
                  )}
                  <div className="resultCount">
                    <strong>
                      {results.length} of {rows.length} roles
                    </strong>
                    <select
                      aria-label="Sort jobs"
                      value={order}
                      onChange={(e) => sort(e.target.value)}
                    >
                      {["Best match", "Job title", "Original order"].map(
                        (v) => (
                          <option key={v}>{v}</option>
                        ),
                      )}
                    </select>
                  </div>
                </>
              )}
            </div>
            {!all.size ? (
              <div className="emptyJobs">
                <Sparkles />
                <h3>Find your next role</h3>
                <p>
                  Search by keyword or use your resume to find jobs based on
                  your skills.
                </p>
                <button disabled={busy} onClick={upload}>
                  Analyze my resume
                </button>
              </div>
            ) : !results.length ? (
              <div className="emptyJobs">
                {saved && !pins.length
                  ? "Bookmark roles to see them here."
                  : "No roles match these filters."}
                <button
                  onClick={() => {
                    clear();
                    only(false);
                  }}
                >
                  Show results
                </button>
              </div>
            ) : (
              <>
                {results.every((j) => j.score === null) && (
                  <p className="note">
                    Add preferences to score these listings. For detailed skill
                    matching, search with your profile.
                  </p>
                )}
                {results.map((j, index) => (
                  <section
                    className={
                      "listing" + (detail === j.url ? " spotlight" : "")
                    }
                    key={j.url}
                  >
                    <div className="jobTitle">
                      <div>
                        <strong>
                          <span className="roleIndex">{index + 1}</span>
                          {j.title}
                        </strong>
                        {j.company && <p>{j.company}</p>}
                      </div>
                      <Score job={j} />
                    </div>
                    <div className="facts">
                      <MapPin size={14} />
                      {[j.location, j.mode, j.experience]
                        .filter(Boolean)
                        .join(" · ") || "See posting for details"}
                    </div>
                    {!!j.skills.length && <SkillList job={j} />}
                    <details>
                      <summary>How this matches</summary>
                      {breakdown(j)}
                      {j.missing.length > 0 && (
                        <p>Outside your profile: {j.missing.join(", ")}</p>
                      )}
                      <p>
                        Only comparable fields count. Skills carry 60 points,
                        role 15, experience and location 10 each, and work mode
                        5. The percentage measures fit on those fields, not
                        hiring odds.
                      </p>
                    </details>
                    <div className="jobActions">
                      <label>
                        <input
                          type="checkbox"
                          checked={chosen.includes(j.url)}
                          disabled={
                            chosen.length >= 3 && !chosen.includes(j.url)
                          }
                          onChange={() => pick(toggle(chosen, j.url))}
                        />
                        Compare
                      </label>
                      <button
                        aria-label={"Save " + j.title}
                        aria-pressed={pins.includes(j.url)}
                        onClick={() => save(toggle(pins, j.url))}
                      >
                        <Bookmark
                          size={17}
                          fill={pins.includes(j.url) ? "currentColor" : "none"}
                        />
                      </button>
                      {link(j)}
                    </div>
                  </section>
                ))}
              </>
            )}
          </div>
          {all.size > 0 && (
            <div className="compareBar">
              <span>
                {chosen.length
                  ? chosen.length + " of 3 selected"
                  : "Select 2–3 jobs"}
              </span>
              {!!chosen.length && (
                <button onClick={() => pick([])}>Clear</button>
              )}
              <button
                className="primary"
                disabled={selected.length < 2}
                onClick={() => compare(true)}
              >
                <Columns2 size={16} />
                Compare
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

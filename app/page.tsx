"use client";
import { portalRequest, type Control } from "./commands";
import { Recorder, VoiceBubble, removeAudio, storeAudio, Voice } from "./voice";
import Explorer from "./explorer";
import { parseJobs } from "./match";
import { useEffect, useRef, useState } from "react";
import {
  Compass,
  Search,
  EllipsisVertical,
  Send,
  BadgeCheck,
  FileText,
  ChevronRight,
  Copy,
  Check,
  Info,
  SquarePen,
  ArrowDown,
  Pin,
  ChartNoAxesColumn,
  Paperclip,
  ArrowUpRight,
  BookOpen,
  BriefcaseBusiness,
  GraduationCap,
  Smile,
  Meh,
  Frown,
  Menu,
  X,
  Trash2,
  CheckCheck,
} from "lucide-react";

type Turn = {
  voice?: string;
  transcription?: string;
  question: string;
  answer: string;
  topic: string;
  source?: string;
  engine?: string;
  input?: number;
  output?: number;
  cost?: number | null;
  rating?: string;
  skills?: string[];
  time: string;
  stamp?: number;
};
type Thread = { id: number; turns: Turn[] };
const prompts = [
  {
    icon: GraduationCap,
    label: "Explore programs",
    q: "What programs does Alumnx offer?",
  },
  {
    icon: BookOpen,
    label: "View the schedule",
    q: "What is the Accelerator schedule?",
  },
  {
    icon: BriefcaseBusiness,
    label: "Find jobs",
    q: "Find AI engineer jobs",
  },
];
const ratings = ["Happy", "Neutral", "Not happy"];
function usage(list: Turn[]) {
  const cost = list.some((t) => t.input && t.cost == null)
    ? "Unpriced"
    : "$" + list.reduce((n, t) => n + (t.cost || 0), 0).toFixed(5);
  return [
    list.reduce((n, t) => n + (t.input || 0), 0) + " in",
    list.reduce((n, t) => n + (t.output || 0), 0) + " out",
    cost,
  ].join(" · ");
}
function Analytics({ threads }: { threads: Thread[] }) {
  const all = threads.flatMap((t) => t.turns);
  const topics = Array.from(new Set(all.map((t) => t.topic)));
  return (
    <div className="dashboard">
      <small>ON THIS DEVICE</small>
      <h1>Conversation insights</h1>
      <div className="metrics">
        {[
          ["Chats", threads.length],
          ["Questions", all.length],
          ["Ratings", all.filter((t) => t.rating).length],
        ].map(([k, v]) => (
          <section key={k}>
            <span>{k}</span>
            <h1>{v}</h1>
          </section>
        ))}
      </div>
      <section>
        <h3>Question topics</h3>
        {!all.length
          ? "Start a conversation to see topics here."
          : topics.map((topic) => {
              const n = all.filter((t) => t.topic === topic).length;
              return (
                <p key={topic}>
                  {topic} <b>{n}</b>
                  <progress value={n} max={all.length} />
                </p>
              );
            })}
      </section>
      <section>
        <h3>Human feedback</h3>
        {ratings.map((r) => (
          <p key={r}>
            {r} <b>{all.filter((t) => t.rating === r).length}</b>
          </p>
        ))}
        <span>Unrated responses are excluded.</span>
      </section>
      <section>
        <h3>Model tokens and estimated cost</h3>
        {usage(all)}
        {threads.map((t) => (
          <p key={t.id}>
            {t.turns[0].question.slice(0, 38)} <b>{usage(t.turns)}</b>
          </p>
        ))}
      </section>
    </div>
  );
}

function Bot() {
  return <span className="bot" aria-hidden="true" />;
}
function day(stamp: number) {
  const d = new Date(stamp),
    today = new Date();
  if (d.toDateString() === today.toDateString()) return "Today";
  today.setDate(today.getDate() - 1);
  return d.toDateString() === today.toDateString()
    ? "Yesterday"
    : d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
}
function Answer({ t, explore }: { t: Turn; explore: () => void }) {
  if (t.skills?.length)
    return (
      <>
        <strong>Skills found in your resume</strong>
        <div className="skills">
          {t.skills.map((skill) => (
            <span key={skill}>{skill}</span>
          ))}
        </div>
      </>
    );
  const posts = t.topic === "Jobs" ? parseJobs(t.answer) : [];
  if (posts.length)
    return (
      <>
        <strong>{posts.length} roles from Alumnx Jobs</strong>
        {posts.slice(0, 2).map((job) => (
          <section className="job" key={job.url}>
            <strong>{job.title}</strong>
            <div>
              {[job.company, job.location, job.mode, job.experience]
                .filter(Boolean)
                .join(" · ")}
            </div>
            <a href={job.url} target="_blank" rel="noreferrer">
              View job <ArrowUpRight size={15} />
            </a>
          </section>
        ))}
        <button className="search" onClick={explore}>
          <BriefcaseBusiness size={16} />
          Explore all {posts.length} roles
        </button>
      </>
    );
  return (
    <>
      {t.answer.split(/(https?:\/\/[^\s"<>]+|\*\*[^*\n]+\*\*)/g).map((s, j) =>
        j % 2 ? (
          s.startsWith("**") ? (
            <strong key={j}>{s.slice(2, -2)}</strong>
          ) : (
            <a key={j} href={s} target="_blank" rel="noreferrer">
              {s}
            </a>
          )
        ) : (
          s
        ),
      )}
    </>
  );
}
export default function Home() {
  const control = useRef<Control>(null);
  const [recording, record] = useState(false);
  const draft = useRef("");
  const [exploring, explore] = useState(false);
  const [focus, focusOn] = useState(-1);
  const [threads, set] = useState<Thread[]>([]);
  const [id, select] = useState(0);
  const [input, edit] = useState("");
  const [waiting, wait] = useState("");
  const [error, fail] = useState("");
  const [analytics, view] = useState(false);
  const [sidebar, menu] = useState(false);
  const [status, connect] = useState<{ gemini: boolean; jobs: boolean }>();
  const file = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const turns = threads.find((t) => t.id === id)?.turns || [];
  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem("compass-v1") || "[]");
    set(saved);
    select(saved[0]?.id || 0);
    fetch("/api/status")
      .then((r) => r.json())
      .then(connect)
      .catch(() => fail("API offline. Start the Compass API and refresh."));
  }, []);
  useEffect(() => {
    const area = scroll.current;
    if (!area) return;
    const last = area.querySelector<HTMLElement>(".turn:last-child");
    area.scrollTop =
      last && !waiting
        ? area.scrollTop +
          last.getBoundingClientRect().top -
          area.getBoundingClientRect().top -
          16
        : area.scrollHeight;
    showDown(area.scrollHeight - area.scrollTop - area.clientHeight > 280);
  }, [waiting, turns.length, id, analytics]);
  function save(data: Thread[]) {
    set(data);
    localStorage.setItem("compass-v1", JSON.stringify(data));
  }
  function open(chat: number) {
    record(false);
    draft.current = "";
    explore(false);
    focusOn(-1);
    select(chat);
    panel("");
    find("");
    filter("");
    view(false);
    menu(false);
    fail("");
    edit("");
  }
  async function send(
    q: string,
    upload?: File,
    profile = false,
    voice?: Voice,
  ) {
    q = q.trim();
    if (waiting || !q || (recording && !voice)) return;
    panel("");
    find("");
    menu(false);
    wait(q);
    fail("");
    if (!upload) edit("");
    try {
      const local = !upload && !profile ? control.current?.run(q) : undefined;
      const portal =
        !local && !upload && !profile ? portalRequest(q) : undefined;
      let reply;
      if (local) {
        reply = {
          topic: "Job exploration",
          answer: local,
          engine: "Local job analysis",
        };
        explore(true);
      } else {
        const res = await fetch(upload ? "/api/resume" : "/api/chat", {
          method: "POST",
          headers: upload
            ? { "x-compass-upload": "local" }
            : { "Content-Type": "application/json" },
          body:
            upload ||
            JSON.stringify({
              text: portal?.text ?? q,
              from_profile: profile,
              previous: turns.at(-1)?.question || "",
            }),
        });
        reply = await res.json();
        if (!res.ok)
          throw Error(
            typeof reply.detail === "string"
              ? reply.detail
              : "Check your input and try again.",
          );
      }
      if (voice) {
        const audioKey = crypto.randomUUID();
        try {
          await storeAudio(audioKey, voice.audio);
          reply.voice = audioKey;
        } catch {
          fail("Audio could not be saved. The transcript is still available.");
        }
        reply.transcription = voice.input + " in · " + voice.output + " out";
        reply.input = (reply.input || 0) + voice.input;
        reply.output = (reply.output || 0) + voice.output;
        reply.cost =
          voice.cost === null ||
          (reply.engine === "Gemini" && reply.cost == null)
            ? null
            : voice.cost + (reply.cost || 0);
      }
      const key = id || Date.now();
      save([
        {
          id: key,
          turns: [
            ...turns,
            {
              ...reply,
              question: q,
              stamp: Date.now(),
              time: new Date().toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              }),
            },
          ],
        },
        ...threads.filter((t) => t.id !== key),
      ]);
      if (!id && draft.current) {
        localStorage.setItem("compass-explorer-" + key, draft.current);
        draft.current = "";
      }
      select(key);
      if (!local && reply.topic !== "Jobs") explore(false);
      if (reply.topic === "Jobs" && parseJobs(reply.answer).length) {
        focusOn(turns.length);
        explore(true);
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : "Unable to connect");
      if (!upload) edit(q);
    } finally {
      wait("");
    }
  }

  const [query, filter] = useState("");
  const [within, find] = useState("");
  useEffect(() => {
    if (within && scroll.current) scroll.current.scrollTop = 0;
  }, [within]);
  const [popup, panel] = useState("");
  const [copied, copy] = useState(-1);
  const [down, showDown] = useState(false);
  const [start] = useState(() => Date.now());
  const box = useRef<HTMLTextAreaElement>(null);
  const [saved, pin] = useState<number[]>([]);
  useEffect(() => {
    pin(JSON.parse(localStorage.getItem("compass-pins") || "[]"));
    function dismiss(e: KeyboardEvent) {
      if (e.key === "Escape") {
        explore(false);
        panel("");
        menu(false);
        find("");
      }
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, []);
  function togglePin(key: number) {
    const list = saved.includes(key)
      ? saved.filter((n) => n !== key)
      : [key, ...saved];
    pin(list);
    localStorage.setItem("compass-pins", JSON.stringify(list));
  }
  function toggle(value: string) {
    panel(popup === value ? "" : value);
    find("");
  }
  function match(t: Turn, q: string) {
    return (t.question + " " + t.answer)
      .toLowerCase()
      .includes(q.toLowerCase().trim());
  }
  const recent = threads
    .filter((t) => t.turns.some((v) => match(v, query)))
    .sort(
      (a, b) => Number(saved.includes(b.id)) - Number(saved.includes(a.id)),
    );
  const actions = [
    prompts[0],
    { label: "Analyze my resume", icon: FileText, q: "" },
    prompts[2],
  ];
  const visible = turns
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => match(t, within));
  const info = status
    ? (status.gemini ? "Gemini configured" : "Local search") +
      " · " +
      (status.jobs ? "Jobs configured" : "Jobs offline")
    : "Connecting";
  return (
    <main className={exploring && !analytics ? "withJobs" : ""}>
      {sidebar && (
        <button
          className="shade"
          aria-label="Close sidebar"
          onClick={() => menu(false)}
        />
      )}
      <aside className={sidebar ? "show" : ""}>
        <div className="brand">
          <span>
            <Compass size={25} />
          </span>
          Alumnx Compass
          <button
            className="mobile"
            onClick={() => menu(false)}
            aria-label="Close"
          >
            <X />
          </button>
        </div>
        <div className="sideBody">
          <div className="sideTitle">
            <h2>Chats</h2>
            <button
              className="new"
              disabled={!!waiting || recording}
              onClick={() => open(0)}
            >
              <SquarePen size={16} />
              New chat
            </button>
          </div>
          <label className="filter">
            <Search size={18} />
            <input
              type="search"
              aria-label="Search chats"
              placeholder="Search chats"
              value={query}
              onChange={(e) => filter(e.target.value)}
            />
          </label>
          <nav>
            {!query && !id && (
              <button
                className={"thread " + (!analytics ? "active" : "")}
                onClick={() => open(0)}
                disabled={!!waiting || recording}
              >
                <Bot />
                <span>
                  <strong>Compass AI</strong>
                  <span>How can I help you today?</span>
                </span>
              </button>
            )}
            {recent.map((t) => {
              const last = t.turns[t.turns.length - 1];
              return (
                <button
                  className={
                    "thread " + (id === t.id && !analytics ? "active" : "")
                  }
                  key={t.id}
                  onClick={() => open(t.id)}
                  disabled={!!waiting || recording}
                >
                  <Bot />
                  <span>
                    <strong>{t.turns[0].question}</strong>
                    <span>{last.answer}</span>
                  </span>
                  <small>
                    {saved.includes(t.id) ? (
                      <Pin size={14} />
                    ) : day(last.stamp || t.id) === "Today" ? (
                      last.time
                    ) : (
                      day(last.stamp || t.id)
                    )}
                  </small>
                </button>
              );
            })}
            {query && !recent.length && <p className="muted">No chats found</p>}
          </nav>
          {!query && (
            <div className="quick">
              <h4>Quick actions</h4>
              {[prompts[0], prompts[1], prompts[2]].map((p) => (
                <button
                  key={p.q}
                  disabled={!!waiting || recording}
                  onClick={() => {
                    view(false);
                    send(p.q);
                  }}
                >
                  <p.icon size={19} />
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="sideBottom">
          <button
            className={analytics ? "active" : ""}
            onClick={() => {
              record(false);
              view(!analytics);
              menu(false);
              panel("");
              find("");
            }}
          >
            <ChartNoAxesColumn size={20} />
            {analytics ? "Back to chat" : "Analytics"}
            <ChevronRight size={16} />
          </button>
          <footer>
            <span className="profile">A</span>
            <div>
              <strong>Alumnx AI Labs</strong>
              <span>Local workspace</span>
            </div>
            <button
              aria-label="Workspace details"
              onClick={() => {
                menu(false);
                panel("details");
              }}
            >
              <Info size={19} />
            </button>
          </footer>
        </div>
      </aside>
      <article>
        <header>
          <button
            className="mobile"
            onClick={() => {
              panel("");
              find("");
              menu(true);
            }}
            aria-label="Menu"
          >
            <Menu />
          </button>
          <Bot />
          <div className="identity">
            <strong>
              {analytics ? "Analytics" : "Compass AI"} <BadgeCheck size={18} />
            </strong>
            <span className="status" title={info}>
              {analytics
                ? "On this device"
                : waiting
                  ? "Typing…"
                  : status
                    ? status.gemini
                      ? "Online"
                      : "Local search"
                    : error
                      ? "Offline"
                      : "Connecting…"}
            </span>
          </div>
          <div className="tools">
            {!analytics && (
              <button
                className="jobsButton"
                title="Job explorer"
                aria-label="Job explorer"
                aria-pressed={exploring}
                onClick={() => {
                  panel("");
                  explore(!exploring);
                }}
              >
                <BriefcaseBusiness size={18} />
                <span>Jobs</span>
              </button>
            )}
            {!analytics && (
              <button
                title="Search this chat"
                aria-label="Search this chat"
                onClick={() => {
                  toggle("search");
                  showDown(false);
                }}
              >
                <Search size={21} />
              </button>
            )}
            <button
              aria-label="More options"
              title="More options"
              onClick={() => toggle("more")}
            >
              <EllipsisVertical size={22} />
            </button>
          </div>
        </header>
        {popup === "search" && (
          <div className="find">
            <Search size={17} />
            <input
              type="search"
              autoFocus
              placeholder="Search this chat"
              aria-label="Find messages"
              value={within}
              onChange={(e) => find(e.target.value)}
            />
            {visible.length} matches
            <button
              aria-label="Close search"
              onClick={() => {
                toggle("search");
                showDown(false);
              }}
            >
              <X size={18} />
            </button>
          </div>
        )}
        {popup && popup !== "search" && (
          <button
            className="cover"
            aria-label="Dismiss"
            onClick={() => panel("")}
          />
        )}
        {popup === "more" && (
          <div className="pop">
            <button disabled={!!waiting || recording} onClick={() => open(0)}>
              <SquarePen />
              New chat
            </button>
            <button onClick={() => panel("details")}>
              <Info />
              Chat details
            </button>
            {!!id && !analytics && (
              <>
                <button
                  onClick={() => {
                    togglePin(id);
                    panel("");
                  }}
                >
                  <Pin />
                  {saved.includes(id) ? "Unpin" : "Pin"} chat
                </button>
                <button
                  className="danger"
                  disabled={!!waiting || recording}
                  onClick={() => {
                    if (confirm("Delete this conversation?")) {
                      for (const t of turns)
                        if (t.voice) void removeAudio(t.voice);
                      localStorage.removeItem("compass-explorer-" + id);
                      save(threads.filter((t) => t.id !== id));
                      if (saved.includes(id)) togglePin(id);
                      open(0);
                    }
                  }}
                >
                  <Trash2 />
                  Delete chat
                </button>
              </>
            )}
          </div>
        )}
        {popup === "details" && (
          <div className="pop details">
            <strong>Compass AI</strong>
            <p>{info}</p>
            <strong>Current chat usage</strong>
            <p>{usage(turns)}</p>Chats and ratings are stored in this browser.
            Use your own or a sample resume. Only detected skills are shared
            when you choose to search for jobs.
            <button onClick={() => panel("")}>Close</button>
          </div>
        )}
        {analytics ? (
          <Analytics threads={threads} />
        ) : (
          <>
            <div
              className="scroll"
              ref={scroll}
              onScroll={(e) => {
                const el = e.currentTarget;
                showDown(
                  el.scrollHeight - el.scrollTop - el.clientHeight > 280,
                );
              }}
            >
              <div className="messages">
                {!turns.length && !within && (
                  <>
                    <div className="date">Today</div>
                    <div className="bubble welcome">
                      <div
                        className="landscape"
                        role="img"
                        aria-label="A golden trail winding through green mountains to a summit flag"
                      />
                      <div className="hello">
                        <h1>Hi, I’m Compass! 👋</h1>
                        <p>
                          I’m your AI career assistant at Alumnx. I can help you
                          explore programs, review your resume, and find jobs.
                        </p>
                        <p>Where would you like to start?</p>
                        <time suppressHydrationWarning>
                          {new Date(start).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      </div>
                      <div className="options">
                        {actions.map((p, j) => (
                          <button
                            key={p.label}
                            disabled={!!waiting || recording}
                            onClick={() =>
                              p.q ? send(p.q) : file.current?.click()
                            }
                          >
                            <span>
                              <p.icon size={18} />
                            </span>
                            {p.label}
                            <ChevronRight size={17} />
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
                {visible.map(({ t, i }, index) => {
                  const date = day(t.stamp || id);
                  return (
                    <div className="turn" key={i}>
                      {(!index ||
                        day(visible[index - 1].t.stamp || id) !== date) && (
                        <div className="date">{date}</div>
                      )}
                      <div className="bubble mine">
                        {t.voice && <VoiceBubble audioKey={t.voice} />}{" "}
                        {t.question}
                        <time>
                          {t.time}
                          <CheckCheck size={16} />
                        </time>
                      </div>
                      <div className="bubble">
                        <Answer
                          t={t}
                          explore={() => {
                            focusOn(i);
                            explore(true);
                          }}
                        />
                        {t.source && (
                          <div className="cite">
                            <BookOpen size={15} /> Overview · {t.source}
                          </div>
                        )}
                        {!!t.skills?.length && (
                          <button
                            className="search"
                            disabled={!!waiting || recording}
                            onClick={() =>
                              send(
                                "Find jobs for " + t.skills?.join(", "),
                                undefined,
                                true,
                              )
                            }
                          >
                            Search jobs using these skills{" "}
                            <ArrowUpRight size={16} />
                          </button>
                        )}
                        <time>{t.time}</time>
                      </div>
                      <div className="feedback">
                        {[Smile, Meh, Frown].map((Icon, j) => (
                          <button
                            disabled={!!waiting || recording}
                            aria-label={ratings[j]}
                            title={ratings[j]}
                            className={
                              t.rating === ratings[j] ? "selected" : ""
                            }
                            key={j}
                            onClick={() =>
                              save(
                                threads.map((c) =>
                                  c.id !== id
                                    ? c
                                    : {
                                        id,
                                        turns: turns.map((v, k) =>
                                          k !== i
                                            ? v
                                            : { ...v, rating: ratings[j] },
                                        ),
                                      },
                                ),
                              )
                            }
                          >
                            <Icon size={17} />
                          </button>
                        ))}

                        {t.rating}
                        <button
                          aria-label="Copy response"
                          title="Copy response"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(t.answer);
                              copy(i);
                              setTimeout(() => copy(-1), 1600);
                            } catch {
                              fail(
                                "Copy unavailable. Select the response text to copy it.",
                              );
                            }
                          }}
                        >
                          {copied === i ? <Check /> : <Copy />}
                        </button>
                        <details>
                          <summary>Usage</summary>
                          {t.transcription && (
                            <>
                              Transcription · {t.transcription}
                              <br />
                            </>
                          )}
                          {t.engine || "Compass"} · Total {usage([t])}
                        </details>
                      </div>
                    </div>
                  );
                })}
                {within && !visible.length && (
                  <div className="date">No matching messages</div>
                )}
                {waiting && (
                  <>
                    <div className="bubble mine">{waiting}</div>
                    <div
                      className="bubble typing"
                      role="status"
                      aria-label="Compass is typing"
                    >
                      <i />
                      <i />
                      <i />
                    </div>
                  </>
                )}
              </div>
            </div>
            <div className="dock">
              {down && (
                <button
                  className="bottom"
                  aria-label="Latest messages"
                  onClick={() => {
                    if (scroll.current)
                      scroll.current.scrollTop = scroll.current.scrollHeight;
                  }}
                >
                  <ArrowDown size={19} />
                </button>
              )}
              {error && <p role="alert">{error}</p>}
              {popup === "emoji" && (
                <div className="pop emojis">
                  {[
                    "👋",
                    "🙂",
                    "😊",
                    "🙌",
                    "👍",
                    "👏",
                    "💡",
                    "🚀",
                    "🎓",
                    "💼",
                    "❤️",
                    "🎯",
                  ].map((e) => (
                    <button
                      key={e}
                      onClick={() => {
                        edit((input + e).slice(0, 1200));
                        panel("");
                        box.current?.focus();
                      }}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              )}
              {!recording &&
                !waiting &&
                turns.some(
                  (t) => t.topic === "Jobs" && parseJobs(t.answer).length > 0,
                ) && (
                  <div className="suggestions">
                    {[
                      "Compare my top 3",
                      "Only fresher roles",
                      "Explain job 1",
                      "Show saved jobs",
                      "Clear filters",
                    ].map((q) => (
                      <button key={q} onClick={() => send(q)}>
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              <form
                className={recording ? "capturing" : ""}
                onSubmit={(e) => {
                  e.preventDefault();
                  send(input);
                }}
              >
                <input
                  type="file"
                  hidden
                  ref={file}
                  accept=".pdf,.docx"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) send("Resume skills check", f);
                    e.target.value = "";
                  }}
                />
                <div className="compose">
                  <button
                    type="button"
                    aria-label="Emoji"
                    title="Emoji"
                    onClick={() => toggle("emoji")}
                  >
                    <Smile />
                  </button>
                  <button
                    type="button"
                    aria-label="Attach resume"
                    title="Attach resume · PDF or DOCX up to 4 MB"
                    disabled={!!waiting || recording}
                    onClick={() => file.current?.click()}
                  >
                    <Paperclip />
                  </button>
                  <textarea
                    rows={1}
                    ref={box}
                    aria-label="Message Compass"
                    maxLength={1200}
                    placeholder="Type a message"
                    value={input}
                    onChange={(e) => edit(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        send(input);
                      }
                    }}
                  />
                </div>
                {input.trim() && !recording ? (
                  <button
                    className="send"
                    disabled={!!waiting || recording}
                    aria-label="Send"
                  >
                    <Send size={22} />
                  </button>
                ) : (
                  <Recorder
                    key={id}
                    busy={!!waiting}
                    onActive={(active) => {
                      if (active) panel("");
                      record(active);
                    }}
                    onSend={(voice) =>
                      send(voice.text, undefined, false, voice)
                    }
                  />
                )}
              </form>
            </div>
          </>
        )}
      </article>
      {
        <Explorer
          control={control}
          open={exploring && !analytics}
          key={id}
          draft={draft}
          chatId={id}
          focus={focus}
          turns={turns}
          close={() => explore(false)}
          busy={!!waiting || recording}
          upload={() => {
            explore(false);
            file.current?.click();
          }}
          submit={(q, profile) => {
            explore(false);
            send(q, undefined, profile);
          }}
        />
      }
    </main>
  );
}

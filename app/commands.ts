import type { evaluate } from "./match";
export type Ranked = ReturnType<typeof evaluate>;
export type Filters = { location: string; mode: string; experience: string };
export type View = {
  fields: Filters;
  minimum: number;
  search: string;
  order: string;
  saved: boolean;
};
export const empty = (): View => ({
  fields: { location: "", mode: "", experience: "" },
  minimum: 0,
  search: "",
  order: "Best match",
  saved: false,
});
export type Action = {
  view: View;
  answer: string;
  compare?: string[];
  bookmark?: string;
  detail?: string;
};
export type Control = { run: (text: string) => string | undefined };
const norm = (s: string) => s.toLowerCase().trim().replace(/\s+/g, " ");
const city = (s: string) =>
  norm(s)
    .replace(/bangalore/g, "bengaluru")
    .replace(/gurgaon/g, "gurugram");
export function visibleJobs(rows: Ranked[], view: View) {
  const { fields: f, search, minimum, order } = view;
  const jobs = rows.filter(
    (j) =>
      (!f.location || city(j.location).includes(city(f.location))) &&
      (!f.mode || norm(j.mode) === norm(f.mode)) &&
      (!f.experience ||
        (f.experience === "Entry level"
          ? /fresh|entry.level|^0\b/i.test(j.experience)
          : j.experience === f.experience)) &&
      (!minimum || (j.score ?? -1) >= minimum) &&
      norm(
        [j.title, j.company, j.location, j.mode, ...j.skills].join(" "),
      ).includes(norm(search)),
  );
  if (order === "Best match")
    jobs.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.total - a.total);
  if (order === "Job title")
    jobs.sort((a, b) => a.title.localeCompare(b.title));
  return jobs;
}
const numbers: Record<string, string> = {
  one: "1",
  first: "1",
  two: "2",
  second: "2",
  three: "3",
  third: "3",
  four: "4",
  fourth: "4",
  five: "5",
  fifth: "5",
  six: "6",
  sixth: "6",
};
export function interpret(
  text: string,
  base: Ranked[],
  bookmarks: Ranked[],
  state: View,
  chosen: string[],
): Action | undefined {
  const q = norm(text)
    .replace(/[,;:]/g, " ")
    .replace(/(first|second|third|fourth|fifth|sixth) one/g, "$1 job")
    .replace(/first (two|three|2|3)/g, "top $1")
    .replace(/[?!.,]+$/, "")
    .replace(
      /\b(one|first|two|second|three|third|four|fourth|five|fifth|six|sixth)\b/g,
      (n) => numbers[n],
    )
    .replace(/(\d)(st|nd|rd|th)\b/g, "$1");
  if (
    /\b(programs?|courses?|fees?|accelerator|mentorship|founder|placement|curriculum|alumnx labs)\b/.test(
      q,
    )
  )
    return;
  const reset =
    /\b(reset|clear|remove)\b.*\bfilters?\b|^(show |see )?(me )?all (the )?(jobs|roles|results|matches)|^start over/.test(
      q,
    );
  const saved = /\b(bookmarked|saved|shortlisted)\b/.test(q);
  const comparing = /\b(compare|comparison|versus|vs)\b/.test(q);
  const explain =
    /\b(explain|why|details?|missing|gaps?|tell me more|explore|describe)\b/.test(
      q,
    );
  const bookmark = /\b(save|bookmark|shortlist)\b/.test(q);
  const best = /\b(top|best|highest)\b/.test(q);
  const filter =
    /\b(show|only|filter|narrow|just|which|keep|sort|rank|hide|above|at least|what about|how about|switch|instead|match|matching|over)\b/.test(
      q,
    );
  if (/^(?:please )?(find|search|browse|recommend)\b/.test(q)) return;
  const view =
    reset || saved ? empty() : { ...state, fields: { ...state.fields } };
  if (saved) view.saved = true;
  const rows = view.saved ? bookmarks : base;
  const location = [
    ...rows.map((j) => j.location.split(",")[0]),
    "Hyderabad",
    "Bengaluru",
    "Mumbai",
    "Delhi",
    "Pune",
    "Chennai",
    "Gurugram",
    "Kolkata",
    "Noida",
    "India",
  ]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .find((x) => (" " + city(q) + " ").includes(" " + city(x) + " "));
  const mode = q.match(
    /\b(remote|hybrid|office|on[- ]?site|work from home|wfh)\b/,
  )?.[1];
  const fresh =
    /\b(freshers?|entry[- ]level|no experience|zero experience|0 years?)\b/.test(
      q,
    );
  const score =
    q.match(/\b(\d{1,3})\s*(?:%|percent|per cent|match|score)/) ||
    q.match(/(?:above|over|at least|minimum)\s+(\d{1,3})/);
  const term = [
    ...new Set([
      ...rows.flatMap((j) => j.skills),
      "Python",
      "React",
      "JavaScript",
      "SQL",
      "FastAPI",
      "Data Scientist",
      "Data Analyst",
      "Java",
      "AI Engineer",
      "Backend",
      "Frontend",
      "Intern",
    ]),
  ]
    .filter((s) => s.length >= 2)
    .sort((a, b) => b.length - a.length)
    .find((s) => (" " + q + " ").includes(" " + norm(s) + " "));
  const hasFilter = !!(location || mode || fresh || score || term);
  const indexed =
    /\b(job|role|option|match|listing|result)\s*#?\d|\b\d (job|role|option|match|listing|result|one)|#\d/.test(
      q,
    );
  if (
    !reset &&
    !saved &&
    !comparing &&
    !bookmark &&
    !best &&
    !indexed &&
    !(explain && /\d|skills|role|job|match|gap|missing/.test(q)) &&
    !(
      hasFilter &&
      (filter ||
        (q.split(" ").length < 6 && !/^(what is|who|how do|is there)/.test(q)))
    ) &&
    !/^(open|show) (the |my )?(job explorer|results|matches|jobs)$/.test(q)
  )
    return;
  if (!base.length && !bookmarks.length) {
    if (comparing || bookmark || saved || reset || indexed)
      return {
        view,
        answer:
          "No jobs in this chat yet. Try “Find Python jobs” or search with your resume first.",
      };
    return;
  }
  if (location) view.fields.location = location;
  if (mode)
    view.fields.mode =
      mode === "hybrid"
        ? "hybrid"
        : /remote|wfh|work/.test(mode)
          ? "remote"
          : "office";
  if (fresh) view.fields.experience = "Entry level";
  if (term && !explain && !comparing && !bookmark) view.search = term;
  if (score)
    view.minimum = Math.min(
      101,
      Number(score[1]) + Number(/\b(above|over|more than)\b/.test(q)),
    );
  if (best) view.order = "Best match";
  const results = visibleJobs(rows, view);
  const label = (j: Ranked) =>
    j.title +
    (j.company ? " · " + j.company : "") +
    (j.score === null ? "" : " (" + j.score + "% match)");
  const summary = [
    ...Object.values(view.fields),
    view.search,
    view.minimum ? view.minimum + "% minimum" : "",
    view.saved ? "saved" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const describe = summary ? " — " + summary : "";
  if (!results.length)
    return {
      view,
      answer:
        "No jobs in these results match" +
        describe +
        ". Try “Clear filters” or search for a new role.",
    };
  const indices = Array.from(
    q.replace(/\d+\s*(%|percent|match|years?)/g, "").matchAll(/\b(\d+)\b/g),
    (m) => Number(m[1]) - 1,
  );
  if (comparing) {
    const named = results.filter(
      (j) => j.company && q.includes(norm(j.company)),
    );
    const count = Number(q.match(/(?:top|best|first)\s+(\d+)/)?.[1] || 3);
    const specific = !best && indices.length >= 2;
    const choices =
      named.length >= 2
        ? named
        : specific
          ? [...new Set(indices)].map((i) => results[i])
          : !best && chosen.length >= 2
            ? results.filter((j) => chosen.includes(j.url))
            : results.slice(0, Math.min(count, 3));
    if (choices.some((j) => !j) || choices.length < 2 || choices.length > 3)
      return {
        view,
        answer:
          "Choose two or three different roles from the visible results. You currently have " +
          results.length +
          ".",
      };
    return {
      view,
      compare: choices.map((j) => j.url),
      answer:
        "Comparing " +
        choices.length +
        " roles" +
        describe +
        "\n\n" +
        choices
          .map(
            (j) =>
              label(j) +
              "\n" +
              [
                j.location,
                j.mode,
                j.experience,
                j.missing.length
                  ? "Skills outside your profile: " + j.missing.join(", ")
                  : "",
              ]
                .filter(Boolean)
                .join(" · "),
          )
          .join("\n\n"),
    };
  }
  if (explain || (indexed && !best && !score) || bookmark) {
    const job =
      results.find((j) => j.company && q.includes(norm(j.company))) ??
      results[indices[0] ?? 0];
    if (!job)
      return {
        view,
        answer:
          "That position is outside the current list of " +
          results.length +
          " roles.",
      };
    if (bookmark)
      return {
        view,
        bookmark: job.url,
        answer: "Saved " + label(job) + " in this chat.",
      };
    return {
      view,
      detail: job.url,
      answer: [
        label(job),
        [job.location, job.mode, job.experience].filter(Boolean).join(" · "),
        ...job.evidence.map((e) => e.name + ": " + e.detail),
        job.matched.length ? "Matched skills: " + job.matched.join(", ") : "",
        job.missing.length
          ? "Skills outside your profile: " + job.missing.join(", ")
          : "",
        !job.skills.length
          ? "This listing doesn’t specify skills."
          : !job.matched.length && !job.missing.length
            ? "Listed skills: " + job.skills.join(", ")
            : "",
        job.url,
      ]
        .filter(Boolean)
        .join("\n"),
    };
  }
  const count = best ? Number(q.match(/(?:top|best)\s+(\d+)/)?.[1] || 6) : 6;
  const shown = results.slice(0, Math.max(1, count));
  return {
    view,
    answer:
      shown.length +
      " " +
      (shown.length === 1 ? "role" : "roles") +
      describe +
      "\n\n" +
      shown.map((j, i) => i + 1 + ". " + label(j)).join("\n"),
  };
}

// Keep a portal keyword short. Apply explicit constraints to the returned listings.
export function portalRequest(text: string) {
  if (
    !/\b(jobs?|roles?|openings?|positions?|internships?)\b/i.test(text) ||
    !/\b(show|find|search|recommend|browse|list|get|looking for)\b/i.test(text)
  )
    return;
  const filters: string[] = [];
  const keyword = text
    .replace(
      /\b(?:in|near|from|around)\s+(Hyderabad|Bengaluru|Bangalore|Mumbai|Pune|Delhi|Noida|Chennai|Gurgaon|Gurugram|Kolkata|India)\b/gi,
      (_, place) => {
        filters.push(place);
        return " ";
      },
    )
    .replace(
      /\b(remote|hybrid|on[- ]?site|office|freshers?(?:-friendly)?|entry[- ]level|work from home|wfh)\b/gi,
      (word) => {
        filters.push(word);
        return " ";
      },
    )
    .replace(
      /\b(please|show|find|search|recommend|browse|list|get|looking for|me|only|jobs?|roles?|openings?|positions?|for|some|available|can you|could you|i am)\b/gi,
      " ",
    )
    .replace(/[.?!]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return {
    text: "Find jobs for " + (keyword || "AI"),
    filter: filters.length ? "Only " + filters.join(" ") : "",
  };
}

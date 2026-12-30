export type Job = {
  title: string;
  company: string;
  url: string;
  location: string;
  mode: string;
  experience: string;
  skills: string[];
};
export type Profile = {
  skills: string;
  city: string;
  mode: string;
  years: string;
  role: string;
};
export const blank: Profile = {
  skills: "",
  city: "",
  mode: "",
  years: "",
  role: "",
};
export const normalize = (s: string) =>
  s.trim().toLowerCase().replace(/\s+/g, " ");
export function tags(s: string) {
  return [
    ...new Set(
      s
        .split(/[,;|]/)
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  ];
}
export function parseJobs(answer: string): Job[] {
  return answer.split(/\n\s*\n/).flatMap((block) => {
    const [heading, ...parts] = block.trim().split("\n");
    const url = parts.pop()?.trim();
    if (!url || !/^https:\/\/[^\s]+$/.test(url)) return [];
    try {
      new URL(url);
    } catch {
      return [];
    }
    const [title, ...company] = heading.split(/\s(?:at|·)\s/);
    const fields = Object.fromEntries(
      parts
        .join(" | ")
        .split(/\s*\|\s*/)
        .map((s) => {
          const [key, ...value] = s.split(":");
          return [normalize(key), value.join(":").trim()];
        }),
    );
    const known = (s: string) =>
      !s || /^(n\/a|unknown|not specified|not listed|-|any)$/i.test(s) ? "" : s;
    return [
      {
        title,
        company: company.join(" · "),
        url,
        location: known(fields.location),
        mode: known(fields.mode),
        experience: known(fields.experience),
        skills: tags(known(fields.skills)),
      },
    ];
  });
}
const aliases: Record<string, string> = {
  js: "javascript",
  ts: "typescript",
  reactjs: "react",
  nodejs: "node",
  ml: "machine learning",
  ai: "artificial intelligence",
  postgres: "postgresql",
};
function skillKey(s: string) {
  const k = normalize(s).replace(/\./g, "");
  return aliases[k] || k;
}
function experience(value: string, years: number) {
  if (/fresh(er)?s?$/i.test(value)) return years === 0;
  const match = value.match(
    /^(\d+(?:\.\d+)?)\s*(?:[-–—]|to)\s*(\d+(?:\.\d+)?)/i,
  );
  if (match) return years >= Number(match[1]) && years <= Number(match[2]);
  const min = value.match(/^(\d+)\s*\+/);
  if (min) return years >= Number(min[1]);
  return null;
}
export function evaluate(job: Job, p: Profile) {
  const skills = new Set(tags(p.skills).map(skillKey));
  const listed = Array.from(
    new Map(job.skills.map((s) => [skillKey(s), s])).values(),
  );
  const matched = listed.filter((s) => skills.has(skillKey(s)));
  const missing = skills.size
    ? listed.filter((s) => !skills.has(skillKey(s)))
    : [];
  const evidence: {
    name: string;
    weight: number;
    value: number;
    detail: string;
  }[] = [];
  if (skills.size && listed.length)
    evidence.push({
      name: "Skills",
      weight: 60,
      value: matched.length / listed.length,
      detail: matched.length + " of " + listed.length + " listed",
    });
  const words = normalize(p.role).split(" ").filter(Boolean);
  if (words.length) {
    const title = normalize(job.title).split(/[\s/(),–-]+/);
    const hits = words.filter((w) => title.includes(w)).length;
    evidence.push({
      name: "Role",
      weight: 15,
      value: hits / words.length,
      detail: hits + " of " + words.length + " title terms",
    });
  }
  const check = (name: string, weight: number, ok: boolean, detail: string) =>
    evidence.push({
      name,
      weight,
      value: Number(ok),
      detail: (ok ? "Matches" : "Differs") + " · " + detail,
    });
  const exp = experience(job.experience, Number(p.years));
  if (p.years !== "" && exp !== null)
    check("Experience", 10, exp, job.experience);
  if (p.city.trim() && job.location)
    check(
      "Location",
      10,
      normalize(job.location).includes(normalize(p.city)),
      job.location,
    );
  if (p.mode && job.mode)
    check("Work mode", 5, normalize(job.mode) === normalize(p.mode), job.mode);
  const total = evidence.reduce((n, e) => n + e.weight, 0);
  return {
    ...job,
    matched,
    missing,
    evidence,
    total,
    score: total
      ? Math.round(
          (100 * evidence.reduce((n, e) => n + e.weight * e.value, 0)) / total,
        )
      : null,
  };
}

"""Rank structured listings on observed skill overlap and preserve portal URLs."""

import json
import re
from urllib.parse import urlparse


def parse_portal(text):
    """Both live search tools return numbered Markdown entries."""
    entries = []
    for block in re.split(r"(?m)^[ \t]*\d+\.\s+(?=\*\*)", text)[1:]:
        lines = [line.strip() for line in block.splitlines() if line.strip()]
        link = next(
            (line[6:].strip() for line in lines if line.startswith("Apply:")), None
        )
        if not link:
            continue
        details = " ".join(line for line in lines[1:] if not line.startswith("Apply:"))
        entries.append(
            {
                "title": lines[0].replace("**", ""),
                "url": link,
                "skills": details.partition("Skills:")[2],
                "details": details,
            }
        )
    return entries


def format_jobs(payload, texts, query):
    if not payload:
        try:
            payload = json.loads("\n".join(texts))
        except ValueError:
            payload = parse_portal("\n".join(texts))
    if isinstance(payload, dict):
        payload = next(
            (payload[k] for k in ("jobs", "results", "data", "items") if k in payload),
            [payload],
        )
    if not isinstance(payload, list):
        return "\n".join(texts)
    terms = list(dict.fromkeys(re.findall(r"[\w+#.]+", query.lower())))
    listings = {}
    for item in payload:
        if not isinstance(item, dict):
            continue
        url = next(
            (
                item.get(k)
                for k in ("url", "job_url", "job_link", "link", "apply_url", "jobUrl")
                if item.get(k)
            ),
            None,
        )
        if (
            not isinstance(url, str)
            or urlparse(url).scheme != "https"
            or not urlparse(url).hostname
        ):
            continue
        title = item.get("title") or item.get("job_title") or "View listing"
        description = " ".join(
            str(item.get(k, "")) for k in ("skills", "description", "requirements")
        )
        matches = [
            term
            for term in terms
            if re.search(
                r"(?<!\w)" + re.escape(term) + r"(?!\w)",
                f"{title} {description}",
                re.IGNORECASE,
            )
        ]
        reason = (
            "Matched terms: " + ", ".join(matches)
            if matches
            else "No exact match in the visible listing"
        )
        company = item.get("company") or item.get("company_name")
        heading = f"{title} · {company}" if company else title
        details = item.get("details")
        lines = [
            heading,
            details,
            reason if matches or not details or item.get("skills") else None,
            url,
        ]
        listings[url] = (len(matches), "\n".join(filter(None, lines)))
    return "\n\n".join(
        value for _, value in sorted(listings.values(), key=lambda x: -x[0])[:6]
    ) or "\n".join(texts)

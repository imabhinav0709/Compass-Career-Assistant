"""Extractive fallback and retrieval for the supplied edition of the overview."""

import re
from pathlib import Path

rows = Path(__file__).with_name("overview.txt").read_text(encoding="utf8").splitlines()
sections = [
    12,
    49,
    69,
    86,
    207,
    223,
    237,
    239,
    257,
    265,
    273,
    280,
    286,
    292,
    299,
    312,
    332,
    340,
    348,
    356,
    364,
    372,
    396,
]
topics = [
    (r"guarantee|guaranteed|assured", 205, 207, "Placement"),
    (r"founder|founded|ceo|who started|who runs", 12, 14, "Company"),
    (r"contact|phone|email|address|office", 40, 49, "Company"),
    (r"fees?|cost|price|pricing|tuition|how much", 74, 86, "Fees"),
    (r"programs|courses|offerings|compare|plans", 69, 86, "Programs"),
    (r"success|alumni|testimonials", 372, 380, "Alumni"),
    (r"schedule|timing|start|duration|how long|when|dates", 86, 94, "Schedule"),
    (r"curriculum|syllabus|learn|topics", 174, 181, "Curriculum"),
    (r"what is an? fde|forward deployed", 257, 261, "Careers"),
    (r"accelerator", 86, 94, "Programs"),
    (r"about alumnx|what is alumnx", 12, 14, "Company"),
]


def lookup(question, previous=""):
    q = question.lower().strip(" ?.!")

    def result(a, b, topic):
        section = rows[max(i for i in sections if i <= a)]
        return {"answer": "\n".join(rows[a:b]), "source": section, "topic": topic}

    if re.search(
        r"refund|scholarship|discount|emi\b|coupon|salary guarantee|weather|bitcoin", q
    ):
        return None
    follow = (
        previous.lower()
        if len(q.split()) <= 7
        and not re.search("accelerator|mentorship|hunt|programs", q)
        else ""
    )
    if "talent hunt" in q + " " + follow or "hackathon" in q:
        return (
            result(429, 434, "Talent hunt")
            if "submit" in q
            else result(396, 411, "Talent hunt")
        )
    if "mentorship" in q + " " + follow and not re.search("compare|accelerator", q):
        return result(207, 215, "Mentorship")
    week = re.search(r"week\s*([1-6])\b", q)
    if week:
        a = rows.index("Week " + week[1])
        return result(a, a + 10, "Curriculum")
    for pattern, a, b, topic in topics:
        if re.search(r"\b(?:" + pattern + r")\b", q):
            if topic == "Fees" and "accelerator" in q + " " + follow:
                b = 82
            return result(a, b, topic)
    stop = {
        "what",
        "who",
        "is",
        "a",
        "an",
        "how",
        "when",
        "why",
        "can",
        "do",
        "i",
        "tell",
        "me",
        "your",
        "about",
        "the",
        "in",
        "to",
        "of",
        "for",
        "and",
        "are",
        "does",
        "alumnx",
        "ai",
        "labs",
        "you",
        "it",
    }
    terms = set(re.findall(r"\w+", q)) - stop
    if not terms:
        return None
    score, index = max(
        (len(terms.intersection(re.findall(r"\w+", r.lower()))), i)
        for i, r in enumerate(rows)
        if i >= 12
    )
    if score < max(1, len(terms) * 0.7):
        return None
    return result(index, min(index + 3, len(rows)), "Overview")

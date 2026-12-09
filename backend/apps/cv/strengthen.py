"""Turn weak CV lines into strong statements — without a language model and without inventing anything.

* Finds the bullet / sentence lines of a CV that read weakly ("Responsible for…", "Worked on…", "I helped…", no result).
* Rewrites each one: strong past-tense action verb first, pronouns and filler removed, the person's own words kept.
* Never adds a number, tool or employer that isn't already in the line. Where a result would make it stronger it
  adds a bracketed slot — "[add the real result: …]" — for the person to fill in with the truth.
* Also drafts a 2-line summary from what the CV already shows (degree, target role, skills it mentions, CGPA).
"""
import re

from .analyzer import ACTION_VERBS, CGPA, KEYWORDS, NUMBER_RESULT

BULLET = re.compile(r"^\s*(?:[•●▪◦‣\-–—*·>]|\d{1,2}[.)])\s*")
WEAK_START = re.compile(
    r"^(?:i\s+|we\s+|my\s+)?(?:was\s+|am\s+|have\s+been\s+)?"
    r"(responsible\s+for|in\s+charge\s+of|tasked\s+with|duties\s+included|involved\s+in|part\s+of|was\s+part\s+of|"
    r"worked\s+on|working\s+on|worked\s+with|work(?:ed)?\s+as|helped(?:\s+to|\s+with|\s+in)?|assisted(?:\s+with|\s+in)?|"
    r"participated\s+in|handled|did|done|made|got|tried\s+to|learn(?:ed|t)?\s+(?:about|how\s+to)|"
    r"took\s+part\s+in|attended)\s+",
    re.I,
)
PRONOUN = re.compile(r"^\s*(?:i|we|my|our)\s+", re.I)
FILLER = re.compile(r"\b(successfully|effectively|efficiently|various|different|several|very|really|basically|"
                    r"in\s+order\s+to|that\s+was|which\s+was|a\s+lot\s+of|lots\s+of|etc\.?)\b\s*", re.I)
# what the line is about → the verb that fits it, and what kind of result to ask for
THEMES = [
    # verbs never claim more than the line says: "part of a team" stays "Collaborated", only "led/captain" becomes "Led"
    (re.compile(r"\b(led|lead|leading|captain|head(?:ed)?|president|coordinator)\b", re.I),
     "Led", "how many people, and what the team achieved"),
    (re.compile(r"\b(test|testing|qa|bug|quality)\b", re.I),
     "Tested", "how many bugs / cases, or how quality improved"),
    (re.compile(r"\b(app|website|web|software|api|system|platform|bot|script|code|feature|backend|frontend|database|model)\b", re.I),
     "Built", "how many people use it, or how much faster / cheaper it made something"),
    (re.compile(r"\b(data|dataset|analysis|analy[sz]|report|dashboard|survey|excel|sql|insight)\b", re.I),
     "Analyzed", "what decision it informed, or how many records / responses you covered"),
    (re.compile(r"\b(event|workshop|seminar|program|programme|campaign|fest|competition|session)\b", re.I),
     "Organized", "how many attendees, or what it raised / achieved"),
    (re.compile(r"\b(team|members|club|volunteers|group|society|committee|hackathon)\b", re.I),
     "Collaborated in", "your own part, and what the team achieved"),
    (re.compile(r"\b(design|ui|ux|logo|poster|figma|prototype|brand)\b", re.I),
     "Designed", "who used it, or what improved after"),
    (re.compile(r"\b(students|tuition|teach|taught|tutor|mentor)\b", re.I),
     "Tutored", "how many students, and how their results changed"),
    (re.compile(r"\b(sales|customers|clients|market|marketing|social media|followers|leads)\b", re.I),
     "Managed", "how many customers / followers / Tk, and over what time"),
    (re.compile(r"\b(research|thesis|paper|study|experiment|literature)\b", re.I),
     "Researched", "what you found, or where it was published / presented"),
    (re.compile(r"\b(automat\w*)\b", re.I),
     "Automated", "how much time it saved each week"),
    (re.compile(r"\b(improv\w*|reduc\w*|sav(?:e|ed|ing))\b", re.I),
     "Improved", "by how much, and how you measured it"),
]
DEFAULT = ("Delivered", "the real result — a number, a scale, or who benefited")
IRREGULAR = {"build": "built", "teach": "taught", "run": "ran", "runn": "ran", "writ": "wrote", "mak": "made", "lead": "led",
             "lead": "led", "mak": "made", "giv": "gave", "plann": "planned", "sett": "set", "gett": "got"}
VERBISH = re.compile(r"^(?:" + "|".join(ACTION_VERBS) + r"|[a-z]+ed)\b", re.I)


def _lines(text):
    """Candidate lines: bullets, or sentence-like lines of 5–40 words inside the body of the CV."""
    out = []
    for raw in (text or "").splitlines():
        line = raw.strip()
        if not line:
            continue
        is_bullet = bool(BULLET.match(line))
        body = BULLET.sub("", line).strip()
        words = body.split()
        if not (5 <= len(words) <= 40):
            continue
        if not is_bullet and not re.search(r"[a-z]{3,}\s+[a-z]{3,}\s+[a-z]{3,}", body):
            continue
        if re.search(r"@|https?://|\+?880|\b\d{4}\s*[-–]\s*(\d{4}|present)\b", body, re.I) and len(words) < 10:
            continue  # contact lines, date ranges
        out.append(body)
    return out


def _weakness(line):
    reasons = []
    low = line.lower()
    if WEAK_START.match(low):
        reasons.append("starts with a passive phrase")
    elif PRONOUN.match(low):
        reasons.append("starts with “I / we”")
    elif not VERBISH.match(low):
        reasons.append("doesn't start with an action verb")
    if not NUMBER_RESULT.search(line) and not re.search(r"\d", line):
        reasons.append("shows no result")
    if FILLER.search(line):
        reasons.append("has filler words")
    return reasons


def _lc(s):
    """Lower-case the first letter unless it starts an acronym (HSC, SQL, UI)."""
    return s if s[:2].isupper() else s[:1].lower() + s[1:]


def _rewrite(line):
    body = line.strip().rstrip(".;")
    theme = next(((verb, ask) for rx, verb, ask in THEMES if rx.search(body)), DEFAULT)
    rest = WEAK_START.sub("", body, count=1) if WEAK_START.match(body) else PRONOUN.sub("", body, count=1)
    rest = FILLER.sub("", rest)
    rest = re.sub(r"\s{2,}", " ", rest).strip(" ,;")
    first = rest.split(" ", 1)[0].lower() if rest else ""
    helped = re.match(r"^(?:i\s+|we\s+)?(?:helped|assisted)\b", body, re.I)
    if helped:
        # they helped — say so honestly, but in active words: "Contributed to organizing the tech fest"
        strong = "Contributed to " + _lc(rest)
        if not re.search(r"\d", strong):
            strong += f" — [add the real result: {theme[1]}]"
        return strong.rstrip(".") + ("." if not strong.endswith("]") else ""), theme[1]
    if theme[0] == "Tutored":
        rest = re.sub(r"^(?:tuitions?|teaching)\s+(?:for|to)\s+", "", rest, flags=re.I)
    if first.endswith("ing") and len(first) > 5 and first not in ("training", "marketing", "engineering", "programming", "testing", "building", "meeting", "something"):
        past = IRREGULAR.get(first[:-3], first[:-3] + "ed")
        rest = past + rest[len(first):]
        first = past
    if VERBISH.match(rest) and first not in ("used", "based", "related"):
        strong = rest[:1].upper() + rest[1:]  # already starts with a verb — keep the person's verb
    else:
        # "the company website" → "Built the company website"; drop a leading article only when it reads oddly
        strong = f"{theme[0]} {_lc(rest) if rest[:2].lower() not in ('i ', 'a ') else rest}"
    if not re.search(r"\d", strong):
        strong += f" — [add the real result: {theme[1]}]"
    return strong.rstrip(".") + ("." if not strong.endswith("]") else ""), theme[1]


def strong_statements(text, limit=12):
    """[{before, after, why, ask}] for the weakest lines of the CV, worst first."""
    seen, out = set(), []
    for line in _lines(text):
        key = line.lower()
        if key in seen:
            continue
        seen.add(key)
        why = _weakness(line)
        if not why or (len(why) == 1 and why[0] == "shows no result" and VERBISH.match(line)):
            # a line that already starts strong and only lacks a number is still worth a nudge, but last
            if not why:
                continue
        after, ask = _rewrite(line)
        if after.lower().rstrip(".") == line.lower().rstrip("."):
            continue
        out.append({"before": line, "after": after, "why": why, "ask": ask})
    out.sort(key=lambda r: -len(r["why"]))
    return out[:limit]


def summary_suggestion(text, major="CSE", target_role="", report=None):
    """A truthful 2-line summary built only from what the CV already shows."""
    low = (text or "").lower()
    kw = [k for k in KEYWORDS.get(major, KEYWORDS["Other"]) if k in low][:4]
    m = CGPA.search(text or "")
    cg = float(m.group(1)) if m else None
    role = target_role.strip() or {"CSE": "Software Engineer", "EEE": "Electrical Engineer", "BBA": "Business Associate"}.get(major, "graduate role")
    first = f"{major} graduate" + (f" (CGPA {cg:.2f})" if cg and cg >= 3.3 else "") + f" aiming for a {role} role"
    skills = (", ".join(k.title() if len(k) > 3 else k.upper() for k in kw)) if kw else ""
    second = (f"Hands-on with {skills}" if skills else "Hands-on project experience") + \
             " — [add your strongest project and its real result in one line]."
    return f"{first}. {second}"

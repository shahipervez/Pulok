"""CV Studio's visible reasoning: what was read, compared, decided, rewritten and checked for ONE tailored CV.

Every line is computed from the two CVs and the job post, so it says what really happened (with or without an AI key).
Steps: {"k": read|job|compare|plan|write|check, "lines": [str]}; the page puts the titles on, in English or Bangla.
"""
import re

from .services import VOCAB, _clip, _has_term, _norm, _relevance, keyword_match, pretty, profile_text

NUM = re.compile(r"\d+(?:[.,]\d+)?")


def _some(items, n=5):
    items = [i for i in items if i]
    return ", ".join(items[:n]) + (f" and {len(items) - n} more" if len(items) > n else "")


def _n(count, one, many=None):
    return f"{count} {one if count == 1 else many or one + 's'}"


def _bullets(p):
    return [b for k in ("experience", "projects") for x in p[k] for b in x["bullets"]]


def invented(original, new, job_title, company):
    """Numbers and tools in the new CV that the original (or the job's own name) doesn't have."""
    src = _norm(f"{profile_text(original)} {job_title} {company}")
    letter = " ".join(x for x in new.get("cover_letter", "").split("\n\n") if "is not on my CV yet" not in x)  # it names a gap on purpose
    text = _norm(f"{profile_text(new)} {letter}")
    nums = [n for n in dict.fromkeys(NUM.findall(text)) if n not in src]
    tools = [t for t in VOCAB if len(t) > 2 and _has_term(text, t) and not _has_term(src, t)
             and not any(t != o and t in o and _has_term(src, o) for o in VOCAB)]
    return nums, tools


def steps(original, new, keywords, report, job_title, company, before, after, match_before, warnings=()):
    p = original
    have, missing = keyword_match(p, keywords)
    old = _bullets(p)
    strongest = max(old, key=lambda b: (_relevance(b, keywords), bool(NUM.search(b))), default="")
    out = [{"k": "read", "lines": [
        "I see " + ", ".join([_n(len(p["experience"]), "work entry", "work entries"), _n(len(p["projects"]), "project"),
                              _n(len(p["skills"]), "skill"), _n(len(p["education"]), "education entry", "education entries")]) + ".",
        f"Strongest line for this job: “{_clip(strongest, 130)}”" if strongest and _relevance(strongest, keywords) else
        "None of the lines names what this job asks for yet, so order and wording matter most."]}]
    reqs = report.get("requirements", [])
    out.append({"k": "job", "lines": [
        f"{job_title}{' at ' + company if company else ''}: {_n(len(reqs), 'requirement')} in the post.",
        f"The words it cares about most: {_some([pretty(k) for k in keywords], 6)}." if keywords else "The post names no specific skills, so I'm matching the duties."]})
    lines = [f"Already proven in your CV: {_some([pretty(k) for k in have], 6)}." if have else "Your CV doesn't use the job's words yet."]
    if missing:
        lines.append(f"Not in your CV: {_some([pretty(k) for k in missing], 5)}. I won't add these. If you really have one, say yes in “Fix gaps”.")
    out.append({"k": "compare", "lines": lines})
    plan = []
    moved = [s for s in new["skills"][:4] if s not in p["skills"][:4]]
    if moved:
        plan.append(f"Bring {_some(moved, 4)} to the front of your skills: recruiters read the first few.")
    if new["projects"] and p["projects"] and new["projects"][0]["name"] != p["projects"][0]["name"]:
        plan.append(f"Lead with “{_clip(new['projects'][0]['name'], 60)}”: it fits this job better than “{_clip(p['projects'][0]['name'], 60)}”.")
    first = next((x for x in new["experience"] + new["projects"] if x["bullets"]), None)
    if first:
        plan.append(f"Open “{_clip(first.get('org') or first.get('name') or first.get('role') or 'the first entry', 50)}” with its most relevant line.")
    out.append({"k": "plan", "lines": plan or ["Your order already suits this job, so I kept it and worked on the headline, summary and letter."]})
    was = {_norm(b).rstrip(".") for b in old}
    changed = [b for b in _bullets(new) if _norm(b).rstrip(".") not in was]
    write = [f"New headline: “{_clip(new['headline'], 110)}”"] if new.get("headline") and new["headline"] != p["headline"] else []
    if changed:
        write.append(f"Made {_n(len(changed), 'line')} stronger, for example: “{_clip(changed[0], 130)}”")
    write.append("Wrote the summary and a cover letter from your own facts.")
    out.append({"k": "write", "lines": write})
    nums, tools = invented(p, new, job_title, company)
    ok = not nums and not tools
    check = ["Every number, tool, employer and school is also in your own CV. Nothing was invented." if ok else
             f"Please check this yourself, I couldn't find it in your CV: {_some([*nums, *[pretty(t) for t in tools]], 6)}."]
    check += [str(w) for w in list(warnings)[:2]]
    check.append(f"Keyword score {before} → {after}. Job match {match_before}% → {report.get('match', 0)}%.")
    out.append({"k": "check", "lines": check, "ok": ok})
    return out

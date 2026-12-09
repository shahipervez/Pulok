"""Curated career roadmaps, roadmap.sh style: sections in learning order, each a list of library nodes.

A node id ending in "?" is optional (nice to have, not required for a first job). `aka` lists the ways people name
the goal — the chat uses it to find the right roadmap from "I want to become …".
"""
from .library import NODES

HIRED = ("Get hired", ["cv", "interview", "linkedin-network"])

ROADMAPS = [
    {"slug": "machine-learning", "title": "Machine Learning Engineer", "emoji": "🧠", "hue": 280,
     "summary": "From Python and maths to training, deploying and monitoring real models.",
     "aka": ["machine learning", "ml engineer", "ml", "ai engineer", "artificial intelligence", "deep learning", "computer vision", "nlp engineer", "llm engineer", "ai"],
     "sections": [("Foundations", ["python", "git", "linalg", "stats"]),
                  ("Data", ["pandas", "sql", "eda"]),
                  ("Machine learning", ["ml-basics", "deep-learning", "nlp-llm?"]),
                  ("Shipping models", ["mlops", "docker?", "cloud?"]),
                  ("Proof", ["ml-portfolio"]), HIRED]},
    {"slug": "data-science", "title": "Data Scientist", "emoji": "🔬", "hue": 200,
     "summary": "Statistics, experiments and models that answer business questions.",
     "aka": ["data scientist", "data science", "ds", "quant", "statistician"],
     "sections": [("Foundations", ["python", "stats", "sql", "git"]),
                  ("Working with data", ["pandas", "eda", "dataviz"]),
                  ("Modelling", ["ml-basics", "ab-testing", "deep-learning?"]),
                  ("Communicating", ["dataviz", "bi?"]),
                  ("Proof", ["ml-portfolio"]), HIRED]},
    {"slug": "data-analyst", "title": "Data Analyst", "emoji": "📊", "hue": 160,
     "summary": "Excel, SQL and dashboards that turn data into decisions — the fastest data job to land.",
     "aka": ["data analyst", "business analyst", "analyst", "mis", "bi analyst", "reporting", "business intelligence"],
     "sections": [("Core tools", ["excel", "sql", "stats"]),
                  ("Analysis", ["eda", "pandas?", "ab-testing?"]),
                  ("Dashboards & story", ["bi", "dataviz"]),
                  HIRED]},
    {"slug": "backend", "title": "Backend Developer", "emoji": "🛠", "hue": 30,
     "summary": "Servers, databases and APIs that power apps — secure and fast.",
     "aka": ["backend", "back-end", "back end", "server", "api developer", "django developer", "laravel developer", "node developer", "php developer", "java developer"],
     "sections": [("Foundations", ["cs-basics", "git", "linux", "python?"]),
                  ("Build the server", ["backend-lang", "sql", "rest-api"]),
                  ("Do it properly", ["databases", "security", "docker"]),
                  ("Grow", ["system-design?", "cicd?", "dsa?"]), HIRED]},
    {"slug": "frontend", "title": "Frontend Developer", "emoji": "🎨", "hue": 320,
     "summary": "HTML, CSS, JavaScript and React — beautiful, fast, accessible interfaces.",
     "aka": ["frontend", "front-end", "front end", "web developer", "react developer", "ui developer", "web designer"],
     "sections": [("The web", ["cs-basics", "html-css", "javascript", "git"]),
                  ("Modern frontend", ["react", "typescript", "rest-api?"]),
                  ("Quality", ["frontend-perf", "design-basics?"]),
                  HIRED]},
    {"slug": "full-stack", "title": "Full-Stack Developer", "emoji": "🧩", "hue": 250,
     "summary": "Both sides of the web: React on the front, an API and database behind it.",
     "aka": ["full stack", "full-stack", "fullstack", "software engineer", "software developer", "programmer", "sde", "web app developer"],
     "sections": [("Foundations", ["cs-basics", "git", "dsa"]),
                  ("Frontend", ["html-css", "javascript", "react"]),
                  ("Backend", ["backend-lang", "sql", "rest-api", "databases?"]),
                  ("Ship it", ["docker", "security", "cloud?"]), HIRED]},
    {"slug": "devops", "title": "DevOps / Cloud Engineer", "emoji": "☁️", "hue": 190,
     "summary": "Linux, containers, pipelines and cloud — keep software shipping and running.",
     "aka": ["devops", "cloud", "sre", "site reliability", "aws", "azure", "system admin", "sysadmin", "infrastructure", "platform engineer"],
     "sections": [("Foundations", ["linux", "cs-basics", "git", "python?"]),
                  ("Containers & pipelines", ["docker", "cicd"]),
                  ("Cloud", ["cloud", "k8s", "iac-monitoring"]),
                  ("Grow", ["security?", "system-design?"]), HIRED]},
    {"slug": "mobile", "title": "Mobile App Developer", "emoji": "📱", "hue": 140,
     "summary": "Android (Kotlin) or cross-platform (Flutter) apps people use every day.",
     "aka": ["mobile", "android", "ios", "flutter", "app developer", "react native", "kotlin"],
     "sections": [("Foundations", ["cs-basics", "git"]),
                  ("Pick a stack", ["flutter", "kotlin-android?"]),
                  ("Connect it", ["rest-api", "databases?"]),
                  ("Polish", ["design-basics?", "figma?"]), HIRED]},
    {"slug": "product-manager", "title": "Product Manager", "emoji": "🧭", "hue": 45,
     "summary": "Find the right problems, decide what to build, and measure if it worked.",
     "aka": ["product manager", "product management", "pm", "apm", "associate product manager", "product owner", "product"],
     "sections": [("Understand the role", ["pm-basics"]),
                  ("Discovery", ["user-research", "design-basics?"]),
                  ("Decide", ["prioritization", "metrics", "sql?", "ab-testing?"]),
                  ("Deliver", ["prd"]),
                  ("Interview", ["pm-case"]), HIRED]},
    {"slug": "ui-ux", "title": "UI/UX Designer", "emoji": "✏️", "hue": 340,
     "summary": "Research, wireframes, Figma and usability testing — design that works.",
     "aka": ["ui/ux", "ux", "ui designer", "ux designer", "product designer", "designer", "graphic designer", "interaction designer"],
     "sections": [("Foundations", ["design-basics", "figma"]),
                  ("UX", ["user-research", "ux-process"]),
                  ("Work with tech", ["html-css?", "metrics?"]),
                  ("Proof", ["design-portfolio"]), HIRED]},
    {"slug": "digital-marketing", "title": "Digital Marketer", "emoji": "📣", "hue": 10,
     "summary": "Social, ads, SEO and analytics — grow a brand and prove it with numbers.",
     "aka": ["digital marketing", "marketing", "marketer", "social media", "seo", "growth", "content", "brand executive", "marketing executive"],
     "sections": [("Foundations", ["marketing-basics", "excel"]),
                  ("Channels", ["social-ads", "seo-content"]),
                  ("Measure", ["marketing-analytics", "ab-testing?"]),
                  ("Grow", ["dataviz?", "user-research?"]), HIRED]},
]
BY_SLUG = {r["slug"]: r for r in ROADMAPS}


def _node_ref(ref):
    optional = ref.endswith("?")
    nid = ref.rstrip("?")
    n = NODES[nid]
    return {"id": nid, "title": n["title"], "hours": n["hours"], "optional": optional}


def expand(r):
    """A roadmap with its nodes resolved (titles, hours, optional) — the doc itself is fetched per node."""
    sections, seen = [], set()
    for title, refs in r["sections"]:
        nodes = []
        for ref in refs:
            nid = ref.rstrip("?")
            if nid in seen:
                continue
            seen.add(nid)
            nodes.append(_node_ref(ref))
        if nodes:
            sections.append({"title": title, "nodes": nodes})
    hours = sum(n["hours"] for s in sections for n in s["nodes"] if not n["optional"])
    return {"slug": r["slug"], "title": r["title"], "emoji": r["emoji"], "hue": r["hue"], "summary": r["summary"],
            "sections": sections, "hours": hours, "count": sum(len(s["nodes"]) for s in sections)}


def card(r):
    e = expand(r)
    return {k: e[k] for k in ("slug", "title", "emoji", "hue", "summary", "hours", "count")}


def node_ids(r):
    return [n["id"] for s in expand(r)["sections"] for n in s["nodes"]]

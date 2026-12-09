"""Question bank for the live voice interview — one track per kind of role.

Every question carries the CONCEPTS a strong answer covers (label → words that show the concept was mentioned), a
short MODEL answer, and a difficulty (1 easy · 2 core · 3 deep). The engine checks which concepts the spoken answer
touched, asks a follow-up on a missed one, and explains the gaps in the report.
"""

TRACKS = {}


def track(key, name, match, questions):
    TRACKS[key] = {"key": key, "name": name, "match": match, "questions": [
        {"q": q, "c": c, "m": m, "d": d} for (d, q, c, m) in questions]}


# ------------------------------------------------------------------ tech
track("ml", "Machine Learning", r"machine learning|\bml\b|deep learning|\bai\b|artificial intelligence|computer vision|\bnlp\b|llm|mlops", [
    (1, "Explain the difference between supervised and unsupervised learning, with one example of each.",
     {"labels / target": ["label", "target", "ground truth", "annotated"], "supervised example": ["classification", "regression", "spam", "predict price", "house price"],
      "unsupervised example": ["cluster", "k-means", "kmeans", "segmentation", "pca", "dimensionality"], "no labels": ["no label", "without label", "unlabeled", "unlabelled", "hidden pattern", "structure"]},
     "Supervised learning trains on labelled examples to predict a target — e.g. classifying spam or predicting house prices. Unsupervised learning has no labels and finds structure — e.g. k-means clustering customers into segments."),
    (2, "What is overfitting, how do you detect it, and how do you fix it?",
     {"train vs validation gap": ["validation", "test set", "training accuracy", "train", "gap", "unseen"], "regularization": ["regulari", "l1", "l2", "dropout", "weight decay"],
      "more / better data": ["more data", "augment", "data augmentation"], "simpler model / early stopping": ["simpler", "early stopping", "fewer features", "prune", "complexity"],
      "cross-validation": ["cross-validation", "cross validation", "k-fold", "kfold"]},
     "Overfitting is when a model memorises training data and fails on unseen data — training accuracy is high but validation accuracy is low. Fix it with more or augmented data, regularization (L1/L2, dropout), a simpler model, early stopping, and check with k-fold cross-validation."),
    (2, "Explain the bias–variance trade-off.",
     {"bias = underfitting": ["bias", "underfit", "too simple"], "variance = overfitting": ["variance", "overfit", "sensitive", "noise"],
      "trade-off / sweet spot": ["trade", "balance", "sweet spot", "both", "total error"], "model complexity": ["complex", "capacity", "depth", "parameters"]},
     "High bias means the model is too simple and underfits; high variance means it is too sensitive to the training data and overfits. Increasing complexity lowers bias but raises variance — we pick the complexity that minimises total error on validation data."),
    (2, "Your classifier has 95% accuracy but the business says it's useless. What could be wrong?",
     {"class imbalance": ["imbalance", "imbalanced", "minority", "rare", "skew", "95% are"], "precision / recall": ["precision", "recall", "f1", "false negative", "false positive", "confusion matrix"],
      "right metric for the business": ["business", "cost", "metric", "auc", "roc", "pr curve"], "data leakage / drift": ["leak", "drift", "distribution", "production"]},
     "Probably class imbalance — if 95% of cases are negative, predicting 'no' always gives 95% accuracy. Look at the confusion matrix, precision, recall, F1 or PR-AUC, pick the metric that matches the business cost of false negatives vs false positives, and check for leakage or drift."),
    (3, "Walk me through how gradient descent trains a neural network.",
     {"loss function": ["loss", "cost function", "error"], "gradients / backpropagation": ["gradient", "backprop", "derivative", "chain rule"],
      "learning rate": ["learning rate", "step size", "lr"], "update weights iteratively": ["update", "weights", "iterat", "epoch", "batch", "mini-batch"]},
     "We define a loss, run a forward pass, use backpropagation (chain rule) to get the gradient of the loss for every weight, then move each weight a small step — the learning rate — against its gradient. Repeat over mini-batches and epochs until the validation loss stops improving."),
    (2, "How would you deploy a trained model so a mobile app can use it?",
     {"serve behind an API": ["api", "endpoint", "fastapi", "flask", "rest", "serve"], "packaging / container": ["docker", "container", "onnx", "pickle", "saved model", "serialize"],
      "monitoring / drift": ["monitor", "drift", "logging", "retrain", "metrics"], "latency / scaling": ["latency", "scale", "batch", "gpu", "cache", "quantiz", "on-device", "tflite"]},
     "Save the model (e.g. ONNX or a saved model), wrap it in an API such as FastAPI, containerise it with Docker and deploy it. Watch latency and scale it, or quantise it to run on-device with TFLite. Then monitor predictions for drift and retrain when quality drops."),
    (3, "What is a transformer, and why did it replace RNNs for language tasks?",
     {"attention": ["attention", "self-attention", "self attention"], "parallel processing": ["parallel", "all tokens", "at once", "gpu"],
      "long-range context": ["long-range", "long range", "context", "dependencies", "vanishing"], "embeddings / positional encoding": ["embedding", "positional", "token"]},
     "A transformer uses self-attention so each token looks at every other token directly. Unlike an RNN it processes the whole sequence in parallel and handles long-range context without vanishing gradients; positional encodings keep word order."),
    (1, "Which ML project are you proudest of? What data, model and result?",
     {"the data": ["data", "dataset", "kaggle", "collected", "rows", "images"], "the model": ["model", "random forest", "xgboost", "cnn", "regression", "bert", "network"],
      "the metric / result": ["accuracy", "f1", "rmse", "auc", "improved", "%", "result"], "your own part": ["i built", "i trained", "i cleaned", "my part", "i designed", "i wrote"]},
     "Name the problem, the dataset and its size, the model you chose and why, the metric and the result (e.g. F1 0.86, up from a 0.71 baseline), and what you personally did."),
])

track("ds", "Data Science", r"data scien|statistic|predictive|quantitative", [
    (1, "How do you handle missing values in a dataset?",
     {"understand why missing": ["why", "random", "pattern", "mcar", "mnar"], "drop": ["drop", "remove", "delete"],
      "impute": ["impute", "mean", "median", "mode", "fill", "knn"], "flag / model it": ["indicator", "flag", "new column", "category"]},
     "First check how much is missing and why. Drop rows or columns only when little is missing or the column is useless; otherwise impute with median/mode or a model such as KNN, and add a 'was missing' flag when missingness itself carries information."),
    (2, "Explain p-value to a manager who has never studied statistics.",
     {"null hypothesis / no effect": ["null", "no effect", "no difference", "by chance", "luck"], "probability": ["probability", "chance", "likely", "how often"],
      "threshold 0.05": ["0.05", "5%", "threshold", "significant"], "not proof": ["not proof", "doesn't prove", "does not prove", "effect size", "practical"]},
     "A p-value tells us how likely it is to see a result this big just by luck if nothing had really changed. Below about 5% we call it significant, but it is not proof and says nothing about how big or useful the effect is."),
    (2, "How would you design an A/B test for a new checkout button?",
     {"hypothesis + metric": ["hypothesis", "conversion", "metric", "kpi"], "random split": ["random", "split", "control", "variant", "50/50"],
      "sample size / duration": ["sample size", "power", "duration", "weeks", "enough users"], "significance check": ["significance", "p-value", "confidence", "t-test", "chi"]},
     "State a hypothesis and one primary metric (checkout conversion), randomly split users into control and variant, compute the sample size for the effect you care about and run a full business cycle. Then test significance and check guardrail metrics before rolling out."),
    (2, "What's the difference between correlation and causation? Give a real example.",
     {"correlation = move together": ["together", "related", "associat", "correlat"], "causation = one causes other": ["cause", "because", "effect"],
      "confounder": ["confound", "third", "hidden", "lurking", "summer", "weather"], "how to prove": ["experiment", "a/b", "randomi", "control group"]},
     "Correlation means two things move together; causation means one actually causes the other. Ice-cream sales and drowning rise together because of a confounder — summer heat. To show causation you need a randomised experiment or careful causal methods."),
    (3, "How would you build a model to predict which customers will churn?",
     {"define churn + label": ["define", "label", "30 days", "inactive", "cancel"], "features": ["feature", "usage", "recency", "frequency", "tenure", "complaint"],
      "model + validation": ["logistic", "xgboost", "random forest", "train", "validation", "time-based", "split"], "action / business use": ["retention", "offer", "campaign", "action", "business", "precision"]},
     "Define churn precisely (e.g. no activity for 30 days), build features like recency, frequency, tenure and complaints, train a logistic regression or gradient-boosting model with a time-based split, and use the scores to target retention offers where precision is high."),
    (1, "Tell me about a dataset you explored and one insight you found.",
     {"the data": ["data", "dataset", "rows", "csv", "survey"], "the method": ["pandas", "sql", "plot", "visual", "group", "analysis"],
      "the insight": ["found", "insight", "showed", "discovered", "pattern"], "the impact": ["decision", "recommend", "result", "impact", "used"]},
     "Say the dataset and its size, how you explored it (pandas, SQL, charts), the one clear insight, and what decision it led to."),
])

track("da", "Data Analyst", r"data analy|business analy|\bbi\b|power bi|tableau|mis\b|reporting analyst|insight", [
    (1, "What's the difference between WHERE and HAVING in SQL?",
     {"WHERE filters rows": ["where", "row", "before"], "HAVING filters groups": ["having", "group", "after", "aggregate"],
      "GROUP BY": ["group by"], "example": ["count", "sum", "avg", "example"]},
     "WHERE filters individual rows before grouping; HAVING filters groups after GROUP BY using aggregates — e.g. HAVING COUNT(*) > 10."),
    (2, "Sales dropped 20% last month. How do you find out why?",
     {"check the data first": ["data quality", "tracking", "check the data", "correct", "missing"], "break it down": ["region", "product", "channel", "segment", "breakdown", "break down"],
      "compare periods": ["compare", "last year", "season", "trend", "same month"], "external / root cause": ["competitor", "price", "stock", "holiday", "root cause", "campaign"]},
     "First confirm the data is right, then compare with the same month last year for seasonality, and break the drop down by region, product, channel and customer segment until it is concentrated somewhere. Then look for the cause there — price, stock, a competitor, a campaign that ended."),
    (2, "Explain the different SQL JOINs.",
     {"inner join": ["inner"], "left join": ["left"], "full / right join": ["full", "outer", "right"], "matching rows / nulls": ["match", "null", "both tables", "all rows"]},
     "INNER JOIN keeps only rows that match in both tables; LEFT JOIN keeps every row from the left table and fills NULL where there's no match; RIGHT is the mirror; FULL OUTER keeps everything from both."),
    (2, "How would you design a dashboard for a sales manager?",
     {"ask the user's questions": ["ask", "need", "question", "decision", "stakeholder"], "few key KPIs": ["kpi", "revenue", "target", "conversion", "growth"],
      "filters / drill-down": ["filter", "drill", "region", "date"], "clear visuals": ["chart", "bar", "line", "simple", "clean", "visual"]},
     "Start by asking what decisions the manager makes each week, put 4–5 KPIs vs target at the top, trends as line charts, breakdowns as bar charts, and add date/region filters with drill-down. Keep it simple and refresh it automatically."),
    (1, "Which tools do you use for analysis, and what have you built with them?",
     {"spreadsheet": ["excel", "google sheets", "pivot", "vlookup", "xlookup"], "SQL": ["sql", "query", "mysql", "postgres"],
      "BI / Python": ["power bi", "tableau", "python", "pandas", "looker"], "a concrete result": ["built", "dashboard", "report", "saved", "result"]},
     "Name your tools — Excel (pivots, XLOOKUP), SQL, Power BI or Python — and one thing you built with them and who used it."),
])

track("backend", "Backend Engineering", r"backend|back-end|back end|django|laravel|node|spring|\bapi\b|golang|\bphp\b|server", [
    (1, "What happens when you type a URL into the browser and press Enter?",
     {"DNS": ["dns", "ip address", "domain"], "TCP / TLS": ["tcp", "tls", "ssl", "handshake", "https"],
      "HTTP request / response": ["http", "request", "response", "get"], "server + rendering": ["server", "html", "render", "browser"]},
     "The browser resolves the domain through DNS to an IP, opens a TCP connection and a TLS handshake for HTTPS, sends an HTTP GET, the server processes it and returns a response, and the browser parses the HTML, loads CSS/JS and renders the page."),
    (2, "How would you design a REST API for a to-do app?",
     {"resources / endpoints": ["/todos", "endpoint", "resource", "url"], "HTTP methods": ["get", "post", "put", "patch", "delete"],
      "status codes": ["200", "201", "404", "400", "status code"], "auth / validation": ["auth", "token", "jwt", "validation", "validate"]},
     "Model 'todos' as a resource: GET /todos, POST /todos, GET/PATCH/DELETE /todos/{id}. Return proper status codes (201 created, 404 not found, 400 bad input), validate input, protect it with token auth and paginate lists."),
    (2, "SQL vs NoSQL — when would you choose each?",
     {"schema / relations": ["schema", "relation", "table", "join", "foreign key"], "transactions / ACID": ["acid", "transaction", "consisten"],
      "flexible documents / scale": ["document", "flexible", "mongodb", "scale", "horizontal", "key-value"], "use-case example": ["bank", "payment", "order", "log", "chat", "catalog"]},
     "Choose SQL when data is relational and needs ACID transactions — payments, orders. Choose NoSQL when the shape changes often or you need easy horizontal scale — logs, chat, catalogs. Many systems use both."),
    (2, "An API endpoint has become slow. How do you find and fix the problem?",
     {"measure / profile": ["measure", "profile", "log", "apm", "trace", "metrics"], "database queries / indexes": ["index", "query", "n+1", "explain", "database"],
      "caching": ["cache", "redis", "memcache"], "async / pagination": ["async", "queue", "background", "paginat", "celery"]},
     "Measure first — logs, APM traces, slow-query log. Usually it's the database: add indexes, fix N+1 queries (check with EXPLAIN). Then cache hot reads in Redis, paginate large responses and move slow work to a background queue."),
    (3, "How would you design a URL shortener that handles millions of links?",
     {"short code generation": ["hash", "base62", "id", "unique", "random", "counter"], "storage": ["database", "key-value", "store", "table"],
      "redirect + caching": ["redirect", "301", "302", "cache", "redis", "cdn"], "scale / collisions": ["collision", "scale", "shard", "replica", "load balancer"]},
     "Generate a short code by base62-encoding a unique ID, store code→URL in a key-value store or indexed table, serve redirects (301/302) from a Redis/CDN cache since reads dominate, handle collisions, and scale reads with replicas behind a load balancer."),
    (2, "How do you keep a web application secure?",
     {"injection": ["sql injection", "injection", "parameteri", "orm"], "XSS / CSRF": ["xss", "csrf", "escape", "sanitiz"],
      "auth / hashing": ["hash", "bcrypt", "password", "auth", "jwt", "session"], "HTTPS / secrets": ["https", "secret", "env", "least privilege", "rate limit"]},
     "Use parameterised queries/ORM against SQL injection, escape output against XSS, CSRF tokens, hash passwords with bcrypt/argon2, HTTPS everywhere, keep secrets in environment variables, apply least privilege and rate-limit logins."),
])

track("frontend", "Frontend Engineering", r"frontend|front-end|front end|react|angular|vue|next\.js|javascript developer|web developer", [
    (1, "Explain the box model in CSS.",
     {"content": ["content"], "padding": ["padding"], "border": ["border"], "margin": ["margin"]},
     "Every element is a box: content, then padding, then border, then margin. box-sizing: border-box makes width include padding and border."),
    (2, "What is the virtual DOM and why does React use it?",
     {"in-memory copy": ["copy", "in memory", "javascript object", "representation"], "diffing": ["diff", "compare", "reconcil"],
      "minimal real DOM updates": ["minimal", "only changed", "batch", "update"], "performance / simplicity": ["fast", "performance", "declarative", "simpler"]},
     "The virtual DOM is a lightweight in-memory tree of the UI. On a state change React builds a new tree, diffs it with the old one (reconciliation) and applies only the minimal changes to the real DOM — fast and lets us write UI declaratively."),
    (2, "How do you make a slow website load faster?",
     {"measure": ["lighthouse", "measure", "web vitals", "lcp", "devtools"], "images": ["image", "compress", "webp", "lazy"],
      "bundle size / code splitting": ["bundle", "split", "lazy load", "tree shak", "minif"], "caching / CDN": ["cache", "cdn", "http/2", "gzip", "brotli"]},
     "Measure with Lighthouse/Web Vitals first, compress images (WebP) and lazy-load them, shrink the JS bundle with code splitting and tree shaking, and serve static files from a CDN with caching and compression."),
    (2, "useEffect — what is it for, and what is the dependency array?",
     {"side effects": ["side effect", "fetch", "subscription", "timer", "api call"], "runs after render": ["after render", "after the render", "mount"],
      "dependency array": ["dependency", "array", "re-run", "changes"], "cleanup": ["cleanup", "return", "unmount", "unsubscribe"]},
     "useEffect runs side effects — data fetching, subscriptions, timers — after render. The dependency array decides when it re-runs (empty = once on mount), and the returned function cleans up before the next run or on unmount."),
    (1, "How do you make a page work well on mobile?",
     {"responsive layout": ["responsive", "media query", "flex", "grid", "breakpoint"], "viewport meta": ["viewport"],
      "touch targets / font": ["touch", "tap", "font size", "44"], "test on devices": ["test", "device", "devtools", "emulat"]},
     "Mobile-first CSS with flexbox/grid and media queries, the viewport meta tag, readable font sizes and 44px tap targets, then test on real devices and DevTools emulation."),
])

track("software", "Software Engineering", r"software|developer|programmer|engineer.*(cse|software)|full.?stack|sde\b|it officer|\bjava\b|python developer", [
    (1, "Explain the difference between a process and a thread.",
     {"own memory": ["own memory", "separate memory", "address space", "isolated"], "threads share memory": ["share", "same memory", "shared"],
      "lightweight / context switch": ["lightweight", "context switch", "cheaper", "faster"], "concurrency issue": ["race", "lock", "mutex", "synchroni"]},
     "A process is an independent program with its own memory space; threads live inside a process and share its memory. Threads are lighter to create and switch, but shared memory needs locks to avoid race conditions."),
    (2, "What is Big-O notation? Give an example.",
     {"growth with input": ["grow", "input size", "n ", "scale"], "worst case": ["worst", "upper bound"],
      "examples O(1)/O(n)/O(log n)": ["o(1)", "o(n)", "o(log", "o(n^2)", "o(n2)", "constant", "linear", "logarithmic", "binary search"], "time / space": ["time", "space", "memory"]},
     "Big-O describes how time or memory grows as input size grows, usually the worst case. A hash lookup is O(1), scanning a list O(n), binary search O(log n), nested loops O(n²)."),
    (2, "Explain the four pillars of object-oriented programming.",
     {"encapsulation": ["encapsul"], "inheritance": ["inherit"], "polymorphism": ["polymorph", "override", "overload"], "abstraction": ["abstract"]},
     "Encapsulation hides data behind methods, inheritance lets a class reuse another's behaviour, polymorphism lets one interface take many forms (overriding), and abstraction exposes only what matters."),
    (2, "How do you find a bug that only happens sometimes in production?",
     {"reproduce": ["reproduce", "replicate", "same input"], "logs / monitoring": ["log", "monitor", "sentry", "trace"],
      "narrow down": ["isolate", "narrow", "binary search", "bisect", "hypothesis"], "fix + test": ["test", "regression", "fix", "verify"]},
     "Gather logs and error traces, find the common factor (input, time, load), reproduce it locally, form a hypothesis and narrow down with bisecting, then fix it and add a regression test."),
    (1, "Describe a project you built. What was the hardest part?",
     {"what it does": ["app", "website", "system", "built", "project"], "the tech": ["python", "java", "react", "django", "sql", "flutter", "node"],
      "the hard part": ["hard", "challenge", "bug", "problem", "difficult"], "how you solved it / result": ["solved", "fixed", "learned", "result", "users"]},
     "What it does and for whom, the stack, the hardest problem, how you solved it, and the result — users, speed, grade, or what you learned."),
    (2, "What is Git branching and how do you work with a team using it?",
     {"branches": ["branch"], "pull request / review": ["pull request", "pr", "review", "merge request"],
      "merge / conflicts": ["merge", "conflict", "rebase"], "main stays stable": ["main", "master", "stable", "ci"]},
     "Each feature gets its own branch from main, you open a pull request, a teammate reviews it and CI runs tests, you resolve merge conflicts, and only reviewed, passing code is merged so main stays stable."),
])

track("devops", "DevOps / Cloud", r"devops|cloud|aws|azure|gcp|sre\b|kubernetes|docker|infrastructure|system admin|sysadmin|network engineer", [
    (1, "What is the difference between a container and a virtual machine?",
     {"shares host kernel": ["kernel", "share"], "VM has full OS": ["full os", "guest os", "hypervisor", "operating system"],
      "lightweight / fast start": ["lightweight", "fast", "seconds", "small"], "isolation trade-off": ["isolat", "security"]},
     "A VM runs a full guest OS on a hypervisor; a container shares the host's kernel and packages only the app and its dependencies — much lighter and faster to start, with somewhat weaker isolation."),
    (2, "Explain a CI/CD pipeline you would set up.",
     {"build + test on every push": ["test", "build", "push", "commit", "lint"], "artifact / image": ["docker", "image", "artifact"],
      "deploy stages": ["staging", "production", "deploy"], "rollback / monitoring": ["rollback", "monitor", "health check", "blue", "canary"]},
     "On every push: lint, build and run tests; build a Docker image and push it to a registry; deploy to staging automatically, to production after checks; use health checks, monitoring and a quick rollback (blue-green or canary)."),
    (2, "A server's CPU is at 100%. What do you do?",
     {"find the process": ["top", "htop", "process", "ps"], "logs / metrics": ["log", "metric", "monitor", "grafana"],
      "short-term fix": ["restart", "scale", "kill", "load balancer"], "root cause": ["root cause", "query", "loop", "leak", "traffic"]},
     "Check top/htop for the process, read logs and metrics for when it started, relieve it (scale out, restart safely), then find the root cause — a heavy query, a loop, a traffic spike — and fix it so it doesn't come back."),
])

track("qa", "Software QA / Testing", r"\bqa\b|quality assurance|tester|testing|sqa|test engineer|automation test", [
    (1, "What's the difference between verification and validation?",
     {"verification = built right": ["built right", "spec", "requirement", "review"], "validation = right product": ["right product", "user need", "actual", "user"],
      "examples": ["review", "inspection", "testing", "uat"]},
     "Verification asks 'are we building it right?' — checking against specs through reviews. Validation asks 'are we building the right thing?' — testing that it meets the user's real need, e.g. UAT."),
    (2, "How would you test a login page?",
     {"valid / invalid cases": ["valid", "invalid", "wrong password", "empty"], "security": ["sql injection", "brute", "lock", "security", "xss"],
      "UI / usability": ["ui", "error message", "show password", "remember"], "boundary / edge": ["boundary", "edge", "max length", "special character"]},
     "Valid and invalid credentials, empty fields, boundary lengths and special characters, clear error messages, account lockout after failed tries, SQL injection and XSS attempts, remember-me and password-reset flows."),
    (2, "How do you write a good bug report?",
     {"steps to reproduce": ["steps", "reproduce"], "expected vs actual": ["expected", "actual"],
      "environment": ["browser", "device", "version", "environment"], "evidence / severity": ["screenshot", "log", "video", "severity", "priority"]},
     "Clear title, exact steps to reproduce, expected vs actual result, environment (browser, device, version), evidence like screenshots or logs, and severity/priority."),
])

track("mobile", "Mobile Development", r"android|ios|flutter|react native|mobile app|kotlin|swift", [
    (1, "Explain the Android activity lifecycle (or Flutter widget lifecycle).",
     {"create": ["oncreate", "initstate", "create"], "start / resume": ["onstart", "onresume", "resume", "build"],
      "pause / stop": ["onpause", "onstop", "pause", "stop"], "destroy / dispose": ["ondestroy", "dispose", "destroy"]},
     "Android: onCreate → onStart → onResume while visible, onPause/onStop when leaving, onDestroy at the end — save state in onPause. Flutter: initState → build (many times) → dispose."),
    (2, "How do you handle state in a mobile app?",
     {"local vs global state": ["local", "global", "app state"], "a pattern": ["provider", "bloc", "riverpod", "redux", "viewmodel", "mvvm"],
      "persistence": ["shared preferences", "sqlite", "room", "hive", "cache"], "rebuild only what changes": ["rebuild", "notify", "observe", "livedata", "stream"]},
     "Keep UI-only state local and shared state in a pattern like Provider/Bloc or MVVM with ViewModels, observe changes so only affected widgets rebuild, and persist what must survive restarts with Room/SQLite or SharedPreferences."),
])

track("uiux", "UI/UX Design", r"ui/ux|ux|ui designer|product designer|graphic design|figma|visual design", [
    (1, "Walk me through your design process.",
     {"research / users": ["research", "user", "interview", "persona"], "define problem": ["problem", "define", "goal"],
      "wireframe / prototype": ["wireframe", "prototype", "figma", "sketch"], "test / iterate": ["test", "feedback", "iterate", "usability"]},
     "Research the users and the problem, define the goal, sketch wireframes, build a prototype in Figma, test it with real users and iterate on what they struggle with."),
    (2, "How do you decide if a design is good?",
     {"user goal achieved": ["goal", "task", "complete", "success"], "usability testing": ["usability", "test", "observe"],
      "metrics": ["metric", "conversion", "time on task", "drop-off", "analytics"], "accessibility": ["accessib", "contrast", "screen reader"]},
     "It's good if users can complete their goal easily — I check with usability tests and metrics like task success, time on task and drop-off, and make sure it's accessible (contrast, screen readers)."),
])

track("pm", "Product Management", r"product manager|product owner|\bpm\b|product management|apm\b|associate product", [
    (1, "What does a product manager actually do?",
     {"understand users / problems": ["user", "customer", "problem", "need"], "prioritise / roadmap": ["priorit", "roadmap", "decide", "trade-off"],
      "work with engineering + design": ["engineer", "design", "team", "cross-functional", "stakeholder"], "measure outcomes": ["metric", "outcome", "kpi", "success", "data"]},
     "A PM finds the most valuable user problems, decides what to build and in what order, aligns engineering, design and business around it, and measures whether it actually moved the outcome."),
    (2, "How would you prioritise features with limited engineering time?",
     {"impact vs effort": ["impact", "effort", "value", "cost"], "a framework": ["rice", "moscow", "kano", "ice", "framework"],
      "goals / strategy": ["goal", "strategy", "okr", "objective"], "data + stakeholders": ["data", "stakeholder", "feedback", "user research"]},
     "Tie every feature to the current goal, estimate impact vs effort with a framework like RICE, use data and user feedback for the estimates, then explain the trade-offs to stakeholders."),
    (2, "How would you improve bKash (or any app you use daily)?",
     {"pick a user + problem": ["user", "problem", "pain", "segment"], "solution": ["feature", "solution", "add", "redesign"],
      "metric": ["metric", "measure", "kpi", "retention", "conversion"], "trade-offs / risk": ["trade", "risk", "cost", "cannibal"]},
     "Pick one user segment and their pain point, propose one focused solution, define the metric that shows it worked, and note the risks and trade-offs."),
    (3, "Daily active users dropped 15% this week. What do you do?",
     {"check data / tracking": ["tracking", "data", "bug", "logging", "check"], "segment the drop": ["segment", "platform", "region", "version", "android", "ios"],
      "internal changes": ["release", "deploy", "change", "update", "bug"], "external factors": ["holiday", "competitor", "season", "news", "outage"]},
     "First confirm it's real, not a tracking bug. Segment by platform, app version, region and user type; line it up with our recent releases; check external causes like holidays or a competitor. Then fix the cause and communicate."),
    (2, "How do you define success for a new feature?",
     {"goal / hypothesis": ["goal", "hypothesis", "why"], "primary metric": ["metric", "adoption", "retention", "conversion", "kpi"],
      "guardrails": ["guardrail", "counter", "side effect", "not hurt"], "timeframe / experiment": ["a/b", "experiment", "weeks", "baseline", "target"]},
     "Start from the problem it solves, pick one primary metric with a baseline and target, add guardrail metrics that must not get worse, and measure it with an experiment over a set timeframe."),
])

# ------------------------------------------------------------------ business
track("marketing", "Marketing", r"marketing|brand|digital market|seo|social media|content|growth|communication", [
    (1, "How would you launch a product for young people in Dhaka with a small budget?",
     {"target audience": ["target", "audience", "segment", "persona", "young", "student"], "channels": ["facebook", "tiktok", "instagram", "youtube", "social", "influencer", "campus"],
      "message / offer": ["message", "offer", "discount", "story", "content"], "measure": ["measure", "kpi", "cac", "conversion", "track"]},
     "Define the exact audience, pick the 1–2 channels they use (Facebook, TikTok, campus ambassadors, micro-influencers), craft one clear offer and message, and track cost per acquisition to move budget to what works."),
    (2, "Which metrics tell you a digital campaign is working?",
     {"reach / impressions": ["reach", "impression"], "engagement / CTR": ["engagement", "ctr", "click"],
      "conversion / CAC": ["conversion", "cac", "cost per", "cpa", "roas"], "tie to business goal": ["sales", "revenue", "goal", "lead"]},
     "Reach and impressions show visibility, CTR and engagement show interest, but conversion rate, cost per acquisition and ROAS show it is actually paying off against the business goal."),
    (2, "What is SEO and how would you improve a site's ranking?",
     {"keywords / content": ["keyword", "content", "search intent"], "on-page": ["title", "meta", "heading", "on-page"],
      "technical / speed": ["speed", "mobile", "technical", "sitemap"], "backlinks": ["backlink", "link", "authority"]},
     "SEO is ranking higher in organic search. Research keywords and search intent, write content that answers them, fix titles, meta tags and headings, keep the site fast and mobile-friendly, and earn quality backlinks."),
])

track("sales", "Sales / Business Development", r"sales|business development|territory|account manager|relationship|\bkam\b|bdo\b", [
    (1, "Sell me this pen.",
     {"ask about needs first": ["what do you", "how do you", "need", "ask", "use"], "benefits not features": ["benefit", "help you", "save", "because"],
      "handle objection": ["price", "objection", "concern", "but"], "close": ["buy", "order", "close", "today", "deal"]},
     "Ask first — what do you use a pen for? — then sell the benefit that fits that need, handle the objection (price, need), and ask for the order."),
    (2, "How do you handle a customer who says 'it's too expensive'?",
     {"listen / understand": ["listen", "understand", "compared", "why"], "show value": ["value", "benefit", "roi", "save", "quality"],
      "options": ["option", "package", "installment", "discount", "smaller"], "keep relationship": ["relationship", "follow up", "trust", "respect"]},
     "Ask what they're comparing it with, show the value and return in their terms, offer options like a smaller package or installments rather than just cutting the price, and keep the relationship even if they don't buy now."),
    (2, "How would you hit a monthly sales target in a new territory?",
     {"map the market": ["map", "market", "retailer", "outlet", "customer list"], "plan visits / pipeline": ["plan", "visit", "pipeline", "route", "daily"],
      "track numbers": ["track", "conversion", "target", "kpi", "report"], "relationships": ["relationship", "trust", "follow"]},
     "Map the territory and the top outlets, plan daily routes and a pipeline, track visits-to-orders conversion every day against the target, and build relationships with the key retailers."),
])

track("finance", "Finance / Accounting", r"account|finance|audit|tax|treasury|bank|credit|investment|financial", [
    (1, "What's the difference between profit and cash flow?",
     {"profit = revenue − expenses": ["revenue", "expense", "income statement", "profit"], "cash = money in/out": ["cash", "in and out", "bank"],
      "timing / receivables": ["receivable", "credit", "timing", "payable", "accrual"], "why it matters": ["fail", "liquidity", "bankrupt", "pay salaries"]},
     "Profit is revenue minus expenses on an accrual basis; cash flow is the actual money in and out. A profitable company can still fail if customers pay late (receivables) and it can't pay its bills — a liquidity problem."),
    (2, "Walk me through the three financial statements.",
     {"income statement": ["income statement", "profit and loss", "p&l"], "balance sheet": ["balance sheet", "assets", "liabilities", "equity"],
      "cash flow statement": ["cash flow statement", "operating", "investing", "financing"], "how they link": ["link", "net income", "retained earnings", "connect"]},
     "The income statement shows revenue, expenses and profit; the balance sheet shows assets = liabilities + equity at a date; the cash flow statement shows operating, investing and financing cash. Net income flows into retained earnings and starts the cash flow statement."),
    (2, "What is working capital and why does it matter?",
     {"current assets − current liabilities": ["current assets", "current liabilities", "minus"], "inventory / receivables / payables": ["inventory", "receivable", "payable"],
      "liquidity": ["liquidity", "short-term", "pay bills", "operations"]},
     "Working capital is current assets minus current liabilities — inventory, receivables and cash minus payables. It shows whether the company can cover its short-term obligations and run day-to-day operations."),
    (1, "What's the difference between debit and credit?",
     {"left / right": ["left", "right"], "assets / expenses increase with debit": ["asset", "expense", "increase"],
      "liabilities / income increase with credit": ["liabilit", "income", "revenue", "equity"], "double entry": ["double entry", "balance", "equal"]},
     "In double-entry bookkeeping every transaction has an equal debit (left) and credit (right). Debits increase assets and expenses; credits increase liabilities, equity and income."),
])

track("hr", "Human Resources", r"\bhr\b|human resource|recruit|talent|people operations|payroll", [
    (1, "How would you run the hiring process for 10 sales officers?",
     {"job description": ["job description", "jd", "requirement"], "sourcing": ["post", "source", "linkedin", "referral", "job board", "campus"],
      "screening / interview": ["screen", "interview", "test", "shortlist", "assessment"], "offer / onboarding": ["offer", "onboard", "joining", "reference"]},
     "Agree the JD with the manager, source through job boards, referrals and campus, screen CVs, run a short test and structured interviews, check references, make offers and plan onboarding."),
    (2, "An employee complains that their manager treats them unfairly. What do you do?",
     {"listen / document": ["listen", "document", "note", "record"], "confidential / neutral": ["confidential", "neutral", "fair", "both sides"],
      "investigate": ["investigate", "evidence", "talk to", "witness"], "policy / follow up": ["policy", "action", "follow up", "resolve"]},
     "Listen and document it, keep it confidential and stay neutral, hear both sides and gather evidence, act according to company policy, and follow up with the employee afterwards."),
])

track("cs", "Customer Service / Operations", r"customer service|call cent|support|operations|executive|officer|admin|logistics|supply chain|procurement", [
    (1, "How do you handle an angry customer?",
     {"listen / stay calm": ["listen", "calm", "patient"], "empathise / apologise": ["sorry", "apolog", "understand", "empath"],
      "solve": ["solution", "solve", "fix", "resolve", "refund"], "follow up": ["follow up", "follow-up", "call back", "update"]},
     "Stay calm and let them finish, acknowledge and apologise for the experience, offer a clear solution with a time, and follow up to make sure it's resolved."),
    (2, "How would you make a slow process faster?",
     {"map the process": ["map", "step", "flow", "current process"], "find the bottleneck": ["bottleneck", "delay", "wait", "slow step"],
      "fix / automate": ["automate", "remove", "simplify", "excel", "system", "template"], "measure": ["measure", "time", "kpi", "before and after"]},
     "Map each step and time it, find the bottleneck where work waits, remove or automate steps (templates, a simple system), and measure the time before and after."),
    (2, "You have five urgent tasks and one day. What do you do?",
     {"list + prioritise": ["list", "priorit", "urgent", "important"], "impact / deadline": ["impact", "deadline", "matrix", "eisenhower"],
      "communicate": ["inform", "manager", "communicat", "tell"], "delegate / ask help": ["delegate", "help", "team"]},
     "List them, rank by impact and deadline, tell my manager early which ones may slip and agree the order, ask for help or delegate where possible, and do the most important first."),
])

track("electrical", "Electrical Engineering", r"electrical|eee|power|substation|plc|scada|electronics|telecom|rf engineer", [
    (1, "Why do we transmit power at high voltage?",
     {"lower current": ["current", "lower current", "i ="], "I²R losses": ["i2r", "i²r", "loss", "heat"],
      "transformer step up/down": ["transformer", "step up", "step down"], "thinner conductors / cost": ["conductor", "cost", "thinner", "cheaper"]},
     "For the same power, higher voltage means lower current, and line losses go with I²R — so losses fall sharply. Transformers step voltage up for transmission and down for use, which also allows thinner, cheaper conductors."),
    (2, "What is power factor and how do you improve it?",
     {"real vs apparent power": ["real power", "apparent", "kw", "kva", "ratio", "cos"], "inductive loads": ["inductive", "motor", "reactive", "lagging"],
      "capacitor banks": ["capacitor", "correction", "synchronous"], "why it matters": ["penalty", "bill", "loss", "efficien"]},
     "Power factor is real power ÷ apparent power (cos φ). Inductive loads like motors make it lag; capacitor banks supply reactive power to correct it, which cuts losses and avoids utility penalties."),
    (2, "What safety steps do you take before working on a panel?",
     {"isolate": ["isolate", "switch off", "disconnect"], "lockout / tagout": ["lockout", "tagout", "loto", "lock"],
      "test dead": ["test", "multimeter", "tester", "verify"], "PPE / earthing": ["ppe", "glove", "earth", "ground", "permit"]},
     "Get a permit, isolate the supply, apply lockout/tagout, test that it's dead with a tester, earth it, and wear the right PPE."),
])

track("general", "Graduate / Management Trainee", r".*", [
    (1, "What do you know about our company, and why do you want this role?",
     {"company facts": ["company", "product", "market", "customer", "known for", "founded"], "role fit": ["role", "skill", "fit", "match"],
      "your motivation": ["want", "excited", "interest", "goal", "career"], "contribution": ["contribute", "add value", "help", "bring"]},
     "Say two real facts about the company, why this role fits your skills, and what you will contribute in the first months."),
    (2, "Tell me about a problem you solved using data or analysis.",
     {"the problem": ["problem", "issue", "challenge"], "the data / method": ["data", "excel", "survey", "analys", "number"],
      "the action": ["i did", "i built", "i suggested", "action", "decided"], "the result": ["result", "improved", "saved", "%", "increased"]},
     "Situation and problem, what data you used and how, the action you took, and the measurable result."),
    (2, "Where do you see yourself in three years?",
     {"growth in this field": ["grow", "learn", "expert", "lead", "responsib"], "linked to the company": ["company", "here", "team", "organization"],
      "concrete skills": ["skill", "certification", "manage", "project"], "realistic": ["step", "first", "year"]},
     "Growing in this field inside this company — mastering the role, taking more responsibility, maybe leading a small team or project — with concrete skills you'll build."),
])

# ------------------------------------------------------------------ for every role
INTRO = {"q": "Let's begin. Tell me about yourself — your studies, one thing you've built or done, and why this role.",
         "c": {"education": ["study", "studied", "university", "degree", "graduat", "bsc", "bba", "cse", "eee"],
               "experience / project": ["project", "intern", "built", "worked", "experience", "club", "job"],
               "skills": ["skill", "python", "excel", "sql", "communication", "react", "analysis", "design"],
               "why this role": ["role", "position", "interested", "want", "passion", "goal", "because"]},
         "m": "Two lines on your studies, one project or experience with a result, the skills it proves, and why this role is the next step.", "d": 1}
BEHAVIOURAL = [
    {"q": "Tell me about a time you worked in a team and there was a disagreement. What did you do?",
     "c": {"situation": ["team", "project", "group", "when"], "your action": ["i listened", "i suggested", "i talked", "i proposed", "i", "discussed"],
           "how it was resolved": ["agreed", "resolved", "compromise", "decided", "together"], "result": ["result", "finished", "delivered", "grade", "won", "learned"]},
     "m": "STAR: the situation, your task, what YOU did (listened, proposed a test or compromise), and the result.", "d": 2},
    {"q": "Tell me about a mistake you made and what you learned from it.",
     "c": {"own the mistake": ["i made", "my mistake", "i missed", "i forgot", "i was wrong"], "what you did to fix it": ["fixed", "told", "informed", "corrected", "apolog"],
           "lesson": ["learned", "lesson", "now i", "since then"], "change in behaviour": ["now i", "always", "checklist", "double-check", "since"]},
     "m": "Own a real mistake, say how you fixed it quickly, the lesson, and what you now do differently.", "d": 2},
    {"q": "Describe a time you had a tight deadline. How did you manage it?",
     "c": {"the deadline": ["deadline", "due", "hours", "days", "night"], "plan / prioritise": ["plan", "priorit", "list", "broke"],
           "action": ["i ", "worked", "asked", "divided"], "result": ["delivered", "on time", "finished", "submitted", "result"]},
     "m": "The deadline, how you broke the work down and prioritised, what you did, and that you delivered — with the outcome.", "d": 2},
]
CLOSING = {"q": "Last question: why should we hire you, and is there anything you'd like to ask us?",
           "c": {"your value": ["skill", "learn", "fast", "hard", "contribute", "value"], "proof": ["project", "result", "experience", "example"],
                 "fit": ["team", "company", "role", "culture"], "a question for them": ["?", "what does", "how does", "could you", "i'd like to ask", "my question"]},
           "m": "Three reasons backed by proof, why you fit this team, and one thoughtful question about the role or team.", "d": 1}

import re
import uuid

from django.shortcuts import get_object_or_404
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from . import chat
from .library import NODES
from .models import RoadmapProgress, UserRoadmap
from .roadmaps import BY_SLUG, ROADMAPS, card, expand

STATUSES = {"done", "doing", "skip", ""}
MAX_NODES = 80


def _clean_sections(raw):
    """Accept only the shape we expect; library nodes keep their real title/hours, custom nodes are trimmed."""
    if not isinstance(raw, list):
        raise ValueError("sections must be a list")
    out, total = [], 0
    for s in raw[:20]:
        if not isinstance(s, dict):
            continue
        nodes = []
        for n in (s.get("nodes") or [])[:40]:
            if not isinstance(n, dict):
                continue
            nid = str(n.get("id", ""))[:40]
            if nid in NODES:
                lib = NODES[nid]
                nodes.append({"id": nid, "title": lib["title"], "hours": lib["hours"], "optional": bool(n.get("optional")),
                              "known": bool(n.get("known"))})
            else:
                title = str(n.get("title", "")).strip()[:80]
                if not title:
                    continue
                try:
                    hours = max(1, min(200, int(n.get("hours") or 5)))
                except (TypeError, ValueError):
                    hours = 5
                nodes.append({"id": nid if nid.startswith("c-") else f"c-{uuid.uuid4().hex[:8]}", "title": title, "hours": hours,
                              "optional": bool(n.get("optional")), "known": bool(n.get("known")), "custom": True,
                              "notes": str(n.get("notes", ""))[:2000],
                              "links": [str(u)[:300] for u in (n.get("links") or [])[:5] if re.match(r"^https?://", str(u))]})
            total += 1
            if total > MAX_NODES:
                raise ValueError(f"A roadmap can have at most {MAX_NODES} steps.")
        out.append({"title": str(s.get("title", "")).strip()[:60] or "Section", "nodes": nodes})
    return out


def _mine(m):
    return {"id": m.id, "title": m.title, "goal": m.goal, "source": m.source, "emoji": m.emoji, "hue": m.hue, "sections": m.sections,
            "plan": m.plan, "progress": m.progress, "updated_at": m.updated_at,
            "hours": sum(n["hours"] for s in m.sections for n in s["nodes"] if not n.get("optional") and not n.get("known")),
            "count": sum(len(s["nodes"]) for s in m.sections)}


class Roadmaps(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response([card(r) for r in ROADMAPS])


class RoadmapDetail(APIView):
    permission_classes = [AllowAny]

    def get(self, request, slug):
        r = BY_SLUG.get(slug)
        if not r:
            return Response({"detail": "No such roadmap."}, status=404)
        out = expand(r)
        out["progress"] = {}
        if request.user.is_authenticated:
            p = RoadmapProgress.objects.filter(user=request.user, slug=slug).first()
            out["progress"] = p.progress if p else {}
        return Response(out)


class NodeDoc(APIView):
    permission_classes = [AllowAny]

    def get(self, request, node_id):
        n = NODES.get(node_id)
        if not n:
            return Response({"detail": "No such step."}, status=404)
        used_in = [{"slug": r["slug"], "title": r["title"]} for r in ROADMAPS
                   if node_id in [ref.rstrip("?") for _, refs in r["sections"] for ref in refs]]
        return Response({**n, "used_in": used_in})


class NodeSearch(APIView):
    """GET ?q= → library steps for the builder (all of them when q is empty)."""
    permission_classes = [AllowAny]

    def get(self, request):
        q = request.query_params.get("q", "").strip().lower()
        out = []
        for n in NODES.values():
            hay = f"{n['title']} {n['tags']} {n['doc']['what']}".lower()
            if not q or all(w in hay for w in q.split()):
                out.append({"id": n["id"], "title": n["title"], "hours": n["hours"], "what": n["doc"]["what"]})
        return Response(out[:60])


class Progress(APIView):
    """POST {slug | roadmap_id, node, status} → the saved progress map."""

    def post(self, request):
        node, status = str(request.data.get("node", ""))[:40], str(request.data.get("status", ""))
        if status not in STATUSES or not node:
            return Response({"detail": "Bad status."}, status=400)
        if request.data.get("roadmap_id"):
            obj = get_object_or_404(UserRoadmap, pk=request.data["roadmap_id"], user=request.user)
        else:
            slug = str(request.data.get("slug", ""))
            if slug not in BY_SLUG:
                return Response({"detail": "No such roadmap."}, status=404)
            obj, _ = RoadmapProgress.objects.get_or_create(user=request.user, slug=slug)
        prog = dict(obj.progress or {})
        if status:
            prog[node] = status
        else:
            prog.pop(node, None)
        obj.progress = prog
        obj.save(update_fields=["progress", "updated_at"])
        return Response({"progress": prog})


class MineList(APIView):
    """GET → my roadmaps (+ curated ones I have progress on). POST {title, sections, goal?, source?, plan?} → save."""

    def get(self, request):
        started = []
        for p in RoadmapProgress.objects.filter(user=request.user):
            r = BY_SLUG.get(p.slug)
            if r and p.progress:
                c = card(r)
                c["done"] = sum(1 for v in p.progress.values() if v == "done")
                started.append(c)
        return Response({"mine": [_mine(m) for m in UserRoadmap.objects.filter(user=request.user)[:30]], "started": started})

    def post(self, request):
        d = request.data
        if UserRoadmap.objects.filter(user=request.user).count() >= 30:
            return Response({"detail": "You can keep up to 30 roadmaps — delete one first."}, status=400)
        try:
            sections = _clean_sections(d.get("sections"))
        except ValueError as e:
            return Response({"detail": str(e)}, status=400)
        title = str(d.get("title", "")).strip()[:80]
        if not title:
            return Response({"detail": "Give your roadmap a name."}, status=400)
        src = str(d.get("source", ""))[:40]
        r = BY_SLUG.get(src)
        try:
            hue = int(d.get("hue") or (r["hue"] if r else 260)) % 360
        except (TypeError, ValueError):
            hue = 260
        m = UserRoadmap.objects.create(user=request.user, title=title, goal=str(d.get("goal", ""))[:200], source=src if r else "",
                                       emoji=(str(d.get("emoji", "")) or (r["emoji"] if r else "✨"))[:8],
                                       hue=hue, sections=sections,
                                       plan=d.get("plan") if isinstance(d.get("plan"), dict) else {})
        if r:  # copying a curated roadmap keeps what you've already ticked off there
            p = RoadmapProgress.objects.filter(user=request.user, slug=src).first()
            ids = {n["id"] for s in sections for n in s["nodes"]}
            if p and p.progress:
                m.progress = {k: v for k, v in p.progress.items() if k in ids}
                m.save(update_fields=["progress"])
        return Response(_mine(m), status=201)


class MineDetail(APIView):
    def get(self, request, pk):
        return Response(_mine(get_object_or_404(UserRoadmap, pk=pk, user=request.user)))

    def put(self, request, pk):
        m = get_object_or_404(UserRoadmap, pk=pk, user=request.user)
        d = request.data
        if "sections" in d:
            try:
                m.sections = _clean_sections(d["sections"])
            except ValueError as e:
                return Response({"detail": str(e)}, status=400)
            ids = {n["id"] for s in m.sections for n in s["nodes"]}
            m.progress = {k: v for k, v in (m.progress or {}).items() if k in ids}
        if "title" in d:
            m.title = str(d["title"]).strip()[:80] or m.title
        if "goal" in d:
            m.goal = str(d["goal"])[:200]
        m.save()
        return Response(_mine(m))

    def delete(self, request, pk):
        get_object_or_404(UserRoadmap, pk=pk, user=request.user).delete()
        return Response(status=204)


class Chat(APIView):
    """POST {message, context: {roadmap}} → {reply (markdown), roadmap, suggestions, focus?}. Works signed out too."""
    permission_classes = [AllowAny]

    def post(self, request):
        ctx = request.data.get("context") if isinstance(request.data.get("context"), dict) else {}
        rm = ctx.get("roadmap")
        if rm is not None:
            try:
                rm = {**{k: rm.get(k) for k in ("title", "goal", "source", "emoji", "hue")}, "sections": _clean_sections(rm.get("sections"))}
            except (ValueError, AttributeError):
                rm = None
        return Response(chat.reply(str(request.data.get("message", "")), {"roadmap": rm}))

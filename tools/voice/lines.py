import json as _j
from apps.assessments import skills as _s
from apps.core import voice as _v
from apps.interviews import live as _l
print("JSON" + _j.dumps({_v.key(t): _v.clean(t) for t in [*_l.all_lines(), *_s.all_lines()]}))

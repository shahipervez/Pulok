"""Record Mitu's voice pack: every line known beforehand → frontend/public/voice/<key>.mp3 + index.json.

Uses the free, open Kokoro-82M voice model (Apache 2.0) on your own computer: no key, no cost, nothing sent anywhere.

  1. pip install kokoro-onnx soundfile
  2. put kokoro-v1.0.onnx and voices-v1.0.bin (github.com/thewh1teagle/kokoro-onnx, release model-files-v1.0) in one folder
  3. backend/.venv/bin/python backend/manage.py shell < tools/voice/lines.py | sed -n "s/^JSON//p" > lines.json
  4. python tools/voice/make_pack.py lines.json <model folder> frontend/public/voice [part/parts]
     (part/parts, e.g. 0/3 and 1/3 and 2/3, splits the work over several runs; run once more without it to write index.json)

Lines already recorded are kept, so after changing a question only the new line is made; recordings no longer used are removed.
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

VOICE, SPEED = "af_heart", 1.0
LOOK = [  # code is read on the screen, not letter by letter: (start of the line, what she says)
    ("SELECT COUNT(*)", "Look at the query on the screen. What does it return?"), ("=SUMIFS", "Look at the SUM IFS formula on the screen. It sums column C where, what?"),
    ("d = {", "Look at the dictionary code on the screen. What does it return?"), ("[x * 2", "Look at the list comprehension on the screen. What does it give?"),
    ("def f(a", "Look at the function on the screen. If we call it with 1, and then with 2, what does the second call return?"),
    ("int('12a')", "Calling int on the text 12 a, raises what?"), ("a = [1, 2]", "Look at the code on the screen. B is a, and then we append 3 to b. What does printing a show?"),
    ("is vs ==", "Is, versus double equals. What does, a is b, check?"), ("console.log(1)", "Look at the three console logs on the screen. In what order do they print?"),
    ("[1, 2, 3].map", "Look at the map call on the screen. What does it return?"), ("'0' == 0", "The text zero compared with the number zero. With double equals, and with triple equals, what do you get?"),
    ("useEffect(", "A use effect with an empty dependency array runs when?"), ("Calling setCount", "Calling set count, with count plus 1, twice in one click handler, results in what?"),
    ("1 — both use", "1, because both use the same stale value. Use the updater function."), ("ROW_NUMBER() OVER", "Row number, partitioned by customer, ordered by date."),
    ("COUNT(*) GROUP", "Count star, group by customer."), ("RANK() without", "Rank, without over."), ("What does len(", "Look at the list on the screen. What is its length?"),
    ("Why order a Dockerfile", "Why does a Dockerfile copy the requirements first, then install them, and copy the rest of the code last?"),
    ("[1, 2] — the default", "1 and 2, because the default list is shared between calls."), ("NULL = NULL", "In sequel, null equals null evaluates to what?"),
    ("Lock or atomically", "Lock the stock row, or update it atomically."),
]
SAY = [  # written → how it is said
    (r"^\[([\d, ]+)\]$", r"The list \1."), (r"<(\w+)>", r"the \1 tag"), (r"COUNT\(\*\)", "count star"), (r"(\w)\(\)", r"\1"),
    (r"O\(log n\)", "O of log N"), (r"O\(n log n\)", "O of N log N"), (r"O\(n²\)|O\(n\^2\)", "O of N squared"), (r"O\(n\)", "O of N"), (r"O\(1\)", "O of one"),
    (r"I²R", "I squared R"), (r"²", " squared"), (r"\s*→\s*", " to "), (r"৳([\d,]+)", r"\1 taka"), (r"(\d)[–-](\d)", r"\1 to \2"), (r"taka\s*–\s*", "taka to "),
    (r"(\w)–(\w)", r"\1 \2"), (r"\s−\s", " minus "), (r"\s–\s", ", "), (r"\s?×\s?", " times "), (r"\s÷\s", " divided by "),
    (r"\s?≥\s?", " at least "), (r"\s?≤\s?", " at most "), (r"\s?<\s", " less than "), (r"\s>\s?", " more than "), (r"≠", " is not equal to "), (r"≈", " about "),
    (r"\s=\s", " equals "), (r"\s\+\s", " plus "), (r"(?<=[a-z])\s?/\s?(?=[a-z])", " or "), (r"\be\.g\.", "for example"),
    (r"\bk-NN\b", "K N N"), (r"\bN\+1\b", "N plus one"), (r"\bSQL\b", "sequel"), (r"\bCI/CD\b", "C I, C D"), (r"\bUI/UX\b", "U I, U X"), (r"\bCTR\b", "C T R"),
    (r"\bCAC\b", "C A C"), (r"\bROAS\b", "ro-as"), (r"#N/A", "N A"), (r"A/B", "A B"), (r"\bvs\.?(?=\s)", "versus"), (r"\s*—\s*", ", "), (r"…\?", "?"), (r"…$", "..."), (r"…", ", "),
    (r"\s*\(([^)]*)\)", r", \1,"), (r"[`_*#{}\[\]=]", " "), (r"\s+([,.?;])", r"\1"), (r",+\s*([,?]|\.(?!\.))", r"\1"), (r"\s+", " "), (r",$", "."),
]


def spoken(text):
    if re.fullmatch(r"[A-D]\.", text):
        return {"A": "Ay.", "B": "Bee.", "C": "See.", "D": "Dee."}[text[0]]
    for start, say in LOOK:
        if text.startswith(start):
            return say
    for rx, to in SAY:
        text = re.sub(rx, to, text)
    return text.strip()


def tidy(a, sr):
    """Cut the silence at both ends (leaving a breath), and make every line equally loud."""
    loud = np.where(np.abs(a) > 0.012)[0]
    if not len(loud):
        return None
    a = a[max(0, loud[0] - int(.03 * sr)):loud[-1] + int(.09 * sr)]
    rms = np.sqrt(np.mean(a ** 2))
    a = a * min(0.085 / rms, 0.93 / np.abs(a).max())
    n = int(.012 * sr)
    a[:n] *= np.linspace(0, 1, n)
    a[-n:] *= np.linspace(1, 0, n)
    return a


def main():
    lines = json.load(open(sys.argv[1]))
    models, out = Path(sys.argv[2]), Path(sys.argv[3])
    part = sys.argv[4] if len(sys.argv) > 4 else ""
    out.mkdir(parents=True, exist_ok=True)
    todo = [(k, t) for k, t in sorted(lines.items()) if not (out / f"{k}.mp3").exists()]
    if part:
        i, n = map(int, part.split("/"))
        todo = todo[i::n]
    if todo:
        from kokoro_onnx import Kokoro
        tts = Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))
    for k, text in todo:
        a, sr = tts.create(spoken(text), voice=VOICE, speed=SPEED, lang="en-us")
        a = tidy(np.asarray(a, dtype=np.float32), sr)
        if a is None:
            print("silent:", text)
            continue
        tmp = out / f"{k}.part.mp3"
        sf.write(tmp, a, sr, format="MP3", subtype="MPEG_LAYER_III", bitrate_mode="CONSTANT", compression_level=0.78)
        tmp.rename(out / f"{k}.mp3")
    if not part:
        for f in out.glob("*.mp3"):
            if f.stem not in lines:
                f.unlink()
        have = sorted(f.stem for f in out.glob("*.mp3"))
        (out / "index.json").write_text(json.dumps(have))
        print(f"{len(have)} of {len(lines)} lines recorded")


if __name__ == "__main__":
    main()

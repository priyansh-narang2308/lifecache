"""Renders the README diagrams (architecture, pipeline, answer flow, privacy) to PNG.

Each diagram is plain HTML and CSS in the app's dark style, rendered by headless Chrome at 2x.

Usage: python3 tools/readme-images/diagrams.py
"""
from __future__ import annotations

import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "images"
INTER = ROOT / "node_modules" / "@expo-google-fonts" / "inter"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

CSS = """
@font-face { font-family: Inter; font-weight: 400; src: url('%(i)s/400Regular/Inter_400Regular.ttf'); }
@font-face { font-family: Inter; font-weight: 500; src: url('%(i)s/500Medium/Inter_500Medium.ttf'); }
@font-face { font-family: Inter; font-weight: 600; src: url('%(i)s/600SemiBold/Inter_600SemiBold.ttf'); }
@font-face { font-family: Inter; font-weight: 700; src: url('%(i)s/700Bold/Inter_700Bold.ttf'); }
:root {
  --bg: #0E0E10; --panel: #17171A; --card: #1F1F23; --line: rgba(255,255,255,0.09);
  --ink: #F4F4F5; --ink2: #A1A1AA; --ink3: #71717A;
  --violet: #8B7CF6; --green: #34D399; --amber: #FBBF24; --coral: #F87171; --blue: #60A5FA;
}
* { box-sizing: border-box; margin: 0; }
html, body { background: var(--bg); }
body { font-family: Inter; color: var(--ink); width: %(w)dpx; height: %(h)dpx; padding: 56px 64px; overflow: hidden; }
.title { font-size: 30px; font-weight: 700; letter-spacing: -0.01em; }
.sub { font-size: 17px; color: var(--ink2); margin-top: 8px; }
.label { font-size: 13px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--ink3); margin-bottom: 14px; }
.panel { background: var(--panel); border: 1px solid var(--line); border-radius: 22px; padding: 24px 26px; }
.card { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px; }
.card b { display: block; font-size: 16px; font-weight: 600; }
.card span { display: block; font-size: 13.5px; color: var(--ink2); margin-top: 4px; line-height: 1.4; }
.chip { background: var(--card); border: 1px solid var(--line); border-radius: 999px; padding: 10px 16px; font-size: 15px; font-weight: 500; white-space: nowrap; }
.row { display: flex; gap: 14px; }
.wrap { flex-wrap: wrap; }
.grow { flex: 1; }
.down { display: flex; align-items: center; justify-content: center; gap: 10px; height: 54px; color: var(--ink3); font-size: 14px; font-weight: 500; }
.down::before { content: ''; width: 2px; height: 34px; background: var(--ink3); }
.down i { width: 0; height: 0; border-left: 7px solid transparent; border-right: 7px solid transparent; border-top: 9px solid var(--ink3); margin-left: -18px; margin-top: 34px; }
.arrow { display: flex; align-items: center; color: var(--ink3); }
.arrow::before { content: ''; width: 26px; height: 2px; background: var(--ink3); }
.arrow::after { content: ''; border-top: 7px solid transparent; border-bottom: 7px solid transparent; border-left: 9px solid var(--ink3); }
.arrow.back { flex-direction: row-reverse; }
.arrow.back::after { border-left: 0; border-right: 9px solid var(--ink3); }
.card b .dot { display: inline-block; margin: 0 10px 0 0; }
.accent-violet { border-color: rgba(139,124,246,0.45); background: rgba(139,124,246,0.08); }
.accent-green { border-color: rgba(52,211,153,0.40); background: rgba(52,211,153,0.07); }
.accent-amber { border-color: rgba(251,191,36,0.40); background: rgba(251,191,36,0.07); }
.accent-coral { border-color: rgba(248,113,113,0.40); background: rgba(248,113,113,0.07); }
.dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%%; margin-right: 9px; vertical-align: 1px; }
.num { width: 30px; height: 30px; border-radius: 50%%; background: var(--violet); color: #fff; font-size: 14px; font-weight: 700; display: flex; align-items: center; justify-content: center; flex: none; }
.nogrow { flex: none; }
.dashed { border-style: dashed; }
"""


def page(width: int, height: int, body: str) -> str:
    css = CSS % {"i": INTER.as_uri(), "w": width, "h": height}
    return f"<!doctype html><html><head><meta charset='utf-8'><style>{css}</style></head><body>{body}</body></html>"


def card(title: str, detail: str = "", cls: str = "") -> str:
    return f"<div class='card grow {cls}'><b>{title}</b>{f'<span>{detail}</span>' if detail else ''}</div>"


def down(text: str = "") -> str:
    return f"<div class='down'><i></i>{text}</div>"


# ---------------------------------------------------------------------------

def architecture() -> tuple[str, int, int]:
    sources = [
        ("Photos and screenshots", "--coral"), ("Calendar", "--amber"), ("Location log", "--green"),
        ("Voice notes", "--violet"), ("WhatsApp export", "--green"), ("Google Timeline", "--green"),
        ("Documents", "--amber"), ("App usage (Android)", "--blue"), ("Notifications (Android)", "--blue"),
    ]
    chips = "".join(f"<div class='chip'><span class='dot' style='background:var({c})'></span>{n}</div>" for n, c in sources)
    body = f"""
<div class='title'>System architecture</div>
<div class='sub'>Everything below runs on the phone. There is no server and no account.</div>
<div style='margin-top:34px' class='panel'>
  <div class='label'>1 · Sources</div>
  <div class='row wrap'>{chips}</div>
</div>
{down('records, read on the phone')}
<div class='row' style='align-items:stretch'>
  <div class='panel grow' style='flex:1.35'>
    <div class='label'>2 · On-device models <span style='text-transform:none;letter-spacing:0;font-weight:500'>(optional, rules take over without them)</span></div>
    <div class='row'>
      {card('Text recognition', 'Apple Vision · ML Kit<br>reads screenshots')}
      {card('Speech to text', 'Apple Speech · Android<br>transcribes voice notes')}
      {card('Related words', 'Apple NaturalLanguage<br>widens a topic')}
      {card('Answer writing', 'Apple Intelligence<br>drafts, then is checked')}
    </div>
  </div>
  <div class='panel grow accent-green' style='flex:0.65'>
    <div class='label' style='color:var(--green)'>3 · Encrypted database</div>
    <b style='font-size:20px;font-weight:700'>SQLite + SQLCipher</b>
    <div class='sub' style='font-size:15px'>AES-256. The key is 32 random bytes in the Keychain / Keystore, on this device only.</div>
  </div>
</div>
{down('records in, experience graph cached back')}
<div class='panel accent-violet'>
  <div class='label' style='color:var(--violet)'>4 · Reconstruction engine · pure TypeScript</div>
  <div class='row' style='align-items:center'>
    {card('reconstruct', 'records → events')}<div class='arrow'></div>
    {card('Experience graph', 'events · claims · conflicts', 'accent-violet')}<div class='arrow'></div>
    {card('answerQuestion', 'events that fit the question')}<div class='arrow'></div>
    {card('narrate', 'writes cited sentences')}<div class='arrow'></div>
    {card('validateNarration', 'checks every sentence', 'accent-green')}
  </div>
  <div class='row' style='margin-top:14px;align-items:center'>
    {card('parseQuestion', 'time window · people · places · topic', 'nogrow')}
    <div style='color:var(--ink2);font-size:14px'>feeds the question into <b style='color:var(--ink)'>answerQuestion</b></div>
  </div>
</div>
{down('cited answer, timeline, conflicts')}
<div class='panel'>
  <div class='label'>5 · App · Expo Router</div>
  <div class='row'>
    {card('Ask', 'questions in plain words')}{card('Days', 'the reconstructed timeline')}
    {card('Sources', 'one permission at a time')}{card('Privacy', 'live network count · delete all')}
  </div>
</div>
"""
    return body, 1600, 1110


def pipeline() -> tuple[str, int, int]:
    steps = [
        ("Clean", "Drops GPS readings that jump implausibly, and records the drop"),
        ("Segment", "A hidden Markov model splits the day into stays and moves"),
        ("Events", "Stays and journeys; photos and messages attach to them"),
        ("Match plans", "Calendar entries matched to where you actually were"),
        ("Claims", "Every statement labelled evidence or inference, with its records"),
        ("Conflicts", "Rules find disagreements: wrong room, late start, missed plan"),
        ("Confidence", "Each rule's score is Platt-calibrated on simulated days"),
        ("Your answers", "Conflicts you settle are applied; records never change"),
    ]

    def step(i: int, t: str, d: str) -> str:
        accent = " accent-amber" if t == "Conflicts" else (" accent-violet" if t == "Claims" else "")
        return f"<div class='card grow{accent}' style='display:flex;gap:14px;align-items:flex-start;padding:18px'><div class='num'>{i}</div><div><b>{t}</b><span>{d}</span></div></div>"

    row1 = "<div class='arrow'></div>".join(step(i + 1, *s) for i, s in enumerate(steps[:4]))
    row2 = "<div class='arrow back'></div>".join(step(i + 5, *s) for i, s in reversed(list(enumerate(steps[4:]))))
    body = f"""
<div class='title'>The reconstruction pipeline</div>
<div class='sub'>How raw records become an experience graph of events, claims and conflicts.</div>
<div class='row' style='margin-top:34px;align-items:center'>
  <div class='chip' style='flex:none'>Raw records</div><div class='arrow'></div>
  <div class='row grow' style='align-items:stretch'>{row1}</div>
</div>
<div style='display:flex;justify-content:flex-end;padding-right:200px'>{down()}</div>
<div class='row' style='align-items:center'>
  <div class='chip accent-violet' style='flex:none;font-weight:600'>Experience graph</div><div class='arrow back'></div>
  <div class='row grow' style='align-items:stretch'>{row2}</div>
</div>
<div class='row' style='margin-top:30px'>
  <div class='card grow'><b><span class='dot' style='background:var(--ink)'></span>Evidence</b><span>A record directly shows it</span></div>
  <div class='card grow accent-violet dashed'><b><span class='dot' style='background:var(--violet)'></span>Inference</b><span>Worked out by a named rule, with a confidence score</span></div>
  <div class='card grow accent-amber'><b><span class='dot' style='background:var(--amber)'></span>Conflict</b><span>Records disagree; both sides are shown and you decide</span></div>
</div>
"""
    return body, 1600, 590


def answer() -> tuple[str, int, int]:
    def lane(n: int, who: str, what: str, out: str, cls: str = "") -> str:
        return f"""<div class='row' style='align-items:stretch'>
  <div class='num' style='margin-top:16px'>{n}</div>
  <div class='card {cls}' style='width:300px'><b>{who}</b></div>
  <div class='card grow'><b style='font-weight:500'>{what}</b><span>{out}</span></div>
</div>"""

    body = f"""
<div class='title'>Answering a question</div>
<div class='sub'>The writer only sees numbered claims, and nothing is shown until every sentence passes the check.</div>
<div class='card accent-violet' style='margin-top:30px;font-size:20px;font-weight:600;padding:20px 24px'>“What happened at my presentation last Thursday?”</div>
<div style='display:flex;flex-direction:column;gap:12px;margin-top:22px'>
{lane(1, 'parseQuestion', 'Reads the question as a time window, people, places and a topic', 'Thursday 26 November · topic “presentation”')}
{lane(2, 'answerQuestion', 'Finds the events that fit, widening the topic with related words', 'CS301 Project Presentation, with its 9 numbered claims')}
{lane(3, 'narrate', 'Writes the account from the claims only, by template or Apple Intelligence', 'Every sentence cites the claims it rests on')}
{lane(4, 'validateNarration', 'Checks every sentence: times, places, people and quotes must match its claims, and guesses must say so', 'Passes, or the draft is rejected', 'accent-green')}
</div>
<div class='row' style='margin-top:22px'>
  <div class='panel grow accent-green'><div class='label' style='color:var(--green)'>All sentences pass</div><b style='font-size:18px'>The cited answer is shown</b><div class='sub' style='font-size:15px'>Tap any number to open the record behind it.</div></div>
  <div class='panel grow accent-amber'><div class='label' style='color:var(--amber)'>Any sentence fails</div><b style='font-size:18px'>The template account is shown instead</b><div class='sub' style='font-size:15px'>An answer can never say more than the evidence supports.</div></div>
</div>
"""
    return body, 1600, 790


def privacy() -> tuple[str, int, int]:
    body = f"""
<div class='title'>Privacy model</div>
<div class='sub'>Proof, not a promise: the app counts its own network requests.</div>
<div class='row' style='margin-top:34px;align-items:center'>
  <div class='panel grow' style='border-width:2px'>
    <div class='label'>The phone</div>
    <div class='row' style='align-items:center'>
      {card('Your data', 'photos, calendar, location, voice, chats')}<div class='arrow'></div>
      {card('LifeCache', 'reads and reasons on the phone', 'accent-violet')}<div class='arrow'></div>
      {card('SQLCipher database', 'AES-256 encrypted at rest', 'accent-green')}
    </div>
    <div class='row' style='margin-top:14px'>
      {card('Key in Keychain / Keystore', 'Created on first launch, this device only, not in backups')}
      {card('Network watch', 'Counts every fetch, XHR and WebSocket the app opens')}
      {card('Delete everything', 'One tap removes the database and its key')}
    </div>
  </div>
  <div style='display:flex;flex-direction:column;align-items:center;gap:8px;width:170px'>
    <div style='font-size:15px;color:var(--ink2);font-weight:600'>0 requests</div>
    <div style='width:130px;border-top:2px dashed var(--coral);position:relative'><span style='position:absolute;right:-6px;top:-15px;color:var(--coral);font-size:22px;font-weight:700'>×</span></div>
  </div>
  <div class='card accent-coral dashed' style='width:200px;text-align:center;padding:26px 16px'><b>Any server</b><span>No account, no analytics, no uploads</span></div>
</div>
"""
    return body, 1600, 470


def render(name: str, body: str, w: int, h: int) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        html = Path(tmp) / f"{name}.html"
        html.write_text(page(w, h, body))
        out = OUT / f"diagram-{name}.png"
        subprocess.run(
            [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2",
             f"--window-size={w},{h}", f"--screenshot={out}", "--allow-file-access-from-files",
             "--virtual-time-budget=3000", html.as_uri()],
            check=True, capture_output=True,
        )
        print(out.name)


if __name__ == "__main__":
    for name, fn in [("architecture", architecture), ("pipeline", pipeline), ("answer", answer), ("privacy", privacy)]:
        body, w, h = fn()
        render(name, body, w, h)

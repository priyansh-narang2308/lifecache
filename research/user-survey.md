# LifeCache — User Survey & Interviews

Goal: replace assumptions with real evidence before we build. Judges score Problem Solving & Impact at 20%; real numbers and quotes from real users make the problem section credible.

---

## What we're testing (and could be wrong about)

| # | Hypothesis | Supported if… | If it fails |
|---|---|---|---|
| H1 | Remembering what happened at an event is a regular need | ≥50% needed it at least once in the past month | Lead with the documentation and memory-support use cases instead of everyday recall |
| H2 | The answer is scattered across apps | ≥50% checked 2 or more places | Drop "fragmentation" as the headline pain |
| H3 | Finding it is slow or fails | ≥40% took 10+ minutes, only partly found it, or gave up | Pitch on trust and privacy rather than speed |
| H4 | People don't trust plain AI summaries; showing evidence raises trust | Median trust ≤3/5, and "shows the source" or "marks guesses" is among the top 2 trust options | Make evidence-vs-inference less central in the pitch |
| H5 | On-device processing makes people willing to share their data | ≥50% say "Yes" or "Only some" | Make data sources opt-in one by one and say so in the pitch |

Thresholds are set before the data comes in, so we can't move the goalposts afterwards. Report whatever the results are, including hypotheses that fail.

---

## 1. Create the Google Form (about 5 minutes)

Use the script in [create-survey-form.gs](create-survey-form.gs). It builds the whole form automatically:

1. Open https://script.google.com and click **New project**.
2. Delete the sample code, paste the whole script, and click **Save**.
3. Choose `createLifeCacheSurvey` in the toolbar and click **Run**. Approve the permission prompt (it only creates a form in your own Drive).
4. Open the **Execution log** to get two links: the edit link (for you) and the share link (to send out).
5. Open the edit link. If the form shows as unpublished, click **Publish**.
6. In the **Responses** tab, click **Link to Sheets** so answers flow into a spreadsheet for analysis.

The form has 15 questions in 5 short sections and takes about 3 minutes. It's anonymous; the only personal field is an optional email for follow-up chats.

---

## 2. Send it out

**Target:** 30+ responses, mostly students, from more than one college or department if possible.

Message to paste into WhatsApp groups:

> Hey! I'm building an app for the SpectoV National Hackathon that helps you figure out "what actually happened" at an event (a class, a presentation, a trip) using the photos, screenshots and messages already on your phone, without uploading anything. Could you fill in this 3-minute anonymous survey? It would really help 🙏
> [share link]

Send it to 3–4 different groups, then post one reminder after two days.

---

## 3. Five short conversations (10 minutes each)

Pick five people who left their email, ideally including one person who has documented an incident or helps a family member with memory problems.

1. "Tell me about the last time you needed to remember exactly what happened somewhere." *(Let them tell the story; don't mention the app yet.)*
2. "Walk me through how you tried to find it. Which apps, in what order?"
3. "What was the most frustrating part?"
4. *(Show a rough sketch of the evidence/inference timeline.)* "What do you think this is showing you?"
5. "Which part would you trust, and which part wouldn't you?"
6. "Would you let an app read this data if nothing left your phone? What would worry you?"

Write down their exact words. One strong real quote beats ten statistics in a pitch.

---

## 4. What to report in the submission

- Number of respondents and who they were (e.g. "34 respondents, 29 students, 3 colleges").
- For each hypothesis: the number, and whether it was supported.
- Top 3 trust drivers (question: "What would make you trust it more?").
- Top 3 use cases (question: "When would you actually use an app like this?").
- 2–3 anonymous quotes from the open questions and conversations.
- Any result that surprised you, and what you changed because of it.

Keep the raw responses spreadsheet. If a judge asks, you can show the data behind every number.

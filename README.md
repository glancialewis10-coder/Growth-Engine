# Growth engine for Bella&Bona in Nuremberg

A case study by Glancia Lewis. One system that finds companies, prepares outreach, makes ads and collects inbound leads, with one CRM for all of it.

**Nothing here contacts a real company.** Messages are drafts, and the phone call is a simulation in the browser.

| Part | What it does | Where |
| --- | --- | --- |
| Lead engine | Finds employers near a city, reads their public pages, detects buying signals, scores and ranks them | `lead_engine/` |
| Outreach | Writes eight steps per company from the findings. A person approves each one | `lib/outreach.ts`, `app/crm/approvals/` |
| Voice call | An AI voice calls in the browser and saves the result to the CRM | `app/crm/calls/`, `lib/calls.ts` |
| Creative engine | Turns a one-line brief into a finished ad, checks it, and learns from results | `creative_engine/` |
| Calculator | Public page with the 2027 lunch tax values. Each request becomes a lead and a task | `app/`, `lib/lunch.ts` |
| One-page plan | Budget, funnel and 30 days. Change an assumption and the numbers follow | `plan/` |

## Run the lead engine for any city

On GitHub: **Actions**, **Lead engine**, **Run workflow**, then type a city. It also runs every Monday. The ranked list shows in the finished run. Full lists name real people, so they are only attached while the repository is private.

On a computer:

```
pip install -r requirements.txt
python -m lead_engine.run --city Augsburg --radius 25
```

No code changes are needed for a new city. Search words, limits and scoring points are in `lead_engine/settings.json`.

Buying signals it detects: a new or moved office, an office or HR job ad, several open positions, and food or benefits mentioned on the website.

## Run the rest

```
npm install && npm run dev                          # website and CRM, needs the values in .env.example
python -m creative_engine.render                    # all creatives
python -m creative_engine.learn results.csv         # ad results in, decisions and next briefs out
npm test && python -m pytest tests                  # tests
```

## Tools

**Used:** Claude (code, texts and checks), Python, GitHub Actions, Google Colab, the job board of the Bundesagentur für Arbeit, OpenStreetMap, Firecrawl, Next.js, Vercel, Supabase, ElevenLabs, Resend, Playwright and ffmpeg.

**Proposed, not used yet:** LinkedIn Ads and Google Ads, a letter printing service and a native speaker to check the German texts.

## Known limits

- Staff numbers on site are often estimates from a company total. The list says how each one was worked out.
- Most websites do not say whether there is a canteen, so many entries say "unknown".
- Contacts come from public pages and registers. Not every company has one yet.
- The follow-up email only reaches the account owner until Bella&Bona connects its own domain.
- The company list names real people, so it is not in this repository.

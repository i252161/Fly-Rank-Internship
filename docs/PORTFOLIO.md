# Capstone Portfolio Entry — LoadLens

**Muhammad Subhan Zahid** · FlyRank Frontend Internship · December 2026  
**Path:** Started fresh (new, smaller app built for the capstone)

---

## 1. Project Brief

Truck dispatchers read dozens of broker emails and rate confirmations a day. Each one is formatted differently, and the details that cost money (low rate-per-mile, no detention pay, late-delivery fines, net-45 payment terms) are easy to miss when you're moving fast. LoadLens is for small-fleet and independent dispatchers. You paste the text and get one consistent load card with the numbers that matter and a list of red flags. I chose this idea because I work in truck dispatching and do this check by hand every day. It's a problem where an LLM really helps, because the input is messy, free-form text that rules alone can't parse reliably.

## 2. Live Application

**URL:** https://fly-rank-internship-seven.vercel.app

## 3. Repository

**GitHub:** https://github.com/i252161/Fly-Rank-Internship  
The README covers one-command setup (with a no-key mock mode), architecture, AI integration and prompt rationale, known limitations and future improvements.

## 4. Testing Evidence

- Vitest + React Testing Library: **53 tests, all passing**
- Coverage: **96% statements · 87% branches · 92% functions · 98% lines** (50% threshold enforced)
- Includes an integration test of the critical flow: paste → check → result card, with focus moved to the heading
- Evidence: `docs/test-output.txt`, `docs/screenshots/coverage.png`

## 5. Performance & Accessibility Audit

| Lighthouse | Mobile | Desktop |
|---|---|---|
| Performance | 99 | 100 |
| Accessibility | 100 | 100 |
| Best Practices | 100 | 100 |
| SEO | 100 | 100 |

- axe-core (WCAG 2.1 A/AA + best practices): **0 violations** on 4 UI states
- **Improvement from audit:** The first mobile run scored 96 on Best Practices because of a console error (`/favicon.ico` 404). I added `app/icon.svg`, and the re-run scored 100. Before and after reports are in `docs/`.
- **Live URL (PageSpeed Insights, mobile): 100 · 100 · 100 · 100.** [Report](https://pagespeed.web.dev/analysis/https-fly-rank-internship-seven-vercel-app/gqgley5tbfah2wjmsaaueh?form_factor=mobile), screenshot in `docs/screenshots/pagespeed-live-mobile.jpg`

## 6. Deployment & Operation

- Checklist: `DEPLOYMENT_CHECKLIST.md` (filled out, signed by me)
- Fails safely: 7 error cases mapped to user-friendly messages, with input always kept. Screenshots are in `docs/screenshots/02-validation-error.png` and `06-error-state.png`
- Rollback: Vercel "Promote to Production" on the last good deploy, or `git revert` + push. Key-leak and AI-outage procedures are documented.
- Monitoring: Vercel Logs, plus API usage in Google AI Studio
- Real incident at launch: the Anthropic account had no credits, so the live API returned a clean 502 error (no crash, no key leak). I added Gemini's free tier as a second provider behind the same interface and switched with one environment variable.

---

## 7. Reflection

> ✏️ **DRAFT. Rewrite this in your own words before submitting.** The rubric checks for honest thinking, and a reviewer can tell when a reflection isn't yours. Keep what's true for you, change what isn't, and add your own real moments (what broke, what confused you, what you'd tell yourself in Week 1).

**What was hardest, and why?**
Deciding what the AI should *not* do. My first instinct was to have Claude read the email and also tell me the rate-per-mile. But rate-per-mile is the number a dispatcher actually acts on, and LLMs aren't reliable at arithmetic. I split the work: Claude only extracts the raw numbers (rate, miles), and plain TypeScript does the division. The same thinking led me to run rule-based red flags (no rate, low RPM, reefer with no temperature) next to the AI's flags, so the most important checks never depend on the model. Getting that boundary right took more thought than writing any component.

*(Real moment you can use: the deploy worked, but the AI failed in production because the Anthropic account had $0 credits. The error handling did its job, showing a clean message with no crash. The fix was adding a second provider, Gemini free tier, behind the same interface.)*

**What would I do differently next time?**
I'd write the Zod schema and the error cases first, before any UI. Once the API's contract was fixed (what success looks like, plus seven ways it can fail), the components and tests were straightforward. I'd also set up mock mode on day one. Being able to run the whole app and the Lighthouse audit without an API key or credits made testing much faster.

**One thing that surprised me:**
How much of "accessibility" is really about *focus*. axe and Lighthouse both passed early, but they don't check where the keyboard goes after an async action. Without moving focus to the result heading, a screen-reader user would press "Check load" and hear nothing. Automated audits are a floor, not a finish line.

# Deployment Checklist — LoadLens

> Items marked **[x]** were verified on a local production build (`npm run build && npm start`) on 2026-12-17.
> Items marked **[ ]** must be done or checked by the developer on the live deployment before signing off.

**Release:** v1.0.0  **Date:** ____________  **Commit:** `________`  
**Production URL:** https://fly-rank-internship-seven.vercel.app  
**Host:** Vercel (Next.js preset), production branch `main`

---

## 1. Code & Build
- [x] `npm run build` passes with no errors
- [x] `npm run lint` passes (0 errors, 0 warnings)
- [x] `npm run typecheck` passes
- [x] `package-lock.json` committed
- [ ] `main` pushed to GitHub and the working tree is clean

## 2. Secrets & Config
- [x] `.env*.local` and `.env` are in `.gitignore`
- [x] `.env.example` is committed with empty values
- [x] API keys are read only in server code (`lib/analyze.ts`, `lib/gemini.ts`), with no `NEXT_PUBLIC_` prefix. The Gemini key is sent in a header, not the URL
- [x] The API returns "not configured" without exposing key details (tested: `tests/api-route.test.ts`)
- [ ] `GEMINI_API_KEY` (free) **or** `ANTHROPIC_API_KEY` with credits is set in Vercel → Settings → Environment Variables (Production), followed by a Redeploy
- [ ] `MOCK_AI` is **not** set in Production
- [ ] `git log -p | grep -i "sk-ant"` returns nothing

## 3. Testing
- [x] `npm test`: 53/53 passing
- [x] Coverage ≥ 50% (actual: 96% statements, 98% lines), enforced by a threshold in `vitest.config.mts`
- [x] Happy-path integration test (paste → check → result, focus on heading)
- [ ] Manual smoke test on the **production URL**:
  - [ ] Sample load → result card shows real AI output (the model name under the card is `gemini-…` or `claude-…`, not "mock")
  - [ ] Empty submit → inline error
  - [ ] A real broker email from my own inbox → sensible fields
  - [ ] Works on a real phone

## 4. Accessibility (WCAG 2.1 AA)
- [x] axe: 0 violations on home, validation error, result and error state
- [x] Keyboard only: skip link → textarea → buttons → result, with focus always visible
- [x] Labels, `aria-describedby`, `aria-invalid`, `role="alert"` and `aria-live` in place
- [x] Severity shown with text badges, not colour only
- [x] Text contrast ≥ 4.5:1
- [ ] axe DevTools re-run on the live URL

## 5. Performance
- [x] Lighthouse mobile (localhost): Perf 99 · A11y 100 · BP 100 · SEO 100
- [x] Lighthouse desktop (localhost): 100 · 100 · 100 · 100
- [x] Lighthouse mobile on the live URL via PageSpeed Insights: 100 · 100 · 100 · 100 (2026-12-17)

## 6. Error Handling & Resilience
- [x] Input validated on client and server (30–8,000 chars)
- [x] AI output validated with Zod; 1 retry, then `BAD_OUTPUT`
- [x] Server timeout 25 s, client timeout 45 s
- [x] 401/403 → 503, 429 → 429, 5xx → 502; no stack traces in responses
- [x] Per-IP rate limit (10/min)
- [x] Offline detection on the client

## 7. Monitoring
- [ ] I know where errors show: Vercel → Project → Logs (search `[analyze]`)
- [ ] I know where to see API usage: Google AI Studio (or the Anthropic Console, with a spend limit set)
- [ ] (Optional) Vercel Analytics enabled

## 8. Documentation
- [x] README covers setup, architecture, AI integration, testing, audits, error states and limitations
- [x] Live URL added to the top of the README
- [ ] Fresh-clone test: `git clone` → `npm install` → `npm run dev:mock` works in under 5 minutes

---

## Rollback Plan

**When to roll back:** the site is down, "Check load" fails for every input, or Vercel logs show a spike in errors after a deploy.

**A. Vercel instant rollback (preferred, under 1 minute)**
1. Vercel → Project → **Deployments**
2. Find the last deployment marked Ready that worked
3. **⋯ → Promote to Production**
4. Open the live URL and run the sample load

**B. Git revert**
```bash
git revert <bad-commit-sha>
git push origin main      # Vercel redeploys automatically
```

**C. API key leaked or abused**
1. Google AI Studio (or the Anthropic Console) → API Keys → **delete or disable** the key
2. Create a new key, then update it in Vercel → Environment Variables
3. Vercel → Deployments → **Redeploy** (env changes need a redeploy)

**D. AI provider down, out of credits, or over the free-tier limit.** No rollback is needed. The app already shows "The AI service is having trouble…" or "Too many requests…" and keeps the user's text. The fix is to switch providers: add the other provider's key in Vercel, set `AI_PROVIDER`, and Redeploy. This actually happened at launch: the Anthropic account had $0 credits and the live API returned 502, so I added Gemini (free tier) as a second provider.

**Last known-good deployment:** `________________`

---

## Sign-off

| Role | Name | Date | Signature |
|---|---|---|---|
| Developer | Muhammad Subhan Zahid | | |
| Reviewer (optional) | | | |

I have checked every item above on the live deployment, and I know how to roll it back.

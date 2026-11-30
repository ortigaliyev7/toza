# Claude skills (vendored)

Third-party skills copied into this repo so Claude sessions working on Toza can use them.
Each folder keeps its upstream MIT `LICENSE`. Reviewed before adding: no hidden Unicode,
no prompt-injection text, no credential access. `ui-ux-pro-max` scripts are local-only Python
(stdlib, no network).

| Skill | Source (commit) | Use in Toza |
|---|---|---|
| `humanizer` | [blader/humanizer](https://github.com/blader/humanizer) `a32f244` | Make store listing, posts and changelog text read naturally |
| `ui-ux-pro-max` | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) `8dcc92c` (tests removed) | App/site UI design and review |
| `aso`, `launch`, `copywriting`, `copy-editing`, `social`, `marketing-ideas`, `marketing-psychology`, `onboarding`, `paywalls`, `pricing`, `referrals`, `community-marketing`, `product-marketing`, `customer-research`, `influencer-marketing`, `content-strategy` | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) `2bf95ed` (16 of 52, evals removed) | Google Play launch, ASO, tester recruitment, Play Billing paywall |

Not vendored: `anthropics/skills` document skills (docx/pptx/xlsx/pdf) are already built in.
Skipped from marketingskills: `reverse-engineer-marketing` (scrapes sites, third-party API key)
and B2B/SaaS-only skills (revops, cold-email, sales-enablement, etc.).

To update a skill, re-copy its folder from upstream and review the diff.

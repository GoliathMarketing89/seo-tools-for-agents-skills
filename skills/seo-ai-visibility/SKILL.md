---
name: seo-ai-visibility
description: Measure whether a brand or website is mentioned, recommended, or cited in AI answers and propose a testable next improvement.
---

# AI search visibility

1. Choose the brand, priority services, and market. Pick representative discovery and branded questions. Specify which answer surfaces the user wants to track and ensure prompts can be repeated.
2. Use the owner's chosen authorized provider, its dated export, or a dated manual sample across the requested answer surfaces. Mark each observation with the exact prompt, surface, locale, date and source. Count mentions, recommendations, and linked citations as separate outcomes. Leave unsampled prompts and surfaces unmeasured.
3. Inspect specific cited pages and the equivalent pages on the user's site. Record which questions each page answers, where it shows supporting evidence, and whether the relevant provider can fetch it. Compare public crawl and rendering evidence with the specific observation. Use the [AI visibility playbook](https://seotoolsforagents.com/playbooks/ai-search-visibility.md) for sample structure. For a service area, use the [local ChatGPT Search workflow](https://seotoolsforagents.com/workflows/test-local-visibility-in-chatgpt-search.md).
4. Deliver the sample table, one verified difference that matters, and a proposed improvement with a repeat test. Name the prompts and surfaces to rerun. Keep a public website scan's page findings separate from observed answers. When the user asks about referral visits, report those separately from the citation sample.

## Run a recommendation audit

Use this workflow for a baseline or a before-and-after comparison. Create a fresh dated audit folder for each run so new answers cannot inherit labels from a previous sample.

1. Agree on the buying decision, market, competitors and surfaces. For a full audit, draft 20–30 questions covering use cases, price, comparisons and alternatives. Keep branded questions in a separate group. Give the owner a paste-ready list for any surface the agent cannot access.
2. Save exact answer text and citation links. Record the collection date, locale, surface, model if visible, and prompt ID in a sample log. For priority questions collect three independent answers where practical. Use a separate audit folder per replicate and report how often the result changed.
3. Score the observed discovery answers with the local helper below. Read each answer to distinguish an endorsement from a passing mention. Keep unanswered questions in the coverage log. Report numerator and denominator per surface and show branded findings separately.
4. Check consequential claims about features, prices and availability against dated first-party pages. Compare one cited competitor page with the owner's equivalent. Record the exact passage, URL and discrepancy. A cited source is a possible explanation until its text supports that attribution.
5. Rank fixes by buyer impact and evidence. For the first fix, give the affected prompt IDs, the proposed change and a repeat date. Save prompts, settings, raw answers, labels and report together. Use the same questions, market and surfaces on the repeat run.

### Local commands

The helpers require Python 3.9 or later. Resolve script paths relative to this skill. In the commands below, replace SKILL_DIR with its installed path and RUN_DIR with the dated audit folder.

- Create RUN_DIR/brand.json, for example `{"brand":"Acme","domain":"acme.example","competitors":{"Rival":{"domain":"rival.example"}}}`.
- Create RUN_DIR/prompts.md with Markdown table columns ID, question, type and wording. A discovery row can be `| p01 | Which tools track repair quotes? | use-case | buyer |`. Give branded rows b-prefixed IDs and the exact type `branded`.
- Save one raw response per file, for example RUN_DIR/answers/chatgpt/p01.md. Run `python "SKILL_DIR/scripts/score_answers.py" "RUN_DIR"`. In results.json fill each reviewed answer's recommended array with names in endorsement order. Use an empty array for a reviewed answer with no recommendations. Rerun the command to calculate recommendation rates.
- For the owner's public site, run `python "SKILL_DIR/scripts/site_check.py" example.com --pricing /pricing --out "RUN_DIR/site-check.json"`. Substitute the actual host and pricing path. Compare the observed response and crawler rules with the owner's intended policy. Confirm real crawler visits from logs if available.

The scoring and site-check helpers come from [OpenAEO](https://github.com/wespreadjam/openaeo/tree/c2ceed6) and include its [MIT license](scripts/LICENSE).

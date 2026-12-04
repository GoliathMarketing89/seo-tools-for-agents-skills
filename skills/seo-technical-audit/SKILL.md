---
name: seo-technical-audit
description: Diagnose indexing or crawlability issues on specific pages, review technical SEO, or run the free SEO Tools for Agents website scan.
---

# Technical SEO audit

1. Identify the affected URL, the business action it supports, and a working page of the same type if available. For a general audit, sample one high-value page from each template in scope. Record which pages you checked.
2. Observe the live response first. Record the final HTTP status and URL, redirect chain, robots rules, meta robots and X-Robots-Tag, canonical, and whether the main content is present in the HTML or requires rendering. Check how the page can be discovered through the sitemap and internal links. For a public scan the user requested, use `scan_website` with the known public URL, primary service and service area, or open the [browser scanner](https://seotoolsforagents.com/scan). Share the dated report and use the findings as evidence for the affected pages.
3. When Google indexing is the question, use an authorized Search Console connection or a dated URL Inspection export for the exact URL. Compare the index result and Google-selected canonical with the live page. Keep the crawl date and observation date separate. Label Google's status as unknown if the exact inspection is unavailable.
4. Prioritize blockers that prevent an intended page from being found, crawled, or indexed. For a lower-priority performance issue, distinguish field data from a particular lab run. For structured data, compare the markup with the visible page and verify both syntax and eligibility for the intended feature. Use the [release QA playbook](https://seotoolsforagents.com/playbooks/site-release.md) when the concern follows a change.
5. Return the leading issue, affected URLs, observations with sources and dates, and the next confirming test. Keep code or content changes in a proposal unless the user has authorized the work. After an approved change, rerun the same check and record the before and after.

For the scanner, pass the user's `websiteUrl`, `primaryService`, and `targetLocationLabel`. Ask for a required detail only when it cannot be established from the brief. If a prior scan is returned, use its report date. Use `businessName` when the user supplied it for the report.

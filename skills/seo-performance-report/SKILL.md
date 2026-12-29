---
name: seo-performance-report
description: Explain a change in organic search, verify a lead metric, or run a weekly SEO report on the user's authorized site.
---

# SEO performance report

For a project with the local `stfa-google` server, start with `seo_google_status`. Verify the properties and run `seo_google_report` for the current and prior periods. Use `seo_search_console` and `seo_analytics` for scoped follow-up reads with dates and a dimension. The agent does not need credentials in the conversation. If the grant is unavailable, have the owner reconnect in the local dashboard.

1. Confirm the exact Search Console property, comparison question, and reporting scope. Use the user's authorized read-only connection or dated exports. Verify the property with one read after any new sign-in.
2. For a weekly report, select two complete seven-day periods with matching weekdays and final data. For a traffic incident, anchor the comparison to the observed change and record the time zone, date ranges, search type and filters. Show unavailable windows as missing. In the [weekly reporting template](https://seotoolsforagents.com/workflows/write-a-weekly-seo-report.md), record the source and scope with each result.
3. Read property-level totals for clicks and impressions. Query pages and queries separately to identify the largest contributors. Keep the property total from its own aggregate request. Tie probable drivers to dated observations such as page changes, impressions shifting, or CTR changing. Label possible explanations as hypotheses and attach one confirming check.
4. If visits or leads are part of the question, confirm the analytics property, Organic Search segment, and exact lead event. Keep visits, event counts, and booked jobs at their measured scope. For a booked-job question, follow the [lead-to-booking playbook](https://seotoolsforagents.com/playbooks/lead-to-booking.md) using approved references.
5. Deliver previous and current values, comparable differences where valid, the leading pages, coverage and one next action. For repeat work, use the [weekly setup guide](https://seotoolsforagents.com/connect#weekly-report) after the user reviews the first manual run and approves repeat settings.

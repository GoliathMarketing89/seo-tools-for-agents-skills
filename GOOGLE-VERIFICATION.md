# Google OAuth verification checklist

**29 December 2026 · Desktop dashboard and local MCP server · Testing**

The Windows pilot read both Google properties with one grant. The production app still needs separate configuration, public disclosures and review. A checked item records a test or observation. Repeat those checks on the actual production client before submission.

## 1. Google Cloud and identity

- [x] Confirm that the Google Cloud project owner also shows as a verified owner of seotoolsforagents.com in Search Console. Confirm support and developer contacts and the authorized domain.
- [x] Inspect the Desktop client, external test audience, approved pilot user and enabled Search Console, Analytics Admin and Analytics Data APIs. Confirm app name **SEO Tools for Agents**. The local MCP client has the AI agent designation.
- [x] Compare Data Access, the authorization URL and Google's live consent screen. The only sensitive scope is Analytics read access. Search Console read access is non-sensitive. The restricted list is empty.
- [ ] Keep this test project separate. Create the production project with the verified owner, contacts, authorized domain, APIs, scopes and desktop client. Keep the existing hosted preview client out of production. Never delete an active preview client just to pass review.
- [ ] Set the audience to External for customers. Check every production client, redirect and origin. Remove unused clients after confirming dependencies. Verify the brand name and any logo match the live site and are owned by the publisher. Ensure support and developer email are monitored.
- [ ] Provision the production desktop configuration outside the source tree using a managed install or documented secure setup. Current GitHub installs without a provisioned client require a Desktop JSON file. Prove the install works on a clean device without the pilot's Downloads folder. Never ship a user's grant.

## 2. Website and consent

- [x] The public [dashboard page](https://seotoolsforagents.com/private-seo-dashboard) explains the product, requires no login and links to [Privacy](https://seotoolsforagents.com/privacy-policy) and [Terms](https://seotoolsforagents.com/terms). Use this page as the application home page. The directory home page also links to it.
- [ ] Review the proposed disclosures with the operator. Confirm actual provider retention, allowed human access, support procedures, transfers, security controls, backups and deletion practices. Confirm any agent allowed to process Google data meets Limited Use requirements. Check training, review and sharing settings. Consent alone does not make every AI provider suitable.
- [ ] Publish the updated dashboard description, privacy and terms. The old directory policy omits local Google data. The separate [hosted disclosure](https://seotoolsforagents.com/connect/google/privacy) describes account sign-in, server storage and billing for the older service. Keep it distinct.
- [ ] Check all public links in a signed-out browser. Enter the exact dashboard URL and matching policy URL in Branding. Add the optional terms URL once updated. These fields were blank in Testing. Complete brand review, publish the verified branding within Google's validity window and recheck links on the actual consent screen.

## 3. Data handling and functional checks

- [x] Observe system-browser consent, local loopback return, verified site and property selection, initial reports and repeat live MCP refresh. The dashboard recovered from a query longer than 300 characters, retaining full text and both reporting periods.
- [x] Automated tests cover PKCE, stale callbacks, missing or extra scopes, property pinning, read-only tools, session disconnect, no tokens in report outputs, encrypted storage and revocation responses. The installer preserves unrelated MCP settings. A clean copy of an existing installation upgraded successfully.
- [x] The local changes require confirmation before agent access, explain retention and provider sharing, and distinguish workspace disconnect from revoking the entire Google project. Windows uses DPAPI. Other platforms require a secret-manager key. See [setup and recovery](GOOGLE.md).
- [ ] Ship and restart the reviewed build. Test a clean install, cancel, denied scope, missing property, different-property rejection, reconnect, expired token, restart, scheduled refresh and disconnection. Use a disposable test account for actual revocation. Confirm all affected workspaces lose access and no other client depends on that account. Verify deletion of a disposable workspace and independent agent history.
- [ ] Validate Mac and Linux secret-manager injection with a real agent and scheduler before supporting those systems. Migrate or remove legacy unencrypted grants. Check disk encryption, OS permissions and backups for reports and desktop configuration. Check release files, logs and screen recordings for credentials and unrelated customer data.
- [ ] Run both individual read tools inside each supported agent using approved test properties. The live dashboard tested the combined report tool. Individual tools and destructive recovery flows were exercised with fixtures.

## 4. Scope justifications for Google

**https://www.googleapis.com/auth/analytics.readonly**

The Connections screen lists accessible GA4 properties through Analytics Admin account summaries. The user selects one property. Analytics Data runReport returns aggregate sessions, engagement, acquisition channels, landing pages, devices, countries and key events for the selected dates. The dashboard compares organic performance with the preceding period. The approved local agent can investigate the same property. Public data and basic identity permissions cannot list properties or read these reports. No write or administration permissions are requested.

**https://www.googleapis.com/auth/webmasters.readonly**

Connections lists verified Search Console sites available to the account and filters them to the website being analyzed. The reporting server reads Search Analytics for the selected property to compare clicks, impressions, positions and click-through rates by query, page, date, country or device. These reports identify losses and SEO opportunities. Public page checks cannot provide private search performance. The app cannot submit URLs, change ownership or edit sites.

**Offline access** supports scheduled checks and subsequent user-requested reads without another sign-in. Google grants account-level read permissions. The local MCP server enforces the selected pair. Tokens remain outside the dashboard payload and the project folder.

## 5. Reviewer video and submission

1. Use a dedicated test account with only demonstration properties. Show the public product page, policy link, installation and Connections. Use the same client and branding being submitted. Show the client ID, never a client secret, authorization code, token, private property list or customer report.
2. Show the agent disclosure, user choice, Google account picker and complete consent screen in English, including both permission descriptions. Demonstrate every production OAuth client and authorization path.
3. Select the site and GA4 property. Load both periods. Explain which permission powers each visible metric. Show a query, a landing page, organic sessions, engagement and a key event.
4. Reopen the trusted project. Run `seo_google_status`, `seo_google_report`, `seo_search_console` and `seo_analytics`. Show a refresh, read-only limits and where the results go. Explain scheduled access.
5. Show local disconnect, revocation on the disposable account, failed reads after revocation and removal of saved data. Upload an unlisted YouTube walkthrough accessible to reviewers. Check the link while signed out.
6. Complete the production audience and publication steps in Google Auth Platform. In Verification Centre enter the requested scopes, justification, demo URL, test instructions and links. Submit only after all pending checks pass. Monitor developer email and answer reviewer questions. Verify the final consent screen and repeat the full flow before customer rollout.

## Google references

- [Verification requirements](https://support.google.com/cloud/answer/13464321?hl=en) and [sensitive scope review](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)
- [Data access and demonstration video](https://support.google.com/cloud/answer/15549135?hl=en)
- [OAuth policies](https://developers.google.com/identity/protocols/oauth2/policies) and [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy)
- [Desktop authorization](https://developers.google.com/identity/protocols/oauth2/native-app), [refresh token expiration](https://developers.google.com/identity/protocols/oauth2#expiration) and [project-wide revocation](https://developers.google.com/identity/protocols/oauth2/web-server#tokenrevoke)
- [Google Auth Platform Verification Centre](https://console.cloud.google.com/auth/verification)

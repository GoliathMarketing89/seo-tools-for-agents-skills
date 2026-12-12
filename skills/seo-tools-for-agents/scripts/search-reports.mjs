import {emptyTracking, pageChanges, today, windows} from "./tracking.mjs";

const number = n => n == null ? "—" : n.toLocaleString("en-US",{maximumFractionDigits:1});
const dateLabel = d => new Date(d).toLocaleDateString("en-US",{timeZone:"UTC",month:"short",day:"numeric",year:"numeric"});
const range = r => dateLabel(r.from) + " – " + dateLabel(r.through);
const delta = n => `<b class="${n>0?"gain":n<0?"loss":""}">${n>0?"+":""}${number(n)}</b>`;
function pair(now,then,position=false,showBase=true) {
  if (now == null) return "—";
  if (then == null) return number(now);
  const change = +(now-then).toFixed(1);
  const movement = position && change !== 0
    ? `<b class="${change<0?"gain":"loss"}">${change<0?"↑":"↓"} ${number(Math.abs(change))}</b>`
    : delta(change);
  return `${number(now)} <small>${movement}${showBase ? " from "+number(then) : ""}</small>`;
}
function table(title,headers,rows) {
  return `<div class="report-table" tabindex="0" role="region" aria-label="${title}"><table>
    <thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(row=>`<tr>${row.map((cell,i)=>`<td data-label="${headers[i]}">${cell}</td>`).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

export function searchReports({site,mode,address,evidence,previous,tracking=emptyTracking(),savedEdits=[]},esc,handoff) {
  const {keywords,sitewide,changes} = tracking;
  const current = evidence?.gsc, prior = previous?.gsc;
  const live = mode !== "snapshot";
  const dates = current ? range(evidence)+(prior ? ' <span class="versus">vs '+range(previous)+'</span>' : "") : "Waiting for Search Console data";
  const pageName = value => {
    const url = new URL(value);
    return esc((url.host===new URL(site.page).host ? "" : url.host) + url.pathname + url.search);
  };
  const refresh = mode==="google" ? "Refresh analytics to check for new data." : "Ask your agent to import the latest reports.";
  const action = (name,label,fields="",style="secondary")=>live ?
    `<form data-tracking="${name}">${fields}<button class="${style}" type="submit">${label}</button></form>` : "";
  const hidden = (name,value)=>`<input type="hidden" name="${name}" value="${esc(value)}">`;
  const watch = action("watch","Track keyword",`<label>Search term<input required maxlength="100" name="keyword" placeholder="e.g. roof repair toronto"></label>`,"");
  const keywordRows = keywords.map(q=>{
    const find = report => report?.queries?.find(r=>r.query.toLowerCase()===q);
    const now=find(current), before=find(prior);
    return [esc(q),pair(now?.position,before?.position,true),pair(now?.clicks,before?.clicks),
      pair(now?.impressions,before?.impressions),...(live?[action("unwatch","Stop tracking",hidden("keyword",q),"quiet")]:[])];
  });
  const watchlist = `<p class="sub">Track up to 25 search terms across your verified property. A lower average position number is better.</p>
    ${watch}
    ${keywords.length ? table("Tracked search terms",["Keyword","Avg. position","Clicks","Impressions",...(live?["Manage"]:[])],keywordRows) : ""}
    <p class="note">${keywords.length ? "A dash means there’s no reported value for that term. " : ""}${refresh}</p>`;

  function movers() {
    if (!sitewide) return `<p class="sub">Find the pages that gained or lost the most Google clicks. Enable page reports to include URLs across your verified Search Console property on refresh.</p>${action("enable","Enable page reports")}`;
    const disable = action("disable","Stop page reports","","quiet");
    if (!current?.pages || !prior?.pages) return `<p class="sub">We need page reports for two consecutive periods of the same length. ${refresh}</p>${disable}`;
    const {matched,unmatched} = pageChanges(current.pages,prior.pages);
    const group = (heading,list,field) => {
      const rows = list.slice(0,10).map(row=>{
        const edited=changes.find(c=>c.page===row.page && c.date>=previous.from && c.date<=evidence.through);
        return [`<a href="${esc(row.page)}" target="_blank" rel="noreferrer">${pageName(row.page)}</a>${edited ? ' <button class="quiet" data-view="changes">Edited</button>' : ""}`,
          number(row.before[field]),number(row[field]),delta(row.delta)];
      });
      return `<div><h3>${heading} <span>${number(list.length)}</span></h3>
        ${rows.length ? table(heading,["Page","Prior","Now","Change"],rows) : '<p class="sub">No matching pages moved in this direction.</p>'}</div>`;
    };
    const boards = ["clicks","impressions"].map(field=>{
      const {wins,losses} = pageChanges(current.pages,prior.pages,field);
      return `<div class="movers" data-board="${field}" ${field==="clicks"?"":"hidden"}>${group("Winners",wins,field)}${group("Losers",losses,field)}</div>`;
    });
    return `<div class="head"><p class="sub">Top 10 gains and losses across ${number(matched)} pages in both reports.${unmatched ? " Excluded "+number(unmatched)+" pages seen in only one period." : ""}</p>
      <label>Compare <select aria-label="Compare pages by"><option value="clicks">Clicks</option><option value="impressions">Impressions</option></select></label></div>
      ${boards.join("")}
      <p class="note">Search Console can omit URLs. Each period includes up to 25,000 reported pages.</p>${disable}`;
  }

  function changeCard(c) {
    const {before,after}=windows(c.date);
    const result = savedEdits.find(e=>e.date===c.date && e.page===c.page);
    const waiting = after.through > today();
    const overlap = changes.some(other=>other!==c && other.page===c.page && other.date>=before.from && other.date<=after.through);
    const metric = (name,field,isPosition)=>[name,number(result.before[field]),pair(result.after[field],result.before[field],isPosition,false)];
    return `<article class="edit"><div class="head"><div><h3>${esc(c.note)}</h3><p class="sub">${c.date} · ${pageName(c.page)}</p></div>
      ${live?`<details><summary>Remove</summary>${action("remove","Confirm removal",hidden("page",c.page)+hidden("date",c.date)+hidden("note",c.note))}</details>`:""}</div>
      <p class="note">Before · ${range(before)}<br>After · ${range(after)}</p>
      ${result ? table("Before and after",["Metric","Before","After"],[metric("Clicks","clicks"),metric("Impressions","impressions"),metric("Avg. position","position",true)]) :
        `<p class="pending">${waiting ? "Waiting for 28 days of data through "+after.through+"." : "Waiting for both finalized reports. "+refresh}</p>`}
      ${overlap?'<p class="note">Another edit falls within this comparison.</p>':""}</article>`;
  }
  const log = `<p class="sub">Compare the 28 days before and after a published edit. We skip the edit day. Other factors can also affect traffic.</p>
    ${action("log","Log change",`<label>Page URL<input type="url" name="page" value="${esc(site.page)}" required></label>
      <label>Published (Pacific time)<input type="date" name="date" max="${today()}" required></label>
      <label>What changed?<input name="note" maxlength="300" placeholder="Added Toronto to the title" required></label>`,"")}
    ${changes.map(changeCard).join("")}`;
  const prompt = "Follow the seo-tools-for-agents skill's LOCAL-SETUP.md in my existing project for "+site.page+". Read tracking.json. Use approved read-only Search Console access. Refresh my tracked queries, enabled page comparisons and eligible edits for the verified property. Compare two consecutive, complete 28-day windows. Import older then newer and render the dashboard. Leave unknown figures blank. Explain the biggest change and suggest a check. Ask before adding access or making changes.";
  const tabs = [["keywords","Keywords"],["pages","Winners & losers"],["changes","Change log"]];
  return `<section class="panel" id="reports"><div class="head"><div><h2>Search reports</h2><p class="sub">${dates}</p></div>
    <div class="switch" role="group" aria-label="Search reports">${tabs.map(([id,label],i)=>`<button type="button" data-view="${id}" aria-pressed="${i===0}">${label}</button>`).join("")}</div></div>
    <div data-report="keywords">${watchlist}</div><div data-report="pages" hidden>${movers()}</div><div data-report="changes" hidden>${log}</div>
    <p class="note" role="status"></p>
    ${live ? "" : `<a href="${esc(address)}#reports">Open live dashboard to edit tracking</a>`}
    ${mode!=="google" ? handoff(prompt,"Copy report instructions") : '<a href="#analytics">Go to refresh analytics</a>'}</section>`;
}

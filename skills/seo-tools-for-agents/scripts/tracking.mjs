const day = 86400000;
const date = ms => new Date(ms).toISOString().slice(0,10);
export const today = () => new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Los_Angeles"}).format(new Date());
const validDate = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) && date(Date.parse(d)) === d && d <= today();

export function windows(at) {
  const t = Date.parse(at);
  return {
    before:{from:date(t-28*day),through:date(t-day)},
    after:{from:date(t+day),through:date(t+28*day)}
  };
}

export function belongs(page,site) {
  try {
    const url = new URL(page);
    const property = site.searchConsoleProperty;
    if (!["https:","http:"].includes(url.protocol) || url.username || url.password || url.hash || url.href !== page) return false;
    if (!property) return url.origin === new URL(site.page).origin;
    if (!property.startsWith("sc-domain:")) return page.startsWith(property) && url.origin === new URL(property).origin;
    const domain = property.slice(10);
    return url.hostname === domain || url.hostname.endsWith("." + domain);
  } catch { return false; }
}

const shortText = (v,max) => typeof v === "string" && !!v.trim() && v.length <= max && !/[\x00-\x1f]/.test(v);
const key = entry => JSON.stringify([entry.page,entry.date]);
export const emptyTracking = () => ({keywords:[],sitewide:false,changes:[]});

export function checkTracking(state,site) {
  if (!Array.isArray(state?.keywords) || state.keywords.length > 25 ||
      state.keywords.some(q=>!shortText(q,100) || q !== q.trim().toLowerCase()) ||
      new Set(state.keywords).size !== state.keywords.length ||
      typeof state.sitewide !== "boolean" || !Array.isArray(state.changes) ||
      state.changes.some(c=>!c || !belongs(c.page,site) || !shortText(c.note,300) || !validDate(c.date)) ||
      new Set(state.changes.map(key)).size !== state.changes.length)
    throw Error("Check the keywords, URLs and dates in tracking.json.");
  return state;
}

export function updateTracking(state,site,input) {
  const next = structuredClone(state);
  const q = String(input.keyword ?? "").trim().toLowerCase();
  switch (input.action) {
    case "watch":
      if (!shortText(q,100)) throw Error("Enter a search term of up to 100 characters.");
      if (next.keywords.includes(q)) throw Error("You’re already tracking that keyword.");
      if (next.keywords.length >= 25) throw Error("Remove a keyword before adding another. You can track 25.");
      next.keywords.push(q);
      break;
    case "unwatch": next.keywords = next.keywords.filter(k=>k!==q); break;
    case "enable": case "disable": next.sitewide = input.action === "enable"; break;
    case "log": {
      if (!validDate(input.date)) throw Error("Choose a publication date up to today in Pacific time.");
      let page;
      try { page = new URL(input.page,site.page).href; } catch {}
      if (!input.page?.trim() || !belongs(page,site)) throw Error("Choose a page in this site's Search Console property.");
      if (!shortText(input.note,300)) throw Error("Describe the published change.");
      const item = {page,date:input.date,note:input.note.trim()};
      if (next.changes.some(c=>key(c)===key(item))) throw Error("A change is already logged for this page and day. Group same-day changes in one entry.");
      next.changes.unshift(item);
      next.changes.sort((a,b)=>b.date.localeCompare(a.date));
      break;
    }
    case "remove":
      next.changes = next.changes.filter(c=>key(c)!==key(input) || c.note !== input.note);
      break;
    default: throw Error("Unknown tracking action.");
  }
  return checkTracking(next,site);
}

function metrics(row) {
  return Number.isSafeInteger(row?.clicks) && row.clicks >= 0 &&
    Number.isSafeInteger(row.impressions) && row.impressions >= 0 &&
    (row.position == null || (Number.isFinite(row.position) && row.position >= 0));
}

export function validateBreakdowns(gsc,site) {
  for (const field of ["queries","pages"]) {
    const rows = gsc[field];
    if (rows === undefined) continue;
    if (!Array.isArray(rows) || rows.length > 25000 ||
      rows.some(row=>!metrics(row) || (field === "pages" ? !belongs(row.page,site) :
        !shortText(row.query,4096) || (row.fullQuery!==undefined && !shortText(row.fullQuery,4096)))) ||
      new Set(rows.map(row=>(field==="queries" ? row.query.toLowerCase() : row.page))).size !== rows.length)
      throw Error("Check Search Console " + field + " for invalid or duplicate rows.");
  }
  const edits = gsc.edits;
  if (edits !== undefined && (!Array.isArray(edits) ||
      edits.some(e=>{
        if (!e || !validDate(e.date) || !belongs(e.page,site)) return true;
        const ranges = windows(e.date);
        return ranges.after.through > today() || ["before","after"].some(part=>
          !metrics(e[part]) || e[part].from!==ranges[part].from || e[part].through!==ranges[part].through);
      }) || new Set(edits.map(key)).size!==edits.length))
    throw Error("Use two complete 28-day reports around the published change, excluding the edit day.");
}

export function pageChanges(current,previous,field="clicks") {
  const earlier = new Map(previous.map(row=>[row.page,row]));
  const matched = [];
  for (const row of current) {
    const before = earlier.get(row.page);
    if (before) matched.push({...row,before,delta:row[field]-before[field]});
  }
  return {
    wins:matched.filter(row=>row.delta>0).sort((a,b)=>b.delta-a.delta),
    losses:matched.filter(row=>row.delta<0).sort((a,b)=>a.delta-b.delta),
    matched:matched.length,unmatched:current.length+previous.length-2*matched.length
  };
}

export function mergeEdits(existing,incoming,tracking) {
  const entries = new Map([...existing,...incoming].map(item=>[key(item),item]));
  return tracking.changes.map(c=>entries.get(key(c))).filter(Boolean);
}

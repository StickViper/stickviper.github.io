/* Noa's Workbench: renders window.WB (written by tools/build.mjs). The two slideshows on the top screen (one per half,
   drawn once by SHOWS), then the wall, always shown first: Start here (the projects Noa leads with), the bench, the
   small games that play here, then two halves (what Noa
   made, how Noa builds with AI), every project a print on a pegboard, grouped into shelves, a clip, collage or drawing
   each, tap for details, Play where it runs as a web page; projects whose folder sits in Game Dev's Shelf wait at the
   end, set aside. A button at the wall's end opens the list: the table with
   group tabs, filters, sort on any column, a source note on every number, CSV export. Drawings come from drawn.js. */
(() => {
  const D = window.WB;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ROWS = D.rows, byId = Object.fromEntries(ROWS.map((r) => [r.id, r]));
  const KLABEL = { game: "Game", "mini-game": "Mini-game", mod: "Game mod", tool: "Tool", skill: "Claude skill", setup: "Claude setup", "chat-page": "Interactive page", experiment: "Experiment", idea: "Idea" };
  const kindName = (k) => KLABEL[k] || k;
  const nm = (r) => r.short || r.name; // one name everywhere: tape, drawer, list
  const BUILT = new Date(D.built);
  // the newest source date, in Noa's own time zone (the build time is UTC and can read as the next day)
  const asOf = Object.values(D.sources).map((s) => s.at).filter(Boolean).sort().at(-1);
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = (iso) => { if (!iso) return ""; const [y, m, d] = iso.split("-").map(Number); return y === BUILT.getFullYear() ? `${MON[m - 1]} ${d}` : `${MON[m - 1]} ${y}`; };
  const longDay = (iso) => { if (!iso) return ""; const [y, m, d] = iso.split("-").map(Number); return `${MON[m - 1]} ${d}, ${y}`; };
  const ageDays = (iso) => iso ? Math.round((BUILT - new Date(iso + "T12:00:00")) / 864e5) : null;

  // Where a project stands is worked out by the build from when it was last worked on (tools/standing.mjs), in this
  // order everywhere: what is being worked on now, what is waiting, what is finished, what is only an idea, what was
  // retired. Active means worked on in the last ACTIVE_DAYS days as of the page's facts.
  const STATUS = [["active", "Active"], ["paused", "Paused"], ["done", "Done"], ["idea", "Idea"], ["retired", "Retired"]];
  const SNAME = Object.fromEntries(STATUS), SRANK = Object.fromEntries(STATUS.map(([k], i) => [k, i]));
  const ACTIVE_DAYS = D.activeDays || 21;
  // Data written by a build from before Nov 24 carries no `activeDays`: its dates may come from chat files and its
  // standings are the inventory's old labels. The page then shows no stamps and keeps its old order, so a refresh run
  // from an older checkout can't put wrong dates on show.
  const DATED = D.activeDays != null;
  const weeks = (d) => (d % 7 ? `${d} days` : `${["", "one", "two", "three", "four", "five", "six"][d / 7] || d / 7} week${d === 7 ? "" : "s"}`);
  const STATUS_NOTE = { active: `worked on in the last ${weeks(ACTIVE_DAYS)}`, paused: "unfinished, and not worked on lately", done: "finished, and left as it is", idea: "nothing built yet", retired: "put away" };
  // the only numbers the page shows; each says something about the work itself. "Last worked on" is the last time the
  // work itself changed. A row with nothing made (an idea, a setup effort that lives on its board) carries the last time
  // Noa talked or decided about it instead, and is labelled so. "Days worked" counts the days on which the work changed
  // (many saved versions on one day are one day); since Dec 1 it stands where saved versions did, since projects save
  // at different paces. An old idea built much later shows both "First noted" and "Work began" (DESIGN.md, Worth).
  const FACT = { started: "Started", began: "Work began", last: "Last worked on", days: "Days worked", built: "Built with" };
  const factName = (r, k) => (k === "last" && (r.f.last?.talk || r.status === "idea") ? "Last touched" : k === "started" && r.f.began ? "First noted" : FACT[k]);
  // "23 days", "1 day", "at least 4 days" where a source forgets (a claude.ai page keeps only its last update)
  const daysText = (r) => { const f = r.f.days; return f ? `${f.floor ? "at least " : ""}${f.v} day${f.v === 1 ? "" : "s"}` : ""; };
  const ACT = [["week", "This week"], ["month", "This month"], ["older", "Older"], ["none", "No date"]];
  // a date that is only talk (a chat or a board answer, nothing made) is no date for "Last worked on"
  const actOf = (r) => { const a = DATED && r.f.last?.talk ? null : ageDays(r.f.last?.v); return a == null ? "none" : a <= 7 ? "week" : a <= 31 ? "month" : "older"; };
  const builtOf = (r) => (r.f.built?.v || "").split(", ").filter(Boolean);

  /* ── state ── */
  const SORTS = [["featured", "Featured"], ["last", "Last worked on"], ["started", "Started"], ["days", "Days worked"], ["name", "Name"]];
  // the page always opens on the wall; the list is one tap away at the wall's end
  const S = { q: "", kind: "all", f: { status: new Set(), built: new Set(), act: new Set() }, sort: "featured", dir: -1, view: "wall" };
  // Shelves on the wall and groups in the list are the same thing. A row's kind picks its shelf unless curated.json
  // gives it a `shelf`; the setup shelf comes last so the works carry the page. A shelf's line says what it holds,
  // where its name alone may not. Projects whose folder sits in Game Dev's Shelf (parked or retired) are set aside
  // at the very end, as small cards.
  const SHELVES = [["games", "Games", ["game", "mini-game"], ""],
    ["mods", "Mods & remakes", ["mod"], "Changes to games other people made, and one old game rebuilt."],
    ["apps", "Apps & tools", ["tool"], ""],
    ["pages", "Interactive pages", ["chat-page"], "Web pages to explore, each made in a conversation with Claude."],
    ["ideas", "Sketches & ideas", ["experiment", "idea"], "Early ideas and small experiments."],
    ["claude", "How Noa works with Claude", ["skill", "setup"], "Tools Noa built for working with Claude."],
    ["aside", "Set aside", [], "Finished, retired or put away for now."]];
  // a kind no shelf names goes with the sketches, so a new kind never drops off the wall
  SHELVES[4][2].push(...new Set(ROWS.map((r) => r.kind).filter((k) => !SHELVES.some(([, , ks]) => ks.includes(k)))));
  const shelfOf = (r) => r.shelved ? "aside" : r.shelf || SHELVES.find(([, , ks]) => ks.includes(r.kind))[0];
  const SHELF_TITLE = Object.fromEntries(SHELVES.map(([s, t]) => [s, t]));
  // The wall opens on two halves (Noa's call, own-site board D2: "Two doors"): what Noa made, and how Noa builds with
  // AI. The two slideshows under the title link to them (they replaced the two picture doors on Dec 2); the AI half's
  // heading stands in for its one shelf's tape. Set-aside projects stay after both halves.
  const HALVES = [["made", "What Noa made", "Games, game mods and pages to explore.", ["games", "mods", "apps", "pages", "ideas"]],
    ["ai", "How Noa builds with AI", "The tools Noa made to work with Claude.", ["claude"],
      "Working with an AI assistant every day brings its own chores: answering its questions, keeping track of what it changed, staying within the usage limit. These are the tools Noa built for them."]];
  // a shelf no half names goes with the works, so it never drops off the wall
  SHELVES.forEach(([s]) => { if (s !== "aside" && !HALVES.some(([, , , ss]) => ss.includes(s))) HALVES[0][3].push(s); });
  // one colour per shelf: its tapes, its dot in the list and its drawer
  const SHELF_KIND = { games: "game", mods: "mod", apps: "tool", pages: "chat-page", ideas: "idea", claude: "skill", aside: "setup" };
  const kc = (r) => "k-" + SHELF_KIND[shelfOf(r)];
  const SIZE = { xl: 0, l: 1, m: 2, s: 3, xs: 4 };
  const val = (r, k) => {
    if (k === "name") return nm(r).toLowerCase();
    // the list's Started column shows when the work began, where that is much later than the first note
    const f = k === "started" && r.f.began ? r.f.began : r.f[k]; return f ? f.v : null;
  };
  // Current work first, so nothing old sits among it: where it stands, then Noa's own order, then the newest work.
  // (Before Nov 24 Noa's order came first, and a paused project could lead the active ones.)
  function featuredCmp(a, b) {
    if (!DATED) return (a.focus ?? 1e9) - (b.focus ?? 1e9) || SRANK[a.status] - SRANK[b.status] || (b.f.last?.v || "").localeCompare(a.f.last?.v || "") || a.name.localeCompare(b.name);
    return SRANK[a.status] - SRANK[b.status] || (a.focus ?? 1e9) - (b.focus ?? 1e9) || (b.f.last?.v || "").localeCompare(a.f.last?.v || "") || a.name.localeCompare(b.name);
  }
  function sortList(list) {
    let out;
    if (S.sort === "featured") out = [...list].sort(featuredCmp);
    else out = [...list].sort((a, b) => {
      const x = val(a, S.sort), y = val(b, S.sort);
      if (x == null && y == null) return featuredCmp(a, b);
      if (x == null) return 1; if (y == null) return -1;
      const c = typeof x === "string" ? x.localeCompare(y) : x - y;
      return (S.sort === "name" ? -S.dir : S.dir) * -c || featuredCmp(a, b);
    });
    // a part sits right under its project when both are shown
    const kids = out.filter((r) => r.partOf && out.some((p) => p.id === r.partOf));
    const rest = out.filter((r) => !kids.includes(r));
    kids.forEach((k) => { const i = rest.findIndex((p) => p.id === k.partOf); rest.splice(i + 1, 0, k); });
    return rest;
  }
  const text = (r) => [nm(r), r.name, r.tag, r.line, r.stage, kindName(r.kind), SHELF_TITLE[shelfOf(r)], SNAME[r.status], r.f.built?.v].join(" ").toLowerCase();
  const passQ = (r) => !S.q || S.q.toLowerCase().split(/\s+/).filter(Boolean).every((t) => text(r).includes(t));
  const passF = (r, skip) => (skip === "status" || !S.f.status.size || S.f.status.has(r.status))
    && (skip === "built" || !S.f.built.size || builtOf(r).some((b) => S.f.built.has(b)))
    && (skip === "act" || !S.f.act.size || S.f.act.has(actOf(r)));
  const passK = (r) => S.kind === "all" || shelfOf(r) === S.kind;
  function compute() { return sortList(ROWS.filter((r) => passQ(r) && passF(r) && passK(r))); }

  /* ── facts with sources ── */
  const SRC = [];
  function fx(r, k, shown) {
    const f = r.f[k];
    if (!f) return '<span class="nil" aria-label="no data">·</span>';
    SRC.push({ label: factName(r, k), v: f.v, src: f.src, at: f.at, name: r.name });
    return `<button type="button" class="fx" data-src="${SRC.length - 1}" title="${esc(`${factName(r, k)}: ${f.src} · as of ${longDay(f.at)}`)}">${esc(shown ?? f.v)}</button>`;
  }
  const pill = (s, label) => `<span class="pill s-${s}" title="${esc(`${SNAME[s] || s}: ${STATUS_NOTE[s] || ""}`)}"><i></i>${esc(label || SNAME[s] || s)}</span>`;
  // the stamp under a print's caption: where it stands and when it was last worked on, so an old project never reads
  // as a current one. An idea carries the day it was first noted, and how far it was thought through when that is
  // known ("Idea · a passing thought", "Idea · sketched out by Claude", "Idea · worked out together"; the build passes
  // the words). The date is a fact; tapping it shows its source.
  const standingText = (r) => (SNAME[r.status] || r.status) + (r.status === "idea" && r.thought ? ` · ${r.thought}` : "");
  const stamp = (r) => {
    if (!DATED) return "";
    const k = r.status === "idea" && r.f.started ? "started" : r.f.last ? "last" : null;
    return `<span class="when s-${r.status}"><i></i>${esc(standingText(r))}${k ? ` · ${fx(r, k, day(r.f[k].v))}` : ""}</span>`;
  };

  /* ── when the work happens: Noa's exception to "Signal only" (pitches board P1, "Counted at refresh"). Noa and
     Claude apart: Noa's side is the messages Noa typed to Claude, Claude's the saved versions Claude made. An hours
     dial (Noa's hours point out from the ring, Claude's point in, night shaded), the busiest weekday and the longest
     run of days in a row, all recounted at each refresh. ── */
  const WDAY = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
  const hourName = (h) => (h === 0 ? "midnight" : h === 12 ? "noon" : h < 12 ? `${h} AM` : `${h - 12} PM`);
  function habitsHTML() {
    const H = D.stats;
    if (!H || !H.noa || !H.claude) return "";
    const sides = [["noa", "Noa", "messages Noa typed to Claude", H.noa], ["claude", "Claude", "saved versions Claude made", H.claude]];
    const hx = (label, v, s, shown) => {
      SRC.push({ label, v, src: s.src, at: H.at });
      return `<button type="button" class="fx" data-src="${SRC.length - 1}" title="${esc(`${label}: ${s.src} · as of ${longDay(H.at)}`)}">${esc(shown ?? v)}</button>`;
    };
    const share = (s, a) => a.map((x) => x / Math.max(1, s.n));
    const top = (a) => a.indexOf(Math.max(...a));
    // the dial: midnight at the top, noon at the bottom, one wedge per hour, both sides on one scale (share of each side's own total)
    const C = 130, R0 = 66, OUT = 48, IN = 44, f1 = (n) => Math.round(n * 10) / 10;
    const pt = (r, a) => `${f1(C + r * Math.cos(a))} ${f1(C + r * Math.sin(a))}`;
    const ang = (h) => (h / 24) * 2 * Math.PI - Math.PI / 2;
    const sector = (r1, r2, a1, a2) => `M${pt(r2, a1)}A${r2} ${r2} 0 ${a2 - a1 > Math.PI ? 1 : 0} 1 ${pt(r2, a2)}L${pt(r1, a2)}A${r1} ${r1} 0 ${a2 - a1 > Math.PI ? 1 : 0} 0 ${pt(r1, a1)}Z`;
    const hs = { noa: share(H.noa, H.noa.hours), claude: share(H.claude, H.claude.hours) };
    const hmax = Math.max(...hs.noa, ...hs.claude);
    let wedges = "";
    for (let h = 0; h < 24; h++) {
      const a1 = ang(h) + 0.025, a2 = ang(h + 1) - 0.025;
      if (hs.noa[h]) wedges += `<path class="d-noa" d="${sector(R0 + 1.5, R0 + 1.5 + Math.max(1.5, (hs.noa[h] / hmax) * OUT), a1, a2)}"/>`;
      if (hs.claude[h]) wedges += `<path class="d-cl" d="${sector(R0 - 1.5 - Math.max(1.5, (hs.claude[h] / hmax) * IN), R0 - 1.5, a1, a2)}"/>`;
    }
    const lab = (h, text, r = 121) => { const [x, y] = pt(r, ang(h)).split(" "); return `<text x="${x}" y="${+y + 4}">${text}</text>`; };
    const dial = `<svg class="dial" viewBox="0 0 260 262" role="img" aria-label="${esc(`A 24-hour dial. Noa is busiest around ${hourName(top(H.noa.hours))}, Claude around ${hourName(top(H.claude.hours))}.`)}">
      <path class="d-night" d="${sector(R0 - IN - 6, R0 + OUT + 6, ang(22), ang(30))}"/>
      <circle class="d-ring" cx="${C}" cy="${C}" r="${R0}"/>${wedges}
      ${[0, 6, 12, 18].map((h) => `<path class="d-tick" d="M${pt(R0 - 4, ang(h))}L${pt(R0 + 4, ang(h))}"/>`).join("")}
      <g class="d-lab">${lab(0, "midnight", 123)}${lab(6, "6 AM", 117)}${lab(12, "noon", 123)}${lab(18, "6 PM", 117)}</g>
      <g class="d-lab d-moon">${lab(3, "night", 126)}</g></svg>`;
    // weekdays: two bars a day on one scale, Noa's then Claude's
    const ds = { noa: share(H.noa, H.noa.days), claude: share(H.claude, H.claude.days) };
    const dmax = Math.max(...ds.noa, ...ds.claude);
    const wk = `<div class="wk" aria-hidden="true">${WDAY.map((d, i) => `<span><i class="c-noa" style="height:${Math.max(2, Math.round((ds.noa[i] / dmax) * 100))}%"></i><i class="c-cl" style="height:${Math.max(2, Math.round((ds.claude[i] / dmax) * 100))}%"></i><b>${d.slice(0, 3)}</b></span>`).join("")}</div>`;
    const busy = sides.map(([k, name, , s]) => `<p><b>${name}:</b> ${hx(`${name}'s busiest day`, WDAY[top(s.days)], s)}, with ${Math.round((100 * Math.max(...s.days)) / s.n)}% of the ${k === "noa" ? "messages" : "saved versions"}.</p>`).join("");
    const runs = sides.map(([k, name, , s]) => {
      const n = s.run?.n || 0;
      return `<div class="run-s"><p><b>${name}:</b> ${hx(`${name}'s longest run`, `${n} days in a row`, s)}, ${esc(day(s.run.from))} to ${esc(day(s.run.to))}.</p>
        <div class="run c-${k === "noa" ? "noa" : "cl"}" aria-hidden="true">${"<i></i>".repeat(Math.min(n, 40))}</div></div>`;
    }).join("");
    const hours = sides.map(([k, name, , s]) => `<p><b>${name}:</b> busiest around ${hx(`${name}'s busiest hour`, hourName(top(s.hours)), s)}.</p>`).join("");
    return `<details class="shelf habits fold">
      <summary>When the work happens</summary>
      <p class="shelf-b">Noa and Claude counted apart, again at each refresh. Times are Noa's own.</p>
      <div class="hab">
        <p class="hab-key"><span><i class="c-noa"></i><b>Noa</b>: ${hx("Noa's messages", H.noa.n, H.noa, `${H.noa.n} messages`)} typed to Claude since ${esc(longDay(H.noa.from))}</span>
          <span><i class="c-cl"></i><b>Claude</b>: ${hx("Claude's saved versions", H.claude.n, H.claude, `${H.claude.n} saved versions`)} made since ${esc(longDay(H.claude.from))}</span></p>
        <div class="hab-p"><h3>Hours of the day</h3>${dial}<p class="hab-how">Noa's hours point out from the ring, Claude's point in.</p>${hours}</div>
        <div class="hab-p"><h3>Busiest day</h3>${wk}${busy}</div>
        <div class="hab-p"><h3>Longest run</h3>${runs}</div>
      </div></details>`;
  }

  /* ── subtitle, group tabs, rail ── */
  const subtitle = () => {
    const tries = ROWS.filter((r) => r.play).length, ideas = ROWS.filter((r) => r.status === "idea").length;
    $("#sub").textContent = `Games, tools and explainer pages Noa has made with Claude, an AI assistant. ${tries} can be tried right here, ${ideas} are still only ideas, and the rest fall somewhere between. Tap any ${S.view === "table" ? "row" : "picture"} to see more about it.`;
  };
  function kinds() {
    const base = ROWS.filter((r) => passQ(r) && passF(r));
    const n = (s) => base.filter((r) => s === "all" || shelfOf(r) === s).length;
    $("#kinds").innerHTML = [["all", "All"], ...SHELVES.filter(([s]) => ROWS.some((r) => shelfOf(r) === s))]
      .map(([s, l]) => `<button type="button" class="${s === "all" ? "" : "k-" + SHELF_KIND[s]}" data-kind="${s}" aria-pressed="${S.kind === s}">${s !== "all" ? '<span class="dot"></span>' : ""}${esc(l)} <span class="n">${n(s)}</span></button>`).join("");
  }
  function rail() {
    const facet = (key, title, opts, get) => {
      const base = ROWS.filter((r) => passQ(r) && passK(r) && passF(r, key));
      return `<div class="facet"><h3>${title}</h3>${opts.map(([v, l]) => {
        const c = base.filter((r) => get(r).includes(v)).length;
        return `<label class="${c ? "" : "zero"}"><input type="checkbox" data-f="${key}" value="${esc(v)}"${S.f[key].has(v) ? " checked" : ""}>${esc(l)}<span class="n">${c}</span></label>`;
      }).join("")}</div>`;
    };
    const builts = [...new Set(ROWS.flatMap(builtOf))].sort();
    $("#rail").innerHTML = facet("status", "Status", STATUS.filter(([s]) => ROWS.some((r) => r.status === s)), (r) => [r.status]).replace(/<\/div>$/, DATED ? `<p class="facet-n">Active means ${STATUS_NOTE.active}, as of ${day(D.asOf || asOf)}.</p></div>` : "</div>")
      + facet("act", "Last worked on", ACT, (r) => [actOf(r)])
      + facet("built", "Built with", builts.map((b) => [b, b]), builtOf);
  }
  function active() {
    const chips = [];
    if (S.q) chips.push(["q", "", `“${S.q}”`]);
    for (const k of ["status", "act", "built"]) for (const v of S.f[k]) chips.push([k, v, k === "status" ? SNAME[v] : k === "act" ? Object.fromEntries(ACT)[v] : v]);
    $("#active").innerHTML = chips.map(([k, v, l]) => `<button type="button" class="chip" data-clear="${k}" data-v="${esc(v)}" aria-label="Remove filter ${esc(l)}">${esc(l)}</button>`).join("");
  }

  /* ── pictures ── */
  // a clip starts as its one-frame poster; startReel swaps in the sprite sheet once the print nears the screen.
  // `focus` (0 top to 1 bottom) picks which part of a clip taller than its print stays in view; the default is the middle.
  const reelHTML = (base, o = {}) => {
    const m = D.reels[base]; if (!m) return "";
    const focus = o.focus != null ? `;top:${+o.focus * 100}%;transform:translateY(${-o.focus * 100}%)` : "";
    // an animated clip is an image: its poster first, the moving version once it nears the screen
    // a clip set on the print's bottom edge (`focus` 1) is marked, so a print taller than the clip can fade its top
    // edge into the print's own colour (Start here's shared shape)
    if (m.anim) return `<img class="reel anim${+o.focus === 1 ? " stand" : ""}" data-reel="${esc(base)}" src="${esc(m.poster)}" alt="" style="aspect-ratio:${m.w} / ${m.h}${focus}">`;
    const poster = m.poster ? `;background-image:url('${esc(m.poster)}');background-size:100% 100%` : "";
    return `<div class="reel" data-reel="${esc(base)}" data-fps="${o.fps || m.fps || 10}" data-still="${o.still ?? m.still ?? 0}"${o.terrarium ? ' data-terr="1"' : ""} style="aspect-ratio:${m.w} / ${m.h}${poster}${focus}"></div>`;
  };
  function media(r, big) {
    const p = r.pic;
    if (!p) return { ar: "4/3", bg: "#fffdf8", html: `<div class="spec"><small>${esc(kindName(r.kind))} · ${esc(SNAME[r.status] || "")}</small><b>${esc(nm(r))}</b><small>${esc(r.f.built?.v || (r.f.days ? daysText(r) + " worked" : ""))}</small></div>` };
    const ar = p.ar || "4/3", bg = p.bg || "#111";
    if (p.img) return { ar, bg, html: `<img src="${esc(p.img)}" alt="" loading="lazy"${p.pos === "top" ? ' class="top"' : p.fit === "contain" ? ' class="contain"' : ""}>` };
    if (p.trio) return { ar, bg, html: `<div class="trio">${p.trio.map((s) => `<img src="${esc(s)}" alt="" loading="lazy">`).join("")}</div>` };
    if (p.reel) return { ar, bg, html: reelHTML(p.reel, p) + (p.terrarium ? `<span class="stamp">${esc(terrStamp(D.reels[p.reel]?.labels?.[p.still ?? D.reels[p.reel]?.still ?? 0])[0])}</span>` : "") };
    // collage items are a path, or {src, x, y, w, r, z} placed by hand (layout "free": each keeps its own shape)
    if (p.collage) return { ar, bg, html: `<div class="collage c-${esc(p.layout || "fan")}">${p.collage.map((c, i) => typeof c === "string"
      ? `<span style="--i:${i}"><img src="${esc(c)}" alt="" loading="lazy"></span>`
      : `<span style="left:${+c.x}%;top:${+c.y}%;width:${+c.w}%;transform:rotate(${+c.r || 0}deg);z-index:${+c.z || i}${c.pad === 0 ? ";padding:0" : ""}"><img src="${esc(c.src)}" alt="" loading="lazy"${c.px ? ' class="px"' : ""}></span>`).join("")}</div>` };
    if (p.drawn && window.WB_DRAWN && window.WB_DRAWN[p.drawn]) return { ar, bg, html: `<div class="draw">${window.WB_DRAWN[p.drawn]}</div>` };
    if (p.drawn === "card") return { ar, bg, html: '<div class="card"><div><b>Example card: which way next?</b><i class="pick">Option A, Claude’s pick</i><i>Option B</i><i>Neither</i></div></div>' };
    if (p.drawn === "tags") return { ar, bg, html: `<div class="tags">${(p.tags || []).map((t) => `<span>${esc(t)}</span>`).join("")}</div>` };
    if (p.drawn === "sheet") return { ar, bg, html: '<div class="sheet"><i><b></b></i><i><b></b></i><i class="dup"><b></b></i><i class="dup"><b></b></i><i><b></b></i><i><b></b></i></div>' };
    return { ar, bg, html: "" };
  }
  // a row's own page, opened in a new tab by a button labelled in words (curated `open`: Everything is Everything's catalog)
  const openA = (r, cls) => `<a class="${cls}" href="${esc(r.open.url)}" target="_blank" rel="noopener" aria-label="${esc(`${r.open.label}, ${nm(r)}, in a new tab`)}">${esc(r.open.label)}<span aria-hidden="true"> ↗</span></a>`;
  // the buttons under a print's caption: on a Start here print its Play and its own page, on a shelf print only its
  // own page (a shelf print's Play sits on its picture)
  const goHTML = (r, lead) => {
    const b = (lead && r.play ? `<button type="button" class="go" data-play="${r.id}" aria-label="Play ${esc(nm(r))}"><i aria-hidden="true"></i>Play</button>` : "") + (r.open ? openA(r, "go") : "");
    return b ? `<div class="gos">${b}</div>` : "";
  };
  // `big` is the drawer's copy of the picture; `lead` a Start here print, large, with its buttons under the caption
  function printHTML(r, i, big, lead) {
    const m = media(r);
    return `<div class="print ${big ? "" : lead ? "lead" : r.size}${!big && !lead && r.pic?.tall ? " tall" : ""} ${kc(r)}">
      <button type="button" class="p" data-open="${r.id}"  aria-label="${esc(nm(r))}: ${esc(r.line || "")}">
        <div class="mbox" style="--ar:${m.ar};--bg:${m.bg}">${m.html}</div>
        ${r.tuck && !big ? `<span class="tuck"><img src="${esc(r.tuck)}" alt="" loading="lazy"></span>` : ""}
      </button>
      ${r.play && !big && !lead ? `<button type="button" class="playb" data-play="${r.id}" aria-label="Play ${esc(nm(r))}"><i aria-hidden="true"></i>Play</button>` : ""}
      ${big ? "" : `<div class="cap"><span class="tape">${esc(nm(r))}</span><span class="pencil">${esc(r.tag || kindName(r.kind))}</span>${stamp(r)}</div>${goHTML(r, lead)}`}
    </div>`;
  }
  // the bench: above the wall, the projects worked on most recently, newest first, each with its date (Noa's call,
  // own-site board C2: three of them). Set-aside projects and the Workbench itself stay off it. The date is a fact,
  // so tapping it shows its source; tapping anywhere else on the card opens the drawer (the name's button covers it).
  // Since Nov 20 it takes only projects from the "What Noa made" half, one per shelf, so a first-time visitor meets
  // the work before the tools around it (the visitor read found three Claude tools there; NOW.md, Nov 19). Start
  // here's projects stay off it, so no project shows twice. Since Nov 24 only active projects sit on it (worked on in
  // the last ACTIVE_DAYS days, by a change to the work itself), so the bench is empty rather than wrong when nothing moved.
  const BENCH_N = 3;
  const benchRows = (featured, lead) => {
    const taken = new Set();
    return ROWS.filter((r) => r.f.last?.v && !r.f.last.talk && (!DATED || r.status === "active") && !r.shelved && r.id !== "workbench" && !lead.has(r.id) && HALVES[0][3].includes(shelfOf(r)))
      .sort((a, b) => b.f.last.v.localeCompare(a.f.last.v) || featured.get(a.id) - featured.get(b.id))
      .filter((r) => !taken.has(shelfOf(r)) && taken.add(shelfOf(r))).slice(0, BENCH_N);
  };
  const benchHTML = (r) => `<div class="bench-c ${kc(r)}">${thumb(r)}<span class="bin-t">
      <button type="button" class="bench-o" data-open="${r.id}" aria-label="${esc(nm(r))}: ${esc(r.line || "")}">${esc(nm(r))}</button>
      <span>${esc(r.tag || kindName(r.kind))}</span>
      <span class="bench-d">Worked on ${fx(r, "last", day(r.f.last.v))}</span></span></div>`;
  // a bin: the small form for the weakest projects, a thumbnail, its name and what it is; tap opens the drawer
  // a bin whose project plays gets a Play button at its right end, beside the bin's own button (Play board A3)
  const binHTML = (r) => {
    const b = `<button type="button" class="bin ${kc(r)}" data-open="${r.id}" aria-label="${esc(nm(r))}: ${esc(r.line || "")}">${thumb(r)}<span class="bin-t"><b>${esc(nm(r))}</b><span>${esc(r.tag || kindName(r.kind))}</span></span></button>`;
    return r.play ? `<div class="binw">${b}<button type="button" class="bin-play" data-play="${r.id}" aria-label="Play ${esc(nm(r))}"><i aria-hidden="true"></i>Play</button></div>` : b;
  };
  function thumb(r) {
    const p = r.pic || {};
    let inner = `<span class="glyph">${esc(r.name.replace(/^the /i, "")[0])}</span>`;
    if (p.img) inner = `<img src="${esc(p.img)}" alt="" loading="lazy"${p.fit === "contain" ? ' style="object-fit:contain;background:#f2f0ea"' : p.pos === "top" ? ' style="object-position:top"' : ""}>`;
    else if (p.trio) inner = `<img src="${esc(p.trio[0])}" alt="" loading="lazy">`;
    else if (p.collage) inner = `<img src="${esc(p.collage[0].src || p.collage[0])}" alt="" loading="lazy">`;
    else if (p.drawn && window.WB_DRAWN && window.WB_DRAWN[p.drawn]) inner = `<span class="draw">${window.WB_DRAWN[p.drawn]}</span>`;
    else if (p.reel && D.reels[p.reel]?.poster) inner = `<img src="${esc(D.reels[p.reel].poster)}" alt="" loading="lazy">`;
    else if (p.reel) { const m = D.reels[p.reel], rows = Math.ceil(m.frames / m.cols), i = p.still ?? m.still ?? 0;
      inner = `<span class="still" style="background-image:url('${esc(m.src)}');background-size:${m.cols * 100}% ${rows * 100}%;background-position:${(i % m.cols) / (m.cols - 1) * 100}% ${rows > 1 ? Math.floor(i / m.cols) / (rows - 1) * 100 : 0}%"></span>`; }
    return `<div class="thumb k-${r.kind}">${inner}</div>`;
  }

  /* ── clips. Most are animated WebP images that swap in for their poster when the print comes within 600px of the
     screen. The labelled ones (Terrarium's years) are flipbooks: sprite sheets stepped with background-position,
     loaded the same way and played only while on screen. With reduced motion the poster stays and nothing loads. ── */
  const sheets = {};
  // the fire clip's labels are codes; newer clips label each frame in plain words, shown as is
  const terrStamp = (l) => !l || l === "before" ? ["Before the fire", false] : l === "fire" ? ["Fire, in seconds", true] : l === "after:0" ? ["Fire out", false] : l.startsWith("after:") ? ["+" + l.split(":")[1] + ",000 years", false] : [l, false];
  const terrDelay = (l, last) => last ? 1800 : ({ before: 170, fire: 85, "after:0": 320 })[l] || 140;
  // one tab-visibility handler for every clip; clips whose print left the page are dropped here
  const playing = new Set();
  document.addEventListener("visibilitychange", () => {
    for (const c of playing) {
      if (!c.el.isConnected) { c.off(); playing.delete(c); continue; }
      document.hidden ? c.off() : c.seen && c.on();
    }
  });
  // drawings with SMIL motion hold still under reduced motion (their CSS motion is stopped in style.css)
  const calm = (root) => { if (reduced) $$(".draw svg", root).forEach((g) => g.pauseAnimations && g.pauseAnimations()); };
  function startReel(el) {
    if (el.dataset.on) return; el.dataset.on = 1;
    const m = D.reels[el.dataset.reel]; if (!m) return;
    // an animated image: the browser plays it, one frame in memory at a time, and stops it off screen by itself
    if (m.anim) {
      if (reduced) return;
      const near = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; near.disconnect(); if (el.isConnected) el.src = m.anim; }, { rootMargin: "600px" });
      near.observe(el);
      return;
    }
    const rows = Math.ceil(m.frames / m.cols), terr = !!el.dataset.terr, stamp = el.parentElement.querySelector(".stamp");
    if (reduced && m.poster) return;
    el.style.aspectRatio = `${m.w} / ${m.h}`;
    const show = (i) => {
      el.style.backgroundPosition = `${(i % m.cols) / (m.cols - 1) * 100}% ${rows > 1 ? Math.floor(i / m.cols) / (rows - 1) * 100 : 0}%`;
      if (terr && stamp) { const [t, hot] = terrStamp(m.labels?.[i]); stamp.textContent = t; stamp.classList.toggle("hot", hot); }
    };
    const go = () => {
      if (!el.isConnected) return;
      el.style.backgroundImage = `url('${m.src}')`;
      el.style.backgroundSize = `${m.cols * 100}% ${rows * 100}%`;
      if (reduced) return show(+el.dataset.still || 0);
      let i = 0, timer = null;
      const c = { seen: false }, drop = () => { c.off(); io.disconnect(); playing.delete(c); };
      const tick = () => { if (!el.isConnected) return drop(); show(i); const d = m.delays?.[i] ?? (terr ? terrDelay(m.labels?.[i], i === m.frames - 1) : 1000 / (+el.dataset.fps || 10)); i = (i + 1) % m.frames; timer = setTimeout(tick, d); };
      c.on = () => { if (!timer) tick(); }; c.off = () => { clearTimeout(timer); timer = null; }; c.el = el;
      show(+el.dataset.still || 0);
      const io = new IntersectionObserver(([e]) => { if (!el.isConnected) return drop(); c.seen = e.isIntersecting; c.seen && !document.hidden ? c.on() : c.off(); }, { rootMargin: "120px" });
      io.observe(el);
      playing.add(c);
    };
    const near = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      near.disconnect();
      if (!sheets[m.src]) sheets[m.src] = new Promise((res) => { const im = new Image(); im.onload = res; im.onerror = res; im.src = m.src; });
      sheets[m.src].then(go);
    }, { rootMargin: "600px" });
    near.observe(el);
  }

  /* ── render ── */
  let OUT = [];
  function th(label, key, cls = "", title = "") {
    const on = S.sort === key;
    return `<th class="${cls}"${on && key !== "featured" ? ` aria-sort="${S.dir < 0 ? "descending" : "ascending"}"` : ""}><button type="button" data-sort="${key}"${title ? ` title="${esc(title)}"` : ""}>${label}${on ? (S.dir < 0 ? " ↓" : " ↑") : ""}</button></th>`;
  }
  const linkLabel = (l) => l.label === "claude.ai page" ? "Open the page" : l.label;
  function rowHTML(r) {
    return `<tr class="r ${kc(r)}${r.partOf ? " part" : ""}" data-open="${r.id}">
      <td class="th">${thumb(r)}</td>
      <td class="nm"><b>${esc(nm(r))}</b><span>${esc(r.line || "")}</span><span class="m-st">${pill(r.status)}</span></td>
      <td class="k hide-s"><span class="dot"></span>${esc(kindName(r.kind))}${r.f.built ? `<small>${fx(r, "built")}</small>` : ""}</td>
      <td class="stc hide-s">${pill(r.status)}</td>
      <td class="dt hide-m">${r.f.began ? `${fx(r, "began", day(r.f.began.v))}<small>first noted ${fx(r, "started", day(r.f.started?.v))}</small>` : fx(r, "started", day(r.f.started?.v))}</td>
      <td class="dt">${fx(r, "last", day(r.f.last?.v))}</td>
      <td class="num hide-s">${fx(r, "days", daysText(r))}</td>
      <td class="ln hide-m">${(r.open ? [r.open, ...r.links] : r.links).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener" title="Opens if Noa has shared it with you">${esc(linkLabel(l))} ↗</a>`).join("")}</td>
    </tr>`;
  }
  function render() {
    SRC.length = 0;
    OUT = compute();
    $("#count").textContent = OUT.length;
    $("#empty").hidden = OUT.length > 0;
    if (!OUT.length) $("#empty").textContent = S.q ? `Nothing matches “${S.q}”. Clear the search or a filter.` : "No projects match these filters. Clear one to see more.";
    const box = $("#rows");
    if (S.view === "table") {
      box.className = "";
      box.innerHTML = OUT.length ? `<div class="tscroll"><table class="ledger"><thead><tr>
        <th class="th"><span class="vh">Picture</span></th>${th("Project", "name")}<th class="hide-s"><span>Kind · built with</span></th><th class="hide-s"><span>Status</span></th>
        ${th("Started", "started", "hide-m")}${th("Last worked on", "last", "wrap", "The last time the work itself changed: a saved version, a saved file or a republished page")}${th("Days worked", "days", "num hide-s wrap", "The days on which the work itself changed; many saved versions on one day count as one day")}<th class="hide-m"><span>Links</span></th>
      </tr></thead><tbody>${OUT.map(rowHTML).join("")}</tbody></table></div>` : "";
    } else {
      box.className = "shelves";
      let i = 0;
      const featured = new Map([...ROWS].sort(featuredCmp).map((r, n) => [r.id, n]));
      // the wall always shows everything; search and filters belong to the list. Start here opens it: the projects
      // Noa leads with (curated `startHere`, Noa's order, Nov 23), which leave their shelves and the bench.
      // The small games that play here follow the bench and leave Set aside, whose other projects are all small
      // cards, most recent work first. The button to the list closes the wall.
      const lead = (D.startHere || []).map((id) => byId[id]).filter(Boolean), leadIds = new Set(lead.map((r) => r.id));
      const bench = benchRows(featured, leadIds);
      const games = ROWS.filter((r) => r.play && r.shelved && !leadIds.has(r.id)).sort((a, b) => featured.get(a.id) - featured.get(b.id));
      // On a shelf, prints come before bins, and within each: the rows Noa ranked for that shelf, in Noa's order (`rank`,
      // curated noaOrder); then what is active now, then the rest, each by its size (tools/worth.mjs), the hand `order`
      // breaking ties, then newest work first. So Noa's word leads, and old work never sits above current work Noa
      // didn't rank (DESIGN.md, Stamp and Worth).
      const now = (r) => (!DATED || r.status === "active" ? 0 : 1), newest = (a, b) => (b.f.last?.v || "").localeCompare(a.f.last?.v || "");
      const shelfRows = (id) => ROWS.filter((r) => shelfOf(r) === id && !leadIds.has(r.id) && !(id === "aside" && games.includes(r))).sort(id === "aside" ? (a, b) => featured.get(a.id) - featured.get(b.id)
        : (a, b) => (a.size === "xs") - (b.size === "xs") || (a.rank ?? 1e9) - (b.rank ?? 1e9) || now(a) - now(b) || SIZE[a.size] - SIZE[b.size] || (a.order ?? 1e9) - (b.order ?? 1e9) || (DATED ? newest(a, b) : 0) || featured.get(a.id) - featured.get(b.id));
      // a shelf inside a half gets a smaller heading; the only shelf of a half has none, the half's heading names it
      const shelfHTML = (id, half, only) => {
        const [, title, , blurb] = SHELVES.find(([s]) => s === id), aside = id === "aside", list = shelfRows(id);
        if (!list.length) return "";
        const prints = aside ? [] : list.filter((r) => r.size !== "xs"), bins = aside ? list : list.filter((r) => r.size === "xs");
        const h = half ? "h3" : "h2";
        return `<section class="shelf${aside ? " aside" : ""}" id="shelf-${id}" aria-labelledby="${only ? "hf-" + half : "sh-" + id}">
          ${only ? "" : `<div class="shelf-hd"><${h} class="tape shelf-h" id="sh-${id}">${esc(title)}</${h}>${blurb ? `<p class="shelf-b">${esc(blurb)}</p>` : ""}</div>`}
          ${prints.length ? `<div class="wall">${prints.map((r) => printHTML(r, i++)).join("")}</div>` : ""}
          ${bins.length ? (id === "claude" && prints.length
            ? `<details class="fold"><summary>${bins.length} smaller ones</summary><div class="bins alone">${bins.map(binHTML).join("")}</div></details>`
            : `<div class="bins${prints.length ? "" : " alone"}">${bins.map(binHTML).join("")}</div>`) : ""}</section>`;
      };
      const halves = HALVES.map(([h, title, line, shelves, long]) => [h, title, line, shelves.filter((s) => shelfRows(s).length), long || line]).filter(([, , , s]) => s.length);
      const COUNT = ["", "One", "Two", "Three", "Four", "Five", "Six"];
      box.innerHTML = (lead.length ? `<section class="shelf start" aria-labelledby="sh-start">
          <div class="shelf-hd"><h2 class="tape shelf-h" id="sh-start">Start here</h2><p class="shelf-b">${COUNT[lead.length] || lead.length} to try first.</p></div>
          <div class="lead-row n${lead.length}">${lead.map((r) => printHTML(r, i++, false, true)).join("")}</div></section>` : "")
        + (bench.length ? `<section class="shelf bench" aria-labelledby="sh-bench">
          <div class="shelf-hd"><h2 class="tape shelf-h" id="sh-bench">On the bench now</h2></div>
          <div class="bench-row">${bench.map(benchHTML).join("")}</div></section>` : "")
        + (games.length ? `<section class="shelf games-here" aria-labelledby="sh-games">
          <div class="shelf-hd"><h2 class="tape shelf-h" id="sh-games">Small games to play here</h2><p class="shelf-b">Finished small games that run right here in the page. Press Play on one.</p></div>
          <div class="bins alone">${games.map(binHTML).join("")}</div></section>` : "")
        + halves.map(([h, title, , shelves, long]) => `<section class="half" id="half-${h}" aria-labelledby="hf-${h}">
          <div class="half-hd"><h2 class="half-h" id="hf-${h}">${esc(title)}</h2><p class="half-b">${esc(long)}</p></div>
          ${shelves.map((s) => shelfHTML(s, h, shelves.length === 1)).join("")}</section>`).join("")
        + shelfHTML("aside") + habitsHTML() + `<div class="tolist"><button type="button" class="tolist-b" data-go="table">See all ${ROWS.length} projects as a list</button>
        <p>A list you can search, sort by date, or narrow to one kind.</p></div>`;
      $$(".reel", box).forEach(startReel);
    }
    calm(box);
    document.body.classList.toggle("mode-wall", S.view !== "table");
    document.body.classList.toggle("mode-table", S.view === "table");
    if (!OUT.length && S.view === "table") box.className = "";
    if (S.view !== "table") $("#empty").hidden = true;
    kinds(); rail(); active();
    $("#sort").value = S.sort;
    $("#back").hidden = S.view !== "table";
    subtitle();
  }

  /* ── drawer ── */
  const drawer = $("#drawer");
  function openDrawer(id) {
    const r = byId[id]; if (!r) return;
    // what it is, where it stands, the four facts (five when work began long after the first note) and how to open it;
    // tap a fact for its source
    const facts = ["started", "began", "last", "days", "built"].filter((k) => r.f[k]).map((k) =>
      `<div><dt>${factName(r, k)}</dt><dd>${fx(r, k, ["last", "started", "began"].includes(k) ? longDay(r.f[k].v) : k === "days" ? daysText(r) : r.f[k].v)}</dd></div>`).join("");
    const parent = r.partOf && byId[r.partOf] ? `<button type="button" class="chip" data-open="${r.partOf}" style="--x:0">Part of ${esc(nm(byId[r.partOf]))}</button>` : "";
    drawer.innerHTML = `<div class="d-in ${kc(r)}">
      <div class="d-top"><h2 id="d-name">${esc(nm(r))}</h2><button type="button" class="d-x" data-close>Close</button></div>
      <div class="d-meta"><span class="tape" style="--tc:var(--kc)">${esc(kindName(r.kind))}</span>${pill(r.status, standingText(r))}${parent}</div>
      ${r.pic || !r.textOnly ? `<div class="d-pic">${printHTML(r, 0, true)}</div>` : ""}
      ${r.play || r.open ? `<div class="d-go">${r.play ? `<button type="button" class="d-play" data-play="${r.id}"><i aria-hidden="true"></i>Play</button>` : ""}${r.open ? openA(r, "d-play") : ""}</div>` : ""}
      ${r.more.filter((x) => x?.reel && D.reels[x.reel]).map((x) => { const m = D.reels[x.reel]; return `<div class="d-clip"><div class="mbox" style="--ar:${m.w}/${m.h};--bg:#111">${reelHTML(x.reel, x)}</div>${x.cap ? `<p class="d-cap">${esc(x.cap)}</p>` : ""}</div>`; }).join("")}
      ${r.more.filter((x) => x?.img).map((x) => `<img class="d-full" src="${esc(x.img)}" alt="${esc(x.alt || "")}" loading="lazy">`).join("")}
      ${r.more.some((x) => typeof x === "string") ? `<div class="d-more">${r.more.filter((x) => typeof x === "string").map((s) => `<img src="${esc(s)}" alt="" loading="lazy">`).join("")}</div>` : ""}
      <p class="d-line">${esc(r.line || "")}</p>
      ${r.was ? `<p class="d-was">${esc(r.was)}</p>` : ""}
      ${r.bare ? `<p class="d-was">${esc(r.bare)}</p>` : ""}
      ${r.credit ? `<p class="d-was">${esc(r.credit)}</p>` : ""}
      ${r.stage ? `<p class="d-stage s-${r.status}"><b>Where it stands</b>${esc(r.stage)}.</p>` : ""}
      ${facts ? `<dl class="d-facts">${facts}</dl>` : ""}
      ${r.links.length ? `<div class="d-links">${r.links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(linkLabel(l))} ↗</a>`).join("")}<span class="note">Opens if Noa has shared it with you.</span></div>` : ""}
    </div>`;
    $$(".reel", drawer).forEach(startReel);
    calm(drawer);
    if (!drawer.open) drawer.showModal();
    drawer.scrollTop = 0;
  }
  drawer.addEventListener("click", (e) => {
    if (e.target === drawer || e.target.closest("[data-close]")) return drawer.close();
    const o = e.target.closest("[data-open]"); if (o) openDrawer(o.dataset.open);
  });

  /* ── cinematic play (own-site board B1, Noa's design): Play lifts the print's picture into a large viewer in the
     middle of the page and dims the rest; the project runs there in a frame. A tap outside the viewer, a scroll
     outside it, Escape or Close shrinks it back onto its print and stops the project. ── */
  const cine = $("#cine"), cbox = $("#cine-box"), cstage = $("#cine-stage");
  let CIN = null;
  const posterOf = (r) => { const p = r.pic || {}; return (p.reel && D.reels[p.reel]?.poster) || p.img || p.trio?.[0] || null; };
  const onScreen = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.bottom > 0 && b.top < innerHeight; };
  // where a project sits on the wall now: its print's picture, or its bin's thumbnail
  const wallSpot = (id) => [...$$(`.print [data-open="${id}"] .mbox, .bin[data-open="${id}"] .thumb`, $("#rows"))].find(onScreen) || null;
  // On a wide screen the viewer leaves a band of the dimmed page around it, so there is always somewhere to tap to go
  // back. On a phone, upright or on its side, a game needs every pixel: the viewer fills the screen and Close, in its
  // bar, is the way back (a band there cost a third of the screen, and a swipe that left the game closed it).
  const small = () => innerWidth < 700 || innerHeight < 560;
  function stageRect() {
    if (small()) return { x: 0, y: 0, w: innerWidth, h: innerHeight, full: true };
    const bar = 56;
    let w = Math.min(innerWidth * .86, 1240);
    let h = w * 10 / 16 + bar;
    if (h > innerHeight * .86) { h = innerHeight * .86; w = (h - bar) * 16 / 10; }
    w = Math.round(w); h = Math.round(h);
    return { x: Math.round((innerWidth - w) / 2), y: Math.round((innerHeight - h) / 2), w, h, full: false };
  }
  const placeBox = (t) => { cbox.classList.toggle("full", t.full); Object.assign(cbox.style, { left: t.x + "px", top: t.y + "px", width: t.w + "px", height: t.h + "px" }); };
  const squeeze = (f, t) => `translate(${f.left - t.x}px, ${f.top - t.y}px) scale(${f.width / t.w}, ${f.height / t.h})`;
  function openPlay(id, from) {
    const r = byId[id]; if (!r?.play || CIN) return;
    if (drawer.open) drawer.close();
    from = from && onScreen(from) ? from : wallSpot(id);
    const t = stageRect(), back = document.activeElement;
    placeBox(t);
    $("#cine-name").textContent = nm(r);
    cstage.innerHTML = ""; cstage.className = "cine-stage";
    const poster = posterOf(r); cstage.style.backgroundImage = poster ? `url('${poster}')` : "";
    CIN = { id, t, back };
    document.documentElement.classList.add("cine-on");
    cine.hidden = false;
    if (from && !reduced) {
      cbox.style.transition = "none"; cbox.style.transform = squeeze(from.getBoundingClientRect(), t);
      cbox.getBoundingClientRect();
      cbox.style.transition = ""; cbox.style.transform = "";
    }
    requestAnimationFrame(() => cine.classList.add("on"));
    // the project loads once the viewer has grown, so the growing stays smooth
    setTimeout(() => {
      if (CIN?.id !== id) return;
      const fr = document.createElement("iframe");
      fr.title = nm(r); fr.allow = "autoplay; fullscreen"; fr.src = r.play;
      fr.addEventListener("load", () => cstage.classList.add("live"), { once: true });
      cstage.append(fr);
    }, from && !reduced ? 430 : 0);
    $("#cine-x").focus({ preventScroll: true });
  }
  function closePlay() {
    if (!CIN) return;
    const { id, t, back } = CIN; CIN = null;
    cstage.innerHTML = ""; // stops the project and its sound
    cine.classList.remove("on");
    const to = wallSpot(id);
    if (to && !reduced) cbox.style.transform = squeeze(to.getBoundingClientRect(), t);
    setTimeout(() => {
      cine.hidden = true; cbox.style.transform = ""; cstage.style.backgroundImage = "";
      document.documentElement.classList.remove("cine-on");
      if (back && back.isConnected) back.focus({ preventScroll: true });
    }, reduced ? 0 : to ? 430 : 220);
  }
  document.addEventListener("click", (e) => {
    const p = e.target.closest("[data-play]"); if (!p) return;
    e.preventDefault(); e.stopPropagation();
    openPlay(p.dataset.play, p.closest(".print")?.querySelector(".mbox"));
  });
  $("#cine-x").addEventListener("click", closePlay);
  cine.addEventListener("click", (e) => { if (!cbox.contains(e.target)) closePlay(); });
  // the page can't scroll while the viewer is up, so a scroll outside the viewer means "take me back"
  let wheel = 0;
  cine.addEventListener("wheel", (e) => { if (cbox.contains(e.target)) return; wheel += Math.abs(e.deltaY); if (wheel > 40) { wheel = 0; closePlay(); } }, { passive: true });
  let touchY = null;
  cine.addEventListener("touchstart", (e) => { touchY = cbox.contains(e.target) ? null : e.touches[0].clientY; }, { passive: true });
  cine.addEventListener("touchmove", (e) => { if (touchY != null && Math.abs(e.touches[0].clientY - touchY) > 30) { touchY = null; closePlay(); } }, { passive: true });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && CIN) closePlay(); });
  // while the game has the keys, Escape reaches it instead; the published copy passes it on (tools/build.mjs adds the line)
  addEventListener("message", (e) => { if (CIN && e.data?.workbench === "close" && e.source === cstage.querySelector("iframe")?.contentWindow) closePlay(); });
  addEventListener("resize", () => { if (!CIN) return; const t = stageRect(); CIN.t = t; placeBox(t); });
  // where the host refuses to frame the project, say so in the viewer instead of leaving it blank
  document.addEventListener("securitypolicyviolation", (e) => {
    if (!CIN || !/frame|child|default/.test(e.violatedDirective || "")) return;
    cstage.classList.add("blocked"); cstage.innerHTML = '<p class="cine-msg">It can’t play inside this page here.</p>';
  });

  /* ── source tip ── */
  const tip = $("#tip");
  function showTip(btn) {
    const s = SRC[+btn.dataset.src]; if (!s) return;
    tip.innerHTML = `<b>${esc(s.label)}: ${esc(s.v)}</b><small>${esc(s.src)}</small><small>As of ${esc(longDay(s.at))}</small>`;
    // an open drawer sits in the top layer, so a tip for one of its facts has to live inside it to be seen
    const host = btn.closest("dialog") || document.body;
    if (tip.parentElement !== host) host.append(tip);
    tip.hidden = false;
    const b = btn.getBoundingClientRect(), t = tip.getBoundingClientRect();
    tip.style.left = Math.max(16, Math.min(innerWidth - t.width - 16, b.left + b.width / 2 - t.width / 2)) + "px";
    tip.style.top = (b.bottom + 8 + t.height > innerHeight ? b.top - t.height - 8 : b.bottom + 8) + "px";
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".fx");
    if (b) { e.stopPropagation(); e.preventDefault(); showTip(b); return; }
    if (!e.target.closest("#tip")) tip.hidden = true;
  }, true);
  addEventListener("scroll", () => { tip.hidden = true; }, { passive: true });
  addEventListener("keydown", (e) => { if (e.key === "Escape") tip.hidden = true; });

  /* ── shows: the two slideshows on the top screen (DESIGN.md, "Shows"), "Noa's worlds" and "How Noa works", one per
     half. Drawn once, here, never by render() (which redraws the wall). On a wide screen two panels trade the focus at
     every turn: the seam between them moves, and the panel that gains the focus wipes to its next slide behind a
     slanted edge travelling the way the seam does, then its words rise. On a narrow screen the two shows take turns in
     one stage, with tabs to pick one. The turn clock is a Web Animation on the focused show's current peg, so a hold
     (the mouse over the shows, the tab hidden, the shows scrolled away, a drawer, the Play viewer or the list open,
     keys inside the shows, Pause) stops it exactly where it is. A clip is fetched one turn ahead and only while the
     clock runs; a slide that leaves the screen goes back to its poster, so two clips play at once (three during the
     one-second wipe). Reduced motion: no clock, no wipes, posters only. ── */
  const SHOWS = (() => {
    const box = $("#shows"), list = D.shows || [];
    if (!box || list.length !== 2) return { hold() {} };
    const TURN = 5500, MOVE = 1000, EASE = "cubic-bezier(.65, 0, .3, 1)", RISE = "cubic-bezier(.2, .8, .2, 1)", SLANT = 7;
    const wideQ = matchMedia("(min-width: 1000px)");
    const n = list.map((s) => s.slides.length);
    // which show has the focus, each show's slide, and whether a show still has its first slide unread (it keeps it
    // the first time it gains the focus)
    const st = { f: 0, i: [0, 0], fresh: [false, true] };
    const holds = new Set(["away"]); // until the shows are first seen
    let wide = wideQ.matches, clock = null, busy = [], tidy = null, change = 0, seen = false, swiped = 0, tabbed = false;
    const pre = new Map(); // clips fetched one turn ahead, until their slide shows them

    const words = (s) => s.split(/\s+/).map((w) => `<span class="w">${esc(w)}</span>`).join(" ");
    const slideHTML = (s, i) => {
      const p = s.pic, src = p.t === "clip" ? p.poster : p.src;
      // pictures wait in data-src until their slide is near (prime), so the page loads only what it shows
      const img = (cls, extra = "") => `<img class="${cls}" data-src="${esc(src)}" alt=""${extra}>`;
      // a drawing's ids get a prefix here, so the wall's copy never points into this one (hidden with the list showing)
      const fig = p.t === "drawn" ? `<span class="draw">${(window.WB_DRAWN?.[p.drawn] || "").replace(/(\bid="|url\(#|href="#)(?=[\w-])/g, "$1sh-")}</span>`
        : img("sl-img", `${p.t === "clip" ? ` data-anim="${esc(p.anim)}"` : ""}${s.pos ? ` style="object-position:${esc(s.pos)}"` : ""}`);
      // a frame picture stands on its ground (its drawing's, its print's colour, or dark); a cover one under a dark fade
      // for its words
      const under = s.fit === "frame" ? `<span class="sl-ground" style="background:${esc(s.ground)}"></span>` : "";
      // the poster's stamp is the label of the frame it was taken from (`stamp`, from the build)
      const stamp = p.labels?.length || p.stamp ? `<span class="stamp sl-stamp">${esc(terrStamp(p.stamp ?? p.labels[0])[0])}</span>` : "";
      return `<button type="button" class="sl ${s.fit}${s.say ? " say" : ""} ink-${s.ink}" data-sopen="${esc(s.row)}" data-i="${i}" style="--ar:${(p.w / p.h).toFixed(4)}" aria-label="${esc(`${s.big}${s.small ? ` (${s.small})` : ""}: more about it`)}" inert>
        <span class="sl-pic">${under}<span class="sl-fig ${p.t}">${fig}${stamp}</span>${s.fit === "cover" ? '<span class="sl-fade"></span>' : ""}<span class="sl-dim"></span></span>
        <span class="sl-cap"><span class="sl-big${s.say ? "" : " nm"}">${words(s.big)}</span>${s.small ? `<span class="sl-small${s.say ? " nm tape" : ""}">${esc(s.small)}</span>` : ""}</span></button>`;
    };
    const pegHTML = (k, s, i) => `<button type="button" class="peg" data-k="${k}" data-i="${i}" aria-label="${esc(`Slide ${i + 1} of ${n[k]}: ${s.say ? s.small : s.big}`)}"><i><b></b></i></button>`;
    box.innerHTML = `<div class="sh-bar"><div class="sh-tabs" role="group" aria-label="Pick a slideshow">${list.map((sh, k) => `<button type="button" class="sh-tab k-${esc(sh.kind)}" data-k="${k}">${esc(sh.name)}</button>`).join("")}</div>
        ${reduced ? "" : '<button type="button" class="sh-pause"><i aria-hidden="true"></i><span>Pause</span></button>'}</div>
      <div class="sh-row">${list.map((sh, k) => `<div class="show k-${esc(sh.kind)}" data-k="${k}" role="group" aria-label="${esc(sh.name)}">
        <h2 class="tape sh-name">${esc(sh.name)}</h2>
        <div class="sh-print"><div class="sh-stage">${sh.slides.map(slideHTML).join("")}</div>
          <div class="sh-foot"><div class="sh-pegs">${sh.slides.map((s, i) => pegHTML(k, s, i)).join("")}</div>
            <a class="sh-more" href="#half-${esc(sh.half)}" data-jump="half-${esc(sh.half)}">${esc(sh.more)}<span aria-hidden="true">&nbsp;→</span></a></div></div></div>`).join("")}</div>`;
    box.hidden = false;
    const panels = $$(".show", box), slides = panels.map((p) => $$(".sl", p)), pegs = panels.map((p) => $$(".peg", p));
    const tabs = $$(".sh-tab", box), pause = $(".sh-pause", box), row = $(".sh-row", box);
    const slideEl = (k, i) => slides[k][i];
    const prime = (sl) => $$("img[data-src]", sl).forEach((im) => { if (!im.getAttribute("src")) im.src = im.dataset.src; });

    // a clip plays while its slide is on screen (and the shows are, in a page in view), and goes back to its poster
    // otherwise. A clip with labels (the Terrarium's years) steps its stamp by the clip's own delays, timed from the
    // moment the clip loads, so the clip must start at its first frame each time: it plays from a fresh object URL of
    // its file, since under its own URL the browser would carry on from the frame it last showed (a host that refuses
    // object URLs gets the file's own URL, and the stamp is then only near the clip)
    const blobs = new Map();
    // a fetch that fails is forgotten, so the next showing asks again
    const fetchBlob = (u) => {
      if (!blobs.has(u)) blobs.set(u, fetch(u).then((r) => (r.ok ? r.blob() : null)).catch(() => null).then((b) => { if (!b) blobs.delete(u); return b; }));
      return blobs.get(u);
    };
    // motion stops (clips back to their posters, drawings still) while the shows are less than a third on screen, the
    // page is out of view, or a visitor has paused them, opened a drawer or Play, or gone to the list; a mouse over the
    // shows or keyboard focus in them holds only the clock, so what is being looked at keeps moving
    const STILL = ["away", "pause", "modal", "list"];
    const live = () => !document.hidden && !STILL.some((h) => holds.has(h));
    function play(sl, on) {
      const im = $(".sl-img[data-anim]", sl);
      if (!im) return;
      const pic = list[+sl.closest(".show").dataset.k].slides[+sl.dataset.i].pic, stamp = pic.labels ? $(".sl-stamp", sl) : null;
      on = on && !reduced;
      if (on === !!sl._on) return;
      sl._on = on;
      const run = sl._run = (sl._run || 0) + 1; // a later start or stop voids what an earlier one left waiting
      clearTimeout(sl._stamp);
      if (sl._load) { im.removeEventListener("load", sl._load); sl._load = null; }
      if (sl._err) { im.removeEventListener("error", sl._err); sl._err = null; }
      // the poster, stamped with the label of the frame it shows
      const poster = () => {
        im.src = im.dataset.src;
        if (sl._url) { URL.revokeObjectURL(sl._url); sl._url = null; }
        if (stamp) { stamp.textContent = terrStamp(pic.stamp ?? pic.labels[0])[0]; stamp.classList.remove("hot"); }
      };
      if (!on) return poster();
      // a clip that fails to load puts its poster back, and the slide stays on, so the clip isn't asked for again until
      // its slide leaves the screen (or the motion stops) and comes back
      const onErr = (then) => { sl._err = () => { sl._err = null; if (run === sl._run) then(); }; im.addEventListener("error", sl._err, { once: true }); };
      const fail = () => { if (sl._load) { im.removeEventListener("load", sl._load); sl._load = null; } poster(); };
      pre.delete(im.dataset.anim);
      if (!stamp) { onErr(fail); im.src = im.dataset.anim; return; }
      fetchBlob(im.dataset.anim).then((blob) => {
        if (run !== sl._run) return;
        sl._load = () => {
          sl._load = null;
          if (sl._err) { im.removeEventListener("error", sl._err); sl._err = null; }
          // the label for the time since the load, within the loop, so the stamp never falls behind the clip
          const t0 = performance.now(), loop = pic.delays.reduce((s, d) => s + d, 0);
          const tick = () => {
            if (run !== sl._run) return;
            let t = (performance.now() - t0) % loop, j = 0;
            while (t >= pic.delays[j]) t -= pic.delays[j++];
            const [txt, hot] = terrStamp(pic.labels[j]);
            stamp.textContent = txt; stamp.classList.toggle("hot", hot);
            sl._stamp = setTimeout(tick, pic.delays[j] - t + 1);
          };
          tick();
        };
        im.addEventListener("load", sl._load, { once: true });
        if (!blob) { onErr(fail); im.src = im.dataset.anim; return; }
        sl._url = URL.createObjectURL(blob);
        // a host that refuses object URLs gets the file's own URL, and the poster if that fails too
        onErr(() => { URL.revokeObjectURL(sl._url); sl._url = null; onErr(fail); im.src = im.dataset.anim; });
        im.src = sl._url;
      });
    }
    const shown = (k, i) => i === st.i[k] && (wide || k === st.f);
    function syncClips() {
      slides.forEach((ss, k) => ss.forEach((sl, i) => {
        const on = shown(k, i) || sl.classList.contains("is-out");
        if (on) prime(sl);
        play(sl, on && live());
      }));
    }
    // one turn ahead, only while the clock runs: the next slide's poster and its clip
    function preloadNext() {
      if (reduced || holds.size) return;
      const k = 1 - st.f, sl = slideEl(k, st.fresh[k] ? st.i[k] : (st.i[k] + 1) % n[k]);
      prime(sl);
      const a = $(".sl-img[data-anim]", sl)?.dataset.anim;
      if (!a || pre.has(a) || sl._on) return;
      if (list[k].slides[+sl.dataset.i].pic.labels) { fetchBlob(a); return; }
      const im = new Image(); im.src = a; pre.set(a, im);
    }
    function apply() {
      box.classList.toggle("wide", wide);
      panels.forEach((p, k) => {
        p.classList.toggle("is-focus", k === st.f);
        $(".sh-foot", p).inert = !wide && k !== st.f;
        slides[k].forEach((sl, i) => { sl.classList.toggle("is-on", i === st.i[k]); sl.inert = !shown(k, i); });
        pegs[k].forEach((g, i) => { g.classList.toggle("is-on", i === st.i[k]); if (i === st.i[k]) g.setAttribute("aria-current", "true"); else g.removeAttribute("aria-current"); });
      });
      tabs.forEach((t, k) => t.setAttribute("aria-pressed", String(k === st.f)));
    }
    // the end of a change: the slide that was wiped over and the show that left the one stage drop away. `change`
    // counts the ends, so what an earlier change left waiting (its wipe's finish, its backstop) does nothing later
    function done() {
      clearTimeout(tidy); tidy = null; change++;
      $$(".sl.is-out", box).forEach((s) => s.classList.remove("is-out"));
      panels.forEach((p) => p.classList.remove("is-leaving"));
      syncClips();
    }
    function settle() { busy.forEach((a) => a.finish()); busy = []; done(); }
    // the wipe: the new slide comes in behind a slanted edge (a four-point clip-path) and settles from slightly large,
    // while the old one dims under it
    const poly = (c, left) => (left ? `polygon(${c + SLANT}% 0%, 101% 0%, 101% 100%, ${c - SLANT}% 100%)` : `polygon(-1% 0%, ${c + SLANT}% 0%, ${c - SLANT}% 100%, -1% 100%)`);
    function wipe(nw, old, left) {
      const [a, b] = left ? [100 + SLANT, -SLANT] : [-SLANT, 100 + SLANT];
      const edge = nw.animate([{ clipPath: poly(a, left) }, { clipPath: poly(b, left) }], { duration: MOVE, easing: EASE });
      busy.push(edge);
      busy.push($(".sl-fig", nw).animate([{ transform: "scale(1.07)" }, { transform: "none" }], { duration: MOVE * 1.7, easing: RISE }));
      busy.push($(".sl-dim", old).animate([{ opacity: 0 }, { opacity: 0.6 }], { duration: MOVE, easing: EASE }));
      return edge;
    }
    // a drawing that comes on screen starts from its beginning, as a clip does (Shifts tells its night in order)
    const redraw = (sl) => $(".draw", sl)?.getAnimations({ subtree: true }).forEach((a) => { a.currentTime = 0; });
    // the large line rises in word by word, then the small line
    function rise(sl, delay) {
      const ws = $$(".sl-big .w", sl), sm = $(".sl-small", sl);
      const up = (el, d, dy) => busy.push(el.animate([{ opacity: 0, transform: `translateY(${dy})` }, { opacity: 1, transform: "none" }], { duration: 700, delay: d, easing: RISE, fill: "backwards" }));
      ws.forEach((w, j) => up(w, delay + j * 55, ".5em"));
      if (sm) up(sm, delay + ws.length * 55 + 120, ".7em");
    }
    // the clock: a bar on the focused show's current peg fills over the turn; when it is full the turn passes
    function restart() {
      clock?.cancel(); clock = null;
      if (reduced) return;
      clock = $(".peg.is-on b", panels[st.f]).animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: TURN, fill: "forwards" });
      // a hold that lands in the frame the bar fills keeps the slide: the bar starts over, held
      clock.onfinish = () => (holds.size ? restart() : turn(true));
      if (holds.size) clock.pause(); else preloadNext();
    }
    // show k's slide i takes the focus. `left`: the edge travels leftwards. `from`: the slide the one stage showed, when
    // the caller has already moved it (a step back); that caller has settled the last change first, so it isn't settled
    // again here, where its clips would be put right against the moved state (the slide being wiped over back to its
    // poster, the slide stepped back to playing out of sight)
    function go(k, i, left, from) {
      if (!from) settle();
      const gain = k !== st.f, before = st.i[k], was = from || slideEl(st.f, st.i[st.f]);
      if (!gain && i === before) return restart();
      const comes = !shown(k, i); // not already on screen (in the narrow panel)
      st.f = k; st.i[k] = i; st.fresh[k] = false;
      const nw = slideEl(k, i);
      // the slide the new one wipes over: its own panel's last one on a wide screen, whatever the one stage showed on a narrow one
      const old = wide ? (i !== before ? slideEl(k, before) : null) : was !== nw ? was : null;
      if (old) old.classList.add("is-out");
      if (!wide && gain) panels[1 - k].classList.add("is-leaving");
      apply();
      prime(nw);
      if (comes) redraw(nw);
      play(nw, live());
      if (!reduced && old) {
        const edge = wipe(nw, old, left), me = change;
        rise(nw, 340);
        // the change ends when the wipe has covered the old slide. A page that draws no frames (a hidden window) never
        // finishes it, so a backstop finishes the motion first: the old slide never drops away from under a new one
        // that is still out of sight
        edge.finished.then(() => { if (me === change) done(); }, () => {});
        tidy = setTimeout(() => { if (me === change) settle(); }, MOVE * 3);
      } else {
        if (!reduced && gain) rise(nw, 200);
        done();
      }
      restart();
    }
    function turn(forward) {
      if (forward || wide) { const k = 1 - st.f; return go(k, st.fresh[k] ? st.i[k] : (st.i[k] + 1) % n[k], wide ? k === 1 : true); }
      // a step back (a swipe to the right on a narrow screen): the show on screen steps back one, out of sight, and
      // the other show's slide comes back in from the left
      settle();
      const k = st.f, o = 1 - k, was = slideEl(k, st.i[k]);
      st.i[k] = (st.i[k] - 1 + n[k]) % n[k];
      if (st.fresh[o]) { st.fresh[o] = false; st.i[o] = n[o] - 1; }
      go(o, st.i[o], false, was);
    }
    function hold(why, on) {
      if (on) holds.add(why); else holds.delete(why);
      box.classList.toggle("still", !live());
      syncClips();
      if (!clock) return;
      if (holds.size && clock.playState === "running") clock.pause();
      else if (!holds.size && clock.playState === "paused") { clock.play(); preloadNext(); }
    }

    box.addEventListener("click", (e) => {
      const g = e.target.closest(".peg");
      if (g) { const k = +g.dataset.k, i = +g.dataset.i; return go(k, i, wide && k !== st.f ? k === 1 : i > st.i[k]); }
      const t = e.target.closest(".sh-tab");
      if (t) { const k = +t.dataset.k; if (k !== st.f) go(k, st.i[k], k === 1); return; }
      if (e.target.closest(".sh-pause")) {
        const on = !holds.has("pause");
        hold("pause", on);
        pause.classList.toggle("on", on);
        $("span", pause).textContent = on ? "Resume" : "Pause";
        return;
      }
      const sl = e.target.closest(".sl");
      if (sl && Date.now() - swiped > 600) openDrawer(sl.dataset.sopen);
    });
    // a sideways swipe passes the turn (to the right, on a narrow screen, it steps back)
    let tx = null, ty = 0;
    row.addEventListener("touchstart", (e) => { tx = e.touches.length === 1 ? e.touches[0].clientX : null; ty = e.touches[0].clientY; }, { passive: true });
    row.addEventListener("touchend", (e) => {
      if (tx == null) return;
      const p = e.changedTouches[0], dx = p.clientX - tx, dy = p.clientY - ty;
      tx = null;
      if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      swiped = Date.now();
      turn(dx < 0);
    }, { passive: true });
    // the holds
    row.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") hold("mouse", true); });
    row.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hold("mouse", false); });
    addEventListener("keydown", (e) => { if (e.key === "Tab") tabbed = true; }, true);
    addEventListener("pointerdown", () => { tabbed = false; }, true);
    box.addEventListener("focusin", () => hold("keys", tabbed));
    box.addEventListener("focusout", (e) => { if (!box.contains(e.relatedTarget)) hold("keys", false); });
    // a hidden page holds the clock and puts its clips back to their posters; they start again from the top on return
    document.addEventListener("visibilitychange", () => hold("hidden", document.hidden));
    // a drawer and the Play viewer are one hold, worked out from both, so Play opened from a drawer (the drawer closes,
    // then the viewer opens) never lets the motion start in between
    const modal = () => hold("modal", drawer.open || !cine.hidden);
    new MutationObserver(modal).observe(drawer, { attributes: true, attributeFilter: ["open"] });
    new MutationObserver(modal).observe(cine, { attributes: true, attributeFilter: ["hidden"] });
    new IntersectionObserver((es) => {
      const e = es[es.length - 1]; // the latest, when several arrive together
      const on = e.isIntersecting && e.intersectionRatio >= 0.3;
      if (on && !seen) { seen = true; if (!reduced) rise(slideEl(st.f, st.i[st.f]), 150); }
      hold("away", !on); // clips start again from the top when the shows come back
    }, { threshold: [0, 0.3, 0.6, 1] }).observe(box);
    wideQ.addEventListener("change", () => { settle(); wide = wideQ.matches; apply(); syncClips(); restart(); });

    apply();
    box.classList.add("still"); // until the shows are first seen
    panels.forEach((p, k) => { if (wide || k === st.f) prime(slideEl(k, st.i[k])); });
    calm(box);
    restart();
    return { hold };
  })();

  /* ── controls ── */
  $("#sort").innerHTML = SORTS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("");
  $("#sort").addEventListener("change", (e) => { S.sort = e.target.value; S.dir = -1; render(); });
  $("#qform").addEventListener("submit", (e) => e.preventDefault());
  $("#q").addEventListener("input", (e) => { S.q = e.target.value.trim(); render(); });
  // The list opens from the button at the wall's end. "Back to the wall", or the browser's own Back, returns to the
  // spot on the wall the reader left. Where the page can't add a history step (a sandboxed frame), the buttons still work.
  let wallY = 0;
  const inList = () => { try { return history.state?.wb === "list"; } catch { return false; } };
  function setView(v) {
    if (v === S.view) return;
    if (S.view === "wall") wallY = scrollY;
    S.view = v; render();
    SHOWS.hold("list", v === "table"); // the list hides the shows
    scrollTo({ top: v === "wall" ? wallY : 0 });
  }
  function goList() { try { history.pushState({ wb: "list" }, ""); } catch { /* no history step here */ } setView("table"); }
  function goWall() { if (inList()) history.back(); else setView("wall"); }
  addEventListener("popstate", () => setView(inList() ? "table" : "wall"));
  document.addEventListener("click", (e) => { const g = e.target.closest("[data-go]"); if (g) g.dataset.go === "table" ? goList() : goWall(); });
  // the shows' links scroll to their half without touching the address, so a shared link still opens on the wall's top
  document.addEventListener("click", (e) => {
    const j = e.target.closest("[data-jump]"); if (!j) return;
    e.preventDefault(); // a half that isn't on the wall leaves the address alone too
    const t = document.getElementById(j.dataset.jump); if (!t) return;
    t.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  });
  $("#kinds").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.kind = b.dataset.kind; render(); });
  $("#rail").addEventListener("change", (e) => { const i = e.target; if (!i.dataset.f) return; S.f[i.dataset.f][i.checked ? "add" : "delete"](i.value); render(); });
  $("#railbtn").addEventListener("click", (e) => { const open = $("#rail").classList.toggle("open"); e.currentTarget.setAttribute("aria-expanded", open); });
  $("#active").addEventListener("click", (e) => { const c = e.target.closest("[data-clear]"); if (!c) return; if (c.dataset.clear === "q") { S.q = ""; $("#q").value = ""; } else S.f[c.dataset.clear].delete(c.dataset.v); render(); });
  $("#rows").addEventListener("click", (e) => {
    const s = e.target.closest("[data-sort]");
    if (s) { const k = s.dataset.sort; if (S.sort === k) S.dir = -S.dir; else { S.sort = k; S.dir = -1; } render(); return; }
    if (e.target.closest("a")) return;
    const o = e.target.closest("[data-open]"); if (o) openDrawer(o.dataset.open);
  });
  $("#rows").addEventListener("keydown", (e) => { if (e.key === "Enter") { const tr = e.target.closest("tr[data-open]"); if (tr) openDrawer(tr.dataset.open); } });

  /* ── CSV export: the viewer's own download on claude.ai, a plain file save elsewhere ── */
  let DL = null;
  try { if (window.claude && typeof window.claude.use === "function") window.claude.use("downloads").then((d) => { DL = d; }).catch(() => {}); } catch { /* not on claude.ai */ }
  const cell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  $("#export").addEventListener("click", async () => {
    const btn = $("#export");
    const head = ["Project", "What it is", "Group", "Kind", "Status", "Started or first noted", "Work began", "Last worked on", "Days worked", "Days worked is a floor", "Built with", "Links", "As of"];
    const lines = [head.map(cell).join(",")].concat(OUT.map((r) => [nm(r), r.line, SHELF_TITLE[shelfOf(r)], kindName(r.kind), standingText(r), r.f.started?.v, r.f.began?.v, r.f.last?.v, r.f.days?.v, r.f.days ? (r.f.days.floor ? "yes" : "no") : "", r.f.built?.v,
      [r.open?.url, ...r.links.map((l) => l.url)].filter(Boolean).join(" "), asOf].map(cell).join(",")));
    const csv = lines.join("\n") + "\n", name = `noas-workbench-${OUT.length}-projects.csv`;
    if (window.claude && !DL) { btn.textContent = "Export isn't available here"; setTimeout(() => (btn.textContent = "Export CSV"), 2400); return; }
    if (DL) {
      try { await DL.save({ filename: name, data: csv }); btn.textContent = "Saved"; }
      catch (err) { btn.textContent = err && err.code === "declined" ? "Export CSV" : "Export unavailable"; }
    } else {
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = name; document.body.append(a); a.click(); a.remove();
      btn.textContent = "Saved";
    }
    setTimeout(() => (btn.textContent = "Export CSV"), 2000);
  });

  /* ── footer: one line on where the dates and counts come from ── */
  $("#foot").innerHTML = `<div><button type="button" class="back" data-go="wall">← Back to the wall</button></div>
    <p>Dates and days worked come from git, Claude Code and claude.ai on Noa's PC, as of ${esc(longDay(asOf))}. Tap one to see where it came from. Private projects are left out.</p>`;

  render();
  const h = decodeURIComponent(location.hash.slice(1)); if (h && byId[h]) openDrawer(h);
})();

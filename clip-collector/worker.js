// NC BLAST clip collector: anyone with the link films requested decks to train the photo recognizer.
// Separate from the live app. Bindings: CLIPS (private R2 bucket), ADMIN_CODE (secret: edit the list, review clips).
// The list below is only the starting point. Once edited on the page it lives in the bucket as plan.txt.
// Format: "# Heading", then one deck per line, left to right, split by "|". Add "x5" at the end to ask for 5 clips.
const FIRST_PLAN = `# Start here
Shark Scale 3-60 Narrow | Wizard Rod 1-60 Free Ball | Cobalt Dragoon 9-60 Elevate
Aero Pegasus 7-60 Rush | Wizard Rod 1-60 Hexa | Meteor Dragoon 9-60 Low Orb
Shark Scale 7-60 Low Rush | Wizard Rod 5-60 Ball | Cobalt Dragoon 3-60 Level
# Most used
Hover Wyvern 1-50 Orb | Phoenix Wing 1-70 Kick | Silver Wolf 7-70 Jolt
Suppress Superion 3-70 Free Flat | Golem Rock 5-50 Taper | Dran Buster 6-60 Flat
Tyranno Beat 9-70 Low Flat | Knight Shield 4-50 Point | Ring Aether 7-55 Wedge
Luster Dragoon 1-80 Unite | Clock Mirage 8-70 Rubber Accel | Scorpio Spear 4-60 Under Needle
Knight Mail 4-55 Low Point | Mummy Curse 0-70 Zap | Impact Drake 5-70 High Taper
Samurai Saber 6-70 Gear Rush | Samurai Calibur 7-80 Disk Ball | Hells Scythe 3-80 Merge
Tyranno Roar 5-80 Metal Taper | Orochi Cluster 0-60 Ignition | Dran Sword M-85 Trans Kick
# Help wanted
Glory Valkyrie Kick | Dran Strike 1-60 Rush | Bullet Griffon Hexa
Hells Nether Narrow | Valor Bison Level | Cutter Shinobi Elevate
# Less common
Blast Heavy 0-80 Accel | Wizard Arrow 2-60 Bound Spike | Cobalt Drake 2-70 Cyclone
Delta Peak Heavy 2-80 Disk Spike | Dran Dagger 3-85 Dot | Shark Edge 4-70 Gear Ball
Blitz Break Heavy 4-80 Gear Flat | Whale Wave 6-80 Gear Needle | Tricera Press 8-80 Gear Point
Eclipse Heavy 9-65 Gear Unite | Gust Bat 9-80 Glide | Unicorn Sting M-65 High Needle
Tread Tough Wheel 1-60 Low Cyclone | Black Shell 3-60 Metal Needle | Phoenix Feather 9-60 Metal Orb
Rage Flow Jaggy 7-60 Needle | Weiss Tiger 5-60 Quake | Ghost Circle 1-70 Spike
Blast Wheel 1-50 Trans Point | Flare Wheel 7-70 Under Flat | Knight Lance 3-70 Vortex
Arc Vertical 9-70 Wall Ball | Bite Croc 6-60 Wall Wedge | Draciel Shield 4-60 Yielding
Golem Rock Operate | Shark Scale Turbo | Rampart Aegis Free Ball`;
const MAX_CLIP = 600 * 1024 * 1024, PART = 20 * 1024 * 1024;
const MAX_TOTAL = 8 * 1024 * 1024 * 1024; // stays inside the free 10 GB of storage

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const clean = (s, n) => String(s || "").replace(/[^\p{L}\p{N} .,'&+-]/gu, "").replace(/\s+/g, " ").trim().slice(0, n);
const cleanDeck = s => String(s || "").split("|").slice(0, 3).map(x => clean(x, 80)).filter(Boolean).join("|");

function parsePlan(text) {
  const plan = []; let group = "Requested";
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line[0] === "#") { group = clean(line.slice(1), 60) || "Requested"; continue; }
    const m = line.match(/^(.*?)\s+x(\d{1,2})$/i), deck = cleanDeck(m ? m[1] : line);
    if (deck && !plan.some(p => p.deck === deck)) plan.push({ group, deck, goal: m ? Math.max(1, Number(m[2])) : 3 });
  }
  return plan;
}
async function isAdmin(req, env) {
  const k = req.headers.get("x-key");
  if (!k || !env.ADMIN_CODE) return false;
  const h = s => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  const [x, y] = await Promise.all([h(k), h(env.ADMIN_CODE)]);
  return crypto.subtle.timingSafeEqual(x, y);
}
async function allClips(env) {
  const out = []; let cursor;
  do {
    const r = await env.CLIPS.list({ prefix: "clips/", include: ["customMetadata"], cursor });
    for (const o of r.objects) out.push({ key: o.key, size: o.size, at: o.uploaded, decks: decodeURIComponent(o.customMetadata.combos || "").split("||"), by: decodeURIComponent(o.customMetadata.by || "") });
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
  return out;
}
const reviews = async env => { const o = await env.CLIPS.get("reviews.json"); return o ? o.json() : {}; };
const planText = async env => { const o = await env.CLIPS.get("plan.txt"); return o ? o.text() : FIRST_PLAN; };

async function api(req, env, url) {
  const route = req.method + " " + url.pathname, q = url.searchParams, key = q.get("key") || "";
  const validKey = /^clips\/[\w.-]+$/.test(key);

  if (route === "GET /api/state") {
    const [admin, clips, rev, text] = await Promise.all([isAdmin(req, env), allClips(env), reviews(env), planText(env)]);
    const counts = {}, people = {};
    for (const c of clips) {
      c.status = rev[c.key] || "new";
      if (c.status === "rejected") continue;
      for (const d of c.decks) counts[d] = (counts[d] || 0) + 1;
      people[c.by] = (people[c.by] || 0) + c.decks.length;
    }
    return json({ admin, plan: parsePlan(text), counts, people, part: PART, ...(admin ? { clips, text } : {}) });
  }

  // Uploads go up in pieces, so long videos work and a dropped connection only repeats one piece.
  if (route === "POST /api/start") {
    const b = await req.json(), by = clean(b.name, 40), type = String(b.type || "").split(";")[0], size = Number(b.size);
    const decks = (Array.isArray(b.decks) ? b.decks : []).slice(0, 8).map(cleanDeck).filter(Boolean);
    if (!by) return json({ error: "Please enter a name first." }, 400);
    if (!decks.length) return json({ error: "Pick which decks are in the video." }, 400);
    if (!/^video\/[\w.+-]+$/.test(type)) return json({ error: "Please choose a video." }, 415);
    if (!(size > 0) || size > MAX_CLIP) return json({ error: "That video is too big. Please film a shorter one." }, 413);
    if ((await allClips(env)).reduce((n, c) => n + c.size, 0) + size > MAX_TOTAL) return json({ error: "Storage is full. Please tell Leaf." }, 507);
    const ext = type === "video/quicktime" ? "mov" : type === "video/webm" ? "webm" : "mp4";
    const name = `clips/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const up = await env.CLIPS.createMultipartUpload(name, {
      httpMetadata: { contentType: type }, customMetadata: { combos: encodeURIComponent(decks.join("||")), by: encodeURIComponent(by) },
    });
    return json({ key: name, id: up.uploadId });
  }
  if (route === "PUT /api/part" && validKey) {
    const n = Number(q.get("n")), size = Number(req.headers.get("content-length"));
    if (!(n >= 1 && n <= 30) || !(size > 0) || size > PART) return json({ error: "Bad piece." }, 400);
    return json(await env.CLIPS.resumeMultipartUpload(key, q.get("id") || "").uploadPart(n, req.body));
  }
  if (route === "POST /api/finish" && validKey) {
    await env.CLIPS.resumeMultipartUpload(key, q.get("id") || "").complete((await req.json()).parts);
    return json({ ok: true });
  }

  if (!await isAdmin(req, env)) return json({ error: "Not allowed." }, 403);
  if (route === "PUT /api/plan") {
    const text = (await req.text()).slice(0, 50000);
    if (!parsePlan(text).length) return json({ error: "The list needs at least one deck." }, 400);
    await env.CLIPS.put("plan.txt", text);
    return json({ ok: true });
  }
  if (!validKey) return json({ error: "Unknown clip." }, 400);
  if (route === "GET /api/clip") {
    const o = await env.CLIPS.get(key);
    if (!o) return json({ error: "Unknown clip." }, 404);
    return new Response(o.body, { headers: { "Content-Type": o.httpMetadata.contentType, "Content-Length": String(o.size), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  }
  if (route === "DELETE /api/clip") { await env.CLIPS.delete(key); return json({ ok: true }); }
  if (route === "POST /api/review") {
    const status = q.get("status");
    if (!["approved", "rejected"].includes(status)) return json({ error: "Unknown status." }, 400);
    const rev = await reviews(env); rev[key] = status;
    await env.CLIPS.put("reviews.json", JSON.stringify(rev));
    return json({ ok: true });
  }
  return json({ error: "Not found." }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith("/api/")) return await api(req, env, url);
    } catch (e) {
      console.error(JSON.stringify({ message: "request failed", path: url.pathname, error: String(e) }));
      return json({ error: "Something went wrong. Please try again." }, 500);
    }
    if (url.pathname !== "/") return new Response("Not found", { status: 404 });
    return new Response(PAGE, { headers: {
      "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; media-src blob:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    } });
  },
};

const PAGE = String.raw`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Film Beys for BLAST</title>
<style>
:root{--bg:#F1F5F9;--card:#fff;--ink:#1E293B;--soft:#475569;--line:#CBD5E1;--accent:#C2410C;--on:#fff;--ok:#15803D}
@media(prefers-color-scheme:dark){:root{--bg:#0F172A;--card:#1E293B;--ink:#F1F5F9;--soft:#B6C2D2;--line:#475569;--accent:#FB923C;--on:#1E293B;--ok:#86EFAC}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
main{max-width:680px;margin:auto;padding:20px 16px 190px}h1{font-size:26px;line-height:1.2;margin:0 0 8px}h2{font-size:19px;margin:28px 0 10px}p{margin:0 0 10px}ul{padding-left:20px;margin:0 0 14px}
.soft{color:var(--soft);font-size:14px}.box,.deck{background:var(--card);border:1.5px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:10px}
button,input,textarea{font:inherit;color:inherit;background:var(--card);border:1.5px solid var(--line);border-radius:9px;padding:9px 12px;min-height:46px;width:100%}
button{cursor:pointer}button:disabled{opacity:.55;cursor:default}:focus-visible{outline:3px solid var(--accent);outline-offset:1px}label{display:block;margin-bottom:10px}
.deck{display:block;text-align:left}.deck[aria-pressed=true]{border-color:var(--accent);box-shadow:inset 0 0 0 1.5px var(--accent)}
.top{display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;font-size:14px;color:var(--soft)}.top b{color:var(--accent)}.top .full{color:var(--ok)}
.beys{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.beys b{display:block;line-height:1.25}.beys span{display:block;font-size:14px;color:var(--soft)}
#bar{position:fixed;left:0;right:0;bottom:0;background:var(--card);border-top:1.5px solid var(--line);padding:12px 16px calc(12px + env(safe-area-inset-bottom))}#bar>div{max-width:648px;margin:auto}#bar p{margin:0 0 8px}
.go{background:var(--accent);border-color:var(--accent);color:var(--on);font-weight:600}.row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}textarea{min-height:300px;font:14px/1.6 ui-monospace,monospace;white-space:pre;overflow:auto}video{width:100%;max-height:60vh;border-radius:8px;margin-top:10px}
</style></head><body><main>
<h1>Film Beys for BLAST</h1>
<p>BLAST is learning to read combos from a photo. These are the decks it needs to see.</p>
<ul><li>Lay the deck in a row, <b>flipped over</b>, in the order shown. Any color is fine.</li><li>Get close, so the deck fills the screen. Move slowly for about <b>10 seconds</b>.</li><li>Filming several decks? Use one video and go <b>deck by deck</b>, about 10 seconds each.</li><li>Extra clips of a deck help most with a different light or table.</li></ul>
<label>Your name<input type="text" id="name" maxlength="40" autocomplete="nickname"></label>
<p class="soft">Your name shows on this page. By uploading, you let BLAST keep your videos and train with them. Film only Beys. Videos can include sound and, on some phones, your location. Ask Leaf to delete any of yours.</p>
<div id="admin"></div>
<label>Find a part<input type="search" id="find" placeholder="Try: Free Ball"></label>
<div id="list"></div>
<h2>Have something else?</h2><div class="box"><label>Left<input type="text" class="own" maxlength="80" placeholder="Dran Strike 3-60 Rush"></label><label>Middle<input type="text" class="own" maxlength="80"></label><label>Right<input type="text" class="own" maxlength="80"></label><button id="add">Add this deck</button></div>
<h2>Thank you</h2><p id="people" class="soft"></p>
</main><div id="bar"><div><p id="msg" role="status"></p><button id="up" class="go">Choose videos</button></div></div><input type="file" id="file" accept="video/*" multiple hidden>
<script>
var $=function(i){return document.getElementById(i)},S,key="",chosen=[],busy=false;
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function store(k,v){try{if(v===undefined)return localStorage.getItem(k)||"";localStorage.setItem(k,v)}catch(e){return ""}}
function say(t){$("msg").textContent=t}
function nice(d){return d.split("|").join(" / ")}
async function call(path,opt){opt=opt||{};if(key)opt.headers={"x-key":key};var r=await fetch(path,opt);if(!r.ok){var j=await r.json().catch(function(){return{}});throw new Error(j.error||"Something went wrong.")}return r}
function split(c){var m=c.match(/^(.*?) ((?:[0-9M]-\d\d|Operate|Turbo).*)$/)||c.match(/^(Glory Valkyrie|Bullet Griffon|Hells Nether|Valor Bison|Cutter Shinobi|Rampart Aegis) (.*)$/);return m?[m[1],m[2]]:[c,""]}
function bar(){$("up").disabled=busy||!chosen.length;if(busy)return;say(chosen.length===0?"Tap the decks in your video.":chosen.length===1?"1 deck chosen: "+nice(chosen[0]):chosen.length+" decks chosen. Film them in the numbered order.")}
function toggle(d){if(busy)return;var i=chosen.indexOf(d);if(i>=0)chosen.splice(i,1);else if(chosen.length>=8){say("Up to 8 decks per video.");return}else chosen.push(d);draw();bar()}
function card(p){var i=chosen.indexOf(p.deck),n=S.counts[p.deck]||0,c=el("button","deck"),t=el("span","top"),b=el("span","beys");c.setAttribute("aria-pressed",i>=0);
t.append(el("b","",i>=0?"#"+(i+1)+" in your video":"Tap to choose"),el("span",n>=p.goal?"full":"",n>=p.goal?"\u2713 "+n+" clips, done":n+" of "+p.goal+" clips"));
p.deck.split("|").forEach(function(x,j){var d=el("span"),s=split(x);d.append(el("span","",["Left","Middle","Right"][j]),el("b","",s[0]),el("span","",s[1]));b.append(d)});c.append(t,b);c.onclick=function(){toggle(p.deck)};return c}
function draw(){var L=$("list"),g=null,f=$("find").value.trim().toLowerCase(),y=scrollY;L.textContent="";
var own=chosen.filter(function(d){return !S.plan.some(function(p){return p.deck===d})}).map(function(d){return{group:"Your own decks",deck:d,goal:3}});
own.concat(S.plan).forEach(function(p){if(f&&chosen.indexOf(p.deck)<0&&p.deck.toLowerCase().indexOf(f)<0)return;if(p.group!==g){g=p.group;L.append(el("h2","",g))}L.append(card(p))});if(!L.firstChild)L.append(el("p","soft","No requested deck has that part. You can add your own below."));
$("people").textContent=Object.entries(S.people).sort(function(a,b){return b[1]-a[1]}).map(function(e){return e[0]+" ("+e[1]+")"}).join(", ")||"Be the first to send a clip.";scrollTo(0,y)}
function admin(){var R=$("admin");R.textContent="";if(!S.admin)return;
var e=el("details","box"),t=el("textarea"),b=el("button","go","Save list");e.append(el("summary","","Edit the list"),el("p","soft","One deck per line, left to right, split by |. Start a line with # for a heading. End a line with x5 to ask for 5 clips instead of 3. Removing a deck keeps its clips."),t,b);t.value=S.text;t.setAttribute("aria-label","Deck list");t.spellcheck=false;
b.onclick=async function(){b.disabled=true;try{await call("/api/plan",{method:"PUT",body:t.value});await load();say("List saved. Everyone sees it now.")}catch(x){say(x.message)}b.disabled=false};
var r=el("details","box"),fresh=S.clips.filter(function(c){return c.status==="new"}).length;r.open=fresh>0;r.append(el("summary","","Review clips ("+fresh+" new, "+S.clips.length+" total)"));
S.clips.sort(function(a,b){return(a.status==="new"?0:1)-(b.status==="new"?0:1)||(a.at<b.at?1:-1)}).forEach(function(c){var d=el("div","box");c.decks.forEach(function(x,i){d.append(el("p","",(c.decks.length>1?(i+1)+". ":"")+nice(x)))});d.append(el("p","soft","By "+(c.by||"unnamed")+", "+(c.size/1e6).toFixed(1)+" MB, "+c.status));
var w=el("div","row"),q="key="+encodeURIComponent(c.key);function act(n,f){var b=el("button","",n);b.onclick=async function(){b.disabled=true;try{await f(b)}catch(x){say(x.message)}b.disabled=false};w.append(b)}
act("Watch",async function(b){var v=el("video");v.controls=true;v.playsInline=true;v.src=URL.createObjectURL(await(await call("/api/clip?"+q)).blob());d.append(v);b.remove()});
if(c.status!=="approved")act("Approve",async function(){await call("/api/review?status=approved&"+q,{method:"POST"});await load()});if(c.status!=="rejected")act("Reject",async function(){await call("/api/review?status=rejected&"+q,{method:"POST"});await load()});
else act("Delete",async function(){if(confirm("Delete this clip for good?")){await call("/api/clip?"+q,{method:"DELETE"});await load()}});d.append(w);r.append(d)});R.append(e,r)}
async function load(){S=await(await call("/api/state")).json();draw();admin();bar()}
function piece(url,blob,tick){return new Promise(function(ok,no){var x=new XMLHttpRequest();x.open("PUT",url);x.upload.onprogress=function(e){tick(e.loaded)};x.onerror=function(){no(new Error("The connection dropped. Please try again."))};x.onload=function(){x.status===200?ok(JSON.parse(x.responseText)):no(new Error("The upload failed. Please try again."))};x.send(blob)})}
async function send(f,label){var s=await(await call("/api/start",{method:"POST",body:JSON.stringify({decks:chosen,name:$("name").value,type:f.type||"video/mp4",size:f.size})})).json(),q="key="+encodeURIComponent(s.key)+"&id="+encodeURIComponent(s.id),parts=[];
for(var i=0;i*S.part<f.size;i++){var from=i*S.part,blob=f.slice(from,from+S.part);for(var tries=0;;tries++){try{parts.push(await piece("/api/part?"+q+"&n="+(i+1),blob,function(n){say("Uploading"+label+"\u2026 "+Math.min(99,Math.round((from+n)/f.size*100))+"%. Keep this page open.")}));break}catch(e){if(tries>=3)throw e;await new Promise(function(r){setTimeout(r,1500*(tries+1))})}}}
await call("/api/finish?"+q,{method:"POST",body:JSON.stringify({parts:parts})})}
$("up").onclick=function(){if(!$("name").value.trim()){say("Please enter your name first.");$("name").focus();return}$("file").value="";$("file").click()};
$("file").onchange=async function(){var fs=[].slice.call(this.files),done=0;if(!fs.length)return;busy=true;bar();try{for(;done<fs.length;done++)await send(fs[done],fs.length>1?" "+(done+1)+" of "+fs.length:"");chosen=[];busy=false;await load();say("Got "+(done>1?"all "+done+" videos":"it")+", thank you!")}catch(e){busy=false;bar();say((done?done+" of "+fs.length+" sent. ":"")+e.message)}};
$("add").onclick=function(){var b=document.querySelectorAll(".own"),d=[].map.call(b,function(e){return e.value.replace(/[|]/g," ").replace(/\s+/g," ").trim()}).filter(Boolean).join("|");if(!d){say("Type at least one Bey first.");return}[].forEach.call(b,function(e){e.value=""});if(chosen.indexOf(d)<0)toggle(d)};
$("find").oninput=draw;$("name").value=store("clipName");$("name").onchange=function(){store("clipName",this.value)};
var h=new URLSearchParams(location.hash.slice(1)).get("k");if(h){history.replaceState(null,"",location.pathname);store("clipKey",h)}key=store("clipKey");load().catch(function(e){say(e.message)});
</script></body></html>`;

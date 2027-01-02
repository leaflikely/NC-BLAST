// NC BLAST clip collector: collaborators film designated combos to train the photo recognizer.
// Separate from the live app. Bindings: CLIPS (private R2 bucket), COLLAB_CODE and ADMIN_CODE (secrets).
// One row = three Beys, left to right, as they appear on the phone screen.
const PLAN = [
  ["Leaf's parts", "Shark Scale 3-60 Narrow|Wizard Rod 1-60 Free Ball|Cobalt Dragoon 9-60 Elevate"],
  ["Leaf's parts", "Aero Pegasus 7-60 Rush|Wizard Rod 1-60 Hexa|Meteor Dragoon 9-60 Low Orb"],
  ["Leaf's parts", "Shark Scale 7-60 Low Rush|Wizard Rod 5-60 Ball|Cobalt Dragoon 3-60 Level"],
  ["Most used", "Hover Wyvern 1-50 Orb|Phoenix Wing 1-70 Kick|Silver Wolf 7-70 Jolt"],
  ["Most used", "Suppress Superion 3-70 Free Flat|Golem Rock 5-50 Taper|Dran Buster 6-60 Flat"],
  ["Most used", "Tyranno Beat 9-70 Low Flat|Knight Shield 4-50 Point|Ring Aether 7-55 Wedge"],
  ["Most used", "Luster Dragoon 1-80 Unite|Clock Mirage 8-70 Rubber Accel|Scorpio Spear 4-60 Under Needle"],
  ["Most used", "Knight Mail 4-55 Low Point|Mummy Curse 0-70 Zap|Impact Drake 5-70 High Taper"],
  ["Most used", "Samurai Saber 6-70 Gear Rush|Samurai Calibur 7-80 Disk Ball|Hells Scythe 3-80 Merge"],
  ["Most used", "Tyranno Roar 5-80 Metal Taper|Orochi Cluster 0-60 Ignition|Dran Sword M-85 Trans Kick"],
  ["Help wanted", "Glory Valkyrie Kick|Dran Strike 1-60 Rush|Bullet Griffon Hexa"],
  ["Help wanted", "Hells Nether Narrow|Valor Bison Level|Cutter Shinobi Elevate"],
  ["Less common", "Blast Heavy 0-80 Accel|Wizard Arrow 2-60 Bound Spike|Cobalt Drake 2-70 Cyclone"],
  ["Less common", "Delta Peak Heavy 2-80 Disk Spike|Dran Dagger 3-85 Dot|Shark Edge 4-70 Gear Ball"],
  ["Less common", "Blitz Break Heavy 4-80 Gear Flat|Whale Wave 6-80 Gear Needle|Tricera Press 8-80 Gear Point"],
  ["Less common", "Eclipse Heavy 9-65 Gear Unite|Gust Bat 9-80 Glide|Unicorn Sting M-65 High Needle"],
  ["Less common", "Tread Tough Wheel 1-60 Low Cyclone|Black Shell 3-60 Metal Needle|Phoenix Feather 9-60 Metal Orb"],
  ["Less common", "Rage Flow Jaggy 7-60 Needle|Weiss Tiger 5-60 Quake|Ghost Circle 1-70 Spike"],
  ["Less common", "Blast Wheel 1-50 Trans Point|Flare Wheel 7-70 Under Flat|Knight Lance 3-70 Vortex"],
  ["Less common", "Arc Vertical 9-70 Wall Ball|Bite Croc 6-60 Wall Wedge|Draciel Shield 4-60 Yielding"],
  ["Less common", "Golem Rock Operate|Shark Scale Turbo|Rampart Aegis Free Ball"],
].map(([group, c], i) => ({ id: i + 1, group, combos: c.split("|") }));
const SETTINGS = ["Bright light", "Dim or warm light", "Different surface"];
const MAX_CLIP = 95 * 1024 * 1024;        // Cloudflare refuses uploads over 100 MB
const MAX_TOTAL = 6 * 1024 * 1024 * 1024; // stays inside the free 10 GB of storage

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const clean = (s, n) => String(s || "").replace(/[^\p{L}\p{N} .,'&+|-]/gu, "").trim().slice(0, n);

async function same(a, b) {
  const h = s => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  const [x, y] = await Promise.all([h(a), h(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}
async function roleOf(req, env) {
  const k = req.headers.get("x-key") || "";
  if (!k) return null;
  if (env.ADMIN_CODE && await same(k, env.ADMIN_CODE)) return "admin";
  if (env.COLLAB_CODE && await same(k, env.COLLAB_CODE)) return "collab";
  return null;
}
async function allClips(env) {
  const out = []; let cursor;
  do {
    const r = await env.CLIPS.list({ prefix: "clips/", include: ["customMetadata"], cursor });
    for (const o of r.objects) out.push({ key: o.key, size: o.size, at: o.uploaded, ...o.customMetadata });
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
  return out;
}
const reviews = async env => { const o = await env.CLIPS.get("reviews.json"); return o ? o.json() : {}; };

async function api(req, env, url) {
  const role = await roleOf(req, env);
  if (!role) return json({ error: "That link or code isn't valid." }, 401);
  const key = url.searchParams.get("key") || "";
  const validKey = /^clips\/[\w.-]+$/.test(key);

  if (url.pathname === "/api/state" && req.method === "GET") {
    const [clips, rev] = await Promise.all([allClips(env), reviews(env)]);
    const counts = {};
    for (const c of clips) {
      c.status = rev[c.key] || "new";
      if (c.lineup !== "0" && c.status !== "rejected") { const k = c.lineup + "-" + c.setting; counts[k] = (counts[k] || 0) + 1; }
    }
    return json({ role, plan: PLAN, settings: SETTINGS, counts, clips: role === "admin" ? clips : undefined });
  }

  if (url.pathname === "/api/clip" && req.method === "PUT") {
    const q = url.searchParams, type = (req.headers.get("content-type") || "").split(";")[0];
    const size = Number(req.headers.get("content-length"));
    const lineup = Number(q.get("lineup")), setting = Number(q.get("setting"));
    if (!/^video\/[\w.+-]+$/.test(type)) return json({ error: "Please choose a video." }, 415);
    if (!size || size > MAX_CLIP) return json({ error: "That video is too big. Keep it to about 10 seconds." }, 413);
    const plan = PLAN.find(p => p.id === lineup);
    const combos = plan ? plan.combos.join("|") : clean(q.get("combos"), 300);
    if ((!plan && lineup !== 0) || !combos || ![1, 2, 3].includes(setting)) return json({ error: "Pick which Beys are in the video." }, 400);
    const used = (await allClips(env)).reduce((n, c) => n + c.size, 0);
    if (used + size > MAX_TOTAL) return json({ error: "Storage is full. Please tell Leaf." }, 507);
    const ext = type === "video/quicktime" ? "mov" : type === "video/webm" ? "webm" : "mp4";
    const name = `clips/L${String(lineup).padStart(2, "0")}-S${setting}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    await env.CLIPS.put(name, req.body, {
      httpMetadata: { contentType: type },
      customMetadata: { lineup: String(lineup), setting: String(setting), combos: encodeURIComponent(combos), by: encodeURIComponent(clean(q.get("name"), 40)) },
    });
    return json({ ok: true });
  }

  if (role !== "admin") return json({ error: "Not allowed." }, 403);
  if (!validKey) return json({ error: "Unknown clip." }, 400);
  if (url.pathname === "/api/clip" && req.method === "GET") {
    const o = await env.CLIPS.get(key);
    if (!o) return json({ error: "Unknown clip." }, 404);
    return new Response(o.body, { headers: { "Content-Type": o.httpMetadata.contentType, "Content-Length": String(o.size), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  }
  if (url.pathname === "/api/clip" && req.method === "DELETE") { await env.CLIPS.delete(key); return json({ ok: true }); }
  if (url.pathname === "/api/review" && req.method === "POST") {
    const status = url.searchParams.get("status");
    if (!["approved", "rejected", "new"].includes(status)) return json({ error: "Unknown status." }, 400);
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
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BLAST clip collector</title>
<style>
:root{--bg:#F1F5F9;--card:#fff;--ink:#1E293B;--soft:#475569;--line:#CBD5E1;--accent:#C2410C;--ok:#15803D;--okbg:#DCFCE7}
@media(prefers-color-scheme:dark){:root{--bg:#0F172A;--card:#1E293B;--ink:#F1F5F9;--soft:#B6C2D2;--line:#475569;--accent:#FB923C;--ok:#86EFAC;--okbg:#14432A}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
main{max-width:680px;margin:auto;padding:20px 16px 60px}h1{font-size:26px;line-height:1.2;margin:0 0 8px}h2{font-size:19px;margin:28px 0 10px}p{margin:0 0 10px}
ol{padding-left:22px;margin:0 0 12px}.soft{color:var(--soft);font-size:14px}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:12px}
.top{display:flex;justify-content:space-between;gap:8px;margin-bottom:8px}.beys{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}
.bey b{display:block;line-height:1.25}.bey span{display:block;font-size:14px;color:var(--soft)}.btns{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
button,select,input[type=text]{font:inherit;color:inherit;background:transparent;border:1.5px solid var(--line);border-radius:9px;padding:9px;min-height:46px;width:100%}
button{font-size:14px;line-height:1.25;cursor:pointer}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid var(--accent);outline-offset:1px}
button.need{border-color:var(--accent);color:var(--accent);font-weight:600}button.done{background:var(--okbg);border-color:transparent;color:var(--ok)}button:disabled{opacity:.55;cursor:default}
label{display:block;margin-bottom:10px}.check{display:flex;gap:10px;align-items:flex-start}.check input{width:22px;height:22px;flex:none;margin-top:2px}
#msg{position:sticky;top:0;z-index:2;background:var(--ink);color:var(--bg);padding:10px 14px;border-radius:0 0 10px 10px}#msg:empty{display:none}video{width:100%;max-height:60vh;border-radius:8px;margin-top:10px}
</style></head><body><main>
<div id="msg" role="status"></div>
<h1>Help BLAST recognize Beys</h1>
<p>Film the combos below so BLAST can learn to read them from a photo.</p>
<div id="gate" class="card" hidden><label>Enter your code<input type="text" id="code" autocomplete="off"></label><button id="go" class="need">Open</button></div>
<div id="app" hidden>
<ol><li>Put the three Beys in a row, <b>flipped over</b>, in the order shown.</li><li>Fill the screen with them and film for <b>10 seconds</b>, moving slowly.</li><li>Do that three times, once for each button.</li></ol>
<p class="soft">Color doesn't matter, but every part must match. Film only the Beys: no faces. Videos can include sound and, on some phones, your location.</p>
<div class="card"><label>Your name or nickname<input type="text" id="name" maxlength="40" autocomplete="nickname"></label>
<label class="check"><input type="checkbox" id="ok"><span>I filmed these myself, and BLAST may keep them and use them to train its recognizer. I can ask Leaf to delete them.</span></label></div>
<div id="review"></div><div id="list"></div>
<h2>Have different parts?</h2><div class="card"><p class="soft">Film any one to three Beys and list them left to right, for example: Dran Strike 3-60 Rush</p>
<label>Left<input type="text" class="own" maxlength="80"></label><label>Middle<input type="text" class="own" maxlength="80"></label><label>Right<input type="text" class="own" maxlength="80"></label><div class="btns" id="ownb"></div></div>
</div><input type="file" id="file" accept="video/*" hidden></main>
<script>
var $=function(i){return document.getElementById(i)},S,key="",job=null,busy=false;
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function store(k,v){try{if(v===undefined)return localStorage.getItem(k)||"";localStorage.setItem(k,v)}catch(e){return ""}}
function say(t){$("msg").textContent=t}
async function call(path,opt){opt=opt||{};opt.headers={"x-key":key};var r=await fetch(path,opt);if(!r.ok){var j=await r.json().catch(function(){return{}});throw new Error(j.error||"Something went wrong.")}return r}
function split(c){var m=c.match(/^(.*?) ((?:[0-9M]-\d\d|Operate|Turbo).*)$/);if(m)return[m[1],m[2]];m=c.match(/^(Glory Valkyrie|Bullet Griffon|Hells Nether|Valor Bison|Cutter Shinobi|Rampart Aegis) (.*)$/);return m?[m[1],m[2]]:[c,""]}
function pick(lineup,setting,combos){if(busy)return;if(!$("ok").checked){say("Please tick the permission box first.");$("ok").focus();return}job={lineup:lineup,setting:setting,combos:combos};$("file").value="";$("file").click()}
function buttons(box,id,combos){S.settings.forEach(function(s,i){var n=id?S.counts[id+"-"+(i+1)]||0:0,b=el("button",n?"done":"need",(n?"\u2713 ":"")+s);b.onclick=function(){var c=combos();if(!c){say("List at least one Bey first.");return}pick(id,i+1,c)};box.append(b)})}
function draw(){var L=$("list"),g="";L.textContent="";S.plan.forEach(function(p){if(p.group!==g){g=p.group;L.append(el("h2","",g))}
var c=el("div","card"),t=el("div","top"),n=[1,2,3].filter(function(i){return S.counts[p.id+"-"+i]}).length;t.append(el("b","","Lineup "+p.id),el("span","soft",n+" of 3 filmed"));
var b=el("div","beys");p.combos.forEach(function(x,i){var d=el("div","bey"),s=split(x);d.append(el("span","",["Left","Middle","Right"][i]),el("b","",s[0]),el("span","",s[1]));b.append(d)});
var w=el("div","btns");buttons(w,p.id,function(){return p.combos.join("|")});c.append(t,b,w);L.append(c)});
$("ownb").textContent="";buttons($("ownb"),0,function(){var v=[].map.call(document.querySelectorAll(".own"),function(e){return e.value.trim()});return v.some(Boolean)?v.map(function(x){return x||"empty"}).join("|"):""});
if(S.role==="admin")admin()}
function admin(){var R=$("review");R.textContent="";R.append(el("h2","","Clips to review ("+S.clips.filter(function(c){return c.status==="new"}).length+" new)"));
S.clips.sort(function(a,b){return (a.status==="new"?0:1)-(b.status==="new"?0:1)||(a.at<b.at?1:-1)}).forEach(function(c){var d=el("div","card");d.append(el("b","",decodeURIComponent(c.combos).split("|").join("  /  ")),el("p","soft",(c.lineup==="0"?"Own parts":"Lineup "+c.lineup)+", "+S.settings[c.setting-1].toLowerCase()+", by "+(decodeURIComponent(c.by)||"unnamed")+", "+(c.size/1e6).toFixed(1)+" MB, "+c.status));
var w=el("div","btns"),q="key="+encodeURIComponent(c.key);function act(t,f){var b=el("button","",t);b.onclick=async function(){b.disabled=true;try{await f(b)}catch(e){say(e.message)}b.disabled=false};w.append(b)}
act("Watch",async function(b){var v=el("video");v.controls=true;v.playsInline=true;v.src=URL.createObjectURL(await(await call("/api/clip?"+q)).blob());d.append(v);b.remove()});
if(c.status==="new"){act("Approve",async function(){await call("/api/review?status=approved&"+q,{method:"POST"});await load()});act("Reject",async function(){await call("/api/review?status=rejected&"+q,{method:"POST"});await load()})}
else act("Delete",async function(){if(confirm("Delete this clip for good?")){await call("/api/clip?"+q,{method:"DELETE"});await load()}});
d.append(w);R.append(d)})}
async function load(){S=await(await call("/api/state")).json();$("gate").hidden=true;$("app").hidden=false;draw()}
$("file").onchange=function(){var f=this.files[0];if(!f||!job)return;if(f.size>95*1048576){say("That video is too big. Keep it to about 10 seconds.");return}
busy=true;var j=job,x=new XMLHttpRequest();x.open("PUT","/api/clip?"+new URLSearchParams({lineup:j.lineup,setting:j.setting,combos:j.combos,name:$("name").value}));x.setRequestHeader("x-key",key);x.setRequestHeader("Content-Type",f.type||"video/mp4");
x.upload.onprogress=function(e){say("Uploading\u2026 "+Math.round(e.loaded/e.total*100)+"%. Keep this page open.")};
x.onerror=function(){busy=false;say("The upload failed. Check your connection and try again.")};
x.onload=function(){busy=false;var r={};try{r=JSON.parse(x.responseText)}catch(e){}if(x.status===200){say("Got it, thank you!");load().catch(function(e){say(e.message)})}else say(r.error||"The upload failed. Please try again.")};say("Uploading\u2026");x.send(f)};
$("name").value=store("clipName");$("name").onchange=function(){store("clipName",this.value)};$("ok").checked=store("clipOk")==="1";$("ok").onchange=function(){store("clipOk",this.checked?"1":"")};
function start(k){key=k;load().then(function(){store("clipKey",k);say("")}).catch(function(e){$("gate").hidden=false;if(k)say(e.message)})}
$("go").onclick=function(){start($("code").value.trim())};
var h=new URLSearchParams(location.hash.slice(1)).get("k");if(h)history.replaceState(null,"",location.pathname);start(h||store("clipKey"));
</script></body></html>`;

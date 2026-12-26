// NC BLAST mydeck-card.js | last updated: 2026-12-26b | player cards (flag 1041): the Player card tab on /mydeck.
// A small editor for a printable trading card (2.5 x 3.5 in): background, up to 4 images, the player's name and the QR code.
// Order from back to front is always background, images, name, QR code, so nothing can cover the code.
// Combos are never drawn on the card. The design saves by itself through /api/card/design and /api/card/image.
// Used by mydeck.js as window.NcbPlayerCard.
(function () {
  "use strict";
  const h = React.createElement;
  const W = 1500, H = 2100; // 600 dots per inch; every position and size below uses these units
  const MAX_IMAGES = 4;
  const QR_MIN = 520, QR_MAX = 1200, EDGE = 75; // smallest code that still scans when printed; EDGE keeps it off the cut line
  const PAIRS = [
    ["Midnight", "#0F172A", "#F97316"], ["Royal", "#1E3A8A", "#FACC15"], ["Crimson", "#7F1D1D", "#FCD34D"], ["Forest", "#14532D", "#A3E635"],
    ["Violet", "#4C1D95", "#22D3EE"], ["Steel", "#334155", "#38BDF8"], ["Snow", "#F8FAFC", "#DC2626"], ["Mono", "#0A0A0A", "#E5E7EB"]
  ];
  const BACKGROUNDS = [["solid", "Solid"], ["fade", "Fade"], ["glow", "Glow"], ["half", "Halves"], ["slash", "Slash"], ["stripes", "Stripes"], ["burst", "Burst"], ["rings", "Rings"], ["checks", "Checks"], ["dots", "Dots"]];
  const FONTS = ["Outfit", "Bebas Neue", "Russo One", "Orbitron", "Oswald", "Rajdhani", "Bangers", "Permanent Marker", "Pacifico", "Press Start 2P"];
  const HAS_BOLD = ["Outfit", "Orbitron", "Oswald", "Rajdhani"]; // the others come in one weight; a faked bold fills in the letters
  const FONT_CSS = "https://fonts.googleapis.com/css2?family=Bangers&family=Bebas+Neue&family=Orbitron:wght@400;900&family=Oswald:wght@400;700&family=Outfit:wght@400;900&family=Pacifico&family=Permanent+Marker&family=Press+Start+2P&family=Rajdhani:wght@500;700&family=Russo+One&display=swap";
  const START = {
    bg: { kind: "fade", a: "#1E3A8A", b: "#0F172A" },
    name: { text: "", font: "Outfit", color: "#FFFFFF", line: "#0F172A", lineW: 14, bold: true, italic: false, caps: false, under: false, x: 750, y: 1740, s: 200, r: 0 },
    qr: { x: 750, y: 1170, s: 740 },
    images: []
  };

  const num = (v, lo, hi, def) => (typeof v === "number" && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def);
  const hexColor = (v, def) => (/^#[0-9a-f]{6}$/i.test(v) ? v : def);
  const keepQr = q => { const s = num(q.s, QR_MIN, QR_MAX, 740), m = s / 2 + EDGE; return { s, x: num(q.x, m, W - m, 750), y: num(q.y, m, H - m, 1170) }; };
  const turn = r => { r = ((r % 360) + 540) % 360 - 180; return r === -180 ? 180 : r; };
  // Keep only known settings, so an old or odd save can never break the page.
  function tidy(d) {
    const s = d && typeof d === "object" ? d : {}, b = s.bg || {}, n = s.name && typeof s.name === "object" ? s.name : {}, N = START.name;
    return {
      bg: { kind: BACKGROUNDS.some(k => k[0] === b.kind) ? b.kind : START.bg.kind, a: hexColor(b.a, START.bg.a), b: hexColor(b.b, START.bg.b) },
      name: {
        text: typeof n.text === "string" ? n.text.slice(0, 30) : "", font: FONTS.includes(n.font) ? n.font : N.font,
        color: hexColor(n.color, N.color), line: hexColor(n.line, N.line), lineW: num(n.lineW, 0, 60, N.lineW),
        bold: n.bold === undefined ? N.bold : !!n.bold, italic: !!n.italic, caps: !!n.caps, under: !!n.under,
        x: num(n.x, 0, W, N.x), y: num(n.y, 0, H, N.y), s: num(n.s, 60, 600, N.s), r: num(n.r, -180, 180, 0)
      },
      qr: keepQr(s.qr || {}),
      images: (Array.isArray(s.images) ? s.images : []).filter(i => i && /^[a-f0-9]{12}$/.test(i.id)).slice(0, MAX_IMAGES)
        .map(i => ({ id: i.id, x: num(i.x, 0, W, 750), y: num(i.y, 0, H, 400), s: num(i.s, 0.05, 8, 1), r: num(i.r, -180, 180, 0), fx: !!i.fx, fy: !!i.fy }))
    };
  }

  /* ---------- drawing ---------- */
  function background(x, { kind, a, b }) {
    const fill = c => { x.fillStyle = c; x.fillRect(0, 0, W, H); };
    const poly = (...p) => { x.beginPath(); p.forEach(([X, Y], i) => (i ? x.lineTo(X, Y) : x.moveTo(X, Y))); x.closePath(); x.fill(); };
    x.save();
    fill(a);
    x.fillStyle = x.strokeStyle = b;
    if (kind === "fade") { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, b); fill(g); }
    else if (kind === "glow") { const g = x.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, 1250); g.addColorStop(0, b); g.addColorStop(1, a); fill(g); }
    else if (kind === "half") x.fillRect(0, H / 2, W, H / 2);
    else if (kind === "slash") poly([0, 1500], [W, 600], [W, H], [0, H]);
    else if (kind === "stripes") { x.lineWidth = 130; for (let i = -H; i < W + H; i += 370) { x.beginPath(); x.moveTo(i, H + 100); x.lineTo(i + H + 200, -100); x.stroke(); } }
    else if (kind === "burst") for (let i = 0; i < 16; i++) { const t = i * Math.PI / 8, u = t + Math.PI / 16; poly([W / 2, H / 2], [W / 2 + 2600 * Math.cos(t), H / 2 + 2600 * Math.sin(t)], [W / 2 + 2600 * Math.cos(u), H / 2 + 2600 * Math.sin(u)]); }
    else if (kind === "rings") { x.lineWidth = 60; for (let r = 170; r < 1400; r += 210) { x.beginPath(); x.arc(W / 2, H / 2, r, 0, 7); x.stroke(); } }
    else if (kind === "checks") { for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2) x.fillRect(i * 300, j * 300, 300, 300); }
    else if (kind === "dots") for (let j = 0; j < 12; j++) for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(i * 188 + (j % 2 ? 94 : 0), j * 188 + 20, 42, 0, 7); x.fill(); }
    x.restore();
  }
  function roundBox(x, X, Y, w, ht, r) {
    x.beginPath(); x.moveTo(X + r, Y);
    x.arcTo(X + w, Y, X + w, Y + ht, r); x.arcTo(X + w, Y + ht, X, Y + ht, r); x.arcTo(X, Y + ht, X, Y, r); x.arcTo(X, Y, X + w, Y, r);
    x.closePath();
  }
  const fontOf = (n, size) => `${n.italic ? "italic " : ""}${n.bold && HAS_BOLD.includes(n.font) ? 900 : 400} ${size}px "${n.font}", Outfit, system-ui, sans-serif`;
  const ruler = document.createElement("canvas").getContext("2d");
  // Work out the name's real size on the card. A long name shrinks so it always fits.
  function measureName(n, sample) {
    const t = n.text.trim() || sample, text = n.caps ? t.toUpperCase() : t, a = n.r * Math.PI / 180;
    const room = Math.min((W - 90) / Math.max(Math.abs(Math.cos(a)), 0.01), (H - 90) / Math.max(Math.abs(Math.sin(a)), 0.01));
    ruler.font = fontOf(n, 200);
    const size = Math.min(n.s, 200 * room / Math.max(1, ruler.measureText(text).width));
    ruler.font = fontOf(n, size);
    const mt = ruler.measureText(text), up = mt.actualBoundingBoxAscent || size * 0.75, down = mt.actualBoundingBoxDescent || 0;
    return { text, size, w: mt.width, h: up + down, base: (up - down) / 2 };
  }
  // The box around one item: middle, half width, half height, turn.
  function boxOf(d, key, pics, sample) {
    if (key === "qr") return { x: d.qr.x, y: d.qr.y, w: d.qr.s / 2, h: d.qr.s / 2, r: 0 };
    if (key === "name") { const m = measureName(d.name, sample); return m.text ? { x: d.name.x, y: d.name.y, w: m.w / 2 + 25, h: m.h / 2 + 25, r: d.name.r } : null; }
    const i = d.images.find(o => o.id === key), p = i && pics[key];
    if (!p) return null;
    const k = 1000 / Math.max(p.width, p.height) * i.s;
    return { x: i.x, y: i.y, w: p.width * k / 2, h: p.height * k / 2, r: i.r };
  }
  const spin = (X, Y, r) => { const a = r * Math.PI / 180; return [X * Math.cos(a) - Y * Math.sin(a), X * Math.sin(a) + Y * Math.cos(a)]; };
  // Corner grips: bottom right sizes, top right turns. Pulled back onto the card when the item is bigger than it.
  function gripsOf(b, key) {
    const at = (X, Y) => { const [dx, dy] = spin(X, Y, b.r); return [Math.max(70, Math.min(W - 70, b.x + dx)), Math.max(70, Math.min(H - 70, b.y + dy))]; };
    return { size: at(b.w, b.h), turn: key === "qr" ? null : at(b.w, -b.h) };
  }
  // edit: { sel, guideX, guideY } while editing. Left out for the download, so no sample words or grips end up on the card.
  function draw(cv, d, pics, qr, edit) {
    const x = cv.getContext("2d");
    x.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    x.clearRect(0, 0, W, H);
    background(x, d.bg);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    for (const i of d.images) {
      const b = boxOf(d, i.id, pics);
      if (!b) continue;
      x.save(); x.translate(b.x, b.y); x.rotate(b.r * Math.PI / 180); x.scale(i.fx ? -1 : 1, i.fy ? -1 : 1);
      x.drawImage(pics[i.id], -b.w, -b.h, b.w * 2, b.h * 2); x.restore();
    }
    const n = d.name, m = measureName(n, edit ? "Your name" : "");
    if (m.text) {
      x.save(); x.translate(n.x, n.y); x.rotate(n.r * Math.PI / 180);
      x.globalAlpha = n.text.trim() ? 1 : 0.45;
      x.font = fontOf(n, m.size); x.textAlign = "center"; x.textBaseline = "alphabetic"; x.lineJoin = "round";
      const bar = Math.max(6, m.size * 0.07), barY = m.base + m.size * 0.1;
      if (n.lineW > 0) {
        x.strokeStyle = x.fillStyle = n.line; x.lineWidth = n.lineW * 2;
        x.strokeText(m.text, 0, m.base);
        if (n.under) x.fillRect(-m.w / 2 - n.lineW, barY - n.lineW, m.w + n.lineW * 2, bar + n.lineW * 2);
      }
      x.fillStyle = n.color; x.fillText(m.text, 0, m.base);
      if (n.under) x.fillRect(-m.w / 2, barY, m.w, bar);
      x.restore();
    }
    // Last, on its own white square: nothing can cover the code or blend into it.
    const S = d.qr.s, qx = d.qr.x - S / 2, qy = d.qr.y - S / 2, pad = S * 0.097;
    x.fillStyle = "#fff"; roundBox(x, qx, qy, S, S, S * 0.06); x.fill();
    x.drawImage(qr, qx + pad, qy + pad, S - pad * 2, S - pad * 2);
    if (!edit) return;

    if (edit.guideX) { x.fillStyle = "#22D3EE"; x.fillRect(W / 2 - 3, 0, 6, H); }
    if (edit.guideY) { x.fillStyle = "#22D3EE"; x.fillRect(0, H / 2 - 3, W, 6); }
    const b = edit.sel && boxOf(d, edit.sel, pics, "Your name");
    if (!b) return;
    x.save(); x.translate(b.x, b.y); x.rotate(b.r * Math.PI / 180);
    x.lineWidth = 14; x.strokeStyle = "#fff"; x.strokeRect(-b.w, -b.h, b.w * 2, b.h * 2);
    x.lineWidth = 8; x.strokeStyle = "#2563EB"; x.setLineDash([30, 20]); x.strokeRect(-b.w, -b.h, b.w * 2, b.h * 2);
    x.restore();
    const g = gripsOf(b, edit.sel);
    for (const [k, sign] of [["size", "\u2921"], ["turn", "\u21BB"]]) {
      if (!g[k]) continue;
      x.beginPath(); x.arc(g[k][0], g[k][1], 58, 0, 7); x.fillStyle = "#2563EB"; x.fill(); x.lineWidth = 10; x.strokeStyle = "#fff"; x.stroke();
      x.fillStyle = "#fff"; x.font = "700 70px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(sign, g[k][0], g[k][1] + 4);
    }
  }

  /* ---------- images ---------- */
  const toImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That picture could not be opened. Try a JPG or PNG.")); i.src = src; });
  // Shrink an image before saving it. This also drops hidden details such as where a photo was taken.
  // See-through images (logos, cutouts) stay see-through.
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await toImage(url);
      const size = max => {
        const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        return c;
      };
      const small = size(200), px = small.getContext("2d").getImageData(0, 0, small.width, small.height).data;
      let clear = false;
      for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { clear = true; break; }
      if (clear) for (const max of [1500, 1200, 900, 700, 500, 350]) { const s = size(max).toDataURL("image/png"); if (s.length < 690000) return s; }
      else { const c = size(1500); for (const q of [0.85, 0.7, 0.55, 0.4]) { const s = c.toDataURL("image/jpeg", q); if (s.length < 690000) return s; } }
      throw new Error("That picture is too large. Try a smaller one.");
    } finally { URL.revokeObjectURL(url); }
  }

  /* ---------- saving ---------- */
  // Each card's design lives here while the page is open, so switching tabs never loses or reloads it.
  const store = {};
  const unsaved = m => !!m && m.loaded && JSON.stringify(m.design) !== m.saved;
  async function push(m, api) {
    clearTimeout(m.timer);
    if (m.busy || !unsaved(m)) return;
    const d = m.design, sent = JSON.stringify(d);
    m.busy = true; m.tell("Saving\u2026");
    try {
      for (const i of d.images) if (!m.kept.has(i.id)) { await api("image", { id: m.id, image: i.id, data: m.data[i.id] }); m.kept.add(i.id); }
      await api("design", { id: m.id, design: d }); // the server drops images the design no longer uses
      m.kept = new Set(d.images.map(i => i.id));
      m.saved = sent; m.busy = false;
      if (unsaved(m)) return push(m, api);
      m.tell("Saved");
    } catch (e) { m.busy = false; m.tell(e.status === 403 ? "This phone is no longer connected to this card." : "Not saved"); }
  }

  function NcbPlayerCard({ id, qr, api }) {
    const m = store[id] || (store[id] = { id, design: START, data: {}, pics: {}, kept: new Set(), saved: "", loaded: false, busy: false, timer: 0, status: "Saved", past: [], pastAt: 0, tell() {} });
    const [, redraw] = useState(0);
    const [sel, setSel] = useState("");
    const [guide, setGuide] = useState({});
    const [msg, setMsg] = useState("");
    const [out, setOut] = useState("");
    const canvas = useRef(null), pick = useRef(null), hold = useRef({ fingers: new Map(), start: null }).current;
    const again = () => redraw(n => n + 1);
    const d = m.design;

    async function load() {
      setMsg("");
      try {
        const got = tidy((await api("design?id=" + id)).design);
        const all = await Promise.all(got.images.map(async i => { const r = await api(`image?id=${id}&image=${i.id}`); return r.data ? [i.id, r.data, await toImage(r.data)] : null; }));
        for (const a of all) if (a) { m.data[a[0]] = a[1]; m.pics[a[0]] = a[2]; m.kept.add(a[0]); }
        got.images = got.images.filter(i => m.pics[i.id]);
        m.design = got; m.saved = JSON.stringify(got); m.loaded = true; again();
      } catch (e) { setMsg(e.message); }
    }
    const fontReady = n => Promise.all([400, 900].map(w => document.fonts.load(`${w} 60px "${n.font}"`))).catch(() => {});
    useEffect(() => {
      m.tell = s => { m.status = s; again(); };
      if (!document.getElementById("ncb-card-fonts")) {
        const l = document.createElement("link");
        l.id = "ncb-card-fonts"; l.rel = "stylesheet"; l.href = FONT_CSS; l.onload = () => fontReady(m.design.name).then(again);
        document.head.appendChild(l);
      }
      if (!m.loaded) load();
      const online = () => push(m, api);
      const leaving = e => { if (unsaved(m)) { e.preventDefault(); e.returnValue = ""; } };
      window.addEventListener("online", online);
      window.addEventListener("beforeunload", leaving);
      return () => { window.removeEventListener("online", online); window.removeEventListener("beforeunload", leaving); m.tell = s => { m.status = s; }; push(m, api); };
    }, []);
    useEffect(() => { let off = false; fontReady(d.name).then(() => { if (!off) again(); }); return () => { off = true; }; }, [d.name.font, m.loaded]);
    useEffect(() => { if (canvas.current && m.loaded) draw(canvas.current, d, m.pics, qr, Object.assign({ sel }, guide)); });

    // Quick changes in a row (a slider, a drag) count as one step for Undo.
    function change(next) {
      const now = Date.now();
      if (now - m.pastAt > 600) { m.past.push(m.design); if (m.past.length > 40) m.past.shift(); }
      m.pastAt = now;
      m.design = next;
      settle();
    }
    function settle() { if (out) setOut(""); clearTimeout(m.timer); m.timer = setTimeout(() => push(m, api), 700); again(); }
    function undo() {
      if (!m.past.length) return;
      m.design = m.past.pop(); m.pastAt = 0;
      if (sel !== "qr" && sel !== "name" && sel !== "bg" && !m.design.images.some(i => i.id === sel)) setSel("");
      settle();
    }
    const setPart = (part, patch) => change(Object.assign({}, m.design, { [part]: part === "qr" ? keepQr(Object.assign({}, m.design.qr, patch)) : Object.assign({}, m.design[part], patch) }));
    const setItem = (key, patch) => {
      if (patch.x !== undefined) patch.x = num(patch.x, 0, W, 750);
      if (patch.y !== undefined) patch.y = num(patch.y, 0, H, 1050);
      if (key === "qr" || key === "name") return setPart(key, patch);
      change(Object.assign({}, m.design, { images: m.design.images.map(i => (i.id === key ? Object.assign({}, i, patch) : i)) }));
    };
    const item = key => (key === "qr" || key === "name" ? m.design[key] : m.design.images.find(i => i.id === key));
    const limits = key => (key === "qr" ? [QR_MIN, QR_MAX] : key === "name" ? [60, 600] : [0.05, 8]);

    async function choose(e) {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      setMsg("Adding your image\u2026");
      try {
        const data = await shrink(file), pic = await toImage(data);
        const key = [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, "0")).join("");
        m.data[key] = data; m.pics[key] = pic; m.pastAt = 0;
        const fit = Math.min(1300 / pic.width, 680 / pic.height) * Math.max(pic.width, pic.height) / 1000;
        change(Object.assign({}, m.design, { images: m.design.images.concat({ id: key, x: 750, y: 400, s: Math.max(0.05, Math.min(8, fit)), r: 0, fx: false, fy: false }).slice(0, MAX_IMAGES) }));
        setSel(key); setMsg("");
      } catch (er) { setMsg(er.message); }
    }
    async function download() {
      await fontReady(m.design.name);
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      draw(c, m.design, m.pics, qr, null);
      c.toBlob(b => {
        if (!b) return setMsg("The card could not be made. Try smaller images.");
        const url = URL.createObjectURL(b), a = document.createElement("a");
        a.href = url; a.download = "blast-player-card.png";
        document.body.appendChild(a); a.click(); a.remove();
        setOut(url);
      }, "image/png");
    }

    /* ---------- touching the card: one finger moves (or uses a grip), two fingers size and turn ---------- */
    const spot = e => { const r = canvas.current.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    const inside = (key, [X, Y]) => {
      const b = boxOf(m.design, key, m.pics, "Your name");
      if (!b) return false;
      const [dx, dy] = spin(X - b.x, Y - b.y, -b.r);
      return Math.abs(dx) <= Math.max(b.w, 60) && Math.abs(dy) <= Math.max(b.h, 60);
    };
    const itemAt = p => ["qr", "name"].concat(m.design.images.map(i => i.id).reverse()).find(k => inside(k, p)) || "";
    function begin(key, how) {
      const it = item(key), pts = [...hold.fingers.values()];
      if (!it) { hold.start = null; return; }
      // The name may be drawn smaller than its set size to fit; start from what is on screen.
      hold.start = { key, how, pts, x: it.x, y: it.y, s: key === "name" ? measureName(it, "Your name").size : it.s, r: it.r || 0 };
      m.pastAt = 0;
    }
    function down(e) {
      if (e.button) return;
      const p = spot(e);
      try { canvas.current.setPointerCapture(e.pointerId); } catch (er) { /* old browser */ }
      hold.fingers.set(e.pointerId, p);
      if (hold.fingers.size === 2 && hold.start) return begin(hold.start.key, "pinch");
      if (hold.fingers.size > 1) return;
      const b = sel && sel !== "bg" && boxOf(m.design, sel, m.pics, "Your name");
      if (b) {
        const g = gripsOf(b, sel), near = c => c && Math.hypot(c[0] - p[0], c[1] - p[1]) < 110;
        const how = near(g.size) ? "size" : near(g.turn) ? "turn" : "";
        if (how) return begin(sel, how);
      }
      // Dragging inside the selected item moves it even when something sits on top; a plain tap picks the top item.
      const top = itemAt(p), key = b && inside(sel, p) ? sel : top;
      if (key !== sel) setSel(key);
      if (key) { begin(key, "move"); if (hold.start) hold.start.top = top; } else hold.start = null;
    }
    const snapTurn = r => { r = turn(r); const q = Math.round(r / 90) * 90; return Math.abs(r - q) < 4 ? turn(q) : r; };
    function move(e) {
      if (!hold.fingers.has(e.pointerId)) return;
      hold.fingers.set(e.pointerId, spot(e));
      const o = hold.start;
      if (!o) return;
      const now = [...hold.fingers.values()], [lo, hi] = limits(o.key), patch = {};
      if (o.how === "pinch") {
        if (now.length < 2 || o.pts.length < 2) return;
        const gap = p => Math.max(40, Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1])), ang = p => Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) * 180 / Math.PI;
        const mid = p => [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2], a = mid(o.pts), b = mid(now);
        patch.s = num(o.s * gap(now) / gap(o.pts), lo, hi, o.s);
        patch.x = o.x + b[0] - a[0]; patch.y = o.y + b[1] - a[1];
        if (o.key !== "qr") patch.r = snapTurn(o.r + ang(now) - ang(o.pts));
      } else {
        const p = now[0], q = o.pts[0];
        if (o.how === "move") {
          if (!o.moved && Math.hypot(p[0] - q[0], p[1] - q[1]) < 14) return; // a tap only selects
          o.moved = true;
          patch.x = o.x + p[0] - q[0]; patch.y = o.y + p[1] - q[1];
          const gx = Math.abs(patch.x - W / 2) < 22, gy = Math.abs(patch.y - H / 2) < 22;
          if (gx) patch.x = W / 2;
          if (gy) patch.y = H / 2;
          if (gx !== !!guide.guideX || gy !== !!guide.guideY) setGuide({ guideX: gx, guideY: gy });
        } else if (o.how === "size") patch.s = num(o.s * Math.hypot(p[0] - o.x, p[1] - o.y) / Math.max(60, Math.hypot(q[0] - o.x, q[1] - o.y)), lo, hi, o.s);
        else patch.r = snapTurn(o.r + (Math.atan2(p[1] - o.y, p[0] - o.x) - Math.atan2(q[1] - o.y, q[0] - o.x)) * 180 / Math.PI);
      }
      m.pastAt = o.kept ? Date.now() : 0; o.kept = true; // the whole gesture is one Undo step
      setItem(o.key, patch);
    }
    function up(e) {
      if (!hold.fingers.delete(e.pointerId)) return;
      if (hold.fingers.size === 1 && hold.start) return begin(hold.start.key, "move"); // one finger left: keep moving
      const o = hold.start;
      if (e.type === "pointerup" && o && o.how === "move" && !o.moved && o.top && o.top !== sel) setSel(o.top);
      if (!hold.fingers.size) { hold.start = null; m.pastAt = 0; if (guide.guideX || guide.guideY) setGuide({}); }
    }

    if (!m.loaded) return h("div", { className: "card" }, h("p", { role: "status" }, msg || "Loading your card\u2026"), msg ? h("button", { className: "main", type: "button", onClick: load }, "Try again") : null);

    /* ---------- settings under the card ---------- */
    const btn = (label, on, click, extra) => h("button", Object.assign({ key: label, type: "button", "aria-pressed": on === null ? undefined : !!on, className: on ? "on" : "", onClick: click }, extra), label);
    const slider = (label, value, min, max, step, set) => h("label", { className: "opt" }, h("b", null, label), h("input", { type: "range", min, max, step, value, onChange: e => set(+e.target.value) }));
    const color = (label, value, set) => h("label", { className: "opt", style: { flex: 1 } }, h("b", null, label), h("input", { type: "color", value, onChange: e => set(e.target.value) }));
    const row = (...kids) => h("div", { className: "tabs2" }, ...kids);
    // Sliders for size feel even when they work on a curve: small images need fine steps.
    const sizeSlider = (label, key) => { const [lo, hi] = limits(key), v = item(key).s; return slider(label, Math.log(v / lo) / Math.log(hi / lo), 0, 1, 0.005, t => setItem(key, { s: lo * Math.pow(hi / lo, t) })); };
    const turnSlider = key => slider(`Turn (${Math.round(item(key).r)}\u00b0)`, item(key).r, -180, 180, 1, v => setItem(key, { r: snapTurn(v) }));
    const center = key => btn("Center it", null, () => { m.pastAt = 0; setItem(key, { x: W / 2 }); });
    const image = d.images.find(i => i.id === sel), at = image ? d.images.indexOf(image) : -1, n = d.name;
    const shift = by => { const l = d.images.slice(); l.splice(at, 1); l.splice(at + by, 0, image); m.pastAt = 0; change(Object.assign({}, m.design, { images: l })); };

    let panel;
    if (sel === "name") panel = [
      h("label", { key: "t", className: "opt" }, h("b", null, "Name"), h("input", { value: n.text, maxLength: 30, autoComplete: "off", placeholder: "Your name", onChange: e => setPart("name", { text: e.target.value }) })),
      h("div", { key: "f", className: "opt", role: "group", "aria-label": "Font" }, h("b", null, "Font"), h("div", { className: "fonts" }, FONTS.map(f => btn(f, n.font === f, () => setPart("name", { font: f }), { style: { fontFamily: `"${f}", Outfit, sans-serif`, fontWeight: 400 } })))),
      h("div", { key: "s", className: "opt", role: "group", "aria-label": "Style" }, h("b", null, "Style"), row(
        btn("Bold", n.bold && HAS_BOLD.includes(n.font), () => setPart("name", { bold: !n.bold }), { disabled: !HAS_BOLD.includes(n.font) }), btn("Italic", n.italic, () => setPart("name", { italic: !n.italic }), { style: { fontStyle: "italic" } }),
        btn("CAPS", n.caps, () => setPart("name", { caps: !n.caps })), btn("Underline", n.under, () => setPart("name", { under: !n.under }), { style: { textDecoration: "underline" } }))),
      h("div", { key: "c", style: { display: "flex", gap: 10 } }, color("Text color", n.color, v => setPart("name", { color: v })), color("Outline color", n.line, v => setPart("name", { line: v }))),
      h("div", { key: "o" }, slider(n.lineW ? "Outline thickness" : "Outline thickness (off)", n.lineW, 0, 60, 1, v => setPart("name", { lineW: v }))),
      h("div", { key: "z" }, sizeSlider("Size", "name")), h("div", { key: "r" }, turnSlider("name")), h("div", { key: "m" }, row(center("name")))];
    else if (sel === "qr") panel = [
      h("div", { key: "z" }, sizeSlider("Size", "qr")), h("div", { key: "m" }, row(center("qr"))),
      h("p", { key: "p" }, "The code stays on top, on white, and big enough to scan when printed.")];
    else if (sel === "bg") panel = [
      h("div", { key: "k", className: "opt", role: "group", "aria-label": "Background" }, h("b", null, "Background"), h("div", { className: "bgs" }, BACKGROUNDS.map(([k, name]) =>
        h("button", { key: k, type: "button", "aria-pressed": d.bg.kind === k, className: d.bg.kind === k ? "sel" : "", onClick: () => setPart("bg", { kind: k }) }, h(Thumb, { kind: k, a: d.bg.a, b: d.bg.b }), name)))),
      h("div", { key: "c", style: { display: "flex", gap: 10 } }, color(d.bg.kind === "solid" ? "Color" : "Color 1", d.bg.a, v => setPart("bg", { a: v })),
        d.bg.kind === "solid" ? null : color("Color 2", d.bg.b, v => setPart("bg", { b: v })),
        d.bg.kind === "solid" ? null : h("div", { className: "opt", style: { flex: 1 } }, h("b", null, "\u00a0"), btn("Swap", null, () => setPart("bg", { a: d.bg.b, b: d.bg.a })))),
      h("div", { key: "q", className: "opt", role: "group", "aria-label": "Quick colors" }, h("b", null, "Quick colors"), h("div", { className: "swatches" }, PAIRS.map(([name, a, b]) =>
        h("button", { key: name, type: "button", title: name, "aria-label": name, className: d.bg.a === a && d.bg.b === b ? "sel" : "", style: { background: `linear-gradient(135deg, ${a} 0 50%, ${b} 50%)` }, onClick: () => setPart("bg", { a, b }) }))))];
    else if (image) panel = [
      h("div", { key: "z" }, sizeSlider("Size", sel)), h("div", { key: "r" }, turnSlider(sel)),
      h("div", { key: "f" }, row(btn("Flip sideways", image.fx, () => setItem(sel, { fx: !image.fx })), btn("Flip upside down", image.fy, () => setItem(sel, { fy: !image.fy })))),
      h("div", { key: "m" }, row(center(sel),
        d.images.length > 1 ? btn("Forward", null, () => shift(1), { disabled: at === d.images.length - 1 }) : null,
        d.images.length > 1 ? btn("Back", null, () => shift(-1), { disabled: at === 0 }) : null,
        btn("Remove", null, () => { m.pastAt = 0; change(Object.assign({}, m.design, { images: d.images.filter(i => i.id !== sel) })); setSel(""); })))];
    else panel = [h("p", { key: "p" }, "Tap anything on the card, or a button above. Drag to move it. Use the round corner buttons or two fingers to size and turn it.")];

    return h("div", { className: "card pcard" },
      h("div", { className: "peek" }, h("canvas", { ref: canvas, width: 750, height: 1050, role: "img", "aria-label": "Your player card. Everything here can also be changed with the buttons below.", onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up })),
      h("div", { className: "status2" }, m.status === "Not saved" ? h("button", { type: "button", onClick: () => push(m, api) }, "Not saved. Tap to try again") : h("p", { role: "status" }, m.status),
        h("button", { type: "button", disabled: !m.past.length, onClick: undo }, "Undo")),
      msg ? h("p", { role: "alert" }, msg) : null,
      h("input", { ref: pick, type: "file", accept: "image/*", style: { display: "none" }, "aria-label": "Choose an image", onChange: choose }),
      h("div", { className: "parts", role: "group", "aria-label": "What to edit" },
        btn("Name", sel === "name", () => setSel("name")), btn("QR code", sel === "qr", () => setSel("qr")), btn("Background", sel === "bg", () => setSel("bg")),
        d.images.map((i, k) => btn("Image " + (k + 1), sel === i.id, () => setSel(i.id), { key: i.id })),
        d.images.length < MAX_IMAGES ? btn("+ Image", null, () => pick.current.click()) : null),
      panel,
      h("button", { className: "main", type: "button", onClick: download }, "Download card"),
      h("p", null, "Print it at 2.5 \u00d7 3.5 inches, the size of a trading card. Your combos are not on it."),
      out ? h("p", null, "Card not in your downloads? Press and hold the picture below to save it.") : null,
      out ? h("img", { src: out, alt: "Your finished player card", style: { width: "100%", borderRadius: 12 } }) : null,
      h("button", { type: "button", className: "quiet", onClick: () => { if (confirm("Start your card design over? Your deck and QR code stay the same.")) { m.pastAt = 0; setSel(""); change(START); } } }, "Start design over"));
  }
  function Thumb({ kind, a, b }) {
    const ref = useRef(null);
    useEffect(() => { const x = ref.current.getContext("2d"); x.setTransform(75 / W, 0, 0, 105 / H, 0, 0); background(x, { kind, a, b }); }, [kind, a, b]);
    return h("canvas", { ref, width: 75, height: 105, "aria-hidden": true });
  }
  window.NcbPlayerCard = NcbPlayerCard;
})();

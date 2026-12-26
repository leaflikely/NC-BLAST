// NC BLAST mydeck-card.js | last updated: 2026-12-26 | player cards (flag 1041): the Player card tab on /mydeck.
// Draws a printable trading card (2.5 x 3.5 in) around the player's QR code. Combos are never drawn on it.
// The design saves by itself through /api/card/design. Used by mydeck.js as window.NcbPlayerCard.
(function () {
  "use strict";
  const h = React.createElement;
  const W = 1500, H = 2100; // 600 dots per inch
  const PALETTES = [
    ["Midnight", "#0F172A", "#F97316"], ["Royal", "#1E3A8A", "#FACC15"], ["Crimson", "#7F1D1D", "#FCD34D"], ["Forest", "#14532D", "#A3E635"],
    ["Violet", "#4C1D95", "#22D3EE"], ["Steel", "#334155", "#38BDF8"], ["Snow", "#F8FAFC", "#DC2626"], ["Black", "#0A0A0A", "#E5E7EB"]
  ];
  const START = { name: "", line: "", bg: "#0F172A", accent: "#F97316", pattern: "rings", photoFit: "frame", zoom: 1, px: 0.5, py: 0.5, qr: "right" };
  const CHOICES = {
    pattern: [["rings", "Rings"], ["burst", "Burst"], ["stripes", "Stripes"], ["plain", "Plain"]],
    photoFit: [["frame", "In the frame"], ["full", "Whole card"]],
    qr: [["left", "Left"], ["center", "Center"], ["right", "Right"]]
  };
  // Keep only known settings, so an old or odd save can never break the page.
  function tidy(d) {
    const o = Object.assign({}, START), s = d && typeof d === "object" ? d : {};
    if (typeof s.name === "string") o.name = s.name.slice(0, 30);
    if (typeof s.line === "string") o.line = s.line.slice(0, 40);
    for (const k of ["bg", "accent"]) if (/^#[0-9a-f]{6}$/i.test(s[k])) o[k] = s[k];
    for (const k of Object.keys(CHOICES)) if (CHOICES[k].some(c => c[0] === s[k])) o[k] = s[k];
    if (s.zoom >= 1 && s.zoom <= 3) o.zoom = +s.zoom;
    for (const k of ["px", "py"]) if (s[k] >= 0 && s[k] <= 1) o[k] = +s[k];
    return o;
  }

  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const alpha = (c, a) => `rgba(${rgb(c).join(",")},${a})`;
  const shade = (c, f) => "#" + rgb(c).map(v => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, "0")).join("");
  const isLight = c => { const [r, g, b] = rgb(c); return r * 0.299 + g * 0.587 + b * 0.114 > 150; };

  function box(x, X, Y, w, ht, r) {
    x.beginPath();
    x.moveTo(X + r, Y);
    x.arcTo(X + w, Y, X + w, Y + ht, r); x.arcTo(X + w, Y + ht, X, Y + ht, r);
    x.arcTo(X, Y + ht, X, Y, r); x.arcTo(X, Y, X + w, Y, r);
    x.closePath();
  }
  function pattern(x, kind, color, cx, cy) {
    x.save();
    if (kind === "rings") {
      for (let i = 1; i <= 9; i++) {
        x.lineWidth = i % 3 ? 10 : 34;
        x.strokeStyle = alpha(color, i % 3 ? 0.28 : 0.2);
        x.beginPath(); x.arc(cx, cy, i * 165, i * 0.7, i * 0.7 + Math.PI * 1.55); x.stroke();
      }
    } else if (kind === "burst") {
      x.fillStyle = alpha(color, 0.17);
      for (let i = 0; i < 18; i++) {
        const a = i * Math.PI / 9;
        x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + 2600 * Math.cos(a), cy + 2600 * Math.sin(a)); x.lineTo(cx + 2600 * Math.cos(a + 0.17), cy + 2600 * Math.sin(a + 0.17)); x.fill();
      }
    } else if (kind === "stripes") {
      x.strokeStyle = alpha(color, 0.16); x.lineWidth = 80;
      for (let i = -H; i < W + H; i += 230) { x.beginPath(); x.moveTo(i, H); x.lineTo(i + H * 0.6, 0); x.stroke(); }
    }
    x.restore();
  }
  function cover(x, img, X, Y, w, ht, d) {
    const k = Math.max(w / img.width, ht / img.height) * d.zoom, iw = img.width * k, ih = img.height * k;
    x.drawImage(img, X - (iw - w) * d.px, Y - (ih - ht) * d.py, iw, ih);
  }
  function text(x, s, X, Y, max, size, weight) {
    do { x.font = `${weight} ${size}px Outfit, system-ui, sans-serif`; size -= 4; } while (size > 40 && x.measureText(s).width > max);
    x.fillText(s, X, Y);
  }
  // hint: show faded sample words for empty fields (preview only, never in the download).
  function draw(cv, d, img, qr, hint) {
    const x = cv.getContext("2d");
    x.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    const full = img && d.photoFit === "full";
    const g = x.createLinearGradient(0, 0, W * 0.4, H);
    g.addColorStop(0, d.bg); g.addColorStop(1, shade(d.bg, 0.72));
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    pattern(x, d.pattern, d.accent, W / 2, 620);
    if (full) {
      cover(x, img, 0, 0, W, H, d);
      const f = x.createLinearGradient(0, 760, 0, H);
      f.addColorStop(0, alpha(d.bg, 0)); f.addColorStop(0.4, alpha(d.bg, 0.86)); f.addColorStop(1, d.bg);
      x.fillStyle = f; x.fillRect(0, 760, W, H - 760);
    } else {
      x.save(); box(x, 120, 120, W - 240, 1000, 60); x.clip();
      if (img) cover(x, img, 120, 120, W - 240, 1000, d);
      else {
        x.fillStyle = shade(d.bg, isLight(d.bg) ? 0.92 : 0.6); x.fillRect(120, 120, W - 240, 1000);
        pattern(x, d.pattern === "plain" ? "rings" : d.pattern, d.accent, W / 2, 620);
        x.fillStyle = d.accent; x.textAlign = "center"; x.textBaseline = "middle";
        text(x, ([...d.name.trim()][0] || "?").toUpperCase(), W / 2, 645, 900, 600, 900);
      }
      x.restore();
      x.lineWidth = 16; x.strokeStyle = d.accent; box(x, 120, 120, W - 240, 1000, 60); x.stroke();
    }
    const ink = isLight(shade(d.bg, 0.85)) ? "#0F172A" : "#FFFFFF";
    x.textAlign = "left"; x.textBaseline = "alphabetic"; x.fillStyle = ink;
    const words = (s, sample, ...at) => { const v = s.trim(); if (!v && !hint) return; x.globalAlpha = v ? 1 : 0.4; text(x, v || sample, ...at); x.globalAlpha = 1; };
    words(d.name, "Your name", 120, 1300, W - 240, 165, 900);
    words(d.line, "Team, city or motto", 124, 1392, W - 248, 72, 600);
    x.fillStyle = d.accent; x.fillRect(120, 1430, W - 240, 10);

    // The QR always sits on its own white panel, on top of everything, so no design can make it unscannable.
    const S = 540, qy = 1480, qx = d.qr === "left" ? 120 : d.qr === "center" ? (W - S) / 2 : W - 120 - S;
    x.fillStyle = "#fff"; box(x, qx, qy, S, S, 36); x.fill();
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    x.drawImage(qr, qx + 52, qy + 52, S - 104, S - 104);
    x.fillStyle = ink;
    if (d.qr === "center") {
      x.textAlign = "center";
      x.font = "900 62px Outfit, system-ui, sans-serif"; x.fillText("NC", 300, 1740); x.fillText("BLAST", 300, 1805);
      x.font = "600 46px Outfit, system-ui, sans-serif"; x.fillText("Judges:", W - 300, 1740); x.fillText("scan for deck", W - 300, 1800);
    } else {
      const right = d.qr === "left", tx = right ? W - 120 : 120;
      x.textAlign = right ? "right" : "left";
      x.font = "900 100px Outfit, system-ui, sans-serif"; x.fillText("NC BLAST", tx, 1745);
      x.font = "600 54px Outfit, system-ui, sans-serif"; x.fillText("Judges: scan for deck", tx, 1825);
    }
  }

  const toImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That picture could not be opened. Try a JPG or PNG.")); i.src = src; });
  // Shrink a photo before saving it. This also drops hidden details such as where it was taken.
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await toImage(url), k = Math.min(1, 1500 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const x = c.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.85, 0.7, 0.55, 0.4]) { const s = c.toDataURL("image/jpeg", q); if (s.length < 690000) return s; }
      throw new Error("That picture is too large. Try a smaller one.");
    } finally { URL.revokeObjectURL(url); }
  }

  // Each card's design lives here while the page is open, so switching tabs never loses or reloads it.
  const store = {};
  const unsaved = m => !!m && m.loaded && (JSON.stringify(m.design) !== m.savedDesign || m.photo !== m.savedPhoto);
  async function push(m, api) {
    clearTimeout(m.timer);
    if (m.busy || !unsaved(m)) return;
    const design = JSON.stringify(m.design), photo = m.photo;
    m.busy = true; m.tell("Saving\u2026");
    try {
      const body = { id: m.id, design: m.design };
      if (photo !== m.savedPhoto) body.photo = photo; // send the picture only when it changed
      await api("design", body);
      m.savedDesign = design; m.savedPhoto = photo; m.busy = false;
      if (unsaved(m)) return push(m, api);
      m.tell("Saved");
    } catch (e) { m.busy = false; m.tell(e.status === 403 ? "This phone is no longer connected to this card." : "Not saved"); }
  }

  function NcbPlayerCard({ id, qr, api }) {
    const m = store[id] || (store[id] = { id, design: START, photo: null, savedDesign: "", savedPhoto: null, loaded: false, busy: false, timer: 0, status: "Saved", tell() {} });
    const [, redraw] = useState(0);
    const [img, setImg] = useState(null);
    const [msg, setMsg] = useState("");
    const [out, setOut] = useState("");
    const [fonts, setFonts] = useState(0);
    const canvas = useRef(null), pick = useRef(null);
    const again = () => redraw(n => n + 1);
    const d = m.design;

    const load = () => {
      setMsg("");
      api("design?id=" + id).then(r => {
        m.design = tidy(r.design); m.photo = r.photo || null;
        m.savedDesign = JSON.stringify(m.design); m.savedPhoto = m.photo; m.loaded = true; again();
      }).catch(e => setMsg(e.message));
    };
    useEffect(() => {
      m.tell = s => { m.status = s; again(); };
      if (!m.loaded) load();
      Promise.all(["900 60px Outfit", "600 60px Outfit"].map(f => document.fonts.load(f))).then(() => setFonts(1), () => {});
      const online = () => push(m, api);
      const leaving = e => { if (unsaved(m)) { e.preventDefault(); e.returnValue = ""; } };
      window.addEventListener("online", online);
      window.addEventListener("beforeunload", leaving);
      return () => { window.removeEventListener("online", online); window.removeEventListener("beforeunload", leaving); m.tell = s => { m.status = s; }; push(m, api); };
    }, []);
    useEffect(() => {
      let stop = false;
      if (!m.photo) { setImg(null); return; }
      toImage(m.photo).then(i => { if (!stop) setImg(i); }, () => { if (!stop) setImg(null); });
      return () => { stop = true; };
    }, [m.photo]);
    useEffect(() => { if (canvas.current && m.loaded) draw(canvas.current, d, img, qr, true); }, [d, img, qr, fonts, m.loaded]);

    const changed = () => { setOut(""); clearTimeout(m.timer); m.timer = setTimeout(() => push(m, api), 700); again(); };
    const set = patch => { m.design = Object.assign({}, m.design, patch); changed(); };
    async function choose(e) {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      setMsg("Adding your photo\u2026");
      try { m.photo = await shrink(file); m.design = Object.assign({}, m.design, { zoom: 1, px: 0.5, py: 0.5 }); setMsg(""); changed(); } catch (er) { setMsg(er.message); }
    }
    function download() {
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      draw(c, d, img, qr, false);
      c.toBlob(b => {
        if (!b) return setMsg("The card could not be made. Try a smaller photo.");
        const url = URL.createObjectURL(b), a = document.createElement("a");
        a.href = url; a.download = "blast-player-card.png";
        document.body.appendChild(a); a.click(); a.remove();
        setOut(url);
      }, "image/png");
    }

    if (!m.loaded) return h("div", { className: "card" }, h("p", { role: "status" }, msg || "Loading your card\u2026"), msg ? h("button", { className: "main", type: "button", onClick: load }, "Try again") : null);
    const choice = (label, key) => h("div", { className: "opt", role: "group", "aria-label": label }, h("b", null, label),
      h("div", { className: "tabs2" }, CHOICES[key].map(([v, name]) => h("button", { key: v, type: "button", "aria-pressed": d[key] === v, className: d[key] === v ? "on" : "", onClick: () => set({ [key]: v }) }, name))));
    const slider = (label, key, min, max) => h("label", { className: "opt" }, h("b", null, label), h("input", { type: "range", min, max, step: 0.01, value: d[key], onChange: e => set({ [key]: +e.target.value }) }));
    const color = (label, key) => h("label", { className: "opt", style: { flex: 1 } }, h("b", null, label), h("input", { type: "color", value: d[key], onChange: e => set({ [key]: e.target.value }) }));
    const field = (label, key, max, sample) => h("label", { className: "opt" }, h("b", null, label), h("input", { value: d[key], maxLength: max, autoComplete: "off", placeholder: sample, onChange: e => set({ [key]: e.target.value }) }));

    return h("div", { className: "card pcard" },
      h("div", { className: "peek" }, h("canvas", { ref: canvas, width: 750, height: 1050, role: "img", "aria-label": "Preview of your player card" })),
      m.status === "Not saved" ? h("button", { type: "button", onClick: () => push(m, api) }, "Not saved. Tap to try again") : h("p", { role: "status" }, m.status),
      msg ? h("p", { role: "alert" }, msg) : null,
      field("Name", "name", 30, "Your name"),
      field("Line under your name", "line", 40, "Team, city or motto"),
      h("div", { className: "opt", role: "group", "aria-label": "Colors" }, h("b", null, "Colors"),
        h("div", { className: "swatches" }, PALETTES.map(([name, bg, accent]) => h("button", { key: name, type: "button", title: name, "aria-label": name, "aria-pressed": d.bg === bg && d.accent === accent, className: d.bg === bg && d.accent === accent ? "sel" : "", style: { background: `linear-gradient(135deg, ${bg} 0 55%, ${accent} 55%)` }, onClick: () => set({ bg, accent }) })))),
      h("div", { style: { display: "flex", gap: 10 } }, color("Background", "bg"), color("Accent", "accent")),
      choice("Pattern", "pattern"),
      h("div", { className: "opt" }, h("b", null, "Photo"),
        h("input", { ref: pick, type: "file", accept: "image/*", style: { display: "none" }, "aria-label": "Choose a photo", onChange: choose }),
        h("div", { className: "tabs2" }, h("button", { type: "button", onClick: () => pick.current.click() }, m.photo ? "Change photo" : "Add a photo"),
          m.photo ? h("button", { type: "button", onClick: () => { m.photo = null; changed(); } }, "Remove") : null)),
      m.photo ? choice("Photo size", "photoFit") : null,
      m.photo ? slider("Zoom", "zoom", 1, 3) : null,
      m.photo ? slider("Move left or right", "px", 0, 1) : null,
      m.photo ? slider("Move up or down", "py", 0, 1) : null,
      choice("QR code position", "qr"),
      h("button", { className: "main", type: "button", onClick: download }, "Download card"),
      h("p", null, "Print it at 2.5 \u00d7 3.5 inches, the size of a trading card. Your combos are not on it."),
      out ? h("p", null, "Card not in your downloads? Press and hold the picture below to save it.") : null,
      out ? h("img", { src: out, alt: "Your finished player card", style: { width: "100%", borderRadius: 12 } }) : null,
      h("button", { type: "button", className: "quiet", onClick: () => { if (confirm("Start your card design over? Your deck and QR code stay the same.")) { m.design = START; m.photo = null; changed(); } } }, "Start design over"));
  }
  window.NcbPlayerCard = NcbPlayerCard;
})();

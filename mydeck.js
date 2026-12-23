// NC BLAST mydeck.js | last updated: 2026-12-23b | player-decks (flag 1041): the player page around the shared deck builder:
// name screen, QR screen, and saving. The builder itself is DeckBuilderV2 in judge-match.js - change it there.
(function () {
  "use strict";
  const h = React.createElement;
  const SAVED_NAME = "ncblast-mydeck-name";
  const clean = v => String(v || "").normalize("NFC").trim().replace(/\s+/g, " ");
  const blank = () => [emptyCombo(), emptyCombo(), emptyCombo()];
  const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const write = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  if (read("ncblast-dark") === "1") document.body.classList.add("dark");

  function Qr({ text }) {
    const ref = useRef(null);
    useEffect(() => {
      ref.current.textContent = "";
      new QRCode(ref.current, { text, width: 240, height: 240, correctLevel: QRCode.CorrectLevel.M });
    }, [text]);
    return h("div", { className: "qrbox", ref });
  }

  function Page() {
    const start = clean(new URLSearchParams(location.search).get("u") || read(SAVED_NAME));
    const [typed, setTyped] = useState(start);
    const [name, setName] = useState("");
    const [msg, setMsg] = useState("");
    const [view, setView] = useState("qr"); // "qr" or "build"
    const [deck, setDeck] = useState(blank);
    const [other, setOther] = useState(blank); // the builder's unused second side
    const [st, setSt] = useState(null);
    const [status, setStatus] = useState("Saved");
    const [parts, setParts] = useState(() => mergeWithDefaults({}));
    const [dark, setDark] = useState(() => document.body.classList.contains("dark"));
    // Saving: one request at a time, so an older deck can never land on top of a newer one.
    const save = useRef({ name: "", want: "", done: "", busy: false }).current;

    const loadParts = () => fetch(`${OVERLAY_WORKER}/parts`).then(r => r.json())
      .then(d => { if (d.ok && d.parts) setParts(mergeWithDefaults(d.parts)); }).catch(() => {});

    function push() {
      if (save.busy || save.want === save.done) return;
      const sent = save.want;
      save.busy = true;
      setStatus("Saving\u2026");
      fetch(`${OVERLAY_WORKER}/mydeck`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ u: save.name, combos: JSON.parse(sent) }), signal: AbortSignal.timeout(8000) })
        .then(r => r.json())
        .then(d => {
          if (!d.ok) throw new Error();
          save.busy = false;
          save.done = sent;
          if (save.want !== sent) return push();
          setStatus("Saved");
        })
        .catch(() => { save.busy = false; setStatus("Not saved"); });
    }

    function load(who) {
      setMsg("Loading\u2026");
      fetch(`${OVERLAY_WORKER}/mydeck?u=${encodeURIComponent(who)}`, { cache: "no-store" })
        .then(r => r.json())
        .then(d => {
          if (!d.ok) throw new Error();
          const combos = [0, 1, 2].map(i => normalizeCombo(Object.assign(emptyCombo(), d.deck && d.deck.combos[i])));
          save.name = who;
          save.want = save.done = JSON.stringify(combos);
          setDeck(combos);
          setSt(null);
          setName(who);
          setMsg("");
          setView("qr");
          write(SAVED_NAME, who);
          history.replaceState(null, "", "?u=" + encodeURIComponent(who));
        })
        .catch(() => setMsg("Could not load. Check your connection and try again."));
    }

    useEffect(() => {
      loadParts();
      if (start) load(start);
      const online = () => push();
      const leaving = e => { if (save.want !== save.done) { e.preventDefault(); e.returnValue = ""; } };
      window.addEventListener("online", online);
      window.addEventListener("beforeunload", leaving);
      return () => { window.removeEventListener("online", online); window.removeEventListener("beforeunload", leaving); };
    }, []);

    useEffect(() => {
      if (!name) return;
      save.want = JSON.stringify(deck);
      push();
    }, [deck]);

    function changeName() {
      if (save.want !== save.done && !confirm("Leave without saving your changes?")) return;
      save.done = save.want;
      write(SAVED_NAME, null);
      location.href = location.pathname;
    }

    if (!name) {
      return h("div", { className: "pg" }, h("h1", null, "My BLAST Deck"),
        h("form", { className: "card", onSubmit: e => { e.preventDefault(); const v = clean(typed); if (v) load(v); } },
          h("p", null, "Type your name exactly as it appears on the bracket."),
          h("input", { id: "name", value: typed, maxLength: 60, autoComplete: "off", autoCapitalize: "off", spellCheck: false, placeholder: "Your name", onChange: e => setTyped(e.target.value) }),
          h("button", { className: "main", type: "submit" }, "Open my deck"),
          msg ? h("p", { role: "status" }, msg) : null));
    }
    const retry = status === "Not saved" ? h("button", { className: "retry", type: "button", onClick: push }, "Not saved. Tap to try again") : null;
    if (view === "qr") {
      return h("div", { className: "pg" }, h("h1", null, "My BLAST Deck"),
        h("div", { className: "card" },
          h("h2", null, name),
          h(Qr, { text: `${location.origin}/mydeck?u=${encodeURIComponent(name)}` }),
          h("p", null, "Screenshot this code. The judge scans it to get your latest deck."),
          h("p", { role: "status" }, deck.every(comboReady) ? `Deck complete \u00b7 ${status}` : `Deck not finished \u00b7 ${status}`),
          deck.map((c, i) => h("p", { key: i }, `${i + 1}. ${[c.blade, c.ratchet, c.bit].filter(Boolean).join(" ") || "Empty"}`)),
          h("button", { className: "main", type: "button", onClick: () => { setSt(null); setView("build"); loadParts(); } }, "Edit my deck"),
          h("button", { type: "button", onClick: changeName }, "Not you?")),
        retry);
    }
    return h(React.Fragment, null,
      h(DeckBuilderV2, {
        p1: name, p2: "", d1: deck, d2: other, setD1: setDeck, setD2: setOther, parts, eventFast: false, dark,
        toggleDark: () => { const on = !dark; document.body.classList.toggle("dark", on); write("ncblast-dark", on ? "1" : "0"); setDark(on); },
        prev: [[], []], onClearPrev() {}, st, setSt, slug: "", judge: "", onBack: () => setView("qr"), onStart() {},
        solo: { status, onQr: () => setView("qr") }
      }),
      retry);
  }

  ReactDOM.createRoot(document.getElementById("root")).render(h(Page));
})();

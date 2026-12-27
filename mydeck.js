// NC BLAST mydeck.js | last updated: 2026-12-27 | copy link button and custom page address (/p/name, see _redirects) | 2026-12-26 | Player card tab added (mydeck-card.js) | player cards (flag 1041): each deck has a random card code (in the QR) that never
// changes. Only a remembered phone, or a phone that types the card's optional 4-digit PIN, can open it. Requests go to
// /api/card (functions/api/card), which keeps this phone's secret. The builder itself is DeckBuilderV2 in judge-match.js - change it there.
(function () {
  "use strict";
  const h = React.createElement;
  const blank = () => [emptyCombo(), emptyCombo(), emptyCombo()];
  const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  const comboText = c => [c.blade, c.ratchet, c.bit].filter(Boolean).join(" ") || "Empty";
  const cardUrl = id => `${location.origin}/mydeck?c=${id}`;
  if (read("ncblast-dark") === "1") document.body.classList.add("dark");

  // Can this browser remember the card? "blocked" is certain, "app" is a browser built into another app (a good guess, not certain).
  // Private tabs usually cannot be detected: they save normally and forget when closed.
  function browserTrouble() {
    try {
      document.cookie = "ncbtest=1; path=/; SameSite=Lax";
      const kept = document.cookie.includes("ncbtest=1");
      document.cookie = "ncbtest=; path=/; max-age=0";
      if (!kept) return "blocked";
      localStorage.setItem("ncbtest", "1");
      localStorage.removeItem("ncbtest");
    } catch (e) { return "blocked"; }
    const ua = navigator.userAgent;
    const inApp = /Discord|Instagram|FBAN|FBAV|FB_IAB|musical_ly|TikTok|BytedanceWebview|Snapchat|Line\/|; wv\)/i.test(ua) ||
      (/iPhone|iPad|iPod/.test(ua) && /AppleWebKit/.test(ua) && !/Safari\//.test(ua));
    return inApp ? "app" : "";
  }
  const trouble = browserTrouble();

  let pageToken = ""; // only used when cookies are blocked: lasts until the page is closed
  async function api(action, body) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    if (trouble === "blocked") { headers["X-Card-Memory"] = "1"; if (pageToken) headers["X-Card-Token"] = pageToken; }
    let res, data;
    try {
      res = await fetch(`/api/card/${action}`, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined, cache: "no-store", signal: AbortSignal.timeout(10000) });
      data = await res.json();
    } catch (e) { throw new Error("Could not connect. Check your connection and try again."); }
    if (!data.ok) { const e = new Error(data.error || "Something went wrong. Try again."); e.status = res.status; throw e; }
    if (data.token) pageToken = data.token;
    return data;
  }

  // One picture for the screen and the download: large, with the white border scanners need.
  function qrCanvas(text) {
    const box = document.createElement("div");
    new QRCode(box, { text, width: 960, height: 960, correctLevel: QRCode.CorrectLevel.M });
    return box.querySelector("canvas");
  }
  function qrPicture(text) {
    const out = document.createElement("canvas");
    out.width = out.height = 1200;
    const x = out.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 1200, 1200);
    x.drawImage(qrCanvas(text), 120, 120, 960, 960);
    return out.toDataURL("image/png");
  }
  function Qr({ text, alt }) {
    const src = useMemo(() => qrPicture(text), [text]);
    return h("img", { className: "qr", src, alt });
  }

  function CardTab({ id }) {
    const qr = useMemo(() => qrCanvas(cardUrl(id)), [id]);
    return h(window.NcbPlayerCard, { id, qr, api });
  }

  function PinForm({ label, onSend, children }) {
    const [pin, setPin] = useState("");
    const [msg, setMsg] = useState("");
    const [busy, setBusy] = useState(false);
    const send = async e => {
      e.preventDefault();
      if (busy) return;
      if (!/^\d{4}$/.test(pin)) return setMsg("Enter 4 digits.");
      setBusy(true); setMsg("");
      try { await onSend(pin); } catch (er) { setMsg(er.message); setPin(""); }
      setBusy(false);
    };
    return h("form", { className: "stack", onSubmit: send },
      h("input", { className: "pin", value: pin, inputMode: "numeric", autoComplete: "off", maxLength: 4, placeholder: "4-digit PIN", "aria-label": "4-digit PIN", onChange: e => setPin(e.target.value.replace(/\D/g, "").slice(0, 4)) }),
      msg ? h("p", { role: "alert", className: "bad" }, msg) : null,
      h("button", { className: "main", type: "submit", disabled: busy }, label), children);
  }

  function CopyLink({ url, label, copied }) {
    const [done, setDone] = useState("");
    return h("button", { type: "button", onClick: () => {
      const fail = () => setDone(url);
      try { navigator.clipboard.writeText(url).then(() => { setDone(copied || "Link copied. Paste it into Safari or Chrome."); if (copied) setTimeout(() => setDone(""), 2500); }, fail); } catch (e) { fail(); }
    } }, done || label);
  }

  // The page's web address. The QR code holds the card code, never this address, so changing it can't affect a printed card.
  function PageAddress({ id, link, onChange }) {
    const [text, setText] = useState(link || "");
    const [msg, setMsg] = useState("");
    const [busy, setBusy] = useState(false);
    const send = async to => {
      if (busy) return;
      if (link && !confirm(to ? `Change your address? ${location.host}/p/${link} will stop working and someone else could take it. Your QR code stays the same.` : `Remove your address? ${location.host}/p/${link} will stop working. Your QR code stays the same.`)) return;
      setBusy(true); setMsg("");
      try { const d = await api("link", { id, link: to }); setText(d.link || ""); setMsg(d.link ? "Address saved." : "Address removed."); onChange(d.link); } catch (e) { setMsg(e.message); }
      setBusy(false);
    };
    return h("div", { className: "card" },
      h("b", null, "Your page link"),
      h(CopyLink, { key: link || id, url: link ? `${location.origin}/p/${link}` : cardUrl(id), label: "Copy page link", copied: "Link copied" }),
      link ? null : h("p", null, "This link has your card code in it, so treat it like your card. Set a custom address below for a link that hides it."),
      h("form", { className: "stack", onSubmit: e => { e.preventDefault(); if (text) send(text); } },
        h("label", { className: "addr" }, h("span", null, `${location.host}/p/`),
          h("input", { value: text, maxLength: 30, "aria-label": "Custom address", placeholder: "your-name", autoComplete: "off", autoCapitalize: "off", spellCheck: false, onChange: e => { setMsg(""); setText(e.target.value.toLowerCase().replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, "")); } })),
        msg ? h("p", { role: "status" }, msg) : null,
        h("button", { type: "submit", disabled: busy || !text || text === link }, link ? "Change address" : "Set custom address")),
      link ? h("button", { type: "button", className: "quiet", disabled: busy, onClick: () => send(null) }, "Remove custom address") : null,
      h("p", null, "Your QR code never changes, whatever address you pick."));
  }

  // Organizer only: type the master key, then the player scans the one-time code with their new phone.
  function Reconnect({ id }) {
    const [open, setOpen] = useState(false);
    const [key, setKey] = useState("");
    const [code, setCode] = useState("");
    const [msg, setMsg] = useState("");
    const go = async e => {
      e.preventDefault();
      setMsg("One moment\u2026");
      try {
        const res = await fetch(`${OVERLAY_WORKER}/card/reconnect`, { method: "POST", headers: { "Content-Type": "application/json", "X-Master-Key": key.trim() }, body: JSON.stringify({ id }), signal: AbortSignal.timeout(10000) });
        const d = await res.json();
        if (!d.ok) return setMsg(res.status === 403 ? "That master key was not accepted." : d.error);
        setCode(d.code); setKey(""); setMsg("");
      } catch (er) { setMsg("Could not connect. Try again."); }
    };
    if (code) return h("div", { className: "card" }, h("h2", null, "Player: scan this with your phone"),
      h(Qr, { text: `${location.origin}/mydeck#link=${code}`, alt: "One-time reconnect code" }),
      h("p", null, "Works once, for 10 minutes. The deck and printed card stay the same. Any old phone and PIN stop working."));
    if (!open) return h("button", { className: "quiet", type: "button", onClick: () => setOpen(true) }, "Organizer: reconnect this player");
    return h("form", { className: "card", onSubmit: go },
      h("h2", null, "Reconnect this player"),
      h("p", null, "Do this on the organizer's phone. Check that the player has the real card and that it is theirs."),
      h("input", { type: "password", autoComplete: "off", placeholder: "Master key", "aria-label": "Master key", value: key, onChange: e => setKey(e.target.value) }),
      h("button", { className: "main", type: "submit", disabled: !key.trim() }, "Make a one-time code"),
      msg ? h("p", { role: "status" }, msg) : null);
  }

  function Page() {
    const [screen, setScreen] = useState("loading"); // loading, start, startPin, pick, locked, claim, offerPin, home, build, error
    const [msg, setMsg] = useState("");
    const [busy, setBusy] = useState(false);
    const [cards, setCards] = useState([]);
    const [id, setId] = useState("");
    const [link, setLink] = useState(""); // custom address, if any; on a locked page, the address that was opened
    const [hasPin, setHasPin] = useState(false);
    const [pinOpen, setPinOpen] = useState(false);
    const [tab, setTab] = useState("deck");
    const [deck, setDeck] = useState(blank);
    const [other, setOther] = useState(blank); // the builder's unused second side
    const [st, setSt] = useState(null);
    const [status, setStatus] = useState("Saved");
    const [parts, setParts] = useState(() => mergeWithDefaults({}));
    const [dark, setDark] = useState(() => document.body.classList.contains("dark"));
    const linkCode = useRef((location.hash.match(/^#link=([a-f0-9]{32})$/) || [])[1] || "").current;
    // Saving: one request at a time, so an older deck can never land on top of a newer one.
    const save = useRef({ id: "", want: "", done: "", busy: false }).current;
    const screenNow = useRef(screen);
    screenNow.current = screen;

    const loadParts = () => fetch(`${OVERLAY_WORKER}/parts`).then(r => r.json())
      .then(d => { if (d.ok && d.parts) setParts(mergeWithDefaults(d.parts)); }).catch(() => {});

    async function push() {
      if (save.busy || save.want === save.done) return;
      const sent = save.want;
      save.busy = true;
      setStatus("Saving\u2026");
      try {
        await api("save", { id: save.id, combos: JSON.parse(sent) });
        save.busy = false;
        save.done = sent;
        if (save.want !== sent) return push();
        setStatus("Saved");
      } catch (e) {
        save.busy = false;
        setStatus("Not saved");
        if (e.status === 403) { save.done = save.want; open(save.id); } // this phone was disconnected
      }
    }

    function show(d, next) {
      const combos = [0, 1, 2].map(i => normalizeCombo(Object.assign(emptyCombo(), d.combos && d.combos[i])));
      save.id = d.id;
      save.want = save.done = JSON.stringify(combos);
      setId(d.id); setHasPin(d.hasPin); setDeck(combos); setSt(null); setMsg("");
      setLink(d.link || "");
      history.replaceState(null, "", d.link ? "/p/" + d.link : "/mydeck?c=" + d.id);
      setScreen(next);
    }
    async function open(cardId, next, byLink) {
      setScreen("loading");
      try {
        const d = await api(byLink ? "open?link=" + encodeURIComponent(byLink) : "open?id=" + encodeURIComponent(cardId));
        if (d.owner) return show(d, next || "home");
        setId(cardId); setLink(byLink || ""); setHasPin(d.hasPin); setScreen("locked");
      } catch (e) { setMsg(e.message); setScreen("error"); }
    }
    async function first() {
      if (linkCode) return setScreen("claim");
      const c = new URLSearchParams(location.search).get("c");
      if (c) return open(c.toUpperCase());
      const named = location.pathname.match(/^\/p\/([A-Za-z0-9-]+)\/?$/);
      if (named) return open("", "", named[1].toLowerCase());
      setScreen("loading");
      try {
        const d = await api("mine");
        setCards(d.cards);
        if (d.cards.length === 1) return open(d.cards[0].id);
        setScreen(d.cards.length ? "pick" : "start");
      } catch (e) { setMsg(e.message); setScreen("error"); }
    }
    async function create(pin) {
      const d = await api("create", pin ? { pin } : {});
      // Ask the server again: proves this browser really kept the phone's secret.
      const back = await api("open?id=" + d.id);
      if (!back.owner && !pin) throw new Error("This browser did not save your card. Open this page in Safari or Chrome, or make it with a PIN.");
      if (!back.owner) return open(d.id);
      show(back, pin ? "home" : "offerPin");
    }
    const tryIt = async f => { if (busy) return; setBusy(true); setMsg(""); try { await f(); } catch (e) { setMsg(e.message); } setBusy(false); };

    useEffect(() => {
      loadParts();
      first();
      const online = () => push();
      const leaving = e => { if (save.want !== save.done) { e.preventDefault(); e.returnValue = ""; } };
      // Coming back to the page: pick up changes made on another phone.
      const back = () => {
        if (document.hidden || screenNow.current !== "home" || save.busy || save.want !== save.done) return;
        api("open?id=" + save.id).then(d => { if (screenNow.current === "home" && save.want === save.done && d.owner) show(d, "home"); }).catch(() => {});
      };
      window.addEventListener("online", online);
      window.addEventListener("beforeunload", leaving);
      document.addEventListener("visibilitychange", back);
      return () => { window.removeEventListener("online", online); window.removeEventListener("beforeunload", leaving); document.removeEventListener("visibilitychange", back); };
    }, []);

    useEffect(() => {
      if (!save.id) return;
      save.want = JSON.stringify(deck);
      push();
    }, [deck]);

    const page = (...kids) => h("div", { className: "pg" }, h("h1", null, "My BLAST Deck"), ...kids);
    const note = msg ? h("p", { role: "alert", className: "bad" }, msg) : null;
    const privateHint = "Using a private tab, or opened this from an app like Discord? Set a PIN, or it may forget you.";

    if (screen === "loading") return page(h("p", { role: "status" }, "Loading\u2026"));
    if (screen === "error") return page(h("div", { className: "card" }, note, h("button", { className: "main", type: "button", onClick: first }, "Try again"),
      h("button", { type: "button", onClick: () => { setMsg(""); setScreen("start"); } }, "Make a new card")));

    if (screen === "claim") return page(h("div", { className: "card" }, h("h2", null, "Connect this phone to your card"),
      h("p", null, "Your old phone and PIN will stop working. Your deck and printed card stay the same."),
      trouble ? h("p", { className: "warn" }, "This browser may forget you. Open this in Safari or Chrome, or set a PIN right after connecting.") : null,
      note, h("button", { className: "main", type: "button", disabled: busy, onClick: () => tryIt(async () => { const d = await api("claim", { code: linkCode }); history.replaceState(null, "", "/mydeck?c=" + d.id); await open(d.id, "offerPin"); }) }, "Connect this phone")));

    if (screen === "pick") return page(h("div", { className: "card" }, h("h2", null, "Which card?"),
      cards.map((c, i) => h("button", { key: c.id, type: "button", onClick: () => open(c.id) }, `Card ${cards.length - i}: ${c.combos.map(x => x.blade).filter(Boolean).join(", ") || "empty deck"}`)),
      h("button", { type: "button", onClick: () => setScreen("start") }, "Make another card")));

    if (screen === "start") return page(h("div", { className: "card" },
      h("h2", null, "Build your deck before the event"),
      h("p", null, "You get a QR code that always holds your latest deck. A judge scans it to fill in your combos."),
      trouble ? h("div", { className: "warn stack" },
        h("b", null, trouble === "blocked" ? "This browser can't remember you." : "This browser may forget you."),
        h("p", null, "Open this page in your normal browser, or create a PIN so you can always get back in."),
        h(CopyLink, { url: location.origin + "/mydeck", label: "Copy link for my normal browser" }),
        h("button", { className: "main", type: "button", onClick: () => setScreen("startPin") }, "Create a PIN")) : null,
      note,
      trouble === "blocked" ? null : h("button", { className: trouble ? "" : "main", type: "button", disabled: busy, onClick: () => tryIt(() => create("")) }, trouble ? "Continue without a PIN" : "Make my card"),
      h("p", null, "Already have a card? Scan it with your phone's camera.")));

    if (screen === "startPin") return page(h("div", { className: "card" }, h("h2", null, "Choose a PIN"),
      h("p", null, "Scan your card on any phone and type this PIN to open your deck."),
      h(PinForm, { label: "Make my card", onSend: create }, h("button", { type: "button", onClick: () => setScreen("start") }, "Back"))));

    if (screen === "locked") return page(h("div", { className: "card" }, h("h2", null, hasPin ? "Enter your PIN" : "This card is locked to its owner's phone"),
      hasPin ? h(React.Fragment, null, h("p", null, "This phone will be remembered."),
        h(PinForm, { label: "Open my deck", onSend: async pin => show(await api("unlock", id ? { id, pin } : { link, pin }), "home") }))
        : h("p", null, "If this is your card, open it on the phone and browser you made it with. If you lost access, show your card to an organizer."),
      h("p", null, "Judges: scan this from the Record decks screen in NC BLAST.")),
      h("button", { className: "quiet", type: "button", onClick: () => { setMsg(""); setScreen("start"); } }, "Make my own card"),
      id ? h(Reconnect, { id }) : null);

    const setPin = async pin => { const d = await api("pin", { id, pin }); setHasPin(d.hasPin); setPinOpen(false); if (screen === "offerPin") setScreen("home"); };
    if (screen === "offerPin") return page(h("div", { className: "card" }, h("h2", null, "Want access from other devices?"),
      h("p", null, "This phone is remembered. Add a PIN to open your deck anywhere else."),
      h("p", { className: trouble ? "warn" : "" }, privateHint),
      h(PinForm, { label: "Set PIN", onSend: setPin }, h("button", { type: "button", onClick: () => setScreen("home") }, "Skip"))));

    const retry = status === "Not saved" ? h("button", { className: "retry", type: "button", onClick: push }, "Not saved. Tap to try again") : null;
    if (screen === "home") {
      const tabBtn = (k, label) => h("button", { type: "button", role: "tab", "aria-selected": tab === k, className: tab === k ? "on" : "", onClick: () => setTab(k) }, label);
      return page(
        h("div", { className: "tabs2", role: "tablist" }, tabBtn("deck", "Deck"), tabBtn("qr", "QR code"), tabBtn("card", "Player card")),
        tab === "deck" ? h("div", { className: "card" },
          h("p", { role: "status" }, deck.every(comboReady) ? `Deck complete \u00b7 ${status}` : `Deck not finished \u00b7 ${status}`),
          deck.map((c, i) => h("div", { key: i, className: "combo" }, `${i + 1}. ${comboText(c)}`)),
          h("button", { className: "main", type: "button", onClick: () => { setSt(null); setScreen("build"); loadParts(); } }, "Edit my deck"))
        : tab === "card" ? h(CardTab, { key: id, id })
        : h("div", { className: "card" },
          h(Qr, { text: cardUrl(id), alt: "Your deck QR code" }),
          h("p", null, "This code never changes, so you can print it. It always gives the judge your latest saved deck."),
          h("a", { className: "btn main", href: qrPicture(cardUrl(id)), download: "blast-deck-qr.png" }, "Download QR code"),
          h("p", null, "If the button does nothing, press and hold the code to save it.")),
        tab === "deck" ? h(PageAddress, { key: "addr" + id, id, link, onChange: l => { setLink(l || ""); history.replaceState(null, "", l ? "/p/" + l : "/mydeck?c=" + id); } }) : null,
        tab === "card" ? null : h("div", { className: "card" },
          h("b", null, hasPin ? "PIN is on" : "PIN is off"),
          h("p", null, hasPin ? "Any phone can open your deck by scanning your card and typing your PIN." : "Only this phone can open your deck. " + privateHint),
          pinOpen ? h(PinForm, { label: hasPin ? "Save new PIN" : "Set PIN", onSend: setPin },
            hasPin ? h("p", null, "Your other phones will need the new PIN.") : null,
            h("button", { type: "button", onClick: () => { setPinOpen(false); setMsg(""); } }, "Cancel"))
          : h("button", { type: "button", onClick: () => setPinOpen(true) }, hasPin ? "Change PIN" : "Set a PIN"),
          hasPin && !pinOpen ? h("button", { type: "button", disabled: busy, onClick: () => { if (confirm("Turn off your PIN? Only this phone will be able to open your deck.")) tryIt(() => setPin(null)); } }, "Turn off PIN") : null,
          note),
        retry);
    }
    const toQr = () => { setTab("qr"); setScreen("home"); };
    return h(React.Fragment, null,
      h(DeckBuilderV2, {
        p1: "My deck", p2: "", d1: deck, d2: other, setD1: setDeck, setD2: setOther, parts, eventFast: false, dark,
        toggleDark: () => { const on = !dark; document.body.classList.toggle("dark", on); write("ncblast-dark", on ? "1" : "0"); setDark(on); },
        prev: [[], []], onClearPrev() {}, st, setSt, slug: "", judge: "", onBack: () => setScreen("home"), onStart() {},
        solo: { status, onQr: toQr }
      }),
      retry);
  }

  ReactDOM.createRoot(document.getElementById("root")).render(h(Page));
})();

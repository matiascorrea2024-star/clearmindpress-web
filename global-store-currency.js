(function () {
  var MARKETS = {
    US: { code: "USD", sym: "$", amz: "www.amazon.com", label: "US ($ USD)", rate: 1.0 },
    UK: { code: "GBP", sym: "£", amz: "www.amazon.co.uk", label: "UK (£ GBP)", rate: 0.80 },
    EU: { code: "EUR", sym: "€", amz: "www.amazon.de", label: "EU (€ EUR)", rate: 0.93 },
    ES: { code: "EUR", sym: "€", amz: "www.amazon.es", label: "ES (€ EUR)", rate: 0.93 },
    CA: { code: "CAD", sym: "CA$", amz: "www.amazon.ca", label: "CA (CA$ CAD)", rate: 1.35 },
    AU: { code: "AUD", sym: "A$", amz: "www.amazon.com.au", label: "AU (A$ AUD)", rate: 1.54 },
    MX: { code: "MXN", sym: "MX$", amz: "www.amazon.com.mx", label: "MX (MX$ MXN)", rate: 18.6 }
  };

  var ASIN_EXCLUDED_MARKETS = {
    // B0HV11F938 (The Last Midnight Express) returns 404 on amazon.com.mx; fall back to .com
    B0HV11F938: { MX: true },
    // B0HV1FVWBR (Mistletoe Manor Hardcover) returns 404 on amazon.com.au; fall back to .com
    B0HV1FVWBR: { AU: true }
  };

  function detectMarket() {
    try {
      var q = new URLSearchParams(location.search).get("market");
      if (q && MARKETS[q.toUpperCase()]) return q.toUpperCase();
      var saved = localStorage.getItem("cmp_market");
      if (saved && MARKETS[saved]) return saved;
      var tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || "").toLowerCase();
      var lang = (navigator.language || "").toLowerCase();
      if (tz.indexOf("london") > -1 || lang === "en-gb") return "UK";
      if (tz.indexOf("madrid") > -1 || lang === "es-es") return "ES";
      if (tz.indexOf("mexico") > -1 || tz.indexOf("monterrey") > -1 || lang === "es-mx") return "MX";
      if (tz.indexOf("sydney") > -1 || tz.indexOf("melbourne") > -1 || tz.indexOf("brisbane") > -1 || lang === "en-au") return "AU";
      if (tz.indexOf("toronto") > -1 || tz.indexOf("vancouver") > -1 || lang === "en-ca") return "CA";
      if (tz.indexOf("europe/") > -1) return "EU";
    } catch (_) {}
    return "US";
  }

  function formatLocalAmt(usdNum, market) {
    if (market.code === "USD") return usdNum.toFixed(2);
    if (market.code === "MXN") return String(Math.round((usdNum * market.rate) / 5) * 5) + ".00";
    var raw = usdNum * market.rate;
    var floored = Math.floor(raw);
    return (floored + 0.99).toFixed(2);
  }

  function applyMarket(mKey) {
    var m = MARKETS[mKey] || MARKETS.US;
    try { localStorage.setItem("cmp_market", mKey); } catch (_) {}

    // 1. Rewrite Amazon /dp/ links to local Prime storefront (fall back to orig .com when ASIN is unavailable in market)
    document.querySelectorAll('a[href*="amazon."]').forEach(function (a) {
      if (a.dataset.keepStore === "1") return;
      var orig = a.dataset.origHref || a.getAttribute("href") || "";
      a.dataset.origHref = orig;
      var dpMatch = orig.match(/\/dp\/([A-Z0-9]{10})/i);
      if (dpMatch) {
        var asin = dpMatch[1].toUpperCase();
        if (ASIN_EXCLUDED_MARKETS[asin] && ASIN_EXCLUDED_MARKETS[asin][mKey]) {
          a.setAttribute("href", orig);
        } else {
          a.setAttribute("href", orig.replace(/https?:\/\/www\.amazon\.[a-z.]+/i, "https://" + m.amz));
        }
      }
    });

    // 2. Rewrite PayPal checkout links to local currency
    document.querySelectorAll('a[href*="paypal.com/cgi-bin/webscr"]').forEach(function (a) {
      var orig = a.dataset.origHref || a.getAttribute("href") || "";
      a.dataset.origHref = orig;
      var origTxt = a.dataset.origTxt || a.textContent || "";
      a.dataset.origTxt = origTxt;
      var am = orig.match(/amount=([0-9.]+)/i);
      if (am) {
        var usd = parseFloat(am[1]);
        if (isFinite(usd) && usd > 0) {
          var locAmt = formatLocalAmt(usd, m);
          var nextHref = orig
            .replace(/amount=[0-9.]+/i, "amount=" + locAmt)
            .replace(/currency_code=[A-Z]{3}/i, "currency_code=" + m.code);
          a.setAttribute("href", nextHref);
          if (m.code !== "USD") {
            var amtEsc = am[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            a.textContent = origTxt.replace(new RegExp("\\$" + amtEsc + "(?!\\d)"), m.sym + locAmt.replace(/\.00$/, "") + " " + m.code);
          } else {
            a.textContent = origTxt;
          }
        }
      }
    });

    // 3. Highlight active pill
    document.querySelectorAll("[data-cmp-market]").forEach(function (btn) {
      var active = btn.getAttribute("data-cmp-market") === mKey;
      btn.style.background = active ? "#d4af37" : "transparent";
      btn.style.color = active ? "#101920" : "#dce4ea";
    });
  }

  function mountBar() {
    if (document.getElementById("cmp-global-bar") || !document.body) return;
    var bar = document.createElement("div");
    bar.id = "cmp-global-bar";
    bar.style.cssText = "background:#08161f;color:#dce4ea;font-family:system-ui,-apple-system,sans-serif;font-size:12px;padding:7px 12px;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;border-bottom:1px solid rgba(212,175,55,0.3);max-width:100%;overflow-x:clip;";
    var lbl = document.createElement("span");
    lbl.textContent = "Amazon Store & PayPal Currency:";
    lbl.style.fontWeight = "600";
    bar.appendChild(lbl);

    Object.keys(MARKETS).forEach(function (k) {
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("data-cmp-market", k);
      b.textContent = MARKETS[k].label;
      b.style.cssText = "cursor:pointer;padding:2px 9px;border-radius:999px;border:1px solid rgba(212,175,55,0.45);background:transparent;color:#dce4ea;font-size:12px;font-weight:700;";
      b.addEventListener("click", function () { applyMarket(k); });
      bar.appendChild(b);
    });

    document.body.insertBefore(bar, document.body.firstChild);
    applyMarket(detectMarket());
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountBar);
  } else {
    mountBar();
  }
})();

/*
  Small helpers shared by the admin site and the field app.

  Why hand-rolled instead of a library: the brief allows no frameworks, and the field app
  has a tight data budget. Everything here is a few lines each:
  - html``: a template tag that ESCAPES every value by default. Mock data is safe today,
    but the real database will hold text typed by the public (inquiry forms), so screens
    must never inject it as raw HTML. Only trusted markup (our own icons) is passed raw().
  - Intl formatters for dates, numbers and SBD, so nothing is hard-coded per locale.
  - Business-day maths for the "overdue after 5 business days" rule.
  - A tiny hash router: pages open straight from disk (file://), where a server-side
    router or History API routing would not work.
*/
window.SRCA = window.SRCA || {};
SRCA.ui = (function () {
  "use strict";

  /* ---------- Safe HTML templating ---------- */
  function Raw(value) { this.value = value; }
  Raw.prototype.toString = function () { return this.value; };

  function raw(value) { return new Raw(String(value)); }

  function esc(value) {
    return String(value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function toHTML(value) {
    if (value == null || value === false) return "";
    if (value instanceof Raw) return value.value;
    if (Array.isArray(value)) return value.map(toHTML).join("");
    return esc(value);
  }

  // Usage: html`<p>${userText}</p>` → escaped. Nested html`` results stay as markup.
  function html(strings) {
    var out = strings[0];
    for (var i = 1; i < strings.length; i++) out += toHTML(arguments[i]) + strings[i];
    return new Raw(out);
  }

  /* ---------- Icons ---------- */
  // label → the icon is meaningful on its own and gets an accessible name;
  // no label → decorative, hidden from screen readers (the text next to it says it all).
  function icon(name, opts) {
    opts = opts || {};
    var a11y = opts.label ? 'role="img" aria-label="' + esc(opts.label) + '"' : 'aria-hidden="true"';
    return raw(
      '<svg class="icon ' + (opts.cls || "") + '" viewBox="0 0 24 24" width="' + (opts.size || 20) + '" height="' + (opts.size || 20) +
      '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false" ' + a11y + ">" +
      (SRCA.ICONS[name] || "") + "</svg>"
    );
  }

  /* ---------- Formatting (Intl, en-US: the audience is mostly US) ---------- */
  // Stored values have no time zone; read them as UTC so every visitor sees the same date.
  function toDate(iso) { return new Date(iso.length === 10 ? iso + "T00:00:00Z" : iso + "Z"); }
  var fmt = {
    date: new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }),
    short: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
    weekdayLong: new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }),
    weekday: new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }),
    month: new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }),
    monthLong: new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }),
    time: new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }),
    number: new Intl.NumberFormat("en-US"),
    sbd: new Intl.NumberFormat("en-US", { style: "currency", currency: "SBD", currencyDisplay: "code", maximumFractionDigits: 0 }),
  };

  function date(iso) { return iso ? fmt.date.format(toDate(iso)) : "—"; }
  function shortDate(iso) { return iso ? fmt.short.format(toDate(iso)) : "—"; }
  function longDay(iso) { return fmt.weekdayLong.format(toDate(iso)); }
  function month(iso) { return fmt.month.format(toDate(iso.length === 7 ? iso + "-01" : iso)); }
  function monthLong(iso) { return fmt.monthLong.format(toDate(iso.length === 7 ? iso + "-01" : iso)); }
  function time(iso) { return fmt.time.format(toDate(iso)); }
  function number(n) { return fmt.number.format(n); }
  function sbd(n) { return fmt.sbd.format(n); }

  function daysBetween(fromIso, toIso) {
    return Math.round((toDate(toIso.slice(0, 10)) - toDate(fromIso.slice(0, 10))) / 86400000);
  }

  // "Today 9:41 AM", "Yesterday 4:22 PM", "Tue 2:05 PM", or "Nov 18" for older items.
  function when(iso, todayIso) {
    var d = daysBetween(iso, todayIso);
    if (iso.length === 10) return d === 0 ? "Today" : d === 1 ? "Yesterday" : shortDate(iso);
    if (d === 0) return "Today " + time(iso);
    if (d === 1) return "Yesterday " + time(iso);
    if (d < 7) return fmt.weekday.format(toDate(iso)) + " " + time(iso);
    return shortDate(iso);
  }

  // Business days after `fromIso` up to and including `toIso` (weekends skipped).
  // Brief rule: an inquiry is overdue when it has had no reply after 5 business days.
  function businessDaysBetween(fromIso, toIso) {
    var d = toDate(fromIso.slice(0, 10)), end = toDate(toIso.slice(0, 10)), n = 0;
    while (d < end) {
      d = new Date(d.getTime() + 86400000);
      var day = d.getUTCDay();
      if (day !== 0 && day !== 6) n++;
    }
    return n;
  }

  function initials(name) {
    return name.split(/\s+/).map(function (p) { return p[0]; }).join("").slice(0, 2).toUpperCase();
  }

  function plural(n, one, many) { return number(n) + " " + (n === 1 ? one : (many || one + "s")); }

  /* ---------- Placeholder photo tiles ----------
     The brief bans stock photos of people, so each photo record is drawn as a neutral tile:
     a palette tint plus a line icon for what the photo shows. The description becomes the
     accessible name, so screen-reader users still learn what the photo is of. */
  var PH = {
    // Tones are tints of Draft 1's palette only (moss, ochre, forest, sand).
    tank: { icon: "droplet", tone: "moss" }, spring: { icon: "droplet", tone: "moss" },
    bakery: { icon: "store", tone: "ochre" }, kiosk: { icon: "store", tone: "ochre" },
    books: { icon: "book", tone: "forest" }, school: { icon: "book", tone: "forest" },
    workshop: { icon: "briefcase", tone: "sand" }, shelter: { icon: "home", tone: "sand" },
  };
  function photoTile(photo, cls) {
    var p = PH[photo.kind] || { icon: "image", tone: "sand" };
    return html`<span class="ph-tile ph-tile--${p.tone} ${cls || ""}" role="img" aria-label="${photo.alt}">${icon(p.icon, { size: 28 })}</span>`;
  }

  /* ---------- Hash router ----------
     Routes look like "crm/:id". parse() reads "#/crm/CR-1007?tab=spam" into
     { path: "crm/CR-1007", query: URLSearchParams }. match() returns the first route that fits. */
  function parseHash() {
    var h = location.hash.replace(/^#\/?/, "");
    var q = "";
    var i = h.indexOf("?");
    if (i >= 0) { q = h.slice(i + 1); h = h.slice(0, i); }
    return { path: h.replace(/\/$/, ""), query: new URLSearchParams(q) };
  }

  function matchRoute(routes, path) {
    var parts = path.split("/");
    for (var r = 0; r < routes.length; r++) {
      var pat = routes[r].path.split("/");
      if (pat.length !== parts.length) continue;
      var params = {}, ok = true;
      for (var i = 0; i < pat.length; i++) {
        if (pat[i].charAt(0) === ":") params[pat[i].slice(1)] = decodeURIComponent(parts[i]);
        else if (pat[i] !== parts[i]) { ok = false; break; }
      }
      if (ok) return { route: routes[r], params: params };
    }
    return null;
  }

  return {
    html: html, raw: raw, esc: esc, icon: icon, photoTile: photoTile,
    date: date, shortDate: shortDate, longDay: longDay, month: month, monthLong: monthLong, time: time,
    when: when, number: number, sbd: sbd, plural: plural, initials: initials,
    daysBetween: daysBetween, businessDaysBetween: businessDaysBetween,
    parseHash: parseHash, matchRoute: matchRoute,
  };
})();

/*
  SR&C — page behaviour.

  1. Render: builds the shared header/footer and fills every section from
     window.SRCA_DATA (js/data.js). Text is always set with textContent, never
     innerHTML, so content coming from a future database can't inject markup.
  2. Interact: phone menu, sticky-header shadow (on the home page only without the 3D: while the
     3D journey runs, its see-through bar is run by js/home3d/).
  3. Animate: scroll reveals and the result count-up. Both are skipped when the visitor prefers
     reduced motion; then everything simply shows. The home page's 3D journey lives in js/home3d/.

  No framework and no build step, on purpose (see CLAUDE.md): any teammate can
  open this file and follow it top to bottom.
*/
(function () {
  "use strict";

  var D = window.SRCA_DATA;
  if (!D) return; // data.js failed to load: leave the static page as it is rather than throw

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // iPhone Safari only shows :active (the pressed look on buttons and cards) once the page listens
  // for touches; an empty listener is enough.
  document.addEventListener("touchstart", function () {}, { passive: true });
  // Animations in CSS are opt-in through this class, so no-JS and reduced-motion visitors see a still page.
  if (!reduceMotion) document.documentElement.classList.add("motion-ok");

  /* ---------------------------------------------------------------
     Small helpers
  --------------------------------------------------------------- */

  // Reads "pillars.intro" style paths out of the data object.
  function get(path) {
    return path.split(".").reduce(function (obj, key) {
      return obj == null ? undefined : obj[key];
    }, D);
  }

  function pageUrl(key) {
    return D.pageLinks[key] || "/" + key;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  // Intl formatters are built once and reused (the count-up calls formatNumber every frame).
  var numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

  function formatNumber(n) {
    return numberFormat.format(Math.round(n));
  }

  // Empty state: if a list has no items (e.g. no partners yet), hide its whole section
  // instead of showing a heading with nothing under it. Returns true when there is content.
  function hasItems(list, items) {
    if (items && items.length) return true;
    var section = list.closest("section");
    if (section) section.hidden = true;
    return false;
  }

  function setImage(img, data, sizes) {
    if (!img || !data) return;
    img.src = data.src;
    // Phones download the small file; the browser picks using the layout width in `sizes`.
    // Its width comes from the data (smallWidth: uploaded photos' addresses don't name a size)
    // or from a built-in file name ("…-800.webp").
    var m = data.srcSmall && /-(\d+)\.webp$/.exec(data.srcSmall);
    var smallW = data.srcSmall && (data.smallWidth || (m && parseInt(m[1], 10)));
    if (smallW) {
      img.srcset = data.srcSmall + " " + smallW + "w, " + data.src + " " + data.width + "w";
      if (sizes) img.sizes = sizes;
    }
    img.width = data.width;
    img.height = data.height;
    img.alt = data.alt || "";
  }

  // The SR&C turtle mark, in two versions: the colour turtle for light backgrounds and the
  // white-flipper turtle (from the app icon) for dark ones, where the green turtle would vanish.
  // Both are always in the page and CSS shows the right one, so the header can switch
  // instantly as it turns solid on scroll. alt="" because the link's aria-label already names it.
  var MARK_HTML =
    // Root-relative ("/assets/…") so the logo also loads on nested pages like /our-work/education.
    '<img class="brand__mark brand__mark--colour" src="/assets/logo/srca-turtle.png" width="188" height="132" alt="">' +
    '<img class="brand__mark brand__mark--reversed" src="/assets/logo/srca-turtle-reversed.png" width="188" height="132" alt="">';

  // Simple line icons for the "How you can help" cards. Drawn for this site; stroke uses currentColor.
  var ICONS = {
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    book: '<path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z"/><path d="M12 6v13.5"/>',
    store: '<path d="M4 9.5 5.5 5h13L20 9.5"/><path d="M4 9.5c0 1.4 1.1 2.5 2.7 2.5S9.3 10.9 9.3 9.5c0 1.4 1.2 2.5 2.7 2.5s2.7-1.1 2.7-2.5c0 1.4 1.1 2.5 2.6 2.5S20 10.9 20 9.5"/><path d="M5.5 12v7h13v-7"/><path d="M10 19v-4h4v4"/>',
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      (ICONS[name] || "") + "</svg>";
  }

  /* ---------------------------------------------------------------
     1. Render: shared header + footer (every page)
  --------------------------------------------------------------- */

  var currentKey = document.body.dataset.publicPage;

  function brandLink() {
    var a = el("a", "brand");
    a.href = "/";
    a.setAttribute("translate", "no"); // keep auto-translate from mangling the organisation's name
    a.innerHTML = MARK_HTML; // static markup, not data
    a.appendChild(el("span", "brand__short", D.org.shortName));
    a.appendChild(el("span", "brand__full", D.org.name));
    // Screen readers hear one clear name instead of "SR&C Solomon Rise…".
    a.setAttribute("aria-label", D.org.name + ", home");
    return a;
  }

  function navList(className) {
    var ul = el("ul", className);
    ul.setAttribute("role", "list");
    D.nav.forEach(function (item) {
      var li = el("li");
      var a = el("a", null, item.label);
      a.href = pageUrl(item.key);
      if (item.key === currentKey) a.setAttribute("aria-current", "page");
      li.appendChild(a);
      ul.appendChild(li);
    });
    return ul;
  }

  function ctaLink(extraClass) {
    var a = el("a", "btn btn--primary " + (extraClass || ""), D.cta.label);
    a.href = pageUrl(D.cta.key);
    if (D.cta.key === currentKey) a.setAttribute("aria-current", "page");
    return a;
  }

  // A link (not a button) because it goes to another page: the admin site's sign-in screen.
  function staffLoginButton(extraClass) {
    var a = el("a", "btn btn--outline staff-login " + (extraClass || ""), D.staffLogin.label);
    a.href = D.staffLogin.href;
    return a;
  }

  function renderHeader() {
    var header = document.querySelector("[data-site-header]");
    if (!header) return;

    var inner = el("div", "container site-header__inner");
    inner.appendChild(brandLink());

    var nav = el("nav", "site-nav");
    nav.setAttribute("aria-label", "Main");
    nav.appendChild(navList());
    inner.appendChild(nav);

    inner.appendChild(staffLoginButton("btn--small")); // hidden below 1200px; the phone menu has it
    inner.appendChild(ctaLink("btn--small"));

    var toggle = el("button", "menu-toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", "mobile-menu");
    toggle.innerHTML = '<span class="menu-toggle__icon" aria-hidden="true"></span>';
    toggle.appendChild(el("span", "menu-toggle__label", "Menu"));
    inner.appendChild(toggle);

    // The phone menu lives outside .site-header__inner so it can cover the page below the bar.
    var menu = el("div", "mobile-menu");
    menu.id = "mobile-menu";
    menu.hidden = true;
    var mnav = el("nav");
    mnav.setAttribute("aria-label", "Main");
    mnav.appendChild(navList());
    menu.appendChild(mnav);
    menu.appendChild(ctaLink());
    menu.appendChild(staffLoginButton());

    header.appendChild(inner);
    header.appendChild(menu);
    setUpMenu(toggle, menu);
  }

  // A credit line where [text](https://…) becomes a link. It's built from text nodes and <a>
  // elements (never innerHTML), so edited text can't inject markup; only http(s) addresses link.
  function creditLine(text, className) {
    var p = el("p", className);
    var re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) p.appendChild(document.createTextNode(text.slice(last, m.index)));
      var a = el("a", null, m[1]);
      a.href = m[2];
      a.rel = "noopener";
      p.appendChild(a);
      last = re.lastIndex;
    }
    if (last < text.length) p.appendChild(document.createTextNode(text.slice(last)));
    return p;
  }

  function renderFooter() {
    var footer = document.querySelector("[data-site-footer]");
    if (!footer) return;

    var wrap = el("div", "container");
    var grid = el("div", "footer__grid");

    var brand = el("div", "footer__brand");
    brand.appendChild(brandLink());
    brand.appendChild(el("p", "footer__mission", D.footer.mission));
    grid.appendChild(brand);

    var c = D.contact;
    var contact = el("div", "footer__contact");
    contact.appendChild(el("h2", "footer__heading", c.heading));
    contact.appendChild(el("p", "footer__contact-title", c.address));
    var mail = el("a", null, c.email);
    mail.href = "mailto:" + c.email;
    contact.appendChild(mail);
    grid.appendChild(contact);

    var nav = el("nav", "footer__nav");
    nav.setAttribute("aria-label", "Footer");
    nav.appendChild(el("h2", "footer__heading", D.footer.exploreHeading));
    var list = navList();
    var li = el("li");
    var involved = el("a", null, D.cta.label);
    involved.href = pageUrl(D.cta.key);
    if (D.cta.key === currentKey) involved.setAttribute("aria-current", "page");
    li.appendChild(involved);
    list.appendChild(li);
    nav.appendChild(list);
    grid.appendChild(nav);

    wrap.appendChild(grid);

    var bottom = el("div", "footer__bottom");
    bottom.appendChild(el("p", null, D.org.legal));
    bottom.appendChild(el("p", null, D.footer.photoCredit));
    // Use the same privacy destination as the public forms.
    var privacy = el("a", null, D.privacyLink);
    privacy.href = pageUrl("privacy");
    if (currentKey === "privacy") privacy.setAttribute("aria-current", "page");
    bottom.appendChild(privacy);
    // The 3D home page's credits: its map data, 3D turtle, water and clouds are used under licences
    // that require them. Each is a full line under the short items above.
    if (document.body.classList.contains("page-home")) {
      if (D.footer.mapCredit) bottom.appendChild(creditLine(D.footer.mapCredit, "footer__credit"));
      if (D.footer.modelCredit) bottom.appendChild(creditLine(D.footer.modelCredit, "footer__credit"));
      if (D.footer.waveCredit) bottom.appendChild(creditLine(D.footer.waveCredit, "footer__credit"));
      if (D.footer.cloudCredit) bottom.appendChild(creditLine(D.footer.cloudCredit, "footer__credit"));
    }
    wrap.appendChild(bottom);

    footer.appendChild(wrap);
  }

  /* ---------------------------------------------------------------
     1b. Render: home page sections
  --------------------------------------------------------------- */

  function fillTextBindings() {
    // <p data-text="pillars.intro"> gets the text at that path. Keeps simple copy out of the HTML.
    document.querySelectorAll("[data-text]").forEach(function (node) {
      var value = get(node.getAttribute("data-text"));
      if (value != null) node.textContent = value;
    });
  }

  function renderHero() {
    var title = document.querySelector("[data-hero-title]");
    if (title) title.textContent = D.hero.headline;
    // The journey strand's name for screen readers (its buttons are named by their stops' headings).
    var journey = document.querySelector("[data-journey]");
    if (journey && D.journey) journey.setAttribute("aria-label", D.journey.label);
  }

  /* The counting strand (DESIGN.md, "Public world"): each result drawn as a strand of shell-money discs.
     Every strand in the banner uses the same disc (1, 10 or 100 of what it counts: whichever keeps the
     longest strand to 100 discs or fewer), so a longer strand always means a bigger number; one key
     under the numbers says what a disc is worth. The discs lie in rows that turn back on themselves
     like a coiled strand; every tenth disc is shell white, so tens can be counted at a glance, and the
     two ends are black clasps. Drawn in SVG, hidden from screen readers (the number above says it all). */
  var SVG_NS = "http://www.w3.org/2000/svg";
  var STRAND = { perRow: 20, pitch: 10, rowGap: 11, r: 3.6 };
  function strandUnit(value) {
    var unit = 1;
    while (Math.ceil(value / unit) > 100) unit *= 10;
    return unit;
  }
  function buildStrands() {
    var results = [].slice.call(document.querySelectorAll(".result[data-value]"));
    var biggest = results.reduce(function (m, r) { return Math.max(m, Number(r.getAttribute("data-value")) || 0); }, 0);
    if (!(biggest > 0)) return;
    var unit = strandUnit(biggest);
    results.forEach(function (result) {
      var value = Number(result.getAttribute("data-value"));
      if (!(value > 0) || result.querySelector(".result__strand")) return;
      // Rounded to the nearest disc, but never none: a small number still gets its one disc.
      var count = Math.max(1, Math.round(value / unit));
      var rows = Math.ceil(count / STRAND.perRow), p = STRAND.pitch, g = STRAND.rowGap;
      var width = (STRAND.perRow - 1) * p + 2 * (g / 2 + STRAND.r) + 2, x0 = g / 2 + STRAND.r + 1;
      var svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("class", "result__strand");
      svg.setAttribute("viewBox", "0 0 " + width.toFixed(1) + " " + (rows * g + 2).toFixed(1));
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      var points = [], d = "";
      for (var k = 0; k < count; k++) {
        var row = Math.floor(k / STRAND.perRow), col = k % STRAND.perRow;
        if (row % 2) col = STRAND.perRow - 1 - col;              // every other row runs back
        points.push([x0 + col * p, 1 + g / 2 + row * g]);
      }
      // The string: straight along each row, a half-turn at the row's end.
      points.forEach(function (pt, k) {
        if (k === 0) { d = "M" + pt[0] + " " + pt[1]; return; }
        var prev = points[k - 1];
        if (pt[1] !== prev[1]) d += " A" + g / 2 + " " + g / 2 + " 0 0 " + (prev[0] > x0 ? 1 : 0) + " " + pt[0] + " " + pt[1];
        else d += " L" + pt[0] + " " + pt[1];
      });
      var string = document.createElementNS(SVG_NS, "path");
      string.setAttribute("class", "strand__string");
      string.setAttribute("d", d);
      svg.appendChild(string);
      points.forEach(function (pt, k) {
        var disc = document.createElementNS(SVG_NS, "circle");
        var kind = k === 0 || k === count - 1 ? " strand__disc--clasp" : (k + 1) % 10 === 0 ? " strand__disc--white" : "";
        disc.setAttribute("class", "strand__disc" + kind);
        disc.setAttribute("cx", pt[0]); disc.setAttribute("cy", pt[1]); disc.setAttribute("r", STRAND.r);
        svg.appendChild(disc);
      });
      var label = result.querySelector(".result__label");
      result.insertBefore(svg, label ? label.nextSibling : null);
      result._strand = { unit: unit, value: value, discs: svg.querySelectorAll(".strand__disc"), shown: count };
    });
    // The key: a single disc, then what it stands for.
    var key = document.querySelector("[data-strand-key]");
    if (key && D.results.discKey) {
      key.innerHTML = '<svg viewBox="0 0 10 10" width="10" height="10" focusable="false"><circle cx="5" cy="5" r="4" /></svg>';
      key.appendChild(document.createTextNode(String(D.results.discKey).replace("{n}", formatNumber(unit))));
      key.hidden = false;
    }
  }
  // Show the discs for a count part-way up (the count-ups call this every frame), so the strand
  // threads on as the number climbs. Shared with the 3D page's count-up in public/js/home3d/journey.js.
  function showStrand(result, n) {
    var s = result && result._strand;
    if (!s) return;
    var want = n >= s.value ? s.discs.length : Math.min(s.discs.length, Math.round(n / s.unit));
    if (want === s.shown) return;
    for (var k = 0; k < s.discs.length; k++) s.discs[k].classList.toggle("is-unstrung", k >= want);
    s.shown = want;
  }
  window.SRCA_STRANDS = { show: showStrand };

  // The inquiry form picks its topic from the address (?topic=Donor), so a "Support…" or "Ask About
  // Giving" link lands on the form ready to send.
  function presetInquiryTopic() {
    var select = document.querySelector("[data-inquiry-form] select[name=topic]");
    var topic = new URLSearchParams(location.search).get("topic");
    if (!select || !topic) return;
    for (var i = 0; i < select.options.length; i++) {
      if (select.options[i].value === topic || select.options[i].text === topic) { select.selectedIndex = i; break; }
    }
  }

  function renderPillars() {
    var list = document.querySelector("[data-pillars]");
    var tpl = document.getElementById("tpl-pillar");
    if (!list || !tpl || !hasItems(list, D.pillars.items)) return;
    D.pillars.items.forEach(function (p, i) {
      var li = tpl.content.firstElementChild.cloneNode(true);
      li.style.setProperty("--i", i);
      li.querySelector("a").href = pageUrl(p.key);
      // About half a banner wide above the sea (a third of the row on the stacked page); full width on phones.
      setImage(li.querySelector("img"), p.image, "(min-width: 700px) 520px, 90vw");
      li.querySelector(".pillar__title").textContent = p.title;
      li.querySelector(".pillar__line").textContent = p.line;
      li.querySelector(".pillar__more").textContent = p.linkText; // specific label, e.g. "Our Education Work"
      list.appendChild(li);
    });
    // The photo beside "What We Do" on the first banner above the sea (about half the banner).
    setImage(document.querySelector("[data-pillars-image]"), D.pillars.image, "(min-width: 700px) 520px, 90vw");
  }

  function renderStory() {
    // The photo on the Clean Water banner: about half the banner on wide screens, full width on phones.
    setImage(document.querySelector("[data-story-image]"), D.story.image, "(min-width: 800px) 500px, 90vw");
  }

  function renderHelp() {
    var list = document.querySelector("[data-help]");
    var tpl = document.getElementById("tpl-help");
    if (!list || !tpl || !hasItems(list, D.help.items)) return;
    D.help.items.forEach(function (h, i) {
      var li = tpl.content.firstElementChild.cloneNode(true);
      li.style.setProperty("--i", i);
      if (h.featured) li.classList.add("help-card--featured");
      li.querySelector("a").href = pageUrl(h.key);
      li.querySelector(".help-card__icon").innerHTML = icon(h.icon); // icon markup comes from ICONS above, not from data
      li.querySelector(".help-card__title").textContent = h.title;
      li.querySelector(".help-card__line").textContent = h.line;
      li.querySelector(".help-card__more").textContent = h.linkText;
      list.appendChild(li);
    });
  }

  function renderPartners() {
    var list = document.querySelector("[data-partners]");
    if (!list || !hasItems(list, D.partners.items)) return;
    D.partners.items.forEach(function (p) {
      list.appendChild(el("li", "partner", p.name));
    });
  }

  /* ---------------------------------------------------------------
     2. Interact
  --------------------------------------------------------------- */

  function setUpMenu(toggle, menu) {
    var label = toggle.querySelector(".menu-toggle__label");

    function focusables() {
      return [toggle].concat(Array.prototype.slice.call(menu.querySelectorAll("a, button")));
    }

    function open() {
      menu.hidden = false;
      // Next frame, so the browser sees the closed state first and the fade actually plays.
      requestAnimationFrame(function () { menu.classList.add("is-open"); });
      toggle.setAttribute("aria-expanded", "true"); // announced as "expanded" by screen readers
      label.textContent = "Close";
      document.body.classList.add("menu-open");
      var first = menu.querySelector("a");
      if (first) first.focus();
    }

    function close(returnFocus) {
      menu.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      label.textContent = "Menu";
      document.body.classList.remove("menu-open");
      // Wait for the fade-out before hiding (instantly if reduced motion).
      setTimeout(function () { if (toggle.getAttribute("aria-expanded") === "false") menu.hidden = true; }, reduceMotion ? 0 : 200);
      if (returnFocus) toggle.focus();
    }

    function isOpen() { return toggle.getAttribute("aria-expanded") === "true"; }

    toggle.addEventListener("click", function () { isOpen() ? close(false) : open(); });

    menu.addEventListener("click", function (e) {
      if (e.target.closest("a")) close(false);
    });

    document.addEventListener("keydown", function (e) {
      if (!isOpen()) return;
      if (e.key === "Escape") { close(true); return; }
      // Keep Tab inside the open menu (button + links), like a dialog.
      if (e.key === "Tab") {
        var items = focusables();
        var firstEl = items[0];
        var lastEl = items[items.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
      }
    });

    // If the window grows past the phone layout while open, close so the page isn't left locked.
    window.matchMedia("(min-width: 1200px)").addEventListener("change", function (mq) {
      if (mq.matches && isOpen()) close(false);
    });
  }

  // Adds .is-scrolled (paper background + shadow) to the header as soon as you scroll.
  // The home page only shows it in still mode (styles.css): while the 3D runs, the bar stays
  // see-through and public/js/home3d switches its text between dark and white for what's behind it.
  function setUpHeaderShadow() {
    var header = document.querySelector(".site-header");
    if (!header) return;
    function update() { header.classList.toggle("is-scrolled", window.scrollY > 8); }
    window.addEventListener("scroll", update, { passive: true });
    update();
  }

  /* ---------------------------------------------------------------
     3. Animate
  --------------------------------------------------------------- */

  function setUpReveals() {
    var items = document.querySelectorAll(".reveal");
    if (reduceMotion || !("IntersectionObserver" in window)) {
      items.forEach(function (n) { n.classList.add("is-visible"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target); // reveal once; re-hiding on scroll-up feels fidgety
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    items.forEach(function (n) { io.observe(n); });
  }

  // The results "standout moment": numbers count from 0 when the section scrolls into view.
  function setUpCountUp() {
    var list = document.querySelector("[data-results]");
    if (!list || reduceMotion || !("IntersectionObserver" in window)) return; // numbers already show their final value

    var results = list.querySelectorAll(".result");
    results.forEach(function (r) { r.classList.add("is-counting"); showStrand(r, 0); });

    var io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      // The 3D home page counts these itself, as its results banner slides in above the sea.
      if (document.documentElement.classList.contains("home3d-live")) return;
      io.disconnect();
      results.forEach(function (r, i) {
        var target = Number(r.dataset.value);
        var out = r.querySelector(".result__count");
        var duration = 1800;
        var delay = i * 120; // a small cascade across the four numbers
        var start = null;
        function frame(t) {
          if (start === null) start = t + delay;
          var p = Math.min(Math.max((t - start) / duration, 0), 1);
          var eased = 1 - Math.pow(1 - p, 3); // ease-out: fast start, gentle landing on the real number
          out.textContent = formatNumber(target * eased);
          showStrand(r, target * eased);
          if (p < 1) requestAnimationFrame(frame);
          else r.classList.remove("is-counting");
        }
        requestAnimationFrame(frame);
      });
    }, { threshold: 0.35 });
    io.observe(list);
  }

  /* ---------------------------------------------------------------
     Run
  --------------------------------------------------------------- */
  renderHeader();
  renderFooter();
  fillTextBindings();
  renderHero();
  buildStrands();
  presetInquiryTopic();
  renderPillars();
  renderStory();
  renderHelp();
  renderPartners();

  setUpHeaderShadow();
  setUpReveals();
  setUpCountUp();
})();

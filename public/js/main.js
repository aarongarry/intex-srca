/*
  SR&C — page behaviour.

  1. Render: builds the shared header/footer and fills every section from
     window.SRCA_DATA (js/data.js). Text is always set with textContent, never
     innerHTML, so content coming from a future database can't inject markup.
  2. Interact: phone menu, sticky-header shadow (on the home page the bar turns forest green past the hero, beige over green sections).
  3. Animate: hero photo slideshow (with pause button) and word reveal, hero pinned behind the scrolling page (fades to
     dark, near black-and-white), "What We Do" pinned photo story, scroll reveals, result
     count-up. All of it is skipped when the visitor prefers reduced motion; then everything simply shows.

  No framework and no build step, on purpose (see CLAUDE.md): any teammate can
  open this file and follow it top to bottom.
*/
(function () {
  "use strict";

  var D = window.SRCA_DATA;
  if (!D) return; // data.js failed to load: leave the static page as it is rather than throw

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
    if (title) {
      // Screen readers get the sentence once (hidden span); sighted visitors see the
      // word-by-word version, which is hidden from assistive tech to avoid stutter.
      title.appendChild(el("span", "visually-hidden", D.hero.headline));
      var visual = el("span");
      visual.setAttribute("aria-hidden", "true");
      D.hero.headline.split(/\s+/).forEach(function (word, i) {
        var w = el("span", "hero__word", word);
        w.style.setProperty("--i", i);
        visual.appendChild(w);
        visual.appendChild(document.createTextNode(" "));
      });
      title.appendChild(visual);
    }

    // Slideshow photos. Only the first loads at full priority; the rest come in quietly behind it.
    var media = document.querySelector("[data-hero-slides]");
    if (media && D.hero.slides) {
      D.hero.slides.forEach(function (slide, i) {
        var img = el("img", "hero__slide");
        img.src = slide.src;
        img.width = slide.width;
        img.height = slide.height;
        img.alt = slide.alt || "";
        img.decoding = "async";
        if (slide.position) img.style.objectPosition = slide.position;
        if (i === 0) {
          img.fetchPriority = "high";
        } else {
          img.fetchPriority = "low";
          img.setAttribute("aria-hidden", "true"); // only the photo on screen is announced
        }
        media.appendChild(img);
      });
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
      setImage(li.querySelector("img"), p.image);
      li.querySelector(".pillar__title").textContent = p.title;
      li.querySelector(".pillar__line").textContent = p.line;
      li.querySelector(".pillar__more").textContent = p.linkText; // specific label, e.g. "Our Education Work"
      list.appendChild(li);
    });
  }

  function renderStory() {
    // The photo spans the full screen width (the size of the hero), so large and retina screens
    // get the full-size file and phones the 800px copy.
    setImage(document.querySelector("[data-story-image]"), D.story.image, "100vw");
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
      setTimeout(function () { if (toggle.getAttribute("aria-expanded") === "false") menu.hidden = true; }, reduceMotion ? 0 : 300);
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

  // Adds .is-scrolled (paper background + shadow) to the header. On most pages that's as soon
  // as you scroll. On the home page the header floats over the photo hero, so it only turns
  // solid when the page content (.page-over) reaches it; until then it stays see-through.
  function setUpHeaderShadow() {
    var header = document.querySelector(".site-header");
    if (!header) return;
    var isHome = document.body.classList.contains("page-home");
    var sheet = document.querySelector(".page-over");
    // Home page: past the hero the bar turns forest green (.is-dark), keeping the white logo and
    // links it has over the photo (styles.css, "Home page bar"). While it's over a section that is
    // itself forest green (the results band, the footer) it switches to the beige bar instead
    // (.is-scrolled, dark text), so it never blends into the green below it.
    var greens = isHome ? Array.prototype.slice.call(document.querySelectorAll(".results, .site-footer")) : [];
    var threshold = 8, headerH = 0, ranges = [];
    // Layout is read only here (load, resize, page height changes), never while scrolling.
    function measure() {
      headerH = header.offsetHeight;
      threshold = sheet ? sheet.getBoundingClientRect().top + window.scrollY - headerH - 1 : 8;
      ranges = greens.map(function (g) {
        var r = g.getBoundingClientRect();
        return [r.top + window.scrollY, r.bottom + window.scrollY];
      });
      update();
    }
    function update() {
      var y = window.scrollY;
      if (!isHome) { header.classList.toggle("is-scrolled", y > threshold); return; }
      var past = y > threshold;
      var line = y + headerH / 2; // what's behind the middle of the bar
      var onGreen = past && ranges.some(function (r) { return line >= r[0] && line < r[1]; });
      header.classList.toggle("is-dark", past && !onGreen);
      header.classList.toggle("is-scrolled", onGreen);
    }
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", measure);
    window.addEventListener("load", measure);
    if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.body); // photos and fonts arriving can move sections
    measure();
  }

  // "What We Do" as a pinned photo story, laid out like the Squarespace section it is modelled
  // on. On wide screens the photo stays pinned on the right while four steps scroll past on the
  // left, one screen each: first the section title ("What We Do" + intro) beside the team photo,
  // then Education, Basic Needs and Job Creation. When a step reaches the middle of the screen it
  // brightens and the photo crossfades to its picture; steps already passed fade back.
  // Phones (no room for two columns), reduced motion and no-JS keep the title and simple cards,
  // which renderPillars has already drawn. Only one version is ever shown, so its photos are the
  // only ones downloaded (hidden lazy images aren't fetched).
  function setUpPillarStory() {
    var list = document.querySelector("[data-pillars]");
    var section = list && list.closest("section");
    var head = section && section.querySelector(".section-head");
    var items = D.pillars.items;
    if (!list || !head || !items || !items.length || reduceMotion || !("IntersectionObserver" in window)) return;
    var wide = window.matchMedia("(min-width: 900px)");
    var story, firstStep;

    function addImage(frame, data) {
      var img = el("img", "wwd__img");
      img.loading = "lazy";
      img.decoding = "async";
      setImage(img, data, "(min-width: 1440px) 660px, 49vw"); // the frame's width in CSS
      frame.appendChild(img);
      return img;
    }

    function build() {
      // Built outside .container (as the section's last child) so it can use the reference's
      // own page margins (40px on wide screens) instead of the site's wider ones.
      story = el("div", "wwd");
      var steps = el("ol", "wwd__steps");
      steps.setAttribute("role", "list");
      var media = el("div", "wwd__media");
      var sticky = el("div", "wwd__sticky");
      var frame = el("div", "wwd__frame");
      var stepEls = [];
      var imgEls = [];

      // Step 1: the section title itself (moved in by apply()) beside the team photo.
      firstStep = el("li", "wwd__step wwd__step--intro");
      steps.appendChild(firstStep);
      stepEls.push(firstStep);
      imgEls.push(addImage(frame, D.pillars.image || items[0].image));

      items.forEach(function (p) {
        var li = el("li", "wwd__step");
        // One fixed-width block per step, centred in the space left of the photo, so the text's
        // left edge stays put from step to step.
        var content = el("div", "wwd__content");
        content.appendChild(el("h3", "wwd__title", p.title));
        content.appendChild(el("p", "wwd__line", p.line));
        var link = el("a", "wwd__link", p.linkText);
        link.href = pageUrl(p.key);
        var arrow = el("span", "wwd__arrow", "\u2192"); // "→", decorative
        arrow.setAttribute("aria-hidden", "true");
        link.appendChild(arrow);
        content.appendChild(link);
        li.appendChild(content);
        steps.appendChild(li);
        stepEls.push(li);
        imgEls.push(addImage(frame, p.image));
      });

      function show(n) {
        stepEls.forEach(function (s, i) { s.classList.toggle("is-active", i === n); });
        imgEls.forEach(function (img, i) { img.classList.toggle("is-active", i === n); });
      }

      // A step becomes current when it crosses the horizontal line through the middle of the screen.
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) show(stepEls.indexOf(entry.target));
        });
      }, { rootMargin: "-50% 0px -50% 0px" });
      stepEls.forEach(function (s) { io.observe(s); });
      show(0);

      sticky.appendChild(frame);
      media.appendChild(sticky);
      story.appendChild(steps);
      story.appendChild(media);
      section.appendChild(story);
    }

    function apply() {
      if (wide.matches) {
        if (!story) build();
        firstStep.appendChild(head); // the title becomes the first step
        section.classList.add("has-story");
        story.hidden = false;
        list.hidden = true;
      } else if (story) {
        list.parentNode.insertBefore(head, list); // back above the cards
        section.classList.remove("has-story");
        story.hidden = true;
        list.hidden = false;
      }
    }
    wide.addEventListener("change", apply); // e.g. rotating a tablet or resizing a window
    apply();
  }

  /* ---------------------------------------------------------------
     The swimming turtle (home page only)

     The story, as you scroll:
     1. A large SR&C turtle logo sits in the top-left of the hero.
     2. Over the first ~150px of scrolling it comes alive: it turns to face down the page, the
        logo fades into a swimming turtle (hexagon shell, paddling flippers) and shrinks a little.
     3. It swims down the left side of the hero photo and dives through the rough wave at the
        top of the page (a burst of bubbles), then keeps swimming down a lane on the left,
        swaying gently and trailing bubbles while it moves. It follows the scroll loosely: it
        catches up about half a second after you stop, and swims back up if you scroll up.
     4. In the footer it settles beside "Contact SR&C" and falls asleep (eyes closed, slow
        breathing, little "z" bubbles). Scroll up and it wakes and swims again.
     Its colour follows what's behind it: beige over dark things (the hero photo, the green
     results band, the Clean Water photo, the footer), forest green over the beige sections.

     How it's built: an original inline SVG (no image download), drawn in a fixed layer inside
     the page (styles.css "8c"), above section backgrounds and photos but below text and cards,
     so words always stay on top. Layout is measured on load/resize only; each frame does a little
     arithmetic and sets a few transforms. Decorative, so hidden from screen readers.
     Reduced motion: nothing moves; a still, sleeping turtle rests in the footer instead.
  --------------------------------------------------------------- */
  // The turtle seen from above, facing up, centred on (0,0). Flippers are separate groups so they
  // can paddle; the shell's plates are cut out (an SVG mask), so whatever is behind shows through
  // the gaps and the turtle works in any colour (it's drawn in currentColor).
  function turtleSvg(id) {
    // Flat-topped hexagons that share edges (a honeycomb): a column of three down the middle and
    // two either side, like a sea turtle's shell plates.
    function hex(cx, cy, r) {
      var pts = [];
      for (var i = 0; i < 6; i++) {
        var a = (Math.PI / 180) * (60 * i);
        pts.push((cx + r * Math.cos(a)).toFixed(1) + "," + (cy + r * Math.sin(a)).toFixed(1));
      }
      return '<polygon points="' + pts.join(" ") + '"/>';
    }
    var R = 10.5, H = R * Math.sqrt(3) / 2; // H = half a plate's height
    var plates = [hex(0, 3 - 2 * H, R), hex(0, 3, R), hex(0, 3 + 2 * H, R),
      hex(-1.5 * R, 3 - H, R), hex(1.5 * R, 3 - H, R), hex(-1.5 * R, 3 + H, R), hex(1.5 * R, 3 + H, R)].join("");
    var front = '<path d="M2 -4 C -12 -15 -40 -17 -55 -7 C -57 -2 -51 2 -43 2 C -28 4 -12 6 2 6 Z"/>';
    var back = '<path d="M2 -3 C -6 2 -16 10 -21 21 C -14 22 -6 17 3 7 Z"/>';
    return '<svg class="turtle__svg" viewBox="-64 -72 128 144" aria-hidden="true" focusable="false">' +
      '<defs><mask id="' + id + '" maskUnits="userSpaceOnUse" x="-64" y="-72" width="128" height="144">' +
        '<ellipse cx="0" cy="6" rx="31" ry="39" fill="#fff"/>' +
        '<g fill="none" stroke="#000" stroke-width="2.6" stroke-linejoin="round"><ellipse cx="0" cy="6" rx="25" ry="33"/>' + plates + "</g>" +
      "</mask></defs>" +
      '<g fill="currentColor">' +
        '<g class="turtle__flipper" data-flipper="fl">' + front + "</g>" +
        '<g class="turtle__flipper" data-flipper="fr"><g transform="scale(-1,1)">' + front + "</g></g>" +
        '<g class="turtle__flipper" data-flipper="bl">' + back + "</g>" +
        '<g class="turtle__flipper" data-flipper="br"><g transform="scale(-1,1)">' + back + "</g></g>" +
        '<g class="turtle__body">' +
          '<path d="M-5 42 L0 55 L5 42 Z"/>' +
          '<ellipse cx="0" cy="-46" rx="12" ry="15"/>' +
          '<ellipse class="turtle__eye" cx="-6" cy="-51" rx="2.3" ry="2.6"/><ellipse class="turtle__eye" cx="6" cy="-51" rx="2.3" ry="2.6"/>' +
          '<ellipse cx="0" cy="6" rx="31" ry="39" mask="url(#' + id + ')"/>' +
        "</g>" +
      "</g></svg>";
  }

  function setUpTurtle() {
    var over = document.querySelector(".page-over");
    var hero = document.querySelector(".hero");
    var contactHeading = document.querySelector(".footer__contact .footer__heading");
    if (!document.body.classList.contains("page-home") || !over || !hero || !contactHeading) return;

    // Reduced motion: no swimming, just the sleeping turtle resting beside "Contact SR&C".
    if (reduceMotion) {
      var resting = el("div", "turtle turtle--resting is-light is-sleeping");
      resting.setAttribute("aria-hidden", "true");
      resting.innerHTML = turtleSvg("turtle-cut-rest");
      contactHeading.parentNode.insertBefore(resting, contactHeading);
      return;
    }

    var layer = el("div", "turtle-layer");
    layer.setAttribute("aria-hidden", "true");
    var turtle = el("div", "turtle is-light");
    turtle.innerHTML = '<img class="turtle__logo" src="/assets/logo/srca-turtle-reversed.png" width="188" height="132" alt="">' + turtleSvg("turtle-cut");
    layer.appendChild(turtle);
    over.insertBefore(layer, over.firstChild);
    var logoImg = turtle.querySelector(".turtle__logo");
    var svg = turtle.querySelector(".turtle__svg");
    var flips = {};
    turtle.querySelectorAll("[data-flipper]").forEach(function (g) { flips[g.getAttribute("data-flipper")] = g; });

    // Where each flipper joins the body (in the SVG's own units) and how far it sweeps.
    var JOINT = { fl: [-22, -20], fr: [22, -20], bl: [-15, 32], br: [15, 32] };
    var LOGO_HEADING = 60; // the logo's head points up and to the right

    var m = {}; // measurements, refreshed on load/resize
    function measure() {
      var vh = window.innerHeight, vw = document.documentElement.clientWidth;
      var phone = vw < 700;
      var y = window.scrollY;
      var inner = hero.querySelector(".hero__inner");
      var innerBox = inner.getBoundingClientRect();
      var contentLeft = innerBox.left + parseFloat(getComputedStyle(inner).paddingLeft);
      var headerH = (document.querySelector(".site-header") || {}).offsetHeight || 0;
      m.size = phone ? 40 : vw >= 1600 ? 120 : 110;          // swimming turtle length
      m.logo = phone ? 72 : 140;                              // the logo at the start
      m.sway = phone ? 4 : 15;
      m.logoX = contentLeft + m.logo / 2;
      m.logoY = headerH + (phone ? 50 : 96);
      // The lane: far enough in that the flipper tips stay on screen at the widest point of the sway.
      m.laneX = phone ? m.size / 2 + 8 : Math.max(m.size / 2 + 26, contentLeft / 2);
      m.cruiseY = vh * (phone ? 0.5 : 0.42);
      m.sheetTop = over.getBoundingClientRect().top + y;      // where the wave is, on the page
      m.dive = Math.max(150, m.sheetTop - m.cruiseY);         // scroll distance until the wave meets the turtle
      // Dark stretches of the page (the turtle turns beige over them).
      m.dark = [".results", ".story", ".site-footer"].map(function (sel) {
        var e = document.querySelector(sel);
        if (!e) return [0, 0];
        var r = e.getBoundingClientRect();
        return [r.top + y, r.bottom + y];
      });
      // Bed: beside "Contact SR&C" (in the empty space to its left; on phones, to its right).
      var h = contactHeading.getBoundingClientRect();
      m.bedY = h.top + y + h.height / 2 + (phone ? 4 : 14);
      m.bedX = phone ? Math.min(vw - m.size / 2 - 10, h.left + 190) : h.left - m.size / 2 - 28;
      m.maxScroll = document.documentElement.scrollHeight - vh;
      m.vw = vw;
    }

    var s = { doc: null, x: 0, heading: LOGO_HEADING, phase: 0, flapT: 0, flap: { fl: 0, fr: 0, bl: 0, br: 0 },
      dir: 1, still: 0, asleep: false, bubbleDist: 0, zTimer: 0, above: true, last: performance.now() };
    var ease = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
    var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
    var lerp = function (a, b, t) { return a + (b - a) * t; };
    var smooth = function (a, b, t) { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

    function bubble(x, y, size, extraClass, text) {
      if (layer.childElementCount > 40) return; // keep it light
      var b = el("span", "turtle-bubble" + (extraClass ? " " + extraClass : "") + (turtle.classList.contains("is-light") ? " is-light" : ""), text || null);
      b.style.left = x + "px";
      b.style.top = y + "px";
      if (!text) { b.style.width = b.style.height = size + "px"; }
      b.style.setProperty("--dx", ((Math.random() - 0.5) * 30).toFixed(0) + "px");
      b.style.setProperty("--rise", (50 + Math.random() * 50).toFixed(0) + "px");
      b.addEventListener("animationend", function () { b.remove(); });
      layer.appendChild(b);
    }

    function frame(now) {
      var dt = Math.min(0.05, (now - s.last) / 1000);
      s.last = now;
      var y = window.scrollY;
      // 0 → 1 over the first 150px: the logo comes alive.
      var morph = clamp(y / 150, 0, 1);
      var k = ease(clamp(y / m.dive, 0, 1));
      var screenTarget = lerp(m.logoY, m.cruiseY, k);
      // Over the last ~600px of the page its line drifts down to the bed, so it arrives beside
      // "Contact SR&C" exactly as the page ends (the footer is lower than its swimming line).
      var toBed = smooth(m.maxScroll - 600, m.maxScroll, y);
      var target = Math.min(lerp(y + screenTarget, m.bedY, toBed), m.bedY);
      if (s.doc === null) s.doc = target;
      var prev = s.doc;
      // Loose follow: eases toward its target (about half a second to catch up).
      s.doc += (target - s.doc) * (1 - Math.exp(-dt / 0.22));
      var v = (s.doc - prev) / Math.max(dt, 0.001); // px per second, + = swimming down
      var moving = Math.abs(v) > 25;
      if (Math.abs(v) > 25) s.dir = v > 0 ? 1 : -1;

      // Sway with distance travelled (not time), so it only sways while swimming.
      s.phase += Math.abs(s.doc - prev) * (2 * Math.PI / 380);
      var nearBed = smooth(0, 1, 1 - (m.bedY - s.doc) / 320);
      var swayAmt = m.sway * morph * (1 - nearBed);
      var x = lerp(lerp(m.logoX, m.laneX, k) + Math.sin(s.phase) * swayAmt, m.bedX, nearBed);

      // Asleep once it has reached its bed and stopped.
      var atBed = target >= m.bedY - 1 && Math.abs(s.doc - m.bedY) < 3;
      s.still = atBed && !moving ? s.still + dt : 0;
      var asleep = s.still > 0.6;
      if (asleep !== s.asleep) { s.asleep = asleep; turtle.classList.toggle("is-sleeping", asleep); }

      // Heading: from the logo's pose to facing down while it comes alive; then the way it's
      // swimming (down, or up when you scroll back), with a little turn as it sways.
      var want = morph < 1 ? lerp(LOGO_HEADING, 180, morph)
        : asleep ? 150
        : (s.dir > 0 ? 180 : 0) + Math.cos(s.phase) * 12 * (1 - nearBed) * (s.dir > 0 ? -1 : 1);
      var diff = ((want - s.heading + 540) % 360) - 180;
      s.heading += diff * (morph < 1 ? 1 : 1 - Math.exp(-dt / 0.15));

      // Flippers: paddle faster the faster it swims; tucked in while asleep.
      var speed = asleep ? 0 : 2.2 + Math.min(9, Math.abs(v) / 110);
      s.flapT += dt * speed;
      var wantFlap = asleep ? { fl: 48, fr: -48, bl: 28, br: -28 } : {
        fl: -6 + 26 * Math.sin(s.flapT), fr: 6 - 26 * Math.sin(s.flapT),
        bl: 12 * Math.sin(s.flapT + Math.PI), br: -12 * Math.sin(s.flapT + Math.PI) };
      Object.keys(flips).forEach(function (f) {
        s.flap[f] += (wantFlap[f] - s.flap[f]) * (1 - Math.exp(-dt / 0.12));
        flips[f].setAttribute("transform", "translate(" + JOINT[f][0] + " " + JOINT[f][1] + ") rotate(" + s.flap[f].toFixed(1) + ")");
      });

      var screenY = s.doc - y;
      turtle.style.transform = "translate(" + x.toFixed(1) + "px," + screenY.toFixed(1) + "px)";
      // The logo fades into the swimming turtle as it turns and shrinks.
      var sizeNow = lerp(m.logo * 0.92, m.size, morph);
      svg.style.width = (sizeNow * 128 / 115).toFixed(1) + "px";
      svg.style.transform = "translate(-50%,-50%) rotate(" + s.heading.toFixed(1) + "deg)";
      svg.style.opacity = smooth(0.2, 0.8, morph).toFixed(3);
      logoImg.style.width = m.logo + "px";
      logoImg.style.transform = "translate(-50%,-50%) rotate(" + (s.heading - LOGO_HEADING).toFixed(1) + "deg) scale(" + lerp(1, m.size / m.logo, morph).toFixed(3) + ")";
      logoImg.style.opacity = (1 - smooth(0, 0.6, morph)).toFixed(3);

      // Colour: beige over the hero photo (before the dive) and the dark sections, green elsewhere.
      var waveY = m.sheetTop - y;
      var aboveWave = screenY < waveY;
      var light = aboveWave || m.dark.some(function (r) { return s.doc >= r[0] && s.doc < r[1]; });
      if (light !== turtle.classList.contains("is-light")) turtle.classList.toggle("is-light", light);

      // The dive: a burst of bubbles where it goes through the wave.
      if (s.above && !aboveWave && morph >= 1) {
        for (var i = 0; i < 9; i++) bubble(x + (Math.random() - 0.5) * m.size, waveY + Math.random() * 10, 5 + Math.random() * 9);
      }
      s.above = aboveWave;

      // Bubbles from its tail while it swims; "z"s while it sleeps.
      if (moving && morph >= 1) {
        s.bubbleDist += Math.abs(s.doc - prev);
        if (s.bubbleDist > 55) {
          s.bubbleDist = 0;
          var rad = s.heading * Math.PI / 180;
          bubble(x - Math.sin(rad) * m.size * 0.45, screenY + Math.cos(rad) * m.size * 0.45, 4 + Math.random() * 6);
        }
      }
      if (asleep) {
        s.zTimer -= dt;
        if (s.zTimer <= 0) { s.zTimer = 1.4; bubble(x + m.size * 0.3, screenY - m.size * 0.35, 0, "turtle-z", "z"); }
      }
      requestAnimationFrame(frame);
    }

    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("load", measure);
    if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.body);
    requestAnimationFrame(frame);
  }

  // Hero 1 "Slow tide": crossfades through the photos with a slow zoom.
  // A pause button is required (WCAG 2.2.2: motion over 5 seconds must be stoppable).
  // Timing is tracked so that pausing and resuming carries on where it left off, in step
  // with the zoom and the progress dash (which CSS pauses at the same moment).
  function setUpSlideshow() {
    var hero = document.querySelector(".hero");
    var slides = hero ? hero.querySelectorAll(".hero__slide") : [];
    if (!slides.length) return;

    var interval = D.hero.interval || 6000;
    var controls = hero.querySelector("[data-hero-controls]");
    var dotsWrap = hero.querySelector(".hero__dots");
    var button = hero.querySelector("[data-hero-pause]");
    var label = hero.querySelector("[data-hero-pause-label]");
    var dots = [];
    var current = 0;
    var timer = null;
    var startedAt = 0;  // when the current photo's time started counting
    var elapsed = 0;    // time already spent on the current photo before a pause
    var playing = false;

    hero.style.setProperty("--slide-interval", interval + "ms");

    function show(n) {
      var prev = slides[current];
      if (n !== current) {
        prev.classList.remove("is-active");
        prev.classList.add("is-leaving"); // keeps zooming while it fades out
        prev.setAttribute("aria-hidden", "true");
        setTimeout(function () { prev.classList.remove("is-leaving"); }, 2000);
      }
      current = n;
      slides[n].classList.add("is-active");
      slides[n].removeAttribute("aria-hidden");
      dots.forEach(function (d, i) { d.classList.toggle("is-active", i === n); });
      startedAt = performance.now();
      elapsed = 0;
    }

    function next() {
      show((current + 1) % slides.length);
      schedule(interval);
    }
    function schedule(ms) {
      clearTimeout(timer);
      timer = setTimeout(next, Math.max(0, ms));
    }

    function pause() {
      if (!playing) return;
      playing = false;
      clearTimeout(timer);
      elapsed += performance.now() - startedAt;
      hero.classList.add("is-paused");
      label.textContent = D.hero.playLabel;
    }
    function play() {
      if (playing) return;
      playing = true;
      startedAt = performance.now();
      hero.classList.remove("is-paused");
      label.textContent = D.hero.pauseLabel;
      schedule(interval - elapsed);
    }

    // Reduced motion or a single photo: show the first photo, still, with no controls.
    if (reduceMotion || slides.length < 2) {
      slides[0].classList.add("is-active");
      slides[0].removeAttribute("aria-hidden");
      return;
    }

    slides.forEach(function () { dots.push(dotsWrap.appendChild(el("span", "hero__dot"))); });
    controls.hidden = false;
    button.addEventListener("click", function () { playing ? pause() : play(); });

    // Don't run the timer in a background tab: resume (if it was playing) when the visitor comes back.
    var pausedByTab = false;
    document.addEventListener("visibilitychange", function () {
      if (document.hidden && playing) { pause(); pausedByTab = true; }
      else if (!document.hidden && pausedByTab) { pausedByTab = false; play(); }
    });

    // Next frame, so the first photo fades in from the dark background instead of popping in.
    requestAnimationFrame(function () {
      show(0);
      play();
    });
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

  // Hero pinned behind a sliding sheet: works out how far the sheet (.page-over) has covered
  // the hero and writes it to --p (0 to 1). CSS turns --p into the fade, shrink and dark,
  // almost black-and-white shade. Layout is measured only on load/resize, never while scrolling;
  // each scroll frame does a little arithmetic and sets one custom property.
  function setUpHeroScroll() {
    var hero = document.querySelector(".hero");
    var sheet = document.querySelector(".page-over");
    var header = document.querySelector(".site-header");
    if (!hero || !sheet || reduceMotion) return; // reduced motion: the hero just scrolls away

    var sheetTop = 0;  // the sheet's distance from the top of the document
    var headerH = 0;
    var viewH = 0;
    var ticking = false;

    function measure() {
      viewH = document.documentElement.clientHeight;
      headerH = header ? header.offsetHeight : 0;
      // The hero pins at the very top (the header floats over it). If it's ever taller than
      // the screen, it pins by its bottom edge instead (negative top), so the
      // Get Involved button is always seen before the sheet covers it.
      hero.style.setProperty("--hero-top", Math.min(0, viewH - hero.offsetHeight) + "px");
      sheetTop = sheet.getBoundingClientRect().top + window.scrollY;
      update();
    }

    function update() {
      ticking = false;
      // 0 when the sheet's top edge is at the bottom of the screen, 1 when it reaches the header.
      var top = sheetTop - window.scrollY;
      var p = (viewH - top) / Math.max(1, viewH - headerH);
      p = Math.min(1, Math.max(0, p));
      hero.style.setProperty("--p", p.toFixed(3));
      hero.classList.toggle("is-covered", p >= 1); // fully hidden: CSS freezes the photo zoom to save work
    }

    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); } // at most one update per frame
    }, { passive: true });
    window.addEventListener("resize", measure);
    window.addEventListener("load", measure); // fonts and images can change the hero's height
    if ("ResizeObserver" in window) new ResizeObserver(measure).observe(hero);
    measure();
  }

  // The results "standout moment": numbers count from 0 when the section scrolls into view.
  function setUpCountUp() {
    var list = document.querySelector("[data-results]");
    if (!list || reduceMotion || !("IntersectionObserver" in window)) return; // numbers already show their final value

    var results = list.querySelectorAll(".result");
    results.forEach(function (r) { r.classList.add("is-counting"); });

    var io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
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
  renderPillars();
  renderStory();
  renderHelp();
  renderPartners();

  setUpHeaderShadow();
  setUpPillarStory(); // right after renderPillars has drawn the cards, before anything paints
  setUpSlideshow();
  setUpHeroScroll();
  setUpReveals();
  setUpCountUp();
  setUpTurtle();
})();

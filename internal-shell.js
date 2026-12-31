(function () {
  const body = document.body;

  if (!body) return;

  const label = body.dataset.shellLabel || "Internal Tool";
  const icon = body.dataset.shellIcon || "payments";
  const replaceHero = body.dataset.shellReplaceHero === "true";
  // Pages served from a subfolder (e.g. /maintenance/) set
  // data-shell-root="/" so the shell's relative links and images still
  // resolve to the dashboard root instead of the subfolder.
  const shellRoot = body.dataset.shellRoot || "";
  function withRoot(href) {
    const value = String(href || "");
    if (!shellRoot || !value || /^(?:[a-z]+:|\/|#)/i.test(value)) return value;
    return shellRoot + value;
  }

  // ------------------------------------------------------------------
  // A tool made of several pages has a shell of its own (Andrew 12/3: "Can
  // there be a unique shell for the Install Dispatch Tool? We need to
  // quickly toggle between the Capacity Engine, Install Route Board, and
  // eventually the Field Tool Dashboard").
  //
  // On a page that belongs to a tool the header names the tool, and a row
  // under it has the tool's pages side by side, the one you are on filled
  // in. A page that is not built yet is shown greyed with what it will be.
  // A person sees the pages they are granted.
  //
  // Switching keeps your place: a page says which day or week it is showing
  // (document.body.dataset.suiteDay / suiteWeek, "YYYY-MM-DD"), the switcher
  // adds it to the address (?day= or ?week=), and the page it lands on opens
  // there.
  // ------------------------------------------------------------------
  const SUITES = [
    {
      name: "Install Dispatch", icon: "delivery",
      pages: [
        { href: "capacity.html", title: "Capacity Engine" },
        { href: "route-board.html", title: "Install Route Board" },
        { href: "waivers.html", title: "Waivers" }, // 12/11
        { title: "Field Tool Dashboard", soon: "Not built yet. What the installers send in from the Field Tool will land here for review." }
      ]
    },
    {
      // The site walk's own header had these two links (12/11).
      name: "Site Walks", icon: "service",
      pages: [
        { href: "site-walk-office.html", title: "Site walks" },
        { href: "site-walk.html", title: "Field tool" }
      ]
    }
  ];
  const herePage = (location.pathname.split("/").pop() || "").toLowerCase();
  const suite = SUITES.find((s) => s.pages.some((p) => p.href === herePage)) || null;
  function buildSuiteBar(session) {
    if (!suite) return "";
    const tabs = suite.pages.filter((p) => p.soon || canSeePage(session, p.href)).map((p) => (p.soon
      ? `<span class="internal-shell-suite-tab is-soon" aria-disabled="true" title="${p.soon}">${p.title}<small>soon</small></span>`
      : `<a class="internal-shell-suite-tab${p.href === herePage ? " is-here" : ""}" href="${withRoot(p.href)}" data-suite-href="${withRoot(p.href)}"${p.href === herePage ? ' aria-current="page"' : ""}>${p.title}</a>`)).join("");
    return `<nav class="internal-shell-suite" aria-label="${suite.name}">${tabs}</nav>`;
  }
  // The day (or else the week) in view goes with the click, whichever way the link is opened.
  function wireSuite() {
    const nav = document.querySelector(".internal-shell-suite");
    if (!nav) return;
    const aim = (e) => {
      const a = e.target.closest("a[data-suite-href]");
      if (!a) return;
      const isDay = (v) => /^\d{4}-\d\d-\d\d$/.test(v || "");
      const day = body.dataset.suiteDay, week = body.dataset.suiteWeek;
      a.setAttribute("href", a.dataset.suiteHref + (isDay(day) ? `?day=${day}` : isDay(week) ? `?week=${week}` : ""));
    };
    for (const type of ["pointerdown", "click", "auxclick", "keydown", "contextmenu"]) nav.addEventListener(type, aim);
  }

  // ------------------------------------------------------------------
  // Color scheme. Green is the default; red, purple and dark are per-user
  // choices saved on the profile. Applied as data-theme on <html>, which
  // the shared variable blocks in internal-shell.css pick up. The last
  // choice is cached locally so pages paint in the right scheme before
  // the session round-trip completes.
  // ------------------------------------------------------------------
  const THEMES = [
    { key: "green", label: "Green", swatch: "#21692c" },
    { key: "red", label: "Red", swatch: "#a32222" },
    { key: "purple", label: "Purple", swatch: "#635bff" },
    { key: "dark", label: "Dark", swatch: "#0f172a" }
  ];

  function applyTheme(theme) {
    const key = THEMES.some((t) => t.key === theme) ? theme : "green";
    // A page whose own screens have no dark version (the site walk, 12/11)
    // sets data-shell-no-dark="true": there the dark scheme shows as green.
    // The person's choice is kept as it is; only this page draws differently.
    const shown = key === "dark" && body.dataset.shellNoDark === "true" ? "green" : key;
    if (shown === "green") {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = shown;
    }
    document.querySelectorAll(".internal-shell-theme-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.themePick === key);
    });
    return key;
  }

  function cachedTheme() {
    try { return localStorage.getItem("wilsonTheme") || ""; } catch { return ""; }
  }

  applyTheme(cachedTheme());

  function pickTheme(theme) {
    const key = applyTheme(theme);
    try { localStorage.setItem("wilsonTheme", key); } catch {}
    fetch("/api/me/theme", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ theme: key })
    }).catch(() => {});
  }

  document.addEventListener("click", (event) => {
    const btn = event.target.closest?.("[data-theme-pick]");
    if (btn) pickTheme(btn.dataset.themePick);
  });

  function buildThemePicker() {
    return `
      <div class="internal-shell-menu-title" style="margin-top: 12px;">Color Scheme</div>
      <div class="internal-shell-theme-row">
        ${THEMES.map((t) => `
          <button type="button" class="internal-shell-theme-btn" data-theme-pick="${t.key}">
            <span class="internal-shell-theme-dot" style="background: ${t.swatch};"></span>${t.label}
          </button>`).join("")}
      </div>
    `;
  }

  function iconSvg(name) {
    const icons = {
      person: `
        <svg viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="8" r="4" stroke="currentColor" stroke-width="2"></circle>
          <path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
        </svg>
      `,
      payments: `
        <svg viewBox="0 0 24 24" fill="none">
          <rect x="3" y="6" width="18" height="12" rx="3" fill="currentColor" opacity="0.18"></rect>
          <rect x="3" y="8" width="18" height="3" rx="1.5" fill="currentColor"></rect>
          <rect x="6" y="14" width="5" height="1.8" rx="0.9" fill="currentColor"></rect>
          <rect x="13" y="14" width="4" height="1.8" rx="0.9" fill="currentColor" opacity="0.65"></rect>
        </svg>
      `,
      sales: `
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M14.5 3.5l6 6-8.75 8.75-6.5 1 1-6.5L14.5 3.5z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"></path>
          <path d="M12 6l6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
        </svg>
      `,
      lookup: `
        <svg viewBox="0 0 24 24" fill="none">
          <circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="2"></circle>
          <path d="M16 16L21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
        </svg>
      `,
      link: `
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M10 14L14 10" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
          <path d="M8 16H7a4 4 0 010-8h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
          <path d="M16 8h1a4 4 0 010 8h-3" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
        </svg>
      `,
      terminal: `
        <svg viewBox="0 0 24 24" fill="none">
          <rect x="5" y="3.5" width="14" height="17" rx="3" stroke="currentColor" stroke-width="2"></rect>
          <rect x="8" y="7" width="8" height="2.5" rx="1.25" fill="currentColor"></rect>
          <circle cx="9" cy="14" r="1" fill="currentColor"></circle>
          <circle cx="12" cy="14" r="1" fill="currentColor"></circle>
          <circle cx="15" cy="14" r="1" fill="currentColor"></circle>
        </svg>
      `,
      card: `
        <svg viewBox="0 0 24 24" fill="none">
          <rect x="3" y="6" width="18" height="12" rx="3" stroke="currentColor" stroke-width="2"></rect>
          <path d="M3 10h18" stroke="currentColor" stroke-width="2"></path>
          <rect x="6" y="14" width="5" height="1.8" rx="0.9" fill="currentColor"></rect>
        </svg>
      `,
      accounting: `
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M6 4.5V19.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
          <path d="M18 4.5V19.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
          <path d="M6 7.5H18" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
          <path d="M6 12H18" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
          <path d="M6 16.5H18" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
        </svg>
      `,
      service: `
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M7 4.5H17L20 7.5V19a2 2 0 01-2 2H7a2 2 0 01-2-2V6.5a2 2 0 012-2z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"></path>
          <path d="M8.5 11H15.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
          <path d="M8.5 15H13" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
        </svg>
      `,
      home: `
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M4 11L12 4l8 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>
          <path d="M6 10v9a1 1 0 001 1h3.5v-5.5h3V20H17a1 1 0 001-1v-9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>
        </svg>
      `,
      commissions: `
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M5 18.5h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
          <path d="M8 15V10" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
          <path d="M12 15V6" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
          <path d="M16 15v-3" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
        </svg>
      `,
      gift: `
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M5 11.5h14V19a1 1 0 01-1 1H6a1 1 0 01-1-1v-7.5z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"></path>
          <path d="M3.5 7.5h17v4h-17z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"></path>
          <path d="M12 7.5V20" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
          <path d="M12 7.5C10.4 3.6 7 3.4 7 5.6c0 1.4 2 1.9 5 1.9zM12 7.5c1.6-3.9 5-4.1 5-1.9 0 1.4-2 1.9-5 1.9z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"></path>
        </svg>
      `
    };

    return icons[name] || icons.payments;
  }

  function firstNameOf(user) {
    const name = String(user?.displayName || user?.name || "").trim();
    return name ? name.split(/\s+/)[0] : "";
  }

  // data-shell-label-personal="Dashboard" renders as "<First>'s Dashboard"
  // for the logged-in user ("My Dashboard" when the name is unknown).
  function resolveLabel(session) {
    const personal = body.dataset.shellLabelPersonal;
    if (!personal) return label;
    const user = session?.user || session;
    const first = firstNameOf(user);
    return first ? `${first}'s ${personal}` : `My ${personal}`;
  }

  function canSeePage(session, href) {
    const pages = session?.grantedPages;

    if (!Array.isArray(pages)) {
      return true; // legacy sessions without page lists keep full nav
    }

    const path = "/" + String(href || "").split("?")[0].replace(/^\//, "");
    return pages.includes(path);
  }

  function filterLinksForSession(links, session) {
    return links
      .map((link) => {
        if (Array.isArray(link.children)) {
          const children = link.children.filter((child) => canSeePage(session, child.href));
          return children.length ? { ...link, children } : null;
        }

        if (link.href && link.href !== "logout.html" && !canSeePage(session, link.href)) {
          return null;
        }

        return link;
      })
      .filter(Boolean);
  }

  let menuIndex = [];
  function buildMenuLinks(session) {
    const links = [
      {
        href: "dashboard.html",
        title: "Home",
        icon: "home"
      },
      // Raffle Prizes (12/4): the server lists this page for everyone only while a raffle is open, so for the
      // team the link comes and goes on its own, here at the top where it is found. An executive has the page
      // all year, so theirs is under HR instead (Andrew 12/7).
      ...(session?.canManageUsers ? [] : [{
        href: "raffle.html",
        title: "Raffle Prizes",
        icon: "gift"
      }]),
      {
        title: "Payments",
        children: [
          { href: "index.html", title: "Send Payment Link" },
          { href: "terminal.html", title: "Send To Card Reader" },
          { href: "charge-saved-card.html", title: "Charge A Saved Card" },
          { href: "hvac-dashboard.html", title: "Deposit Agreements" }
        ]
      },
      {
        title: "Accounting",
        children: [
          { href: "paid-order-detail.html", title: "Paid Order Detail" },
          { href: "ticket-audit.html", title: "Ticket Audit" },
          { href: "intent-lookup.html", title: "Issue Refund" },
          { href: "refund-dashboard.html", title: "Refund Dashboard" },
          { href: "incoming-payouts.html", title: "Incoming Payouts" },
          { href: "bank-balancing.html", title: "Bank Balancing" },
          { href: "credit-applications.html", title: "Builder Credit Applications" },
          { href: "mileage.html", title: "Mileage" },
          { href: "mileage-review.html", title: "Mileage Review" },
          { href: "receipts.html", title: "Card Receipts" },
          { href: "receipt-report.html", title: "Card Receipt Report" },
          { href: "tax-report.html", title: "Sales Tax Report" },
          { href: "cash-projection.html", title: "Cash Ops Projection" }
        ]
      },
      {
        title: "Client Care",
        children: [
          { href: "appliance-service-calls.html", title: "Service Request Queue" },
          { href: "service-board.html", title: "Service Dispatch Board" },
          { href: "service-office.html", title: "Service Office Queues" },
          { href: "warranty-terms.html", title: "Warranty Terms Reference" },
          { href: "service-field.html", title: "Tech Field Tool" },
          { href: "service-dashboard.html", title: "Service Dashboard" },
          { href: "service-order-health.html", title: "Service Order Health" },
          { href: "service-estimates.html", title: "Service Estimate Approvals" },
          { href: "service-journey.html?view=settings", title: "Service Admin Settings" },
          { href: "closed-estimates.html", title: "Closed Service Estimates" },
          { href: "shopper-profiles.html", title: "Shopper Profiles" }
        ]
      },
      {
        title: "Sales Tools",
        children: [
          { href: "salesdashboard.html", title: "Sales Dashboard" },
          { href: "inventory-lookup.html", title: "Inventory Lookup" },
          { href: "sales-order-health.html", title: "Sales Order Health Report" },
          { href: "sales-order-detail.html", title: "Sales Order Detail" },
          { href: "brand-sales.html", title: "Brand Sales" },
          { href: "model-replacements.html", title: "Model Replacements" },
          { href: "lead-report.html", title: "DIBS Lead Report" },
          { href: "builder-prospects.html", title: "Builder Prospect List" },
          { href: "builder-prospect-manager.html", title: "Builder Prospect Manager" },
          { href: "trade-partners.html", title: "Trade Partners" },
          { href: "quote-follow-up.html", title: "Quote Follow-Up" },
          { href: "thermador-quote.html", title: "Thermador Builder Quote" },
          { href: "aging-inventory.html", title: "Aging Inventory" },
          { href: "flag-closures.html", title: "Notification Closure Report" },
          { href: "target-builder.html", title: "Target Builder" },
          { href: "secret-menu.html", title: "Secret Menu" },
          { href: "shop-orders.html", title: "Online Shop Orders" },
          { href: "shop-catalog.html", title: "Express Assortment Catalog" },
          { href: "shop-services.html", title: "Services, Connectors & Accessories" },
          { href: "website-brand-rules.html", title: "Website Brand Rules" },
          { href: "promo-builder.html", title: "Promo Item Builder" },
          { href: "spec-packages.html", title: "Spec Packages" },
          { href: "terms-signatures.html", title: "Terms & Conditions Signatures" }
        ]
      },
      {
        title: "Commissions",
        children: [
          { href: "commissions.html", title: "Sales Commissions" },
          { href: "my-commissions.html", title: "My Commission Review" },
          { href: "service-commissions.html", title: "Repair Service Commissions" },
          { href: "my-service-commissions.html", title: "My Service Commission" }
        ]
      },
      {
        title: "Purchasing",
        children: [
          { href: "speedqueen-truckload.html", title: "Speed Queen Truckload Builder" },
          { href: "written-models.html", title: "Ordering Report" },
          { href: "po-health.html", title: "Purchase Order Health" },
          { href: "po-eta-import.html", title: "PO ETA Import Builder" },
          { href: "catalog-check.html", title: "Catalog Check (NetSuite vs ePASS)" }
        ]
      },
      {
        title: "Project Management",
        children: [
          { href: "pm-dashboard.html", title: "Project Manager Dashboard" },
          { href: "pm-route.html", title: "Route Planner" },
          { href: "site-walk-office.html", title: "Site Walks" }
        ]
      },
      {
        title: "Delivery",
        children: [
          { href: "dispatch.html", title: "Delivery Dispatch" },
          { href: "driver.html", title: "Driver Run Sheet" },
          { href: "dispatch-work.html", title: "Dispatch Work" },
          { href: "capacity.html", title: "Capacity Engine" },
          { href: "route-board.html", title: "Install Route Board" },
          { href: "fleet.html", title: "Fleet Management" }
        ]
      },
      {
        title: "Installation",
        children: [
          { href: "install-damage.html", title: "Cosmetic Damage Form" },
          { href: "waivers.html", title: "Waivers" }
        ]
      },
      {
        title: "Company Tools",
        children: [
          { href: "epass-uploads.html", title: "ePASS Upload Center" },
          { href: "message-automations.html", title: "Text Automations" },
          { href: "event-rsvps.html", title: "Events & RSVPs" },
          { href: "customer-master.html", title: "Customer Master" },
          { href: "signature-builder.html", title: "Email Signature" }
        ]
      },
      {
        title: "HR",
        children: [
          { href: "time-off.html", title: "Time Off" },
          { href: "work-schedules.html", title: "Work Schedules" },
          { href: "employee-profiles.html", title: "Employee Profiles" },
          { href: "employee-counseling.html", title: "Counseling Records" },
          { href: "org-chart.html", title: "Org Chart" },
          { href: "hr-phone-screen.html", title: "Phone Screen" },
          { href: "hr-candidates.html", title: "Candidates" },
          { href: "uniform-orders.html", title: "Uniform Ordering" },
          { href: "party-planning.html", title: "Christmas Party Planning" },
          ...(session?.canManageUsers ? [{ href: "raffle.html", title: "Raffle Prizes" }] : []),
          { href: "important-dates.html", title: "Important Dates" }
        ]
      },
      {
        title: "Test Modules",
        children: [
          { href: "satisfaction-survey.html", title: "Client Satisfaction Survey" },
          { href: "satisfaction-results.html", title: "Satisfaction Results" }
        ]
      },
      {
        /* Cayden, 2026-09-04: four entries only. Customers, invoice import,
           filter finder and the quote builder are reached inside the tool. */
        title: "Wilson Guardian",
        children: [
          { href: "/maintenance/index.html", title: "Guardian Registration" },
          { href: "/maintenance/admin.html", title: "Guardian Command Center" },
          { href: "/maintenance/monitoring.html", title: "Guardian Temp Monitoring" },
          { href: "/maintenance/tech-maintenance.html", title: "Guardian Field Tool" }
        ]
      }
    ];

    if (session?.canManageUsers) {
      links.push({
        title: "Admin",
        children: [
          { href: "user-admin.html", title: "User Admin" },
          { href: "send-notification.html", title: "Send a Notification" },
          { href: "audit-log.html", title: "User Activity Audit" },
          { href: "returns-report.html", title: "Returns Report" },
          { href: "netsuite-link.html", title: "NetSuite Link" },
          { href: "brand-pricing.html", title: "Brand Pricing Strategy" }
        ]
      });
    }

    // Sign Out and the color scheme live in Personal Settings (header, top
    // right) since 2026-09-15 — the hamburger is tools only.
    const visible = filterLinksForSession(links, session);
    // Flat index for the type-to-filter box (Andrew, 2026-09-18: ~85 pages
    // for an exec — typing beats scrolling).
    menuIndex = [];
    for (const link of visible) {
      if (Array.isArray(link.children) && link.children.length) for (const c of link.children) menuIndex.push({ href: c.href, title: c.title, group: link.title });
      else if (link.href) menuIndex.push({ href: link.href, title: link.title, group: "" });
    }
    return visible.map((link) => {
      if (Array.isArray(link.children) && link.children.length) {
        return `
          <div class="internal-shell-menu-group">
            <button class="internal-shell-menu-link internal-shell-menu-link-button" type="button">
              <div class="internal-shell-menu-link-title">${link.title}</div>
              <span class="internal-shell-menu-link-caret" aria-hidden="true">&rsaquo;</span>
            </button>
            <div class="internal-shell-submenu-panel">
              ${link.children.map((child) => `
                <a class="internal-shell-submenu-link" href="${withRoot(child.href)}">${child.title}</a>
              `).join("")}
            </div>
          </div>
        `;
      }

      const iconHtml = link.icon
        ? `<span class="internal-shell-menu-link-icon" aria-hidden="true" style="display:inline-flex;width:15px;height:15px;vertical-align:-2px;margin-right:8px;">${iconSvg(link.icon).replace("<svg ", '<svg style="width:100%;height:100%;display:block;" ')}</span>`
        : "";
      return `
        <a class="internal-shell-menu-link" href="${withRoot(link.href)}">
          <div class="internal-shell-menu-link-title">${iconHtml}${link.title}</div>
          ${link.text ? `<div class="internal-shell-menu-link-text">${link.text}</div>` : ""}
        </a>
      `;
    }).join("");
  }

  function buildFooterLinks(session) {
    // Only the links every page needs (Andrew 12/10): Home, the version, page feedback, sign out.
    // Accounting, Sales Tools, Events & RSVPs, User Admin and Activity Audit are in the menu.
    // Home is where signing in takes that person (login.html pickLandingPage): the dashboard for those
    // who can open it, otherwise their first page. So everyone has one.
    const granted = Array.isArray(session?.grantedPages) ? session.grantedPages : null;
    const homeHref = canSeePage(session, "dashboard.html") ? "dashboard.html" : (granted && granted.length ? String(granted[0]).replace(/^[/]/, "") : "");
    const links = [];
    if (homeHref) links.push(`<a class="internal-shell-footer-link" href="${withRoot(homeHref)}">Home</a>`);

    // Version notes (12/7): the latest version number, which opens the full list. See "Version notes" below.
    if (session) links.push(`<a class="internal-shell-footer-link" href="#" role="button" data-open-version-notes>${session.versionNotes?.latest ? "Version " + escHtml(session.versionNotes.latest) : "Version notes"}</a>`);

    // Page feedback (11/26): on every page, for anyone signed in. See "Page feedback (modal)" below.
    if (session) links.push(`<a class="internal-shell-footer-link" href="#" role="button" data-open-feedback>Page feedback</a>`);

    links.push(`<a class="internal-shell-footer-link" href="${withRoot("logout.html")}">Sign Out</a>`);
    return links.join("");
  }


  // ---- New Year 2027 -------------------------------------------------------------------------------------
  // Andrew, 12/26: "Can we put a pair of 2027 glasses on the agility logo where the Santa hat was and add some
  // balloons and confetti where the snowflakes were?" and then "The balloons and confetti should both be falling
  // and they should be 50% gold and 50% black." and, that afternoon, "make the balloons smaller, less frequent,
  // and no strings on them. they look weird falling in reverse". It takes the place of the Christmas hat and snow. For
  // someone signed in: the glasses on the logo in this header, and balloons and confetti over the dashboard.
  // Both stop by themselves when 1/4/2027 begins in Texas (the Monday after New Year's), and do not come back.
  // Nothing is loaded from anywhere: it is all drawn here. The balloons and confetti are left out for anyone
  // whose device asks for less motion, and nothing is printed. With no session (and so on any page a client
  // could see) the header is exactly as it was.
  // To take it out: delete this block and the two lines marked "New Year 2027" below.
  const HOLIDAY_FROM = "2026-12-26", HOLIDAY_GONE = "2027-01-04"; // Central time; GONE is the first day without it
  function holidayOn() {
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
      const today = `${p.year}-${p.month}-${p.day}`;
      return today >= HOLIDAY_FROM && today < HOLIDAY_GONE;
    } catch { return false; }
  }
  function holidayStyles() {
    if (document.getElementById("internal-shell-holiday")) return;
    const style = document.createElement("style");
    style.id = "internal-shell-holiday";
    // The glasses sit on top of the handwritten "Agility", at the right-hand end of the logo.
    style.textContent = `
      .internal-shell-logo-wrap { position: relative; display: block; flex: 0 0 auto; line-height: 0; }
      .internal-shell-glasses { position: absolute; left: 84%; top: 42%; width: 14.5%; height: auto; overflow: visible; pointer-events: none;
        transform: translate(-50%, -100%) rotate(-9deg); filter: drop-shadow(0 1px 1.5px rgba(15, 23, 42, 0.3)); }
      .internal-shell-party { position: fixed; inset: 0; overflow: hidden; pointer-events: none; z-index: 20; }
      .internal-shell-party i { position: absolute; display: block; animation: linear infinite; will-change: transform; }
      .internal-shell-party .bal { top: -50px; animation-name: internalShellBalloonFall; }
      .internal-shell-party .bal svg { display: block; width: 100%; height: auto; overflow: visible; transform-origin: 50% 40%; animation: internalShellBalloonSway ease-in-out infinite alternate; }
      .internal-shell-party .con { top: -24px; animation-name: internalShellConfettiFall; }
      .internal-shell-party .gold { --party: #e0a100; --party-edge: #a87400; }
      .internal-shell-party .black { --party: #15171c; --party-edge: #15171c; }
      html[data-theme="dark"] .internal-shell-party .gold { --party: #ffc526; }
      html[data-theme="dark"] .internal-shell-party .black { --party: #05070b; --party-edge: #aab4c3; } /* black still shows on the dark page */
      .internal-shell-party .bal .skin { fill: var(--party); stroke: var(--party-edge); stroke-width: 1.2; }
      .internal-shell-party .con b { display: block; box-sizing: border-box; width: 100%; height: 100%; border-radius: inherit; background: var(--party); border: 1px solid var(--party-edge); animation: internalShellConfettiTurn ease-in-out infinite alternate; }
      @keyframes internalShellBalloonFall { 62%, to { transform: translateY(calc(100vh + 70px)); } } /* falls, then waits out of sight */
      @keyframes internalShellBalloonSway { from { transform: translateX(-6px) rotate(-7deg); } to { transform: translateX(6px) rotate(7deg); } }
      @keyframes internalShellConfettiFall { to { transform: translateY(calc(100vh + 48px)); } }
      @keyframes internalShellConfettiTurn { from { transform: translateX(-12px) rotate(-60deg) scaleY(1); } to { transform: translateX(12px) rotate(200deg) scaleY(0.35); } }
      @media print { .internal-shell-party, .internal-shell-glasses { display: none; } }
    `;
    document.head.appendChild(style);
  }
  const HOLIDAY_YEAR = '<path transform="translate(22 18)" d="M-8 -8C-8 -17 9 -17 8.5 -7C8 0 -3 6 -9 14H10"/><ellipse cx="50" cy="18" rx="10.3" ry="13.7"/><path transform="translate(79 18)" d="M-8 -8C-8 -17 9 -17 8.5 -7C8 0 -3 6 -9 14H10"/><path transform="translate(107 18)" d="M-9 -14H10L-1 14"/>';
  const HOLIDAY_FRAME = '<path d="M56 48q9-8 18 0M22 44L6 38M108 44l16-6"/><circle cx="38" cy="50" r="15"/><circle cx="92" cy="50" r="15"/>';
  const HOLIDAY_GLASSES = `<svg class="internal-shell-glasses" viewBox="0 0 130 70" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      <g stroke="#7a4b00" stroke-width="10">${HOLIDAY_FRAME}</g><g stroke="#e11d48" stroke-width="6" fill="#1e293b">${HOLIDAY_FRAME}</g>
      <path d="M30 46l7-6M84 46l7-6" stroke="#fff" stroke-width="3" opacity="0.7"/>
      <g stroke="#7a4b00" stroke-width="10">${HOLIDAY_YEAR}</g><g stroke="#ffc526" stroke-width="6.4">${HOLIDAY_YEAR}</g>
    </svg>`;
  // The logo as the header shows it: with the glasses for someone signed in, while they are on.
  function holidayLogo(user, logo) {
    if (!user || !holidayOn()) return logo;
    holidayStyles();
    return `<span class="internal-shell-logo-wrap">${logo}${HOLIDAY_GLASSES}</span>`;
  }
  // Once the session is known: balloons and confetti falling on the dashboard, and a look every ten
  // minutes so a page left open into 1/4 loses it all without a reload.
  function holidayStart(session) {
    if (!session || !holidayOn() || document.querySelector(".internal-shell-party")) return;
    let layer = null;
    const lessMotion = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (/(^|\/)dashboard\.html$/i.test(location.pathname) && !lessMotion) {
      holidayStyles();
      layer = document.createElement("div");
      layer.className = "internal-shell-party";
      layer.setAttribute("aria-hidden", "true");
      const color = (i) => (i % 2 ? "black" : "gold"); // turn about, and an even number of each: half and half
      const rand = (a, b) => a + Math.random() * (b - a), fit = (lo, hi, n) => Math.max(lo, Math.min(hi, 2 * Math.round(n / 2)));
      const add = (cls, css, html, turn) => {
        const e = document.createElement("i");
        e.className = cls; e.style.cssText = css; e.innerHTML = html;
        e.firstChild.style.animationDuration = `${turn.toFixed(1)}s`;
        layer.appendChild(e);
      };
      const pieces = fit(18, 40, window.innerWidth / 36), balloons = fit(2, 4, window.innerWidth / 400);
      for (let i = 0; i < pieces; i += 1) {
        const w = rand(5, 9), fall = rand(9, 18), round = i % 8 < 2;
        add(`con ${color(i)}`, `left:${rand(0, 100).toFixed(2)}%;width:${w.toFixed(1)}px;height:${(round ? w : w * 1.6).toFixed(1)}px;border-radius:${round ? "50%" : "1px"};opacity:${rand(0.6, 0.95).toFixed(2)};animation-duration:${fall.toFixed(1)}s;animation-delay:-${rand(0, fall).toFixed(1)}s`,
          "<b></b>", rand(1.6, 3.6));
      }
      for (let i = 0; i < balloons; i += 1) {
        const fall = rand(26, 44); // the whole turn: about 16 to 27 seconds falling, then 10 to 17 out of sight
        // Spread across the page, one to each share of the width, so they do not bunch up.
        add(`bal ${color(i)}`, `left:${((i + rand(0.15, 0.75)) * 100 / balloons).toFixed(2)}%;width:${rand(16, 24).toFixed(1)}px;opacity:0.8;animation-duration:${fall.toFixed(1)}s;animation-delay:-${rand(0, fall).toFixed(1)}s`,
          `<svg viewBox="0 0 40 54"><path d="M20 1C31 1 38 9.5 38 21c0 13-10 24-18 26C12 45 2 34 2 21 2 9.5 9 1 20 1z" class="skin"/><path d="M20 46l-4.5 6h9z" class="skin"/><path d="M10 20c0-6 3-10 7-11" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.6"/></svg>`, rand(2.6, 4.6));
      }
      document.body.appendChild(layer);
    }
    const watch = setInterval(() => {
      if (holidayOn()) return;
      clearInterval(watch);
      if (layer) layer.remove();
      document.querySelectorAll(".internal-shell-logo-wrap").forEach((wrap) => { const img = wrap.querySelector("img"); if (img) wrap.replaceWith(img); });
    }, 10 * 60 * 1000);
  }

  function buildHeader(user) {
    const headerLabel = suite ? suite.name : resolveLabel(user);
    if (body.dataset.shellLabelPersonal && document.title.includes(label)) {
      document.title = document.title.replace(label, headerLabel);
    }
    return `
      <div class="internal-shell-header">
        <div class="internal-shell-header-top">
          <div class="internal-shell-brand">
            <div class="internal-shell-menu-wrap">
              <button class="internal-shell-menu-trigger" type="button" aria-label="Dashboard menu">
                <span class="internal-shell-menu-bars">
                  <span></span>
                  <span></span>
                  <span></span>
                </span>
              </button>
              <div class="internal-shell-menu-panel">
                <input class="internal-shell-menu-search" type="search" placeholder="Find a page… (type to filter)" autocomplete="off" aria-label="Find a page" />
                <div class="internal-shell-menu-results" hidden></div>
                <div class="internal-shell-menu-groups">${buildMenuLinks(user)}</div>
              </div>
            </div>
            ${holidayLogo(user, `<img class="internal-shell-logo" src="${withRoot("logo-agility.png")}" alt="Wilson AC & Appliance — Agility" />`) /* New Year 2027 */}
            <div class="internal-shell-labels">
              <div class="internal-shell-badge-wrap">
                <span class="internal-shell-badge-icon" aria-hidden="true">${iconSvg(suite ? suite.icon : icon)}</span>
                <div class="internal-shell-badge"><span>${headerLabel}</span></div>
              </div>
            </div>
          </div>
          ${buildPersonalSettings(user)}
        </div>
        ${buildSuiteBar(user)}
      </div>
    `;
  }

  // Personal Settings (top right): who's signed in, color scheme, sign out.
  // Everything about the person rather than the business lives here so the
  // hamburger stays a tool list (Andrew, 2026-09-15).
  function buildPersonalSettings(session) {
    const user = session?.user || session || {};
    const name = String(user.displayName || user.name || "").trim();
    const email = String(user.email || user.username || "").trim();
    const initials = name ? name.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("") : "";
    // Profile photo (the email-signature headshot) when one is on file —
    // session.avatar is its updated-at stamp, which doubles as the cache key.
    // The initials stay underneath, so a failed image load falls back cleanly.
    const photo = session?.avatar ? `<img class="internal-shell-avatar-photo" src="${withRoot("api/me/avatar")}?v=${encodeURIComponent(String(session.avatar))}" alt="" onerror="this.remove()" />` : "";
    const avatar = initials
      ? `<span class="internal-shell-avatar">${initials}${photo}</span>`
      : `<span class="internal-shell-avatar internal-shell-avatar-icon" aria-hidden="true">${iconSvg("person")}${photo}</span>`;
    return `
      <div class="internal-shell-personal-wrap">
        <button class="internal-shell-personal-trigger" type="button" aria-label="Personal settings" title="Personal settings" aria-haspopup="true">
          ${avatar}
        </button>
        <div class="internal-shell-personal-panel">
          <div class="internal-shell-personal-who">
            ${avatar}
            <div>
              <div class="internal-shell-personal-name">${escHtml(name || "Signed in")}</div>
              ${email ? `<div class="internal-shell-personal-email">${escHtml(email)}</div>` : ""}
            </div>
          </div>
          <button type="button" class="internal-shell-personal-item" data-open-profile>
            <span class="internal-shell-personal-item-title">Edit my profile</span>
            <span class="internal-shell-personal-item-text">Photo, uniform sizes, commute, birthday.</span>
          </button>
          ${session ? `<button type="button" class="internal-shell-personal-item" data-open-feedback>
            <span class="internal-shell-personal-item-title">Page feedback</span>
            <span class="internal-shell-personal-item-text">Tell the executives how this page works for you.</span>
          </button>` : ""}
          ${buildThemePicker()}
          <a class="internal-shell-personal-signout" href="${withRoot("logout.html")}">
            <span class="internal-shell-personal-signout-title">Sign Out</span>
            <span class="internal-shell-personal-signout-text">End the current dashboard session.</span>
          </a>
        </div>
      </div>
    `;
  }

  function buildFooter(user) {
    return `
      <div class="internal-shell-footer-row">
        <div class="internal-shell-footer-text">Wilson AC & Appliance internal tools.</div>
        <div class="internal-shell-footer-links">
          ${buildFooterLinks(user)}
        </div>
      </div>
    `;
  }

  async function loadSessionUser() {
    try {
      const response = await fetch("/api/auth/session", {
        credentials: "same-origin"
      });

      if (!response.ok) {
        return null;
      }

      const data = await response.json();
      if (!data.user) return null;
      // Return the full session payload: { user, grantedPages, canManageUsers }
      return { ...data, accessGroup: data.user.accessGroup };
    } catch {
      return null;
    }
  }

  function renderShell(user) {
    if (replaceHero) {
      const hero = document.querySelector(".hero");
      if (hero) {
        hero.innerHTML = buildHeader(user);
      }
    } else {
      const headerHost = document.getElementById("internal-shell-header");
      if (headerHost) {
        headerHost.innerHTML = buildHeader(user);
      }
    }

    wireMenuSearch();
    wireSuite();

    const navFooter = document.querySelector(".internal-nav");
    if (navFooter) {
      navFooter.classList.add("internal-shell-footer");
      navFooter.innerHTML = buildFooter(user);
    } else {
      const footerHost = document.getElementById("internal-shell-footer");
      if (footerHost) {
        footerHost.classList.add("internal-shell-footer");
        footerHost.innerHTML = buildFooter(user);
      }
    }
  }

  // ---- Type-to-filter in the hamburger --------------------------------
  // Typing replaces the group list with matching pages (every word typed
  // must appear in the page title or its group); Enter opens the first
  // match, ↑/↓ move through them, Esc clears. The input holding focus is
  // what keeps the hover panel open on desktop.
  function wireMenuSearch() {
    const input = document.querySelector(".internal-shell-menu-search");
    const results = document.querySelector(".internal-shell-menu-results");
    const groups = document.querySelector(".internal-shell-menu-groups");
    if (!input || !results || !groups) return;
    const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const run = () => {
      const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      if (!words.length) { results.hidden = true; results.innerHTML = ""; groups.hidden = false; return; }
      const hits = menuIndex.filter((p) => { const hay = `${p.title} ${p.group}`.toLowerCase(); return words.every((w) => hay.includes(w)); })
        .sort((a, b) => { const aw = a.title.toLowerCase().startsWith(words[0]) ? 0 : 1, bw = b.title.toLowerCase().startsWith(words[0]) ? 0 : 1; return aw - bw || a.title.localeCompare(b.title); })
        .slice(0, 14);
      results.innerHTML = hits.length
        ? hits.map((p, i) => `<a class="internal-shell-submenu-link internal-shell-menu-hit${i === 0 ? " is-first" : ""}" href="${withRoot(p.href)}">${esc(p.title)}${p.group ? `<span class="internal-shell-menu-hit-group">${esc(p.group)}</span>` : ""}</a>`).join("")
        : `<div class="internal-shell-menu-hit-none">No page matches “${esc(input.value.trim())}”.</div>`;
      results.hidden = false; groups.hidden = true;
    };
    input.addEventListener("input", run);
    input.addEventListener("keydown", (ev) => {
      const hits = [...results.querySelectorAll(".internal-shell-menu-hit")];
      if (ev.key === "Enter") { const first = hits.find((h) => h.classList.contains("is-first")) || hits[0]; if (first) { ev.preventDefault(); window.location.href = first.href; } }
      else if (ev.key === "ArrowDown" && hits[0]) { ev.preventDefault(); hits[0].focus(); }
      else if (ev.key === "Escape") { input.value = ""; run(); }
    });
    results.addEventListener("keydown", (ev) => {
      const hits = [...results.querySelectorAll(".internal-shell-menu-hit")]; const i = hits.indexOf(document.activeElement);
      if (ev.key === "ArrowDown" && hits[i + 1]) { ev.preventDefault(); hits[i + 1].focus(); }
      else if (ev.key === "ArrowUp") { ev.preventDefault(); (hits[i - 1] || input).focus(); }
      else if (ev.key === "Escape") { input.value = ""; run(); input.focus(); }
    });
    // Focus the box as soon as the panel opens (desktop hover / mobile tap).
    const wrap = input.closest(".internal-shell-menu-wrap");
    if (wrap) {
      wrap.addEventListener("mouseenter", () => { if (window.matchMedia("(hover: hover)").matches) setTimeout(() => { if (wrap.matches(":hover")) input.focus({ preventScroll: true }); }, 120); });
      wrap.querySelector(".internal-shell-menu-trigger")?.addEventListener("click", () => setTimeout(() => input.focus({ preventScroll: true }), 50));
    }
  }

  // ---- Edit my profile (modal) ----------------------------------------
  // The person's own directory record: sizes, commute and birthday are
  // theirs to edit; name, code, department, title and hire date are shown
  // read-only (User Admin / PEO records own those).
  function ensureProfileModal() {
    let modal = document.getElementById("internal-shell-profile");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "internal-shell-profile";
    modal.className = "internal-shell-profile-bg";
    modal.innerHTML = `
      <div class="internal-shell-profile" role="dialog" aria-modal="true" aria-labelledby="ispTitle">
        <div class="internal-shell-profile-head">
          <div>
            <div class="internal-shell-profile-title" id="ispTitle">My profile</div>
            <div class="internal-shell-profile-sub" id="ispSub"></div>
          </div>
          <button type="button" class="internal-shell-profile-close" data-close-profile aria-label="Close">&times;</button>
        </div>
        <div class="internal-shell-profile-body" id="ispBody"><div class="internal-shell-profile-note">Loading…</div></div>
        <div class="internal-shell-profile-foot">
          <div class="internal-shell-profile-msg" id="ispMsg"></div>
          <button type="button" class="internal-shell-profile-btn quiet" data-close-profile>Cancel</button>
          <button type="button" class="internal-shell-profile-btn" id="ispSave" disabled>Save</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener("click", (ev) => { if (ev.target === modal || ev.target.closest("[data-close-profile]")) closeProfileModal(); });
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && modal.classList.contains("show")) closeProfileModal(); });
    document.getElementById("ispSave").addEventListener("click", saveProfile);
    return modal;
  }
  function closeProfileModal() { document.getElementById("internal-shell-profile")?.classList.remove("show"); }
  const escHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const fmtDate = (iso) => iso ? new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";
  let profileState = null;
  async function openProfileModal() {
    const modal = ensureProfileModal();
    modal.classList.add("show");
    const body = document.getElementById("ispBody");
    const msg = document.getElementById("ispMsg");
    msg.textContent = ""; msg.className = "internal-shell-profile-msg";
    document.getElementById("ispSave").disabled = true;
    body.innerHTML = `<div class="internal-shell-profile-note">Loading…</div>`;
    try {
      const res = await fetch(withRoot("api/me/profile"), { credentials: "same-origin" });
      const me = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(me.error || "Couldn't load your profile.");
      profileState = me;
      document.getElementById("ispSub").textContent = [me.name, me.email].filter(Boolean).join(" · ");
      if (!me.found) {
        body.innerHTML = `<div class="internal-shell-profile-note">Your login isn't linked to a directory profile yet, so there's nothing to edit here. Ask an executive to link your email to your employee record in User Admin.</div>`;
        return;
      }
      const shirtOpts = `<option value="">— Pick —</option>` + (me.shirtSizes || []).map((sz) => `<option value="${escHtml(sz)}" ${sz === me.shirtSize ? "selected" : ""}>${escHtml(sz)}</option>`).join("");
      const photoSrc = me.avatar ? `${withRoot("api/me/avatar")}?v=${encodeURIComponent(String(me.avatar))}` : "";
      body.innerHTML = `
        <div class="internal-shell-profile-photo">
          <div class="internal-shell-profile-photo-frame" id="ispPhotoFrame">${photoSrc ? `<img id="ispPhotoImg" src="${photoSrc}" alt="Your profile photo" />` : `<span id="ispPhotoImg" class="internal-shell-profile-photo-empty">${escHtml((me.name || "").split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("") || "?")}</span>`}</div>
          <div class="internal-shell-profile-photo-text">
            <strong>Profile photo</strong>
            <span>This is your <a href="${withRoot("signature-builder.html")}">email signature</a> headshot — one picture for both. Changing it here updates signatures already installed in Outlook too. Square crop, resized in your browser before upload.</span>
            <div class="internal-shell-profile-photo-btns">
              <button type="button" class="internal-shell-profile-btn quiet" id="ispPhotoPick">${photoSrc ? "Change photo" : "Add photo"}</button>
              <input type="file" id="ispPhotoFile" accept="image/*" hidden />
            </div>
            <span class="internal-shell-profile-photo-msg" id="ispPhotoMsg"></span>
          </div>
        </div>
        <div class="internal-shell-profile-grid">
          <div class="internal-shell-profile-ro"><span>Employee code</span><strong>${escHtml(me.code || "—")}</strong></div>
          <div class="internal-shell-profile-ro"><span>Department</span><strong>${escHtml(me.department || "—")}</strong></div>
          <div class="internal-shell-profile-ro"><span>Title</span><strong>${escHtml(me.commissionPlan || "—")}</strong></div>
          <div class="internal-shell-profile-ro"><span>Hire date</span><strong>${escHtml(fmtDate(me.hireDate) || "Not on file")}</strong><small>From HR's records — ask HR if it's wrong.</small></div>
        </div>
        <div class="internal-shell-profile-sec">Uniforms</div>
        <div class="internal-shell-profile-grid">
          <label class="internal-shell-profile-field"><span>Shirt size</span><select id="ispShirt">${shirtOpts}</select></label>
          <label class="internal-shell-profile-field"><span>Shoe size</span><input id="ispShoe" type="text" maxlength="20" placeholder="10.5 · W 8 · 11 wide" value="${escHtml(me.shoeSize || "")}" /></label>
        </div>
        <div class="internal-shell-profile-sec">Commute &amp; celebrations</div>
        <div class="internal-shell-profile-grid">
          <label class="internal-shell-profile-field"><span>Commute (miles, round trip)</span><input id="ispCommute" type="number" min="0" max="500" step="0.1" value="${escHtml(me.commuteMiles ?? "")}" /></label>
          <label class="internal-shell-profile-field"><span>Birthday</span><input id="ispBirthday" type="date" value="${escHtml(me.birthday || "")}" /><small>Used for a birthday flag on the team's dashboards — the year is never shown.</small></label>
        </div>`;
      document.getElementById("ispSave").disabled = false;
      wirePhotoControls();
    } catch (err) {
      body.innerHTML = `<div class="internal-shell-profile-note">${escHtml(err.message)}</div>`;
    }
  }
  // ---- profile photo: pick → square-crop + downsize to 256px JPEG in the
  // browser → POST as multipart. Saves immediately (independent of the
  // Save button) and refreshes the header avatar in place.
  async function squareJpeg(file, size = 512) {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const side = Math.min(bmp.width, bmp.height);
    const sx = Math.round((bmp.width - side) / 2), sy = Math.round((bmp.height - side) / 2);
    const canvas = document.createElement("canvas");
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bmp, sx, sy, side, side, 0, 0, size, size);
    if (bmp.close) bmp.close();
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that image."))), "image/jpeg", 0.86));
  }
  function refreshHeaderAvatar(stamp) {
    document.querySelectorAll(".internal-shell-avatar").forEach((el) => {
      el.querySelector(".internal-shell-avatar-photo")?.remove();
      if (!stamp) return;
      const img = document.createElement("img");
      img.className = "internal-shell-avatar-photo"; img.alt = "";
      img.src = `${withRoot("api/me/avatar")}?v=${encodeURIComponent(String(stamp))}`;
      img.onerror = () => img.remove();
      el.appendChild(img);
    });
  }
  function wirePhotoControls() {
    const pick = document.getElementById("ispPhotoPick"), file = document.getElementById("ispPhotoFile"), msg = document.getElementById("ispPhotoMsg");
    if (!pick || !file) return;
    pick.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const f = file.files[0]; file.value = "";
      if (!f) return;
      if (!/^image\//.test(f.type)) { msg.textContent = "Pick an image file."; return; }
      msg.textContent = "Uploading…";
      try {
        const blob = await squareJpeg(f);
        const form = new FormData(); form.append("photo", blob, "avatar.jpg");
        const res = await fetch(withRoot("api/me/avatar"), { method: "POST", credentials: "same-origin", body: form });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Couldn't save the photo.");
        const frame = document.getElementById("ispPhotoFrame");
        if (frame) frame.innerHTML = `<img id="ispPhotoImg" src="${URL.createObjectURL(blob)}" alt="Your profile photo" />`;
        pick.textContent = "Change photo";
        refreshHeaderAvatar(data.updatedAt || Date.now());
        msg.textContent = "Photo saved.";
      } catch (err) { msg.textContent = err.message; }
    });
  }
  async function saveProfile() {
    const btn = document.getElementById("ispSave");
    const msg = document.getElementById("ispMsg");
    const payload = {
      shirtSize: document.getElementById("ispShirt")?.value ?? "",
      shoeSize: (document.getElementById("ispShoe")?.value || "").trim(),
      commuteMiles: document.getElementById("ispCommute")?.value === "" ? 0 : Number(document.getElementById("ispCommute")?.value),
      birthday: document.getElementById("ispBirthday")?.value || ""
    };
    btn.disabled = true; msg.textContent = "Saving…"; msg.className = "internal-shell-profile-msg";
    try {
      const res = await fetch(withRoot("api/me/profile"), { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't save.");
      msg.textContent = "Saved."; msg.className = "internal-shell-profile-msg ok";
      window.dispatchEvent(new CustomEvent("sizes-saved"));
      setTimeout(closeProfileModal, 900);
    } catch (err) {
      msg.textContent = err.message; msg.className = "internal-shell-profile-msg error";
    } finally { btn.disabled = false; }
  }
  document.addEventListener("click", (event) => {
    if (event.target.closest?.("[data-open-profile]")) { event.preventDefault(); openProfileModal(); }
  });
  // Other pages (e.g. the dashboard's sizes card) can open it too.
  window.openMyProfile = openProfileModal;

  // ---- Page feedback (modal) -------------------------------------------
  // Andrew 11/26: "I need a page feedback form that goes to all executives.
  // It should be in the shell and be able to have the team send a
  // notification with 100 characters or less feedback about how an internal
  // page functions."
  //
  // Opened from the personal menu (top right) or the footer, on any page
  // that carries the shell. It is always about the page it was opened on:
  // the form names that page and sends its path. One short line, 100
  // characters at most. Every executive gets it on My Notifications with
  // the page's name and the sender's name; nothing is emailed or texted.
  const FEEDBACK_MAX = 100;
  const pageNameNow = () => (document.querySelector(".internal-shell-badge span")?.textContent || label || "this page").trim();
  function ensureFeedbackModal() {
    let modal = document.getElementById("internal-shell-feedback");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "internal-shell-feedback";
    modal.className = "internal-shell-profile-bg";
    modal.innerHTML = `
      <div class="internal-shell-profile internal-shell-feedback" role="dialog" aria-modal="true" aria-labelledby="isfTitle">
        <div class="internal-shell-profile-head">
          <div>
            <div class="internal-shell-profile-title" id="isfTitle">Page feedback</div>
            <div class="internal-shell-profile-sub" id="isfSub"></div>
          </div>
          <button type="button" class="internal-shell-profile-close" data-close-feedback aria-label="Close">&times;</button>
        </div>
        <div class="internal-shell-profile-body">
          <label class="internal-shell-feedback-label" for="isfText">How is this page working for you?</label>
          <textarea id="isfText" rows="3" maxlength="${FEEDBACK_MAX}" placeholder="e.g. The search is slow on my phone" autocomplete="off"></textarea>
          <div class="internal-shell-feedback-meta">
            <span>Goes to the executives as a notification, with your name.</span>
            <span class="internal-shell-feedback-count" id="isfCount">${FEEDBACK_MAX} left</span>
          </div>
        </div>
        <div class="internal-shell-profile-foot">
          <div class="internal-shell-profile-msg" id="isfMsg" role="status"></div>
          <button type="button" class="internal-shell-profile-btn quiet" data-close-feedback>Cancel</button>
          <button type="button" class="internal-shell-profile-btn" id="isfSend" disabled>Send</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    const text = document.getElementById("isfText"), send = document.getElementById("isfSend");
    modal.addEventListener("click", (ev) => { if (ev.target === modal || ev.target.closest("[data-close-feedback]")) closeFeedbackModal(); });
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && modal.classList.contains("show")) closeFeedbackModal(); });
    text.addEventListener("input", syncFeedbackCount);
    // It is one line: Enter sends it (a line break would not be kept anyway).
    text.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); if (!send.disabled) sendFeedback(); } });
    send.addEventListener("click", sendFeedback);
    return modal;
  }
  function syncFeedbackCount() {
    const text = document.getElementById("isfText"), count = document.getElementById("isfCount"), send = document.getElementById("isfSend");
    const left = FEEDBACK_MAX - text.value.length;
    count.textContent = `${left} left`;
    count.classList.toggle("near", left <= 15);
    send.disabled = feedbackBusy || !text.value.trim();
  }
  let feedbackBusy = false, feedbackCloseTimer = null;
  function closeFeedbackModal() { clearTimeout(feedbackCloseTimer); document.getElementById("internal-shell-feedback")?.classList.remove("show"); }
  function openFeedbackModal() {
    const modal = ensureFeedbackModal();
    clearTimeout(feedbackCloseTimer);
    const text = document.getElementById("isfText"), msg = document.getElementById("isfMsg");
    document.getElementById("isfSub").innerHTML = `About <strong>${escHtml(pageNameNow())}</strong>, the page you're on.`;
    msg.textContent = ""; msg.className = "internal-shell-profile-msg";
    text.disabled = false; feedbackBusy = false;
    syncFeedbackCount();
    modal.classList.add("show");
    setTimeout(() => text.focus({ preventScroll: true }), 60);
  }
  async function sendFeedback() {
    const text = document.getElementById("isfText"), msg = document.getElementById("isfMsg"), send = document.getElementById("isfSend");
    const message = text.value.replace(/\s+/g, " ").trim();
    if (!message || feedbackBusy) return;
    feedbackBusy = true; send.disabled = true;
    msg.textContent = "Sending…"; msg.className = "internal-shell-profile-msg";
    try {
      const res = await fetch("/api/page-feedback", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        // the path only: what follows ? or # in an address can name a client or an order, and isn't sent
        body: JSON.stringify({ message, page: location.pathname, label })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 401 ? "You've been signed out. Sign in again, then send it." : data.error || "Couldn't send that just now.");
      text.value = ""; text.disabled = true;
      msg.textContent = "Sent to the executives. Thank you."; msg.className = "internal-shell-profile-msg ok";
      feedbackBusy = false; syncFeedbackCount(); send.disabled = true;
      feedbackCloseTimer = setTimeout(closeFeedbackModal, 1800);
    } catch (err) {
      feedbackBusy = false; syncFeedbackCount();
      msg.textContent = err.message || "Couldn't send that just now."; msg.className = "internal-shell-profile-msg error";
    }
  }
  document.addEventListener("click", (event) => {
    if (event.target.closest?.("[data-open-feedback]")) { event.preventDefault(); openFeedbackModal(); }
  });
  // A page can put its own "feedback on this page" control anywhere and open the same form.
  window.openPageFeedback = openFeedbackModal;

  // ---- Version notes (Andrew 12/7) -----------------------------------------
  // Each change the team should hear about has a short note and a number such as 26.12.001: the year and month it
  // went live, then its number that month. The server sends, with the session, how many notes this person has not
  // been shown. When that is above zero the notes open here once, on whatever page they are on; showing them is
  // what marks them seen. The Version link in the footer opens the full list for the pages they can open.
  // It borrows the profile dialog's frame, as page feedback does.
  // 12/9 (Andrew): the line under the heading ("11 changes to the pages you can open.") is gone. The heading and
  // the notes say it. On-screen words follow docs/DEV-NOTES.md: say what changed, then stop.
  function ensureVersionNotesModal() {
    let modal = document.getElementById("internal-shell-notes");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "internal-shell-notes";
    modal.className = "internal-shell-profile-bg";
    modal.innerHTML = `
      <div class="internal-shell-profile internal-shell-notes" role="dialog" aria-modal="true" aria-labelledby="isvTitle">
        <div class="internal-shell-profile-head">
          <div class="internal-shell-profile-title" id="isvTitle"></div>
          <button type="button" class="internal-shell-profile-close" data-close-notes aria-label="Close">&times;</button>
        </div>
        <div class="internal-shell-profile-body" id="isvBody"></div>
        <div class="internal-shell-profile-foot">
          <div class="internal-shell-profile-msg"></div>
          <button type="button" class="internal-shell-profile-btn" id="isvOk" data-close-notes>Got it</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener("click", (ev) => { if (ev.target === modal || ev.target.closest("[data-close-notes]")) closeVersionNotes(); });
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && modal.classList.contains("show")) closeVersionNotes(); });
    return modal;
  }
  function closeVersionNotes() { document.getElementById("internal-shell-notes")?.classList.remove("show"); }
  const versionNoteDay = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" }); };
  function versionNoteHtml(n, markFresh) {
    return `
      <div class="isv-note" data-code="${escHtml(n.code)}">
        <div class="isv-top">
          <span class="isv-code">${escHtml(n.code)}</span>
          <span class="isv-kind ${escHtml(n.kind)}">${escHtml(n.kindLabel || n.kind)}</span>
          <span class="isv-date">${escHtml(versionNoteDay(n.liveAt))}</span>
          ${markFresh && n.unseen ? `<span class="isv-fresh">Unread</span>` : ""}
        </div>
        <div class="isv-title">${escHtml(n.title)}</div>
        <div class="isv-text">${escHtml(n.text)}</div>
        ${n.page ? `<a class="isv-open" href="${withRoot(String(n.page).replace(/^\//, ""))}">Open ${escHtml(n.pageLabel || "the page")} &rsaquo;</a>` : ""}
      </div>`;
  }
  // alert: only what this person has not been shown, and nothing at all if there is none or it cannot be loaded.
  async function openVersionNotes({ alert = false } = {}) {
    let data = null;
    try {
      const res = await fetch("/api/version-notes" + (alert ? "?unseen=1" : ""), { credentials: "same-origin" });
      if (res.ok) data = await res.json();
    } catch { data = null; }
    const notes = Array.isArray(data?.notes) ? data.notes : [];
    if (alert && (!notes.length || document.querySelector(".internal-shell-profile-bg.show"))) return; // nothing new, or another dialog is open: next page
    const modal = ensureVersionNotesModal();
    document.getElementById("isvTitle").textContent = alert ? "What's new in Agility" : "Version notes";
    document.getElementById("isvBody").innerHTML = !data ? `<div class="isv-empty">Couldn't load the version notes. Try again in a moment.</div>`
      : notes.length ? notes.map((n) => versionNoteHtml(n, !alert)).join("")
      : `<div class="isv-empty">No version notes yet.</div>`;
    document.getElementById("isvOk").textContent = alert ? "Got it" : "Close";
    modal.classList.add("show");
    document.getElementById("isvBody").scrollTop = 0;
    setTimeout(() => document.getElementById("isvOk")?.focus({ preventScroll: true }), 60);
    // Shown is seen: a note is brought up once, even if the tab is closed without a press.
    const codes = notes.filter((n) => n.unseen).map((n) => n.code);
    if (codes.length) {
      fetch("/api/version-notes/seen", { method: "POST", credentials: "same-origin", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codes }) }).catch(() => {});
    }
  }
  document.addEventListener("click", (event) => {
    if (event.target.closest?.("[data-open-version-notes]")) { event.preventDefault(); openVersionNotes(); }
  });
  window.openVersionNotes = openVersionNotes;

  // "Transition to Podium Conversation" — any page that shows a customer
  // phone can render <button data-podium-phone="512…">. Tap → Podium opens in
  // a new tab on that client's conversation (12/7: Podium now publishes a
  // link that opens a conversation; see lib/podium.js). When the conversation
  // can't be found it is the contact's profile, and failing that the inbox
  // searched for the number. The Podium app claims the link on a phone. The
  // tab is opened synchronously in the tap so mobile popup rules don't
  // swallow it.
  async function openPodiumConversation(phone, button) {
    const digits = String(phone || "").replace(/\D/g, "").slice(-10);
    const label = button ? button.textContent : "";
    const say = (text, keep) => { if (!button) return; button.textContent = text; button.disabled = !!keep; if (!keep) setTimeout(() => { button.textContent = label; button.disabled = false; }, 3500); };
    if (digits.length !== 10) { say("No phone on file"); return; }
    // The link carries the number the way Podium's own CRM does (phoneNumber=);
    // the clipboard copy (must happen inside the tap) is a fallback for the
    // inbox search box should Podium ever stop honoring it.
    const win = window.open("", "_blank");
    let copied = false;
    try { await navigator.clipboard.writeText(digits); copied = true; } catch {}
    say("Opening Podium…", true);
    try {
      const res = await fetch(`/api/podium/conversation-link?phone=${encodeURIComponent(digits)}`, { credentials: "same-origin" });
      const data = await res.json().catch(() => ({}));
      const url = data.url || data.inboxUrl;
      if (!res.ok) {
        say(data.error || "Couldn't find it");
        if (win) { if (data.inboxUrl) win.location = data.inboxUrl; else win.close(); }
        return;
      }
      if (win) win.location = url; else window.location.href = url;
      if (data.kind === "conversation") say(data.contactName ? `Opening ${data.contactName}'s conversation in Podium` : "Opening the conversation in Podium");
      else if (data.kind === "contact") say(`Opening ${data.contactName || "the contact"} in Podium — the conversation is one tap away`);
      else if (data.needsReconnect) say("Reconnect Podium (Text Automations) to jump to contacts — opening the inbox" + (copied ? ", number copied" : ""));
      else if (data.found === false) say("Not a Podium contact yet — opening the inbox" + (copied ? ", number copied" : ""));
      else say(copied ? "Opening the Podium inbox (number copied)" : label);
    } catch (err) {
      say("Podium unreachable");
      if (win) win.close();
    }
  }
  document.addEventListener("click", (event) => {
    const btn = event.target.closest?.("[data-podium-phone]");
    if (btn) { event.preventDefault(); openPodiumConversation(btn.dataset.podiumPhone, btn); }
  });
  window.openPodiumConversation = openPodiumConversation;

  // Paint the shell right away (logo, menu, badge, a blank avatar) so the
  // page never shows a stale static header while the session request is in
  // flight; the personal settings fill in when it resolves.
  try { renderShell(null); } catch (e) { console.warn("Shell pre-render skipped:", e.message); }
  loadSessionUser().then((session) => {
    renderShell(session);
    holidayStart(session); // New Year 2027
    // The profile's saved scheme wins over the local cache (covers a new
    // machine, a cleared cache, or a choice made on another device). Either
    // way, re-apply after render so the picker buttons mark the active one.
    if (session?.theme) {
      try { localStorage.setItem("wilsonTheme", session.theme); } catch {}
    }
    applyTheme(session?.theme || cachedTheme());
    // Version notes this person has not been shown: once, a moment after the page has drawn.
    if (Number(session?.versionNotes?.unseen) > 0) setTimeout(() => { openVersionNotes({ alert: true }); }, 700);
  });
})();

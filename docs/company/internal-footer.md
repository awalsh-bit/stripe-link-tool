# The footer on internal pages

*Changed 12/10. Andrew, crossing out Accounting, Sales Tools, Events & RSVPs, User Admin and Activity Audit: "get rid of the extras in the footer that I crossed out. Just universal things like home, version, feedback, and sign out."*

Every internal page's footer now has four links, for everyone:

- **Home**: where signing in takes that person (the same rule as `pickLandingPage` in `login.html`). The Payment Links dashboard for executives and anyone who can open it, otherwise the first page they have. Before 12/10, Home showed only to people who could open the dashboard.
- **Version 26.12.xxx**: opens the full list of version notes (`docs/company/version-notes.md`).
- **Page feedback**: the feedback dialog.
- **Sign Out**.

Accounting, Sales Tools, Events & RSVPs, User Admin and Activity Audit are still in the menu for the people who have them.

## For developers

`internal-shell.js`, `buildFooterLinks()`. The menu (`buildMenuLinks()`) is unchanged.

## Tested (12/10, local only)

On a local copy with made-up users: an executive, a buyer without the dashboard and a floor user. Each got the four links, and Home went where sign-in takes them (dashboard, PO ETA Import Builder, Inventory Lookup). The Version link still opens the list. Desktop and phone, light and dark scheme.

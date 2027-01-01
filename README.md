# DormFix Frontend

Static HTML, CSS, and ES Module JavaScript frontend for DormFix (public site, student portal, staff/manager workspace, and platform admin console).

## Running Locally

Serve the `frontend` directory with any static web server (for example, VS Code Live Server on port `5500` or `5501`, or `npx serve`):

```bash
npx serve -l 5500 .
```

By default, the frontend connects to the backend API at `http://<hostname>:3000/api`. To point to a different API origin, add `<meta name="dormfix-api" content="https://api.example.com">` to your HTML pages or update `js/config.js`.

## Structure

- `*.html` — Public, authentication, onboarding, and shared settings pages
- `student/` — Student dashboard, request submission, request details, and profile
- `staff/` — Technician and manager views (open requests, all requests, accounts, reports, billing, dorm settings, branding)
- `platform/` — Platform admin console (dorms, payments, plans, reports)
- `css/` — Shared design tokens (`tokens.css`), components (`components.css`), and page styles (`pages.css`)
- `js/` — ES modules, shared app shell, i18n, and page controllers
- `assets/` — Brand logo and imagery
- `docs/` — UI/UX QA reports

# Google Docs Lite

A modern, responsive document management and rich-text editing Single Page Application (SPA) built for **Front End Engineering-II (Evaluation 3)** using React 19, React Router v7, Context API, Zustand, and Supabase PostgreSQL (with an isolated LocalStorage database fallback).

---

## 1. Project Overview & Objectives

Google Docs Lite provides a clean, distraction-free document workspace where authenticated users can create, organize, search, share, version, and edit rich-text documents.

**Key Objectives:**
- Implement scalable React SPA architecture with nested routing (`AppLayout` + `Outlet`) and route guards (`ProtectedRoute`).
- Separate global concerns cleanly across React Context API (`AuthContext`, `ThemeContext`, `ToastContext`) and high-frequency editor runtime state via Zustand (`useDocumentStore`).
- Integrate RESTful CRUD, collaboration sharing, and snapshot history with Supabase PostgreSQL + Row Level Security (RLS), alongside resilient LocalStorage offline fallback and standardized loading/empty/error/retry workflows.
- Validate core unit, integration, and UI workflows using Jest and React Testing Library.
- Optimize bundle delivery and runtime rendering using `React.lazy`, `Suspense`, `React.memo`, `useMemo`, and `useCallback`.

---

## 2. Technology Stack

- **Frontend:** React 19 (`^19.2.8`), Vite 8 (`^8.2.2`)
- **Routing:** React Router v7 (`^7.18.3`) with nested routes and lazy-loaded route chunks
- **State Management:** Context API (`useReducer` / `useState`) + Zustand (`^5.0.16`)
- **Backend / Database:** Supabase (`@supabase/supabase-js` `^2.118.0`) PostgreSQL + RLS, with automatic LocalStorage fallback when `.env` credentials are not set
- **Testing:** Jest (`^30.5.2`), React Testing Library (`^16.3.3`), `@testing-library/jest-dom`, `@testing-library/user-event`, `jest-environment-jsdom`
- **Linting:** ESLint (`^10.9.0`) with `eslint-plugin-react-hooks` and `eslint-plugin-react-refresh`

---

## 3. Main Features

- **Authentication & Route Protection:** Login and registration forms with controlled inputs, inline validation, demo credentials autofill (`demo@gdocs.lite` / `password123`), and `ProtectedRoute` redirect-back behavior.
- **Document Workspace Views:** Nested workspace routes for **All Documents** (`/dashboard`), **My Documents** (`/my-documents`), **Shared with Me** (`/shared`), **Starred** (`/dashboard?filter=starred`), **Trash** (`/trash`), and **Settings** (`/settings`).
- **Search, Sort & Pagination:** 350ms debounced search (`useDebounce`), multi-field sorting (`updated_at`, `title`), and page size controls (`6` / `12` / `24`).
- **Rich-Text Editor & Auto-Save:** Dedicated `/documents/:id` editor with formatting toolbar (headings, bold, italic, underline, lists, safe links, undo/redo), live word/character counters in Zustand, 1000ms debounced auto-save, and manual retry on failure.
- **Starter Templates, Sharing & Version History:** 4 document templates (`Blank`, `Meeting Notes`, `Project Report`, `Study Notes`), collaborator permissions (`viewer` / `editor`), and version snapshot creation/restoration.
- **Theming & Accessibility:** Light, Dark, and System theme modes (`prefers-color-scheme`), keyboard-accessible modals/menus, `role="alert"` validation errors, and responsive desktop/tablet/mobile layouts.

---

## 4. Project Folder Structure

```text
fee-projectfinal/
├── public/                     # Static public assets
├── src/
│   ├── components/             # Reusable UI components (Navbar, Sidebar, DocumentCard, Toolbar, Modals, PageLoader)
│   ├── context/                # AuthContext/Provider, ThemeContext/Provider, ToastContext/Provider
│   ├── hooks/                  # useAuth, useTheme, useToast, useDocuments, useDebounce, useLocalStorage
│   ├── layouts/                # AppLayout (persistent Sidebar, Navbar, CreateDocModal, Outlet)
│   ├── pages/                  # Route pages (Login, Register, Dashboard, MyDocuments, SharedWithMe, Trash, Settings, Editor, NotFound)
│   ├── services/               # api.js (Supabase + LocalStorage database engine) & supabase.js client
│   ├── store/                  # documentStore.js (Zustand editor store)
│   ├── utils/                  # documentUtils.js, Storage.js, templates.js
│   ├── App.jsx                 # Nested routing + React.lazy & Suspense setup
│   ├── index.css               # Design tokens, light/dark themes, responsive layout styles
│   └── main.jsx                # React root entry
├── tests/
│   ├── __mocks__/              # CSS and asset test stubs
│   ├── integration/            # auth.test.jsx, documents.test.jsx, editor.test.jsx
│   ├── unit/                   # documentUtils.test.js, useDebounce.test.jsx, components.test.jsx
│   ├── babel-import-meta-plugin.cjs
│   └── testUtils.jsx
├── .env.example                # Safe placeholder environment variables
├── .gitignore
├── eslint.config.js
├── jest.config.cjs
├── jest.setup.cjs
├── package.json
├── supabase-schema.sql         # PostgreSQL schema & RLS policies for Supabase Cloud mode
└── vite.config.js
```

---

## 5. Installation Instructions

```bash
npm install
```

---

## 6. Environment Variable Setup (Optional Supabase Cloud Mode)

Without a `.env` file, the app runs automatically in **Local Database Mode (`localStorage` fallback)** so all core features can be evaluated offline.

To connect a real Supabase PostgreSQL project:
1. Create a project in Supabase and run [supabase-schema.sql](supabase-schema.sql) in the Supabase SQL Editor.
2. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
3. Fill in your project credentials (never commit `.env` to Git):
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-public-key-here
   ```

---

## 7. Commands to Run the Project

```bash
# Start development server (http://localhost:5173)
npm run dev

# Run ESLint checks
npm run lint

# Preview the production build locally
npm run preview
```

---

## 8. Testing Instructions

The test suite uses Jest and React Testing Library (`jsdom`).

```bash
# Run all 35 unit and integration tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with code coverage report
npm run test:coverage
```

---

## 9. Build Instructions

```bash
npm run build
```

This runs `vite build` and outputs optimized, route-split production bundles into `dist/`.

---

## 10. Deployment Instructions

1. Run `npm run lint`, `npm test`, and `npm run build` to generate `dist/`.
2. Deploy the `dist/` directory to any static SPA host (such as **Vercel**, **Netlify**, or **Cloudflare Pages**):
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
   - **Environment variables (if using Supabase Cloud):** set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your hosting provider's dashboard.
   - **SPA Routing Fallback:** Configure a catch-all rewrite to `/index.html` (e.g., `/* -> /index.html` status `200`) so direct URL navigation and refreshes on `/dashboard`, `/trash`, `/settings`, and `/documents/:id` work in production.

---

## 11. Screenshots

*No static screenshot files are committed in this repository. During local verification (`npm run dev` or `npm run preview`), you can capture screenshots of `/login`, `/dashboard` (Light & Dark modes), `/documents/:id`, and `/trash` and add them under a `docs/screenshots/` folder if desired.*

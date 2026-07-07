# Canvas Board Improvements — Design

**Date:** 2026-07-07
**Branch:** `plan/canvas-board-improvements`
**Status:** DRAFT (pending approval)
**Scope:** Card-level detail focus (per user decision), with board-level polish as secondary

---

## 1. Goals & Non-Goals

### Goals
- Tutup gap fitur **card-level** (checklist, label, comments, attachment, markdown) yang jadi pembeda "bagus vs cukup bagus" di mata user harian.
- Pertahankan arsitektur kuat existing (SSE + Redis Pub/Sub, optimistic locking, WIP, agentic pipeline, flow metrics). Improvement di atas fondasi, bukan ganti fondasi.
- Incremental delivery: tiap fase berdiri sendiri, bisa di-pause atau di-rollback tanpa mengunci fase lain.
- Mobile responsive & dark mode jadi first-class, bukan afterthought.

### Non-Goals (YAGNI)
- Time tracking / time-blocking (Clockify/Toggl — niche, scope creep).
- Public board sharing tanpa login.
- Native mobile app (PWA cukup untuk v1).
- AI auto-categorization (sudah ada agentic pipeline untuk ini).
- Gantt / Pert chart dependency graph.
- Migrasi format Trello/Notion (no interoperability).

---

## 2. Best-in-class research summary

Perbandingan fitur board canvas to-do list (kandidat: Trello, Notion, Linear, ClickUp, Asana, Todoist) versus Camel Kanban saat ini:

| Fitur | Trello | Notion | Linear | ClickUp | Asana | Todoist | **Camel** |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Drag-drop + WIP | ✅ | ✅ | ✅ | ✅ | ✅ | – | ✅ |
| Multi-workspace | ✅ | ✅ | ✅ | ✅ | ✅ | – | ✅ (max 10) |
| Real-time presence | ✅ | ✅ | ✅ | ✅ | ✅ | – | ✅ (SSE) |
| Sub-task / checklist | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Label / tag | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Comments / diskusi | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Search & filter board | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Keyboard shortcut | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Markdown / rich description | partial | ✅ | ✅ | ✅ | ✅ | – | ⚠ raw `<pre>` |
| Attachment file | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Card cover image | ✅ | ✅ | – | ✅ | ✅ | – | ❌ |
| Recurring card | ✅ | – | ✅ | ✅ | ✅ | ✅ | ❌ |
| Dependency (blocked-by) | ✅ | ✅ | ✅ | ✅ | ✅ | – | ❌ |
| Multi-select bulk action | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Views (list/calendar/timeline) | – | ✅ | partial | ✅ | ✅ | – | ❌ |
| Automation rules | ✅ | – | partial | ✅ | ✅ | – | ❌ |
| Custom field | ✅ | ✅ | ✅ | ✅ | ✅ | – | ❌ |
| Dark mode | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Mobile responsive | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ native | ⚠ partial |
| Cumulative Flow Diagram | Power-Up | – | ✅ | ✅ | – | – | ❌ (trend only) |

**Temuan utama:** Camel punya fondasi arsitektur yang solid (real-time, optimistic locking, WIP, agent, metrics). Gap terbesar ada di fitur **card-level high-frequency** yang dipakai user tiap hari: checklist, label, comments, search, keyboard shortcut, markdown. Ini adalah quick wins dengan impact tinggi.

---

## 3. Data model additions

Tabel baru (semua soft-delete-friendly, optimistic locking di mana relevan):

```sql
-- Labels (workspace-scoped, banyak warna, attach ke banyak card)
labels (
  id            BIGSERIAL PRIMARY KEY,
  workspace_id  BIGINT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  color         TEXT NOT NULL,                -- OKLCH token name (e.g. "primary-500")
  position      DOUBLE PRECISION NOT NULL,    -- fractional, sama seperti cards
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, name)
);

-- Many-to-many: card ↔ label
card_labels (
  card_id   BIGINT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  label_id  BIGINT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (card_id, label_id)
);

-- Sub-tasks / checklist items (satu card punya banyak)
checklist_items (
  id          BIGSERIAL PRIMARY KEY,
  card_id     BIGINT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  text        TEXT NOT NULL,
  done        BOOLEAN NOT NULL DEFAULT false,
  position    DOUBLE PRECISION NOT NULL,
  assignee_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  due_date    DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  done_at     TIMESTAMPTZ,
  version     INTEGER NOT NULL DEFAULT 1      -- optimistic locking
);

-- Comments / discussion thread (markdown body)
comments (
  id          BIGSERIAL PRIMARY KEY,
  card_id     BIGINT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  author_id   BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body_md     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at  TIMESTAMPTZ,                    -- soft delete (preserve thread)
  version     INTEGER NOT NULL DEFAULT 1
);

-- @mentions (parsed dari body_md)
comment_mentions (
  comment_id  BIGINT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (comment_id, user_id)
);

-- Attachments (Fase 4 — stored on disk or S3-compatible)
attachments (
  id            BIGSERIAL PRIMARY KEY,
  card_id       BIGINT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  filename      TEXT NOT NULL,
  mime          TEXT NOT NULL,
  size_bytes    BIGINT NOT NULL,
  storage_path  TEXT NOT NULL,
  uploader_id   BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  is_cover      BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Tabel existing yang tetap dipakai tanpa perubahan struktur:
`cards`, `columns`, `workspaces`, `users`, `card_events`, `app_notifications`, `workspace_members`.

---

## 4. Phased roadmap

Total: ~14 minggu (4 fase). Tiap fase bisa di-pause dan di-ship independent.

### Fase 1 — Quick wins (minggu 1–2) 🟢 High impact, low effort

**Target:** User langsung kerasa bedanya saat buka board.

| ID | Fitur | Effort | Impact |
|---|---|---|---|
| 1.1 | Markdown rendering untuk card description (ganti `<pre>` monospace dengan `marked` + sanitize) | S | High |
| 1.2 | Card-level search & filter bar (search by title, filter by assignee / overdue / has-due-date) | M | High |
| 1.3 | Sub-task / checklist (CRUD, progress %, optimistic locking) | M | High |
| 1.4 | Keyboard shortcuts (`N` new card, `/` focus search, `Esc` close panel, `J/K` navigate cards, `Enter` open selected) | S | Medium |
| 1.5 | Due-date overdue badge penguat UX (warna + tooltip, sudah ada parsial) | XS | Medium |

**Detail penting:**
- **1.1 markdown:** library `marked` (~30kb gzipped), `DOMPurify` untuk sanitize HTML, whitelist tags (`p, h1-h4, ul, ol, li, code, pre, blockquote, a, strong, em, hr`). CSS mengikuti design tokens dari `creative-brief.md`.
- **1.2 search:** client-side dulu (string match + assignee filter, sudah punya data via `BoardContext`). Backend full-text search ditunda ke Fase 4.
- **1.3 checklist:** posisi fractional (extend pola existing dari `position.ts`), optimistic locking via `version`, soft delete via `deleted_at`. Progress % dihitung client-side dari ratio `done / total`.
- **1.4 shortcuts:** keymap sederhana dengan `useEffect` listener, help dialog `?` menampilkan daftar.

**Validation:** Lighthouse "time to first useful action" <30 detik (signup → add card → assign → done).

---

### Fase 2 — Collaboration (minggu 3–5) 🟡 High impact, medium effort

**Target:** Multi-user flow jadi kerasa, team benar-benar kolaborasi bukan hanya "shared view".

| ID | Fitur | Effort | Impact |
|---|---|---|---|
| 2.1 | Labels (workspace-scoped, multi-color, multi-select per card) | M | High |
| 2.2 | Comments thread (markdown, edit/delete own, real-time via SSE) | L | High |
| 2.3 | @mention notifications (extend `app_notifications` table, regex parse `@username`) | M | Medium |
| 2.4 | Activity feed enhancement (filter by user/column/event-type, export CSV) | S | Medium |
| 2.5 | Multi-select cards (shift-click range, cmd-click toggle, bulk move / archive / label) | L | High |

**Detail penting:**
- **2.1 labels:** warna pakai OKLCH token dari `creative-brief.md` (10-12 warna dasar). Drag-drop reorder dengan fractional position. Limit 50 labels per workspace (reasonable cap).
- **2.2 comments:** struktur sama dengan cards (`version`, soft delete, optimistic locking). Realtime via SSE event `comment.added` / `comment.updated` / `comment.deleted`. Markdown sama dengan description (reuse sanitize pipeline).
- **2.3 mentions:** regex `\B@([a-z0-9_-]+)\b` saat save, lookup username di workspace members. Trigger `app_notifications` row dengan type `mention`. Autocomplete dropdown saat user mengetik `@`.
- **2.5 multi-select:** state lokal di `BoardContext`, selection model di CardView. Bulk action mengirim `PATCH /cards/bulk` dengan array of card IDs. Empty state: selection bar sticky di bottom dengan counter + action buttons.

**Validation:** 5-user collaboration load test — 5 concurrent edits, optimistic locking conflict rate <1%, SSE event delivery p95 <500ms.

---

### Fase 3 — Polish & density (minggu 6–8) 🔵 Medium impact, medium effort

**Target:** Look-and-feel & aksesibilitas naik kelas.

| ID | Fitur | Effort | Impact |
|---|---|---|---|
| 3.1 | Dark mode (CSS variables swap OKLCH values, persist via localStorage) | M | High |
| 3.2 | Empty / loading / error states yang lebih bermakna (skeleton loaders, ilustrasi inline) | M | Medium |
| 3.3 | Card cover image (drag-drop upload, atau pilih dari attachments — flag `is_cover`) | M | Medium |
| 3.4 | Mobile responsive overhaul (vertical accordion per-column, bottom-sheet context panel) | L | High |
| 3.5 | Micro-animations polish (card hover lift sudah ada, tambah drop-snap + transition on status change) | S | Low |

**Detail penting:**
- **3.1 dark mode:** extend design tokens di `creative-brief.md` dengan dark variants. Pakai `prefers-color-scheme` + manual toggle (store `camel-theme` di localStorage). Kontras target WCAG AA (≥4.5:1 untuk body text).
- **3.3 cover:** reuse attachment table Fase 4 dengan flag `is_cover`. Client-side crop dengan `react-image-crop` (opsional).
- **3.4 mobile:** breakpoint `<768px` ganti horizontal scroll jadi vertical accordion. Context panel jadi bottom-sheet (50% height, drag to dismiss). Quick-add card pakai FAB.

**Validation:** Lighthouse score >90 mobile, dark mode contrast WCAG AA, touch target ≥44px.

---

### Fase 4 — Backend & scale (minggu 9+) 🟣 Foundation work

**Target:** Fondasi untuk scale ke team besar & data besar.

| ID | Fitur | Effort | Impact |
|---|---|---|---|
| 4.1 | Attachment upload (local fs dengan signed URL, atau S3-compatible) | L | High |
| 4.2 | Backend full-text search (Postgres `tsvector` + `pg_trgm`, GIN index) | M | Medium |
| 4.3 | Card pagination (current: load all — fine sampai ~500 cards/workspace) | M | Medium |
| 4.4 | PWA / offline support (service worker, IndexedDB queue untuk mutations) | L | Medium |
| 4.5 | Observability (structured logging dengan `pino`, OpenTelemetry traces, error reporting opsional via Sentry) | M | High (dev-facing) |
| 4.6 | Card dependencies (blocked-by / related-to, graf sederhana) | M | Medium |

**Detail penting:**
- **4.1 attachment:** MIME validation whitelist (`image/*`, `application/pdf`, `text/*`, max 10MB). Filename sanitization. Storage path: `attachments/{workspace_id}/{card_id}/{uuid}-{filename}`. Signed URL expiry 1 jam.
- **4.2 search:** trigger-based `tsvector` kolom updated pada card mutation. Index GIN. Query endpoint `GET /cards/search?q=...&filter=...`. Replace client-side filter.
- **4.3 pagination:** cursor-based (`created_at, id`). Default limit 50. "Load more" atau infinite scroll.
- **4.4 PWA:** service worker caching shell + static assets. Mutation queue di IndexedDB, replay saat online. Conflict resolution: refresh + toast "synced".
- **4.5 observability:** `pino` untuk structured logs (JSON), request ID middleware, OpenTelemetry SDK untuk trace ke console (jaeger opsional). Sentry opsional via env var.

**Validation:** Search response p95 <100ms untuk 10K cards. Attachment upload 10MB <3s. Mutation queue survives offline 5 menit tanpa data loss.

---

## 5. Cross-cutting concerns

### 5.1 API design (RESTful, semua di belakang `requireAuth`)

```
Cards
  GET    /api/workspaces/:id/cards
  POST   /api/workspaces/:id/cards
  PATCH  /api/workspaces/:id/cards/:cardId
  DELETE /api/workspaces/:id/cards/:cardId      (soft)
  POST   /api/workspaces/:id/cards/bulk         (multi-select actions)

Checklist
  GET    /api/workspaces/:id/cards/:cardId/checklist
  POST   /api/workspaces/:id/cards/:cardId/checklist
  PATCH  /api/workspaces/:id/cards/:cardId/checklist/:itemId
  DELETE /api/workspaces/:id/cards/:cardId/checklist/:itemId

Labels
  GET    /api/workspaces/:id/labels
  POST   /api/workspaces/:id/labels
  PATCH  /api/workspaces/:id/labels/:labelId
  DELETE /api/workspaces/:id/labels/:labelId
  POST   /api/workspaces/:id/cards/:cardId/labels
  DELETE /api/workspaces/:id/cards/:cardId/labels/:labelId

Comments
  GET    /api/workspaces/:id/cards/:cardId/comments
  POST   /api/workspaces/:id/cards/:cardId/comments
  PATCH  /api/workspaces/:id/cards/:cardId/comments/:commentId
  DELETE /api/workspaces/:id/cards/:cardId/comments/:commentId

Attachments (Fase 4)
  POST   /api/workspaces/:id/cards/:cardId/attachments
  GET    /api/workspaces/:id/attachments/:id/download
  DELETE /api/workspaces/:id/attachments/:id
```

### 5.2 Realtime events (extend `events.ts`)

SSE event baru di channel `workspace:{id}`:
- `card.checklist.added` / `.updated` / `.deleted` / `.reordered`
- `card.label.attached` / `.detached`
- `card.comment.added` / `.updated` / `.deleted`
- `card.attachment.added` / `.removed`
- `labels.workspace.updated` (label CRUD)

Klien subscribe via existing `BoardContext` SSE connection. Tidak perlu koneksi tambahan.

### 5.3 Security

- Semua endpoint baru: validate workspace membership via existing middleware.
- Attachment (Fase 4): MIME validation whitelist, size limit 10MB default (configurable via env), filename sanitization (strip `..`, `\0`, path separators).
- Markdown: sanitize dengan `DOMPurify`, whitelist tags & attributes. Strip `javascript:` URIs, `data:` URIs kecuali image.
- @mention: rate limit pakai existing `in-memory-rate-limiter` (10 mentions per comment, max 100 mentions per workspace per jam).
- Comments edit window: 15 menit (sesudah itu read-only kecuali owner/admin).

### 5.4 Testing strategy

- **Pure functions** untuk positioning/checklist ordering/wipLimit: extend pola existing di `server/src/core/`. Target coverage >90%.
- **Integration test** untuk endpoint baru: pola `cards-mutations.integration.test.ts`, require `RUN_LLM_IT=1` + running DB.
- **Client component test** untuk interaksi baru: filter, multi-select, keyboard nav, markdown rendering. Pola existing `*.test.tsx`.
- **E2E test** (opsional, Fase 3+): Playwright untuk happy path critical flows.

### 5.5 Migration

- Tiap fase tambah migration file di `server/src/db/` (extend `schema.sql` atau file baru).
- Backward compatible: kolom baru nullable / default value, tidak ada breaking change pada schema existing.
- Soft delete sudah dipakai di cards → extend pola sama untuk checklist_items, comments, attachments.
- `make db-migrate` tetap apply BOTH `schema.sql` AND `agent-schema.sql` (tidak berubah).

---

## 6. Architecture summary

```
┌──────────────────────────────────────────────────────────┐
│ Client (React 18 + Tailwind v4 + dnd-kit)                │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────────┐  │
│ │ BoardPage│ │Context   │ │ SearchBar│ │ MultiSelect│  │
│ │  (DnD)   │ │ Panel    │ │  (Filter)│ │   Bar      │  │
│ │ +Markdown│ │ (MD/Comm)│ │          │ │            │  │
│ └────┬─────┘ └─────┬────┘ └─────┬────┘ └─────┬──────┘  │
│      └─────────────┴────────────┴────────────┘          │
│ ┌────▼─────────────────────────────────────────────────┐│
│ │ BoardContext — SSE + state + optimistic locks + sel   ││
│ └────────────────────────┬──────────────────────────────┘│
└──────────────────────────┼───────────────────────────────┘
                           │ HTTP + SSE
┌──────────────────────────▼───────────────────────────────┐
│ Server (Express 5 + NodeNext ESM)                         │
│ ┌────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌───────┐│
│ │ Cards  │ │Checklist│ │ Labels  │ │Comments │ │Attach ││
│ │   API  │ │   API   │ │   API   │ │   API   │ │  API  ││
│ └───┬────┘ └────┬────┘ └────┬────┘ └────┬────┘ └───┬───┘│
│     └───────────┴───────────┴───────────┴─────────┘     │
│ ┌───▼──────────────────────────────────────────────────┐ │
│ │ recordActivity() → card_events (extend with new types)│ │
│ └────┬─────────────────────────────────────────────────┘ │
│      │                                                    │
│ ┌────▼────┐ ┌──────────┐ ┌───────────────────────────┐  │
│ │Postgres │ │Redis     │ │ Storage (local fs / S3)    │  │
│ │  + FTS  │ │ Pub/Sub  │ │ attachments/{ws}/{card}/   │  │
│ └─────────┘ └──────────┘ └───────────────────────────┘  │
└──────────────────────────────────────────────────────────┘
```

---

## 7. Validation criteria per fase

| Fase | Pass criteria |
|---|---|
| 1 | New user signup → add card → assign → mark done dalam <30 detik. Lighthouse accessibility >85. |
| 2 | 5-user concurrent edit test, optimistic lock conflict rate <1%. SSE event delivery p95 <500ms. |
| 3 | Lighthouse mobile score >90. Dark mode contrast WCAG AA. Touch target ≥44px. |
| 4 | Search p95 <100ms pada 10K cards. Upload 10MB <3s. Mutation queue survive 5 menit offline tanpa data loss. |

---

## 8. Out of scope (eksplisit)

- Time tracking, time-blocking.
- Gantt chart / dependency graph view.
- AI auto-suggest (sudah ada di agentic pipeline).
- Public sharing / anonymous view.
- Migration ke format Trello / Notion.
- Native mobile app (PWA cukup untuk v1).

---

## 9. Open questions (untuk di-discuss sebelum eksekusi fase)

1. Apakah ada limitasi storage untuk attachments (mis. quota per workspace)?
2. Apakah comments perlu reactions / emoji (Linear style)?
3. Apakah labels perlu shared library (template) atau cukup workspace-scoped?
4. Mobile redesign: butuh touch gesture support (swipe to archive)?
5. Dark mode: apakah auto-detect dari OS cukup, atau perlu toggle manual di UI?
# WanderVault — Global 3D Travel Media Archive

An interactive, space-themed global travel media archive built with **Next.js (App Router)** and **TypeScript**. Authenticated explorers pin high-resolution photos and videos to real-world coordinates on an interactive 3D rotating Earth.

---

## ✨ Features

- **Interactive 3D Earth Canvas (`/`)**
  - Deep-space starfield backdrop with an expanding SVG 3D Earth (`EarthCanvas`) and glowing geolocation pins.
  - Smooth `pointOfView` camera fly-to transitions when selecting pins or sidebar destinations, plus a **Back to Orbit** reset control.
- **Location Explorer Sidebar**
  - Translucent dark glassmorphism panel with a toggle to group locations **By Geography** (`Mountain`, `Beach`, `Cave`, `Forest`, `Desert`, `Urban`) or **By Country**.
  - Empty-state placeholders and quick-add prompts when no media pins have been created yet.
- **Fanned Polaroid Stacks & Split Media Carousel**
  - Idle state displays up to 3 fanned Polaroid photo clusters to the right of the Earth (with placeholder stacks and **Add Photo** CTAs when the archive is empty), animated with Framer Motion (`framer-motion`).
  - Zoomed-in state transitions into a dedicated **Location Media Viewer** with separate **Photos** and **Videos** carousel tabs.
- **Authentication (`/login`, `/signup`, `/auth/callback`)**
  - Space-glass authentication cards powered by **Supabase Auth** (Email/Password + Google & GitHub OAuth) with automatic user profile sync to PostgreSQL.
  - Public globe exploration with protected `/upload` routes via Next.js middleware and server-side session checks.
- **Media Upload & Geolocation Pinning (`/upload`)**
  - Drag-and-drop uploader for images (`JPG`, `PNG`, `WebP`) and videos (`MP4`, `WebM`) uploaded directly to **Supabase Storage** via signed URLs (`/api/storage/signed-upload`) or client SDK fallback.
  - Automatic client-side **EXIF GPS metadata** extraction (`exifr`) to pre-fill coordinates.
  - Interactive OpenStreetMap **Nominatim** geocoding search and clickable coordinate grid picker (`LocationPicker`).

---

## 🛠️ Tech Stack

- **Framework**: Next.js 16 (App Router), React 19, TypeScript (Strict mode)
- **Styling & Animation**: Tailwind CSS v4, Framer Motion, Lucide React
- **3D Globe**: Interactive SVG Orthographic 3D Earth (`src/lib/earth-projection.ts`, `src/components/globe/EarthCanvas.tsx`)
- **State Management**: Redux Toolkit (`@reduxjs/toolkit`, `react-redux`)
- **Database & ORM**: PostgreSQL on **Neon** via **Drizzle ORM** (`drizzle-orm`, `@neondatabase/serverless`)
- **Storage & Auth**: **Supabase** (`@supabase/supabase-js`, `@supabase/ssr`)
- **Validation & Metadata**: `zod`, `exifr`
- **Deployment Target**: Vercel

---

## 📁 Project Structure

```text
src/
├── actions/
│   ├── locations.ts          # Server Actions for grouped location queries
│   └── media.ts              # Server Actions for creating/deleting media pins
├── app/
│   ├── api/storage/signed-upload/route.ts
│   ├── auth/callback/route.ts
│   ├── login/page.tsx
│   ├── signup/page.tsx
│   ├── upload/page.tsx
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── auth/AuthCard.tsx
│   ├── globe/
│   │   ├── EarthCanvas.tsx
│   │   ├── GlobeViewport.tsx
│   │   └── LocationSidebar.tsx
│   ├── media/
│   │   ├── LocationCarousel.tsx
│   │   └── PhotoStacks.tsx
│   ├── providers/StoreProvider.tsx
│   ├── ui/
│   │   ├── GlassPanel.tsx
│   │   ├── LocationBadge.tsx
│   │   ├── MediaCard.tsx
│   │   └── StarfieldBackdrop.tsx
│   ├── upload/
│   │   ├── LocationPicker.tsx
│   │   └── MediaUploader.tsx
│   └── GeoOrbitShell.tsx
├── db/
│   ├── index.ts              # Neon serverless Drizzle instance
│   ├── schema.ts             # users, locations, and media tables
│   └── queries/              # Centralized Drizzle queries
├── lib/
│   ├── supabase/             # Browser, server, admin, and middleware clients
│   ├── validations/media.ts  # Shared Zod schemas
│   ├── geography.ts          # Terrain metadata & badge styles
│   ├── storage.ts            # Supabase Storage upload helpers
│   └── supabase.ts
├── store/
│   ├── globeSlice.ts
│   ├── hooks.ts
│   └── store.ts
├── types/geoorbit.ts
└── middleware.ts
```

---

## 🗄️ Database Schema (`src/db/schema.ts`)

- **`users`**: `id` (uuid, PK), `email`, `username`, `avatarUrl`, `createdAt`
- **`locations`**: `id` (uuid, PK), `name`, `country`, `geographyType` (`mountain | beach | cave | forest | desert | urban`), `latitude`, `longitude`, `createdAt`
- **`media`**: `id` (uuid, PK), `userId` (FK -> `users.id`), `locationId` (FK -> `locations.id`), `type` (`photo | video`), `url`, `thumbnailUrl`, `caption`, `createdAt`

---

## 🚀 Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your Neon and Supabase credentials:

```env
DATABASE_URL="postgresql://user:password@ep-example-123456.us-east-2.aws.neon.tech/wandervault?sslmode=require"
NEXT_PUBLIC_SUPABASE_URL="https://your-project-ref.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-supabase-anon-key"
SUPABASE_SERVICE_ROLE_KEY="your-supabase-service-role-key"
NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET="travel-media"
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
JWT_SECRET="your-super-secret-jwt-token-at-least-32-chars"
```

Create a public bucket named `travel-media` (or match `NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET`) in your Supabase Storage dashboard.

### 3. Push the Database Schema

```bash
npm run db:push
```

### 4. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to explore the 3D globe.

---

## 📜 Available Scripts

- `npm run dev` — Start Next.js development server (Webpack mode)
- `npm run build` — Build production bundle
- `npm run start` — Start production server
- `npm run lint` — Run ESLint
- `npm run db:generate` — Generate Drizzle migrations
- `npm run db:push` — Push schema directly to Neon PostgreSQL
- `npm run db:studio` — Open Drizzle Studio

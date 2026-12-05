import { neon } from "@neondatabase/serverless";
import { getDatabaseUrl } from "./index";

let schemaInitialized = false;
let initPromise: Promise<void> | null = null;

/**
 * Ensures required PostgreSQL enums and tables exist in Neon even if
 * `drizzle-kit push` was not run manually before deployment.
 */
export async function ensureDatabaseSchema(): Promise<void> {
  if (schemaInitialized) return;
  if (initPromise) return initPromise;

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return;

  initPromise = (async () => {
    const sql = neon(dbUrl);

    await sql`
      DO $$ BEGIN
        CREATE TYPE geography_type AS ENUM ('mountain', 'beach', 'cave', 'forest', 'desert', 'urban');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        CREATE TYPE media_type AS ENUM ('photo', 'video');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS users (
        id uuid PRIMARY KEY,
        email text NOT NULL UNIQUE,
        username text NOT NULL,
        avatar_url text,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS locations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL,
        country text NOT NULL,
        geography_type geography_type NOT NULL,
        latitude double precision NOT NULL,
        longitude double precision NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS media (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        location_id uuid NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
        type media_type NOT NULL,
        url text NOT NULL,
        thumbnail_url text,
        caption text,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS local_accounts (
        user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        email text NOT NULL UNIQUE,
        password_hash text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS stored_assets (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        mime_type text NOT NULL,
        data_base64 text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `;

    schemaInitialized = true;
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

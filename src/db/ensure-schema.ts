import { neon } from "@neondatabase/serverless";
import { getDatabaseUrl } from "./index";

let schemaInitialized = false;
let initPromise: Promise<void> | null = null;

/**
 * Ensures required PostgreSQL enums, tables, and columns exist in Neon
 * even if `drizzle-kit push` was not run manually before deployment.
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
      DO $$ BEGIN
        CREATE TYPE pin_visibility AS ENUM ('private', 'family');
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
        role text NOT NULL DEFAULT 'member',
        family_id uuid,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `;

    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'member';`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS family_id uuid;`;

    await sql`
      CREATE TABLE IF NOT EXISTS families (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text NOT NULL,
        admin_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS locations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid REFERENCES users(id) ON DELETE SET NULL,
        name text NOT NULL,
        country text NOT NULL,
        geography_type geography_type NOT NULL,
        visibility pin_visibility NOT NULL DEFAULT 'family',
        latitude double precision NOT NULL,
        longitude double precision NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `;

    await sql`ALTER TABLE locations ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE SET NULL;`;
    await sql`ALTER TABLE locations ADD COLUMN IF NOT EXISTS visibility pin_visibility NOT NULL DEFAULT 'family';`;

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

    await sql`
      CREATE TABLE IF NOT EXISTS location_tags (
        location_id uuid NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (location_id, user_id)
      );
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS app_logs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        level text NOT NULL,
        event text NOT NULL,
        message text NOT NULL,
        request_id text,
        user_id uuid,
        route text,
        duration_ms double precision,
        meta_json text,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_app_logs_created_at
      ON app_logs (created_at DESC);
    `;

    schemaInitialized = true;
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

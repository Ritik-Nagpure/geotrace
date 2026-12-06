import { relations } from "drizzle-orm";
import {
  doublePrecision,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const geographyTypeEnum = pgEnum("geography_type", [
  "mountain",
  "beach",
  "cave",
  "forest",
  "desert",
  "urban",
]);

export const mediaTypeEnum = pgEnum("media_type", ["photo", "video"]);

export const pinVisibilityEnum = pgEnum("pin_visibility", [
  "private",
  "family",
]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull().unique(),
  username: text("username").notNull(),
  avatarUrl: text("avatar_url"),
  role: text("role").default("member").notNull(),
  familyId: uuid("family_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const families = pgTable("families", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  adminUserId: uuid("admin_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const locations = pgTable("locations", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  country: text("country").notNull(),
  geographyType: geographyTypeEnum("geography_type").notNull(),
  visibility: pinVisibilityEnum("visibility").default("family").notNull(),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const media = pgTable("media", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  locationId: uuid("location_id")
    .notNull()
    .references(() => locations.id, { onDelete: "cascade" }),
  type: mediaTypeEnum("type").notNull(),
  url: text("url").notNull(),
  thumbnailUrl: text("thumbnail_url"),
  caption: text("caption"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const locationTags = pgTable(
  "location_tags",
  {
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.locationId, table.userId] })]
);

export const usersRelations = relations(users, ({ many, one }) => ({
  media: many(media),
  locations: many(locations),
  locationTags: many(locationTags),
  family: one(families, {
    fields: [users.familyId],
    references: [families.id],
  }),
}));

export const familiesRelations = relations(families, ({ many, one }) => ({
  members: many(users),
  admin: one(users, {
    fields: [families.adminUserId],
    references: [users.id],
  }),
}));

export const locationsRelations = relations(locations, ({ many, one }) => ({
  media: many(media),
  tags: many(locationTags),
  owner: one(users, {
    fields: [locations.userId],
    references: [users.id],
  }),
}));

export const locationTagsRelations = relations(locationTags, ({ one }) => ({
  location: one(locations, {
    fields: [locationTags.locationId],
    references: [locations.id],
  }),
  user: one(users, {
    fields: [locationTags.userId],
    references: [users.id],
  }),
}));

export const appLogs = pgTable("app_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  level: text("level").notNull(),
  event: text("event").notNull(),
  message: text("message").notNull(),
  requestId: text("request_id"),
  userId: uuid("user_id"),
  route: text("route"),
  durationMs: doublePrecision("duration_ms"),
  metaJson: text("meta_json"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const mediaRelations = relations(media, ({ one }) => ({
  user: one(users, {
    fields: [media.userId],
    references: [users.id],
  }),
  location: one(locations, {
    fields: [media.locationId],
    references: [locations.id],
  }),
}));

export type UserRecord = typeof users.$inferSelect;
export type NewUserRecord = typeof users.$inferInsert;

export type FamilyRecord = typeof families.$inferSelect;
export type NewFamilyRecord = typeof families.$inferInsert;

export type LocationRecord = typeof locations.$inferSelect;
export type NewLocationRecord = typeof locations.$inferInsert;

export type MediaRecord = typeof media.$inferSelect;
export type NewMediaRecord = typeof media.$inferInsert;

export type GeographyType = (typeof geographyTypeEnum.enumValues)[number];
export type MediaType = (typeof mediaTypeEnum.enumValues)[number];
export type PinVisibility = (typeof pinVisibilityEnum.enumValues)[number];
export type AppLogRecord = typeof appLogs.$inferSelect;

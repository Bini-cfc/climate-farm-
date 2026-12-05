import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  geometry,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const adminBoundaries = pgTable('admin_boundaries', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  localNameAm: text('local_name_am').notNull(),
  localNameOm: text('local_name_om').notNull(),
  localNameTi: text('local_name_ti').notNull(),
  level: text('level').notNull(), // 'region' | 'zone' | 'woreda'
  parentCode: text('parent_code'),
  regionName: text('region_name').notNull(),
  zoneName: text('zone_name'),
  woredaName: text('woreda_name'),
  agroZone: text('agro_zone').notNull(),
  elevationM: integer('elevation_m').notNull(),
  dominantSoil: text('dominant_soil').notNull(),
  soilPh: text('soil_ph').notNull(),
  primaryCrops: text('primary_crops').notNull(),
  ndviRef: doublePrecision('ndvi_ref').notNull(),
  droughtRiskClass: text('drought_risk_class').notNull(),
  annualRainRefMm: integer('annual_rain_ref_mm').notNull(),
  isDemoBoundary: boolean('is_demo_boundary').default(true).notNull(),
  centroidLat: doublePrecision('centroid_lat').notNull(),
  centroidLon: doublePrecision('centroid_lon').notNull(),
  centroidGeom: geometry('centroid_geom', { type: 'point', mode: 'xy', srid: 4326 }).notNull(),
  geojson: text('geojson').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const farmLocations = pgTable('farm_locations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  name: text('name').notNull(),
  crop: text('crop').notNull(),
  hectares: doublePrecision('hectares').notNull(),
  soilType: text('soil_type').notNull(),
  lat: doublePrecision('lat').notNull(),
  lon: doublePrecision('lon').notNull(),
  location: geometry('location', { type: 'point', mode: 'xy', srid: 4326 }).notNull(),
  regionCode: text('region_code'),
  zoneCode: text('zone_code'),
  woredaCode: text('woreda_code'),
  isDemonstration: boolean('is_demonstration').default(false).notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  farmLocations: many(farmLocations),
}));

export const farmLocationsRelations = relations(farmLocations, ({ one }) => ({
  owner: one(users, {
    fields: [farmLocations.userId],
    references: [users.id],
  }),
}));

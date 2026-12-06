import { eq, notInArray } from 'drizzle-orm';
import { db, pool } from './index.ts';
import { adminBoundaries, farmLocations, users } from './schema.ts';
import { ETHIOPIA_BOUNDARY_SEEDS } from './ethiopiaBoundaries.ts';
import { getOrCreateUser } from './users.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSpatialSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        // Sync all 14 Ethiopian regions, sparse known zones, and nationwide towns
        const marker = await db
          .select({ code: adminBoundaries.code })
          .from(adminBoundaries)
          .where(eq(adminBoundaries.code, 'ET-TOWN-ASOSA'))
          .limit(1);

        if (marker.length === 0) {
          const validCodes = ETHIOPIA_BOUNDARY_SEEDS.map((s) => s.code);
          await db
            .delete(adminBoundaries)
            .where(notInArray(adminBoundaries.code, validCodes));

          for (const item of ETHIOPIA_BOUNDARY_SEEDS) {
            await db
              .insert(adminBoundaries)
              .values({
                code: item.code,
                name: item.name,
                localNameAm: item.localNameAm,
                localNameOm: item.localNameOm,
                localNameTi: item.localNameTi,
                level: item.level,
                parentCode: item.parentCode,
                regionName: item.regionName,
                zoneName: item.zoneName,
                woredaName: item.woredaName,
                agroZone: item.agroZone,
                elevationM: item.elevationM,
                dominantSoil: item.dominantSoil,
                soilPh: item.soilPh,
                primaryCrops: item.primaryCrops,
                ndviRef: item.ndviRef,
                droughtRiskClass: item.droughtRiskClass,
                annualRainRefMm: item.annualRainRefMm,
                isDemoBoundary: true,
                centroidLat: item.centroidLat,
                centroidLon: item.centroidLon,
                centroidGeom: { x: item.centroidLon, y: item.centroidLat },
                geojson: item.geojson,
              })
              .onConflictDoUpdate({
                target: adminBoundaries.code,
                set: {
                  name: item.name,
                  localNameAm: item.localNameAm,
                  localNameOm: item.localNameOm,
                  localNameTi: item.localNameTi,
                  level: item.level,
                  parentCode: item.parentCode,
                  regionName: item.regionName,
                  zoneName: item.zoneName,
                  woredaName: item.woredaName,
                  agroZone: item.agroZone,
                  elevationM: item.elevationM,
                  dominantSoil: item.dominantSoil,
                  soilPh: item.soilPh,
                  primaryCrops: item.primaryCrops,
                  ndviRef: item.ndviRef,
                  droughtRiskClass: item.droughtRiskClass,
                  annualRainRefMm: item.annualRainRefMm,
                  isDemoBoundary: true,
                  centroidLat: item.centroidLat,
                  centroidLon: item.centroidLon,
                  centroidGeom: { x: item.centroidLon, y: item.centroidLat },
                  geojson: item.geojson,
                },
              });
          }
        }

        // Seed clearly-labeled demonstration reference farm plots if table is empty
        const existingFarms = await db.select({ id: farmLocations.id }).from(farmLocations).limit(1);
        if (existingFarms.length === 0) {
          const demoUser = await getOrCreateUser(
            'demo-cooperative-ethiopia',
            'demo-coop@climatefarm.local'
          );

          const demoFarms = [
            {
              name: 'Demo Cooperative Plot — Debre Markos Teff',
              crop: 'Teff (Quncho)',
              hectares: 2.5,
              soilType: 'Vertisol (Walka Clay)',
              lat: 10.32,
              lon: 37.76,
              regionCode: 'ET-AMH',
              zoneCode: 'ET-AMH-EGOJ',
              woredaCode: 'ET-TOWN-DM',
              notes: 'Demonstration reference plot for East Gojjam broad-bed furrow teff.',
            },
            {
              name: 'Demo Cooperative Plot — Jimma Shade Coffee',
              crop: 'Arabica Coffee',
              hectares: 1.8,
              soilType: 'Nitisol (Red Highland)',
              lat: 7.682,
              lon: 36.842,
              regionCode: 'ET-ORM',
              zoneCode: 'ET-ORM-JIM',
              woredaCode: 'ET-TOWN-JIMMA',
              notes: 'Demonstration reference plot for Jimma shaded Arabica coffee.',
            },
            {
              name: 'Demo Cooperative Plot — Adama Tied-Ridge Sorghum',
              crop: 'Sorghum',
              hectares: 3.4,
              soilType: 'Andosol (Rift Volcanic)',
              lat: 8.545,
              lon: 39.268,
              regionCode: 'ET-ORM',
              zoneCode: null,
              woredaCode: 'ET-TOWN-ADAMA',
              notes: 'Demonstration reference plot for Central Rift moisture conservation.',
            },
          ];

          for (const df of demoFarms) {
            await db.insert(farmLocations).values({
              userId: demoUser.id,
              name: df.name,
              crop: df.crop,
              hectares: df.hectares,
              soilType: df.soilType,
              lat: df.lat,
              lon: df.lon,
              location: { x: df.lon, y: df.lat },
              regionCode: df.regionCode,
              zoneCode: df.zoneCode,
              woredaCode: df.woredaCode,
              isDemonstration: true,
              notes: df.notes,
            });
          }
        }
      } catch (error) {
        seedPromise = null;
        console.error('Spatial seed failed:', error);
        throw new Error('Failed to initialize spatial reference layers.', { cause: error });
      }
    })();
  }
  await seedPromise;
}

export async function listAdminBoundaries() {
  await ensureSpatialSeeded();
  try {
    return await db.select().from(adminBoundaries);
  } catch (error) {
    console.error('Failed to query admin_boundaries:', error);
    throw new Error('Failed to load administrative boundaries.', { cause: error });
  }
}

export async function inspectPointInPostGIS(lat: number, lon: number) {
  await ensureSpatialSeeded();
  try {
    // 1. Check containing regions / sparse zones + closest region edge fallback
    const adminResult = await pool.query(
      `
      SELECT
        code, name, local_name_am, local_name_om, local_name_ti,
        level, parent_code, region_name, zone_name, woreda_name,
        agro_zone, elevation_m, dominant_soil, soil_ph, primary_crops,
        ndvi_ref, drought_risk_class, annual_rain_ref_mm, is_demo_boundary,
        centroid_lat, centroid_lon,
        ST_Contains(
          ST_SetSRID(ST_GeomFromGeoJSON(geojson), 4326),
          ST_SetSRID(ST_MakePoint($1, $2), 4326)
        ) AS contains_point,
        ROUND((ST_Distance(
          ST_SetSRID(ST_GeomFromGeoJSON(geojson), 4326)::geography,
          ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
        ) / 1000.0)::numeric, 2) AS edge_distance_km
      FROM admin_boundaries
      WHERE level IN ('region', 'zone', 'woreda')
      ORDER BY
        contains_point DESC,
        edge_distance_km ASC,
        CASE level WHEN 'zone' THEN 1 ELSE 2 END ASC
      LIMIT 6
      `,
      [lon, lat]
    );

    // 2. Always find nearest Ethiopian towns via PostGIS ST_Distance on geography
    const townResult = await pool.query(
      `
      SELECT
        code, name, local_name_am, local_name_om, local_name_ti,
        level, parent_code, region_name, zone_name, woreda_name,
        agro_zone, elevation_m, dominant_soil, soil_ph, primary_crops,
        ndvi_ref, drought_risk_class, annual_rain_ref_mm, is_demo_boundary,
        centroid_lat, centroid_lon,
        ROUND((ST_Distance(
          ST_SetSRID(centroid_geom, 4326)::geography,
          ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
        ) / 1000.0)::numeric, 2) AS distance_km
      FROM admin_boundaries
      WHERE level = 'town'
      ORDER BY distance_km ASC
      LIMIT 3
      `,
      [lon, lat]
    );

    // 3. Nearby farm locations within 200 km
    const nearbyFarmsResult = await pool.query(
      `
      SELECT
        f.id, f.name, f.crop, f.hectares, f.soil_type, f.lat, f.lon,
        f.region_code, f.zone_code, f.woreda_code, f.is_demonstration, f.notes,
        f.created_at,
        u.email AS owner_email,
        ROUND((ST_Distance(
          ST_SetSRID(f.location, 4326)::geography,
          ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
        ) / 1000.0)::numeric, 2) AS distance_km
      FROM farm_locations f
      INNER JOIN users u ON f.user_id = u.id
      WHERE ST_DWithin(
        ST_SetSRID(f.location, 4326)::geography,
        ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
        200000
      )
      ORDER BY distance_km ASC
      LIMIT 8
      `,
      [lon, lat]
    );

    const rows = adminResult.rows;
    const towns = townResult.rows;
    const containingZone = rows.find((r) => r.contains_point && r.level === 'zone') ?? null;
    const containingRegion = rows.find((r) => r.contains_point && r.level === 'region') ?? null;
    const nearestRegion = rows.find((r) => r.level === 'region') ?? null;
    const resolvedRegion = containingRegion ?? nearestRegion;
    const nearestTown = towns[0] ?? null;

    return {
      containingRegion,
      resolvedRegion,
      containingZone, // Usually null because Ethiopian zones are mostly unknown
      nearestTown,
      nearbyTowns: towns,
      nearestBoundary: nearestTown ?? resolvedRegion ?? null,
      nearbyFarms: nearbyFarmsResult.rows,
      spatialEngine: 'PostGIS ST_Contains + ST_Distance Nearest Town (EPSG:4326)',
    };
  } catch (error) {
    console.error('PostGIS spatial inspection failed:', error);
    throw new Error('PostGIS spatial query failed.', { cause: error });
  }
}

export async function listFarmLocations(currentUserUid?: string) {
  await ensureSpatialSeeded();
  try {
    const result = await pool.query(
      `
      SELECT
        f.id, f.name, f.crop, f.hectares, f.soil_type, f.lat, f.lon,
        f.region_code, f.zone_code, f.woreda_code, f.is_demonstration, f.notes,
        f.created_at,
        u.uid AS owner_uid,
        u.email AS owner_email
      FROM farm_locations f
      INNER JOIN users u ON f.user_id = u.id
      WHERE f.is_demonstration = true OR u.uid = $1
      ORDER BY f.is_demonstration ASC, f.created_at DESC
      `,
      [currentUserUid ?? '__anonymous__']
    );
    return result.rows;
  } catch (error) {
    console.error('Failed to list farm locations:', error);
    throw new Error('Failed to load farm locations from PostGIS.', { cause: error });
  }
}

export async function createFarmLocation(params: {
  uid: string;
  email: string;
  name: string;
  crop: string;
  hectares: number;
  soilType: string;
  lat: number;
  lon: number;
  notes?: string;
}) {
  await ensureSpatialSeeded();
  try {
    const user = await getOrCreateUser(params.uid, params.email);
    const spatialMatch = await inspectPointInPostGIS(params.lat, params.lon);

    const inserted = await db
      .insert(farmLocations)
      .values({
        userId: user.id,
        name: params.name,
        crop: params.crop,
        hectares: params.hectares,
        soilType: params.soilType,
        lat: params.lat,
        lon: params.lon,
        location: { x: params.lon, y: params.lat },
        regionCode: spatialMatch.resolvedRegion?.code ?? null,
        zoneCode: spatialMatch.containingZone?.code ?? null,
        woredaCode: spatialMatch.nearestTown?.code ?? null,
        isDemonstration: false,
        notes: params.notes ?? null,
      })
      .returning();

    return {
      farm: inserted[0],
      resolvedAdmin: {
        region: spatialMatch.resolvedRegion?.name ?? null,
        zone: spatialMatch.containingZone?.name ?? null,
        nearestTown: spatialMatch.nearestTown?.name ?? null,
        nearestTownDistanceKm: spatialMatch.nearestTown?.distance_km ?? null,
      },
    };
  } catch (error) {
    console.error('Failed to save farm location:', error);
    throw new Error('Failed to save farm location in PostGIS.', { cause: error });
  }
}

export async function deleteFarmLocation(farmId: number, uid: string) {
  await ensureSpatialSeeded();
  try {
    const ownerCheck = await db
      .select({
        id: farmLocations.id,
        isDemonstration: farmLocations.isDemonstration,
        ownerUid: users.uid,
      })
      .from(farmLocations)
      .innerJoin(users, eq(farmLocations.userId, users.id))
      .where(eq(farmLocations.id, farmId));

    if (ownerCheck.length === 0) {
      return { deleted: false, reason: 'Farm location not found.' };
    }
    if (ownerCheck[0].isDemonstration || ownerCheck[0].ownerUid !== uid) {
      return { deleted: false, reason: 'You can only delete your own saved farm locations.' };
    }

    await db.delete(farmLocations).where(eq(farmLocations.id, farmId));
    return { deleted: true };
  } catch (error) {
    console.error('Failed to delete farm location:', error);
    throw new Error('Failed to delete farm location.', { cause: error });
  }
}

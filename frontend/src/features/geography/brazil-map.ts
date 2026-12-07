import { z } from "zod";
import { echarts } from "../../platform/EChart";
import brazilGeoJson from "./br-states.geo.json";

const RingSchema = z.array(z.tuple([z.number(), z.number()]));
const BrazilGeoSchema = z.object({
  features: z.array(
    z.object({
      properties: z.object({ name: z.string() }),
      geometry: z.discriminatedUnion("type", [
        z.object({ type: z.literal("Polygon"), coordinates: z.array(RingSchema) }),
        z.object({ type: z.literal("MultiPolygon"), coordinates: z.array(z.array(RingSchema)) }),
      ]),
    }),
  ),
});

const PARSED_GEO = BrazilGeoSchema.parse(brazilGeoJson);

export const BRAZIL_STATE_CODES: readonly string[] = PARSED_GEO.features.map((f) => f.properties.name);

export const STATE_CENTROIDS: ReadonlyMap<string, [number, number]> = new Map(
  PARSED_GEO.features.map((f) => {
    const rings = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates.flat() : f.geometry.coordinates;
    const points = rings.flat();
    let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
    for (const [lon, lat] of points) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    return [f.properties.name, [(minLon + maxLon) / 2, (minLat + maxLat) / 2]];
  }),
);

let registered = false;

// registers the brazil states geojson with echarts once
export function ensureBrazilMap(): void {
  if (registered) return;
  echarts.registerMap("brazil", brazilGeoJson as Parameters<typeof echarts.registerMap>[1]);
  registered = true;
}

import type { IndustrialZone } from "@/types/partpulse";

const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

export function formatZoneLabel(zone: IndustrialZone): string {
  switch (zone) {
    case "HINGNA_MIDC":
      return "Hingna MIDC";
    case "BUTIBORI_MIDC":
      return "Butibori MIDC";
    case "MIHAN":
      return "MIHAN SEZ";
  }
}

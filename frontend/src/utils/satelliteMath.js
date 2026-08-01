// src/utils/satelliteMath.js
import * as satellite from 'satellite.js';

export const EARTH_RADIUS_UI = 5;
export const EARTH_RADIUS_KM = 6371;

// 1. Compute Geodetic position and speed from TLEs in real-time
export function propagateSatellite(tle1, tle2, date = new Date()) {
  try {
    const satrec = satellite.twoline2satrec(tle1, tle2);
    const positionAndVelocity = satellite.propagate(satrec, date);
    
    const positionEci = positionAndVelocity.position;
    const velocityEci = positionAndVelocity.velocity;

    if (!positionEci || !velocityEci) return null;

    const gmst = satellite.gstime(date);
    const positionGd = satellite.eciToGeodetic(positionEci, gmst);

    const latDeg = satellite.degreesLat(positionGd.latitude);
    const lonDeg = satellite.degreesLong(positionGd.longitude);
    const altKm = positionGd.height;

    // Calculate real speed in km/s from the state vectors
    const speedKms = Math.sqrt(
      velocityEci.x ** 2 + 
      velocityEci.y ** 2 + 
      velocityEci.z ** 2
    );

    return {
      latDeg,
      lonDeg,
      altKm,
      speedKms,
      positionEci
    };
  } catch (err) {
    return null;
  }
}

// 2. Map Geodetic coordinates (Lat, Lon, Alt) to 3D Cartesian Coordinate System (X, Y, Z)
export function getCartesianCoords(latDeg, lonDeg, altKm) {
  const latRad = (latDeg * Math.PI) / 180;
  const lonRad = (lonDeg * Math.PI) / 180;

  // Scale the satellite height slightly relative to Earth radius to make orbits stand out in UI
  const r = EARTH_RADIUS_UI + (altKm / EARTH_RADIUS_KM) * EARTH_RADIUS_UI * 1.15;

  const x = -r * Math.cos(latRad) * Math.cos(lonRad);
  const y = r * Math.sin(latRad);
  const z = r * Math.cos(latRad) * Math.sin(lonRad);

  return { x, y, z };
}

// 3. Compute local tracking coordinates (Azimuth, Elevation, Range) relative to a Ground Observer
export function getLookAngles(tle1, tle2, observerLat, observerLon, observerAltMeters = 100, date = new Date()) {
  try {
    const satrec = satellite.twoline2satrec(tle1, tle2);
    const positionAndVelocity = satellite.propagate(satrec, date);
    const positionEci = positionAndVelocity.position;

    if (!positionEci) return null;

    const gmst = satellite.gstime(date);
    
    const observerGd = {
      latitude: (observerLat * Math.PI) / 180,
      longitude: (observerLon * Math.PI) / 180,
      height: observerAltMeters / 1000 // Convert meters to km
    };

    const positionEcf = satellite.eciToEcf(positionEci, gmst);
    const lookAngles = satellite.ecfToLookAngles(observerGd, positionEcf);

    const azimuth = satellite.radiansToDegrees(lookAngles.azimuth);
    const elevation = satellite.radiansToDegrees(lookAngles.elevation);
    const rangeKm = lookAngles.rangeSat;

    return {
      azimuth: Math.round(azimuth * 10) / 10,
      elevation: Math.round(elevation * 10) / 10,
      rangeKm: Math.round(rangeKm),
      visible: elevation > 0 
    };
  } catch (err) {
    return null;
  }
}

// 4. Generate future orbital path points for drawing orbit line geometries
export function generateOrbitPath(tle1, tle2, pointsCount = 90) {
  const points = [];
  const satrec = satellite.twoline2satrec(tle1, tle2);
  const periodMinutes = (2 * Math.PI) / (satrec.no * 60); 
  const timeStep = periodMinutes / pointsCount;

  const now = new Date();

  for (let i = 0; i <= pointsCount; i++) {
    const checkTime = new Date(now.getTime() + i * timeStep * 60 * 1000);
    const positionAndVelocity = satellite.propagate(satrec, checkTime);
    const positionEci = positionAndVelocity.position;

    if (positionEci) {
      const gmst = satellite.gstime(checkTime);
      const positionGd = satellite.eciToGeodetic(positionEci, gmst);
      const lat = satellite.degreesLat(positionGd.latitude);
      const lon = satellite.degreesLong(positionGd.longitude);
      const alt = positionGd.height;

      const { x, y, z } = getCartesianCoords(lat, lon, alt);
      points.push([x, y, z]);
    }
  }
  return points;
}
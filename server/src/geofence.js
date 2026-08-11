const EARTH_RADIUS_METERS = 6371000;
export const MAX_ACCEPTABLE_ACCURACY_METERS = 100;

export function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export const distanceMeters = haversineDistanceMeters;

export function isValidCoordinate(latitude, longitude) {
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return false;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (latitude < -90 || latitude > 90) return false;
  if (longitude < -180 || longitude > 180) return false;
  return true;
}

export function isAccuracyAcceptable(accuracyMeters) {
  if (typeof accuracyMeters !== 'number' || !Number.isFinite(accuracyMeters)) return false;
  return accuracyMeters <= MAX_ACCEPTABLE_ACCURACY_METERS;
}

export function evaluateGeofence(arg1, arg2, arg3, arg4) {
  let geofences = [];
  let latitude = null;
  let longitude = null;
  let accuracyMeters = 10;
  let permissionDenied = false;
  let attendancePolicy = 'office';

  if (Array.isArray(arg1)) {
    // Positional signature: evaluateGeofence(geofences, lat, lng, accuracy)
    geofences = arg1;
    latitude = arg2;
    longitude = arg3;
    accuracyMeters = arg4;
    permissionDenied = (latitude === null && longitude === null);
  } else if (typeof arg1 === 'object' && arg1 !== null) {
    // Named object signature
    geofences = arg1.geofences || [];
    latitude = arg1.latitude;
    longitude = arg1.longitude;
    accuracyMeters = arg1.accuracyMeters;
    permissionDenied = !!arg1.permissionDenied;
    attendancePolicy = arg1.attendancePolicy || 'office';
  }

  // 1. Remote workers are always exempt
  if (attendancePolicy === 'remote') {
    return {
      allowed: true,
      inGeofence: true,
      reason: 'remote_exempt',
      closestDistanceMeters: 0,
      matchedGeofence: null,
    };
  }

  // 2. Explicit permission-denied fallback
  if (permissionDenied || (latitude === null && longitude === null)) {
    return {
      allowed: true,
      inGeofence: false,
      permissionDenied: true,
      reason: 'permission_denied_recorded',
      closestDistanceMeters: null,
      matchedGeofence: null,
    };
  }

  // 3. Coordinate validation
  if (!isValidCoordinate(latitude, longitude)) {
    return {
      allowed: false,
      inGeofence: false,
      invalid: true,
      reason: 'invalid_coordinates',
      closestDistanceMeters: null,
      matchedGeofence: null,
    };
  }

  // 4. GPS accuracy check
  if (!isAccuracyAcceptable(accuracyMeters)) {
    return {
      allowed: false,
      inGeofence: false,
      accuracyRejected: true,
      reason: 'gps_accuracy_too_low',
      message: `GPS accuracy (${accuracyMeters}m) exceeds maximum allowable threshold (${MAX_ACCEPTABLE_ACCURACY_METERS}m).`,
      closestDistanceMeters: null,
      matchedGeofence: null,
    };
  }

  // 5. If no geofences configured
  if (!geofences || geofences.length === 0) {
    return {
      allowed: true,
      inGeofence: true,
      reason: 'no_geofences_configured',
      closestDistanceMeters: 0,
      matchedGeofence: null,
    };
  }

  // 6. Test distance against all active location geofences
  let minDistance = Infinity;
  let matchedFence = null;

  for (const fence of geofences) {
    if (fence.status === 'inactive') continue;
    const fenceLat = fence.latitude ?? fence.lat;
    const fenceLng = fence.longitude ?? fence.lng;
    const dist = haversineDistanceMeters(latitude, longitude, fenceLat, fenceLng);
    if (dist < minDistance) {
      minDistance = dist;
    }
    const radius = fence.geofenceRadiusMeters || fence.radius_meters || fence.radiusMeters || 300;
    if (dist <= radius) {
      matchedFence = fence;
      break;
    }
  }

  const inGeofence = matchedFence !== null;

  if (attendancePolicy === 'office') {
    return {
      allowed: inGeofence,
      inGeofence,
      reason: inGeofence ? 'inside_geofence' : 'outside_geofence',
      closestDistanceMeters: Math.round(minDistance),
      matchedGeofence: matchedFence ? { name: matchedFence.name, code: matchedFence.code } : null,
    };
  }

  return {
    allowed: true,
    inGeofence,
    reason: inGeofence ? 'hybrid_in_geofence' : 'hybrid_out_geofence',
    closestDistanceMeters: Math.round(minDistance),
    matchedGeofence: matchedFence ? { name: matchedFence.name, code: matchedFence.code } : null,
  };
}

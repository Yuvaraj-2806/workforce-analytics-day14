import { describe, it, expect } from 'vitest';
import { distanceMeters, isValidCoordinate, evaluateGeofence, isAccuracyAcceptable, MAX_ACCEPTABLE_ACCURACY_METERS } from '../src/geofence.js';

const hq = { id: 'geo-hq', latitude: 37.7749, longitude: -122.4194, radius_meters: 200 };

describe('isValidCoordinate', () => {
  it('accepts valid coordinates', () => {
    expect(isValidCoordinate(37.7749, -122.4194)).toBe(true);
  });
  it('rejects out-of-range latitude/longitude', () => {
    expect(isValidCoordinate(999, -122.4194)).toBe(false);
    expect(isValidCoordinate(37.7749, -999)).toBe(false);
  });
  it('rejects non-numeric input', () => {
    expect(isValidCoordinate('abc', -122.4194)).toBe(false);
  });
});

describe('evaluateGeofence', () => {
  it('reports inGeofence=true when within radius', () => {
    const r = evaluateGeofence([hq], 37.7749, -122.4194, 10);
    expect(r.inGeofence).toBe(true);
  });

  it('reports inGeofence=false when far outside radius', () => {
    const r = evaluateGeofence([hq], 40.7128, -74.006, 10); // NYC vs SF
    expect(r.inGeofence).toBe(false);
  });

  it('sets permissionDenied when coordinates are missing', () => {
    const r = evaluateGeofence([hq], null, null, null);
    expect(r.permissionDenied).toBe(true);
    expect(r.inGeofence).toBe(false);
  });

  it('flags invalid coordinates without crashing', () => {
    const r = evaluateGeofence([hq], 999, 999, 10);
    expect(r.invalid).toBe(true);
  });

  it('flags a reading as accuracyRejected when accuracy is unacceptably poor', () => {
    const r = evaluateGeofence([hq], 37.7749, -122.4194, MAX_ACCEPTABLE_ACCURACY_METERS + 50);
    expect(r.accuracyRejected).toBe(true);
    expect(r.inGeofence).toBe(false);
  });

  it('flags a reading as accuracyRejected when accuracy is missing entirely', () => {
    const r = evaluateGeofence([hq], 37.7749, -122.4194, undefined);
    expect(r.accuracyRejected).toBe(true);
  });

  it('accepts a reading at or under the accuracy threshold', () => {
    const r = evaluateGeofence([hq], 37.7749, -122.4194, MAX_ACCEPTABLE_ACCURACY_METERS);
    expect(r.accuracyRejected).toBeUndefined();
    expect(r.inGeofence).toBe(true);
  });
});

describe('isAccuracyAcceptable', () => {
  it('accepts accuracy values within the threshold', () => {
    expect(isAccuracyAcceptable(10)).toBe(true);
    expect(isAccuracyAcceptable(MAX_ACCEPTABLE_ACCURACY_METERS)).toBe(true);
  });
  it('rejects accuracy values beyond the threshold', () => {
    expect(isAccuracyAcceptable(MAX_ACCEPTABLE_ACCURACY_METERS + 1)).toBe(false);
  });
  it('rejects missing or non-numeric accuracy', () => {
    expect(isAccuracyAcceptable(undefined)).toBe(false);
    expect(isAccuracyAcceptable(null)).toBe(false);
    expect(isAccuracyAcceptable('bad')).toBe(false);
  });
});

describe('distanceMeters', () => {
  it('returns 0 for identical points', () => {
    expect(distanceMeters(1, 1, 1, 1)).toBeCloseTo(0, 3);
  });
});

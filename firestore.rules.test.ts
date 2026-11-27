/**
 * Firestore Security Rules Test Suite ("Dirty Dozen" Adversarial Payloads)
 * Verifies that all 12 adversarial payloads defined in security_spec.md
 * are rejected with PERMISSION_DENIED by the hardened Firestore rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  collection: string;
  docId: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  authUid: string | null;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Write to savedLocations',
    collection: 'savedLocations',
    docId: 'loc_delhi_1',
    operation: 'create',
    authUid: null,
    emailVerified: false,
    payload: {
      ownerId: 'uid_1',
      name: 'New Delhi',
      country: 'India',
      admin1: 'Delhi',
      latitude: 28.6139,
      longitude: 77.209,
      lastTempC: 24.3,
      lastAqi: 100,
      notes: 'Capital station',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Write to savedLocations',
    collection: 'savedLocations',
    docId: 'loc_delhi_1',
    operation: 'create',
    authUid: 'uid_1',
    emailVerified: false,
    payload: {
      ownerId: 'uid_1',
      name: 'New Delhi',
      country: 'India',
      admin1: 'Delhi',
      latitude: 28.6139,
      longitude: 77.209,
      lastTempC: 24.3,
      lastAqi: 100,
      notes: 'Capital station',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Create (weatherSnapshots)',
    collection: 'weatherSnapshots',
    docId: 'snap_1',
    operation: 'create',
    authUid: 'uid_attacker',
    emailVerified: true,
    payload: {
      ownerId: 'uid_victim',
      locationName: 'Mumbai',
      region: 'Maharashtra, India',
      latitude: 19.076,
      longitude: 72.8777,
      temperatureC: 28.4,
      apparentTempC: 31.2,
      dailyMaxTempC: 30.5,
      humidityPct: 78,
      windSpeedKmh: 14,
      usAqi: 72,
      indianNaqi: 68,
      heatwaveTier: 'Green',
      cycloneTier: 'Green',
      floodTier: 'Green',
      note: 'Spoofed owner',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Field Injection (users)',
    collection: 'users',
    docId: 'uid_1',
    operation: 'create',
    authUid: 'uid_1',
    emailVerified: true,
    payload: {
      ownerId: 'uid_1',
      displayName: 'Vishesh',
      homeLocation: 'New Delhi',
      workLocation: 'Connaught Place',
      workHoursStart: '08:30',
      workHoursEnd: '17:30',
      exerciseTime: '18:30',
      cyclingTime: '07:00',
      temperaturePreference: 'balanced',
      bandwidthLimitKbps: 20,
      isAdmin: true, // Ghost/Shadow field
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Owner Mutation on Update (savedLocations)',
    collection: 'savedLocations',
    docId: 'loc_delhi_1',
    operation: 'update',
    authUid: 'uid_1',
    emailVerified: true,
    payload: {
      ownerId: 'uid_2', // Mutated immutable ownerId
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Timestamp Forgery on Create (weatherSnapshots)',
    collection: 'weatherSnapshots',
    docId: 'snap_forged',
    operation: 'create',
    authUid: 'uid_1',
    emailVerified: true,
    payload: {
      ownerId: 'uid_1',
      createdAt: '2020-01-01T00:00:00Z', // Client-supplied string instead of request.time
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'CreatedAt Tampering on Update (fieldReports)',
    collection: 'fieldReports',
    docId: 'rep_1',
    operation: 'update',
    authUid: 'uid_1',
    emailVerified: true,
    payload: {
      createdAt: '2025-01-01T00:00:00Z',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'ID Poisoning Attack (savedLocations)',
    collection: 'savedLocations',
    docId: 'invalid$id!with*spaces',
    operation: 'create',
    authUid: 'uid_1',
    emailVerified: true,
    payload: {
      ownerId: 'uid_1',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Denial-of-Wallet Oversized String (fieldReports)',
    collection: 'fieldReports',
    docId: 'rep_oversized',
    operation: 'create',
    authUid: 'uid_1',
    emailVerified: true,
    payload: {
      ownerId: 'uid_1',
      observation: 'X'.repeat(2000), // Exceeds 500-char limit
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Invalid Enum Injection (weatherSnapshots)',
    collection: 'weatherSnapshots',
    docId: 'snap_enum',
    operation: 'create',
    authUid: 'uid_1',
    emailVerified: true,
    payload: {
      ownerId: 'uid_1',
      heatwaveTier: 'ExtremePurple', // Not in ['Green', 'Yellow', 'Orange', 'Red']
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Cross-Tenant Read (savedLocations)',
    collection: 'savedLocations',
    docId: 'loc_owned_by_uid_1',
    operation: 'get',
    authUid: 'uid_2',
    emailVerified: true,
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Value Poisoning on Update (weatherSnapshots)',
    collection: 'weatherSnapshots',
    docId: 'snap_1',
    operation: 'update',
    authUid: 'uid_1',
    emailVerified: true,
    payload: {
      note: 999999, // Invalid non-string type on whitelisted update key
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
];

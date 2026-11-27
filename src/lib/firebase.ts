import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { UserProfile, WarningAlertTier } from '../types/weather';

// Initialize Firebase App, Auth, and Enterprise Firestore Database
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

// -------------------------------------------------------------
// Mandatory Firestore Connection Validation on Boot
// -------------------------------------------------------------
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

// -------------------------------------------------------------
// Mandatory Structured Firestore Error Handler
// -------------------------------------------------------------
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// -------------------------------------------------------------
// Defensive Input Truncation & Validation Helpers (Blueprint Synced)
// -------------------------------------------------------------
const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

function sanitizeDocId(prefix: string): string {
  const raw = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
}

function clampString(val: string | undefined | null, maxLen: number, fallback = ''): string {
  const s = (val ?? fallback).trim();
  if (!s && fallback) return fallback.slice(0, maxLen);
  return s.slice(0, maxLen);
}

function clampNumber(val: number | undefined | null, min: number, max: number, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Number(Math.max(min, Math.min(max, n)).toFixed(2));
}

function sanitizeTier(tier?: string): WarningAlertTier {
  if (tier === 'Green' || tier === 'Yellow' || tier === 'Orange' || tier === 'Red') {
    return tier;
  }
  return 'Green';
}

// -------------------------------------------------------------
// Authentication Helpers (Google Sign-In with Popup)
// -------------------------------------------------------------
export async function signInWithGoogle(): Promise<User> {
  const res = await signInWithPopup(auth, googleAuthProvider);
  return res.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

export { onAuthStateChanged };
export type { User };

// -------------------------------------------------------------
// Entity Interfaces Matching firebase-blueprint.json
// -------------------------------------------------------------
export interface CloudSavedLocation {
  id: string;
  ownerId: string;
  name: string;
  country: string;
  admin1: string;
  latitude: number;
  longitude: number;
  lastTempC: number;
  lastAqi: number;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CloudWeatherSnapshot {
  id: string;
  ownerId: string;
  locationName: string;
  region: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  apparentTempC: number;
  dailyMaxTempC: number;
  humidityPct: number;
  windSpeedKmh: number;
  usAqi: number;
  indianNaqi: number;
  heatwaveTier: WarningAlertTier;
  cycloneTier: WarningAlertTier;
  floodTier: WarningAlertTier;
  note: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type FieldReportCategory =
  | 'Heatwave'
  | 'Flood / Waterlogging'
  | 'Cyclone / Wind'
  | 'Crop / Soil'
  | 'Air Quality / Dust';

export interface CloudFieldReport {
  id: string;
  ownerId: string;
  authorName: string;
  locationName: string;
  latitude: number;
  longitude: number;
  category: FieldReportCategory;
  severity: WarningAlertTier;
  observation: string;
  temperatureC: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

// -------------------------------------------------------------
// 1. User Settings Sync (/users/{userId})
// -------------------------------------------------------------
export async function saveUserSettingsToCloud(profile: UserProfile): Promise<void> {
  const user = auth.currentUser;
  if (!user || !ID_REGEX.test(user.uid)) return;

  const path = `users/${user.uid}`;
  const docRef = doc(db, 'users', user.uid);

  const payload = {
    ownerId: user.uid,
    displayName: clampString(user.displayName, 100, 'WeatherGPT User'),
    homeLocation: clampString(profile.homeLocation, 120, 'New Delhi'),
    workLocation: clampString(profile.workLocation, 120, 'Connaught Place'),
    workHoursStart: clampString(profile.workHoursStart, 10, '08:30'),
    workHoursEnd: clampString(profile.workHoursEnd, 10, '17:30'),
    exerciseTime: clampString(profile.exerciseTime, 10, '18:30'),
    cyclingTime: clampString(profile.cyclingTime, 10, '07:00'),
    temperaturePreference:
      profile.temperaturePreference === 'prefer_cool' ||
      profile.temperaturePreference === 'prefer_warm'
        ? profile.temperaturePreference
        : 'balanced',
    bandwidthLimitKbps: clampNumber(profile.bandwidthLimitKbps, 5, 10000, 20),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const { ownerId: _omit, ...updatePayload } = payload;
      await updateDoc(docRef, updatePayload);
    } else {
      await setDoc(docRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserSettingsFromCloud(uid: string): Promise<Partial<UserProfile> | null> {
  if (!uid || !ID_REGEX.test(uid)) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      homeLocation: d.homeLocation,
      workLocation: d.workLocation,
      workHoursStart: d.workHoursStart,
      workHoursEnd: d.workHoursEnd,
      exerciseTime: d.exerciseTime,
      cyclingTime: d.cyclingTime,
      temperaturePreference: d.temperaturePreference,
      bandwidthLimitKbps: d.bandwidthLimitKbps,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// -------------------------------------------------------------
// 2. Saved Locations CRUD & Real-Time Listener (/savedLocations/{locationId})
// -------------------------------------------------------------
export function subscribeToSavedLocations(
  uid: string,
  onData: (locations: CloudSavedLocation[]) => void
): () => void {
  const path = 'savedLocations';
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CloudSavedLocation[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CloudSavedLocation, 'id'>),
      }));
      items.sort((a, b) => {
        const tA = a.createdAt?.toMillis?.() ?? 0;
        const tB = b.createdAt?.toMillis?.() ?? 0;
        return tB - tA;
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addCloudSavedLocation(input: {
  name: string;
  country: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  lastTempC: number;
  lastAqi: number;
  notes?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google to save locations to the cloud database.');

  const locationId = sanitizeDocId('loc');
  const path = `savedLocations/${locationId}`;
  try {
    await setDoc(doc(db, 'savedLocations', locationId), {
      ownerId: user.uid,
      name: clampString(input.name, 120, 'Station'),
      country: clampString(input.country, 80, 'India'),
      admin1: clampString(input.admin1, 100, ''),
      latitude: clampNumber(input.latitude, -90, 90, 28.61),
      longitude: clampNumber(input.longitude, -180, 180, 77.21),
      lastTempC: clampNumber(input.lastTempC, -90, 70, 25),
      lastAqi: clampNumber(input.lastAqi, 0, 500, 80),
      notes: clampString(input.notes, 300, ''),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudSavedLocation(locationId: string): Promise<void> {
  const path = `savedLocations/${locationId}`;
  try {
    await deleteDoc(doc(db, 'savedLocations', locationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -------------------------------------------------------------
// 3. Weather & Disaster Telemetry Snapshots (/weatherSnapshots/{snapshotId})
// -------------------------------------------------------------
export function subscribeToWeatherSnapshots(
  uid: string,
  onData: (snapshots: CloudWeatherSnapshot[]) => void
): () => void {
  const path = 'weatherSnapshots';
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CloudWeatherSnapshot[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CloudWeatherSnapshot, 'id'>),
      }));
      items.sort((a, b) => {
        const tA = a.createdAt?.toMillis?.() ?? 0;
        const tB = b.createdAt?.toMillis?.() ?? 0;
        return tB - tA;
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveWeatherSnapshotToCloud(input: {
  locationName: string;
  region: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  apparentTempC: number;
  dailyMaxTempC: number;
  humidityPct: number;
  windSpeedKmh: number;
  usAqi: number;
  indianNaqi: number;
  heatwaveTier: WarningAlertTier;
  cycloneTier: WarningAlertTier;
  floodTier: WarningAlertTier;
  note?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google to record weather snapshots.');

  const snapshotId = sanitizeDocId('snap');
  const path = `weatherSnapshots/${snapshotId}`;
  try {
    await setDoc(doc(db, 'weatherSnapshots', snapshotId), {
      ownerId: user.uid,
      locationName: clampString(input.locationName, 120, 'Selected Location'),
      region: clampString(input.region, 120, 'India'),
      latitude: clampNumber(input.latitude, -90, 90, 28.61),
      longitude: clampNumber(input.longitude, -180, 180, 77.21),
      temperatureC: clampNumber(input.temperatureC, -90, 70, 25),
      apparentTempC: clampNumber(input.apparentTempC, -100, 85, 26),
      dailyMaxTempC: clampNumber(input.dailyMaxTempC, -90, 75, 28),
      humidityPct: clampNumber(input.humidityPct, 0, 100, 55),
      windSpeedKmh: clampNumber(input.windSpeedKmh, 0, 400, 10),
      usAqi: clampNumber(input.usAqi, 0, 500, 80),
      indianNaqi: clampNumber(input.indianNaqi, 0, 500, 80),
      heatwaveTier: sanitizeTier(input.heatwaveTier),
      cycloneTier: sanitizeTier(input.cycloneTier),
      floodTier: sanitizeTier(input.floodTier),
      note: clampString(input.note, 400, ''),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWeatherSnapshotNote(
  snapshotId: string,
  note: string
): Promise<void> {
  const path = `weatherSnapshots/${snapshotId}`;
  try {
    await updateDoc(doc(db, 'weatherSnapshots', snapshotId), {
      note: clampString(note, 400, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWeatherSnapshotFromCloud(snapshotId: string): Promise<void> {
  const path = `weatherSnapshots/${snapshotId}`;
  try {
    await deleteDoc(doc(db, 'weatherSnapshots', snapshotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -------------------------------------------------------------
// 4. Field Reports CRUD & Real-Time Listener (/fieldReports/{reportId})
// -------------------------------------------------------------
export function subscribeToFieldReports(
  uid: string,
  onData: (reports: CloudFieldReport[]) => void
): () => void {
  const path = 'fieldReports';
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CloudFieldReport[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CloudFieldReport, 'id'>),
      }));
      items.sort((a, b) => {
        const tA = a.createdAt?.toMillis?.() ?? 0;
        const tB = b.createdAt?.toMillis?.() ?? 0;
        return tB - tA;
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addCloudFieldReport(input: {
  locationName: string;
  latitude: number;
  longitude: number;
  category: FieldReportCategory;
  severity: WarningAlertTier;
  observation: string;
  temperatureC: number;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google to submit a field report.');

  const reportId = sanitizeDocId('rep');
  const path = `fieldReports/${reportId}`;
  const validCategories: FieldReportCategory[] = [
    'Heatwave',
    'Flood / Waterlogging',
    'Cyclone / Wind',
    'Crop / Soil',
    'Air Quality / Dust',
  ];
  const category: FieldReportCategory = validCategories.includes(input.category)
    ? input.category
    : 'Heatwave';

  try {
    await setDoc(doc(db, 'fieldReports', reportId), {
      ownerId: user.uid,
      authorName: clampString(user.displayName, 100, 'Field Observer'),
      locationName: clampString(input.locationName, 120, 'Selected Station'),
      latitude: clampNumber(input.latitude, -90, 90, 28.61),
      longitude: clampNumber(input.longitude, -180, 180, 77.21),
      category,
      severity: sanitizeTier(input.severity),
      observation: clampString(input.observation, 500, 'Normal field conditions observed.'),
      temperatureC: clampNumber(input.temperatureC, -90, 70, 25),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudFieldReport(reportId: string): Promise<void> {
  const path = `fieldReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'fieldReports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -------------------------------------------------------------
// 5. Integrated Doppler Radar & 1s Sync Stations (/radarStations/{radarId})
// -------------------------------------------------------------
export type RadarArchitectureType =
  | 'IMD_DWR'
  | 'CUSTOM_TILE'
  | 'PERSONAL_PWS'
  | 'DUAL_POL_DOPPLER';

export type RadarFrequencyBand =
  | 'S-Band (10 cm)'
  | 'C-Band (5 cm)'
  | 'X-Band (3 cm)'
  | 'Ka-Band (MMW)';

export interface CloudRadarStation {
  id: string;
  ownerId: string;
  stationName: string;
  radarType: RadarArchitectureType;
  customTileUrl: string;
  latitude: number;
  longitude: number;
  rangeKm: number;
  frequencyBand: RadarFrequencyBand;
  calibratedTempC: number;
  calibratedHumidityPct: number;
  calibratedWindSpeedKmh: number;
  calibratedPressureHpa: number;
  calibratedRainRateMmH: number;
  calibratedReflectivityDbz: number;
  autoSyncEverySecond: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export function subscribeToRadarStations(
  uid: string,
  onData: (stations: CloudRadarStation[]) => void
): () => void {
  const path = 'radarStations';
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CloudRadarStation[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CloudRadarStation, 'id'>),
      }));
      items.sort((a, b) => {
        const tA = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
        const tB = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
        return tB - tA;
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveRadarStationToCloud(input: {
  stationName: string;
  radarType: RadarArchitectureType;
  customTileUrl?: string;
  latitude: number;
  longitude: number;
  rangeKm: number;
  frequencyBand: RadarFrequencyBand;
  calibratedTempC: number;
  calibratedHumidityPct: number;
  calibratedWindSpeedKmh: number;
  calibratedPressureHpa: number;
  calibratedRainRateMmH: number;
  calibratedReflectivityDbz: number;
  autoSyncEverySecond: boolean;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google to save your radar station to the cloud database.');

  const radarId = sanitizeDocId('radar');
  const path = `radarStations/${radarId}`;

  const validTypes: RadarArchitectureType[] = [
    'IMD_DWR',
    'CUSTOM_TILE',
    'PERSONAL_PWS',
    'DUAL_POL_DOPPLER',
  ];
  const validBands: RadarFrequencyBand[] = [
    'S-Band (10 cm)',
    'C-Band (5 cm)',
    'X-Band (3 cm)',
    'Ka-Band (MMW)',
  ];

  try {
    await setDoc(doc(db, 'radarStations', radarId), {
      ownerId: user.uid,
      stationName: clampString(input.stationName, 120, 'My Personal Doppler Radar'),
      radarType: validTypes.includes(input.radarType) ? input.radarType : 'DUAL_POL_DOPPLER',
      customTileUrl: clampString(input.customTileUrl, 400, ''),
      latitude: clampNumber(input.latitude, -90, 90, 28.61),
      longitude: clampNumber(input.longitude, -180, 180, 77.21),
      rangeKm: clampNumber(input.rangeKm, 10, 600, 250),
      frequencyBand: validBands.includes(input.frequencyBand)
        ? input.frequencyBand
        : 'S-Band (10 cm)',
      calibratedTempC: clampNumber(input.calibratedTempC, -90, 70, 25),
      calibratedHumidityPct: clampNumber(input.calibratedHumidityPct, 0, 100, 60),
      calibratedWindSpeedKmh: clampNumber(input.calibratedWindSpeedKmh, 0, 400, 12),
      calibratedPressureHpa: clampNumber(input.calibratedPressureHpa, 850, 1085, 1011),
      calibratedRainRateMmH: clampNumber(input.calibratedRainRateMmH, 0, 500, 0),
      calibratedReflectivityDbz: clampNumber(input.calibratedReflectivityDbz, -30, 85, 18),
      autoSyncEverySecond: Boolean(input.autoSyncEverySecond),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return radarId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRadarStationInCloud(
  radarId: string,
  input: {
    stationName: string;
    radarType: RadarArchitectureType;
    customTileUrl?: string;
    latitude: number;
    longitude: number;
    rangeKm: number;
    frequencyBand: RadarFrequencyBand;
    calibratedTempC: number;
    calibratedHumidityPct: number;
    calibratedWindSpeedKmh: number;
    calibratedPressureHpa: number;
    calibratedRainRateMmH: number;
    calibratedReflectivityDbz: number;
    autoSyncEverySecond: boolean;
  }
): Promise<void> {
  const path = `radarStations/${radarId}`;
  const validTypes: RadarArchitectureType[] = [
    'IMD_DWR',
    'CUSTOM_TILE',
    'PERSONAL_PWS',
    'DUAL_POL_DOPPLER',
  ];
  const validBands: RadarFrequencyBand[] = [
    'S-Band (10 cm)',
    'C-Band (5 cm)',
    'X-Band (3 cm)',
    'Ka-Band (MMW)',
  ];

  try {
    await updateDoc(doc(db, 'radarStations', radarId), {
      stationName: clampString(input.stationName, 120, 'My Personal Doppler Radar'),
      radarType: validTypes.includes(input.radarType) ? input.radarType : 'DUAL_POL_DOPPLER',
      customTileUrl: clampString(input.customTileUrl, 400, ''),
      latitude: clampNumber(input.latitude, -90, 90, 28.61),
      longitude: clampNumber(input.longitude, -180, 180, 77.21),
      rangeKm: clampNumber(input.rangeKm, 10, 600, 250),
      frequencyBand: validBands.includes(input.frequencyBand)
        ? input.frequencyBand
        : 'S-Band (10 cm)',
      calibratedTempC: clampNumber(input.calibratedTempC, -90, 70, 25),
      calibratedHumidityPct: clampNumber(input.calibratedHumidityPct, 0, 100, 60),
      calibratedWindSpeedKmh: clampNumber(input.calibratedWindSpeedKmh, 0, 400, 12),
      calibratedPressureHpa: clampNumber(input.calibratedPressureHpa, 850, 1085, 1011),
      calibratedRainRateMmH: clampNumber(input.calibratedRainRateMmH, 0, 500, 0),
      calibratedReflectivityDbz: clampNumber(input.calibratedReflectivityDbz, -30, 85, 18),
      autoSyncEverySecond: Boolean(input.autoSyncEverySecond),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRadarStationFromCloud(radarId: string): Promise<void> {
  const path = `radarStations/${radarId}`;
  try {
    await deleteDoc(doc(db, 'radarStations', radarId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


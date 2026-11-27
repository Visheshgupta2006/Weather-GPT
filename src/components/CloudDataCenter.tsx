import React, { useState } from 'react';
import {
  Database,
  Cloud,
  Bookmark,
  Camera,
  FileText,
  Trash2,
  Plus,
  MapPin,
  Thermometer,
  Wind,
  Droplets,
  Activity,
  ShieldCheck,
  LogIn,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  Edit3,
  Save,
  X,
  RefreshCw,
} from 'lucide-react';
import { WeatherData, LocationInfo, UserProfile, WarningAlertTier } from '../types/weather';
import {
  User,
  CloudSavedLocation,
  CloudWeatherSnapshot,
  CloudFieldReport,
  FieldReportCategory,
  signInWithGoogle,
  signOutUser,
  addCloudSavedLocation,
  deleteCloudSavedLocation,
  saveWeatherSnapshotToCloud,
  updateWeatherSnapshotNote,
  deleteWeatherSnapshotFromCloud,
  addCloudFieldReport,
  deleteCloudFieldReport,
  saveUserSettingsToCloud,
} from '../lib/firebase';
import { classifyAccurateThermalTier } from './HeatMapCenter';

interface CloudDataCenterProps {
  weatherData: WeatherData;
  userProfile: UserProfile;
  currentUser: User | null;
  savedLocations: CloudSavedLocation[];
  snapshots: CloudWeatherSnapshot[];
  fieldReports: CloudFieldReport[];
  onSelectCoordinate?: (loc: LocationInfo) => void;
  compact?: boolean;
  onOpenFullSection?: () => void;
}

const TIER_BADGES: Record<WarningAlertTier, string> = {
  Green: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35',
  Yellow: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  Orange: 'bg-orange-500/25 text-orange-300 border-orange-500/45',
  Red: 'bg-rose-500/25 text-rose-300 border-rose-500/50',
};

export const CloudDataCenter: React.FC<CloudDataCenterProps> = ({
  weatherData,
  userProfile,
  currentUser,
  savedLocations,
  snapshots,
  fieldReports,
  onSelectCoordinate,
  compact = false,
  onOpenFullSection,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'snapshots' | 'locations' | 'reports'>('snapshots');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Form states
  const [snapshotNote, setSnapshotNote] = useState('');
  const [locationNote, setLocationNote] = useState('');
  const [editingSnapshotId, setEditingSnapshotId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');

  // Field report form states
  const [reportCategory, setReportCategory] = useState<FieldReportCategory>('Heatwave');
  const [reportSeverity, setReportSeverity] = useState<WarningAlertTier>('Yellow');
  const [reportObservation, setReportObservation] = useState('');

  const { latitude, longitude, name, country, admin1 } = weatherData.location;
  const curTemp = weatherData.current.temperature;
  const curApp = weatherData.current.apparentTemperature;
  const curMax = weatherData.daily?.[0]?.tempMax ?? curTemp + 2;
  const curUv = weatherData.current.uvIndex ?? 5;
  const curRh = weatherData.current.humidity ?? 60;
  const curWind = weatherData.current.windSpeed ?? 10;
  const curUsAqi = weatherData.airQuality?.usAqi ?? weatherData.current.aqi ?? 80;
  const curNaqi = weatherData.airQuality?.indianNaqi ?? curUsAqi;

  const thermalEval = classifyAccurateThermalTier(curTemp, curApp, curMax, curUv);
  const cycloneTier: WarningAlertTier =
    curWind >= 89 ? 'Red' : curWind >= 62 ? 'Orange' : curWind >= 40 ? 'Yellow' : 'Green';
  const floodTier: WarningAlertTier =
    (weatherData.current.rain ?? 0) >= 35
      ? 'Red'
      : (weatherData.current.rain ?? 0) >= 15
      ? 'Orange'
      : (weatherData.current.rain ?? 0) >= 5
      ? 'Yellow'
      : 'Green';

  const notifySuccess = (msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const notifyError = (err: unknown) => {
    setStatusMessage(null);
    const raw = err instanceof Error ? err.message : String(err);
    try {
      const parsed = JSON.parse(raw);
      setErrorMessage(parsed.error || 'Database operation failed.');
    } catch {
      setErrorMessage(raw || 'Database operation failed.');
    }
  };

  const handleSignIn = async () => {
    setIsBusy(true);
    setErrorMessage(null);
    try {
      await signInWithGoogle();
      notifySuccess('Signed in with Google. Real-time cloud storage is active.');
    } catch (err) {
      notifyError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSignOut = async () => {
    setIsBusy(true);
    try {
      await signOutUser();
      notifySuccess('Signed out of cloud storage.');
    } catch (err) {
      notifyError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleRecordSnapshot = async () => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    setIsBusy(true);
    try {
      await saveWeatherSnapshotToCloud({
        locationName: name,
        region: [admin1, country].filter(Boolean).join(', ') || 'India',
        latitude,
        longitude,
        temperatureC: curTemp,
        apparentTempC: curApp,
        dailyMaxTempC: curMax,
        humidityPct: curRh,
        windSpeedKmh: curWind,
        usAqi: curUsAqi,
        indianNaqi: curNaqi,
        heatwaveTier: thermalEval.heatwaveTier,
        cycloneTier,
        floodTier,
        note:
          snapshotNote.trim() ||
          `Calibrated reading: ${curTemp}°C (Feels ${curApp}°C, Max ${curMax}°C), AQI ${curUsAqi}.`,
      });
      setSnapshotNote('');
      notifySuccess(`Saved ${name} weather & hazard snapshot to cloud database.`);
    } catch (err) {
      notifyError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleBookmarkCurrentLocation = async () => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    setIsBusy(true);
    try {
      await addCloudSavedLocation({
        name,
        country: country || 'India',
        admin1: admin1 || '',
        latitude,
        longitude,
        lastTempC: curTemp,
        lastAqi: curUsAqi,
        notes: locationNote.trim() || `Bookmarked at ${curTemp}°C • AQI ${curUsAqi}`,
      });
      setLocationNote('');
      notifySuccess(`Bookmarked ${name} in cloud database.`);
    } catch (err) {
      notifyError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveEditedNote = async (snapshotId: string) => {
    setIsBusy(true);
    try {
      await updateWeatherSnapshotNote(snapshotId, editingNoteText);
      setEditingSnapshotId(null);
      notifySuccess('Updated snapshot note in cloud database.');
    } catch (err) {
      notifyError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmitFieldReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    if (!reportObservation.trim()) {
      setErrorMessage('Please enter a brief ground-truth observation before submitting.');
      return;
    }
    setIsBusy(true);
    try {
      await addCloudFieldReport({
        locationName: name,
        latitude,
        longitude,
        category: reportCategory,
        severity: reportSeverity,
        observation: reportObservation.trim(),
        temperatureC: curTemp,
      });
      setReportObservation('');
      notifySuccess(`Logged ${reportCategory} field report for ${name}.`);
    } catch (err) {
      notifyError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSyncProfile = async () => {
    if (!currentUser) {
      await handleSignIn();
      return;
    }
    setIsBusy(true);
    try {
      await saveUserSettingsToCloud(userProfile);
      notifySuccess('Synced routine & profile preferences to cloud database.');
    } catch (err) {
      notifyError(err);
    } finally {
      setIsBusy(false);
    }
  };

  // Compact Dashboard Summary Card
  if (compact) {
    return (
      <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
              <Database className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-white tracking-tight">
                  Cloud Weather Vault & Telemetry Database
                </h3>
                <span className="text-[11px] font-semibold font-mono px-2.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                  {currentUser ? 'Cloud Synced' : 'Sign In to Sync'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Persistently store weather snapshots, bookmarked stations, and ground-truth field reports in the cloud.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {currentUser ? (
              <button
                onClick={handleRecordSnapshot}
                disabled={isBusy}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Log {name} Snapshot</span>
              </button>
            ) : (
              <button
                onClick={handleSignIn}
                disabled={isBusy}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In with Google</span>
              </button>
            )}

            {onOpenFullSection && (
              <button
                onClick={onOpenFullSection}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 font-bold text-xs transition-colors cursor-pointer"
              >
                <span>Open Cloud Vault</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {statusMessage && (
          <div className="px-3.5 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="px-3.5 py-2 rounded-lg bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">
              Saved Snapshots
            </span>
            <span className="text-lg font-mono font-bold text-white">{snapshots.length}</span>
            <span className="text-[11px] text-emerald-300 block">Cloud telemetry logs</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">
              Bookmarked Cities
            </span>
            <span className="text-lg font-mono font-bold text-white">{savedLocations.length}</span>
            <span className="text-[11px] text-sky-300 block">Quick-jump stations</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">
              Field Reports
            </span>
            <span className="text-lg font-mono font-bold text-white">{fieldReports.length}</span>
            <span className="text-[11px] text-amber-300 block">Ground-truth notes</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 md:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
              <Database className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xl md:text-2xl font-black text-white tracking-tight">
                  Cloud Weather Database & Telemetry Vault
                </h2>
                <span className="text-xs font-mono font-semibold px-3 py-1 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                  {currentUser ? `Synced • ${currentUser.displayName || 'Verified User'}` : 'Authentication Ready'}
                </span>
              </div>
              <p className="text-xs md:text-sm text-slate-300 mt-1">
                Store real-time meteorological snapshots, bookmarked Indian stations, routine preferences, and agricultural/hazard field reports in your persistent cloud database.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {currentUser ? (
              <>
                <button
                  onClick={handleSyncProfile}
                  disabled={isBusy}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                  <span>Sync Profile Settings</span>
                </button>
                <button
                  onClick={handleSignOut}
                  disabled={isBusy}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <button
                onClick={handleSignIn}
                disabled={isBusy}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In with Google to Save Data</span>
              </button>
            )}
          </div>
        </div>

        {statusMessage && (
          <div className="mt-4 px-4 py-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-xs font-medium text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="mt-4 px-4 py-2.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-xs font-medium text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Quick Action Bar for Active City */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
          {/* Action 1: Record Weather Snapshot */}
          <div className="p-4 rounded-lg bg-slate-900/70 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Record Telemetry Snapshot ({name})
                </span>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-300">
                {curTemp}°C • AQI {curUsAqi}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={snapshotNote}
                onChange={(e) => setSnapshotNote(e.target.value)}
                maxLength={400}
                placeholder="Optional log note (e.g. Evening monsoon shower, crop irrigation check)..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/50"
              />
              <button
                onClick={handleRecordSnapshot}
                disabled={isBusy}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save Snapshot</span>
              </button>
            </div>
          </div>

          {/* Action 2: Bookmark Current City */}
          <div className="p-4 rounded-lg bg-slate-900/70 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-sky-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Bookmark Active Station ({name})
                </span>
              </div>
              <span className="text-xs font-mono text-slate-400">
                {latitude.toFixed(2)}°N, {longitude.toFixed(2)}°E
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={locationNote}
                onChange={(e) => setLocationNote(e.target.value)}
                maxLength={300}
                placeholder="Station label or note (e.g. Home district, Orchard block)..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500/50"
              />
              <button
                onClick={handleBookmarkCurrentLocation}
                disabled={isBusy}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Bookmark</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setActiveSubTab('snapshots')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeSubTab === 'snapshots'
              ? 'bg-emerald-500 text-slate-950'
              : 'bg-slate-950/90 text-slate-300 border border-slate-800 hover:bg-slate-900'
          }`}
        >
          <Camera className="w-4 h-4" />
          <span>Saved Weather Snapshots ({snapshots.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('locations')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeSubTab === 'locations'
              ? 'bg-sky-500 text-slate-950'
              : 'bg-slate-950/90 text-slate-300 border border-slate-800 hover:bg-slate-900'
          }`}
        >
          <Bookmark className="w-4 h-4" />
          <span>Cloud Bookmarked Stations ({savedLocations.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('reports')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeSubTab === 'reports'
              ? 'bg-amber-500 text-slate-950'
              : 'bg-slate-950/90 text-slate-300 border border-slate-800 hover:bg-slate-900'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Ground-Truth Field Reports ({fieldReports.length})</span>
        </button>
      </div>

      {/* TAB 1: Saved Weather Snapshots */}
      {activeSubTab === 'snapshots' && (
        <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white">
                Recorded Meteorological, Heatwave & Flood Snapshots
              </h3>
              <p className="text-xs text-slate-400">
                Historical snapshots saved to your cloud database with calibrated temperature, AQI, and IMD warning tiers.
              </p>
            </div>
          </div>

          {snapshots.length === 0 ? (
            <div className="p-8 rounded-lg bg-slate-900/60 border border-slate-800 text-center space-y-2">
              <Cloud className="w-8 h-8 text-slate-500 mx-auto" />
              <p className="text-sm font-bold text-slate-300">
                {currentUser
                  ? 'No weather snapshots recorded yet.'
                  : 'Sign in with Google above to view and save cloud weather snapshots.'}
              </p>
              <p className="text-xs text-slate-400">
                Click &ldquo;Save Snapshot&rdquo; above to log live calibrated telemetry for {name}.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="p-4 rounded-lg bg-slate-900/75 border border-slate-800 hover:border-slate-700 transition-colors space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-white">{snap.locationName}</h4>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            TIER_BADGES[snap.heatwaveTier] || TIER_BADGES.Green
                          }`}
                        >
                          Heat: {snap.heatwaveTier}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">{snap.region}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {onSelectCoordinate && (
                        <button
                          onClick={() =>
                            onSelectCoordinate({
                              name: snap.locationName,
                              country: 'India',
                              admin1: snap.region,
                              latitude: snap.latitude,
                              longitude: snap.longitude,
                            })
                          }
                          className="p-1.5 rounded-md bg-slate-950 hover:bg-slate-800 text-sky-300 border border-slate-800 text-xs cursor-pointer"
                          title="Load station weather"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setEditingSnapshotId(snap.id);
                          setEditingNoteText(snap.note);
                        }}
                        className="p-1.5 rounded-md bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs cursor-pointer"
                        title="Edit note"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteWeatherSnapshotFromCloud(snap.id).catch(notifyError)}
                        className="p-1.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs cursor-pointer"
                        title="Delete snapshot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="p-2 rounded-md bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Temp</span>
                      <span className="text-xs font-mono font-extrabold text-amber-300">
                        {snap.temperatureC}°C
                      </span>
                    </div>
                    <div className="p-2 rounded-md bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Peak High</span>
                      <span className="text-xs font-mono font-extrabold text-orange-300">
                        {snap.dailyMaxTempC}°C
                      </span>
                    </div>
                    <div className="p-2 rounded-md bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">US / NAQI</span>
                      <span className="text-xs font-mono font-extrabold text-sky-300">
                        {snap.usAqi} / {snap.indianNaqi}
                      </span>
                    </div>
                    <div className="p-2 rounded-md bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">RH / Wind</span>
                      <span className="text-xs font-mono font-extrabold text-teal-300">
                        {snap.humidityPct}% • {snap.windSpeedKmh}kph
                      </span>
                    </div>
                  </div>

                  {editingSnapshotId === snap.id ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingNoteText}
                        onChange={(e) => setEditingNoteText(e.target.value)}
                        maxLength={400}
                        className="flex-1 bg-slate-950 border border-emerald-500/40 rounded-md px-2.5 py-1.5 text-xs text-white"
                      />
                      <button
                        onClick={() => handleSaveEditedNote(snap.id)}
                        className="p-1.5 rounded-md bg-emerald-500 text-slate-950 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setEditingSnapshotId(null)}
                        className="p-1.5 rounded-md bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    snap.note && (
                      <p className="text-xs text-slate-300 bg-slate-950/80 px-3 py-2 rounded-md border border-slate-800">
                        {snap.note}
                      </p>
                    )
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Cloud Bookmarked Stations */}
      {activeSubTab === 'locations' && (
        <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-white">Cloud Bookmarked Locations</h3>
            <p className="text-xs text-slate-400">
              Click any saved station to immediately load its multi-model forecast, thermal heat map, and flood gauges.
            </p>
          </div>

          {savedLocations.length === 0 ? (
            <div className="p-8 rounded-lg bg-slate-900/60 border border-slate-800 text-center space-y-2">
              <Bookmark className="w-8 h-8 text-slate-500 mx-auto" />
              <p className="text-sm font-bold text-slate-300">No cloud bookmarks saved yet.</p>
              <p className="text-xs text-slate-400">
                Use the &ldquo;Bookmark Active Station&rdquo; box above to store {name} in your cloud database.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedLocations.map((loc) => (
                <div
                  key={loc.id}
                  className="p-4 rounded-lg bg-slate-900/75 border border-slate-800 hover:border-slate-700 transition-colors flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white">{loc.name}</h4>
                      <p className="text-[11px] text-slate-400">
                        {[loc.admin1, loc.country].filter(Boolean).join(', ')}
                      </p>
                    </div>
                    <button
                      onClick={() => deleteCloudSavedLocation(loc.id).catch(notifyError)}
                      className="p-1.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 cursor-pointer"
                      title="Remove bookmark"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs bg-slate-950 px-3 py-2 rounded-md border border-slate-800">
                    <span className="text-amber-300 font-mono font-bold">Last: {loc.lastTempC}°C</span>
                    <span className="text-sky-300 font-mono font-bold">AQI {loc.lastAqi}</span>
                  </div>

                  {loc.notes && <p className="text-xs text-slate-400">{loc.notes}</p>}

                  {onSelectCoordinate && (
                    <button
                      onClick={() =>
                        onSelectCoordinate({
                          name: loc.name,
                          country: loc.country,
                          admin1: loc.admin1,
                          latitude: loc.latitude,
                          longitude: loc.longitude,
                        })
                      }
                      className="w-full py-2 rounded-lg bg-slate-950 hover:bg-slate-800 text-sky-300 border border-slate-800 text-xs font-bold transition-colors cursor-pointer"
                    >
                      Switch to {loc.name}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Ground-Truth Field Reports */}
      {activeSubTab === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSubmitFieldReport}
            className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-400" />
              <span>Log Field Observation ({name})</span>
            </h3>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Observation Category</label>
              <select
                value={reportCategory}
                onChange={(e) => setReportCategory(e.target.value as FieldReportCategory)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="Heatwave">Heatwave / Thermal Stress</option>
                <option value="Flood / Waterlogging">Flood / Waterlogging</option>
                <option value="Cyclone / Wind">Cyclone / High Wind</option>
                <option value="Crop / Soil">Crop / Soil Moisture</option>
                <option value="Air Quality / Dust">Air Quality / Dust Plume</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Observed Severity Tier</label>
              <select
                value={reportSeverity}
                onChange={(e) => setReportSeverity(e.target.value as WarningAlertTier)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="Green">Green • Normal</option>
                <option value="Yellow">Yellow • Watch</option>
                <option value="Orange">Orange • Alert</option>
                <option value="Red">Red • Severe Warning</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">
                Field Observation Details (max 500 chars)
              </label>
              <textarea
                rows={3}
                value={reportObservation}
                onChange={(e) => setReportObservation(e.target.value)}
                maxLength={500}
                placeholder="Describe local rainfall, street waterlogging, crop condition, or heat stress..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500"
              />
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              Submit Field Report to Cloud DB
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-4">
            <h3 className="text-base font-bold text-white">
              Saved Ground-Truth Field Reports ({fieldReports.length})
            </h3>
            {fieldReports.length === 0 ? (
              <div className="p-8 rounded-lg bg-slate-900/60 border border-slate-800 text-center space-y-2">
                <FileText className="w-8 h-8 text-slate-500 mx-auto" />
                <p className="text-sm font-bold text-slate-300">No field reports logged yet.</p>
                <p className="text-xs text-slate-400">
                  Use the form on the left to record local weather, crop, or waterlogging observations in the cloud database.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {fieldReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-4 rounded-lg bg-slate-900/75 border border-slate-800 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white">{rep.locationName}</span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-800 text-slate-200 border border-slate-700">
                          {rep.category}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            TIER_BADGES[rep.severity] || TIER_BADGES.Green
                          }`}
                        >
                          {rep.severity}
                        </span>
                        <span className="text-xs font-mono text-amber-300 font-bold">
                          {rep.temperatureC}°C
                        </span>
                      </div>
                      <p className="text-xs text-slate-200">{rep.observation}</p>
                    </div>
                    <button
                      onClick={() => deleteCloudFieldReport(rep.id).catch(notifyError)}
                      className="p-1.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 cursor-pointer shrink-0"
                      title="Delete report"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

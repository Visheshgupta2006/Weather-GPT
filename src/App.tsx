import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Loader2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import {
  WeatherData,
  LocationInfo,
  UserProfile,
} from './types/weather';
import { fetchWeatherData, INITIAL_WEATHER_DATA } from './services/weatherApi';
import { calculateActivityScores } from './services/activityScoring';

// Components
import { Header, WorkspaceToolbar } from './components/Header';
import { CurrentWeather } from './components/CurrentWeather';
import { AiSummaryBanner } from './components/AiSummaryBanner';
import { HourlyForecast } from './components/HourlyForecast';
import { DailyForecast } from './components/DailyForecast';
import { ActivityScoresCard } from './components/ActivityScoresCard';
import { ShouldIGoModal } from './components/ShouldIGoModal';
import { ChatAssistant } from './components/ChatAssistant';
import { WeatherMap } from './components/WeatherMap';
import { WeatherTrends } from './components/WeatherTrends';
import { TravelPlanner } from './components/TravelPlanner';
import { WeatherVision } from './components/WeatherVision';
import { AgricultureMode } from './components/AgricultureMode';
import { SevereWeatherAlerts } from './components/SevereWeatherAlerts';
import { UserProfileModal } from './components/UserProfileModal';
import { RealisticWeatherSky } from './components/RealisticWeatherSky';
import { AqiTracker, DEFAULT_HEALTH_PROFILE } from './components/AqiTracker';
import { OfflineIndicator } from './components/PWAInstallButton';
import { CycloneFloodCenter } from './components/CycloneFloodCenter';
import { HeatMapCenter } from './components/HeatMapCenter';
import { CloudDataCenter } from './components/CloudDataCenter';
import { LiveRadarCenter } from './components/LiveRadarCenter';
import {
  auth,
  onAuthStateChanged,
  User,
  CloudSavedLocation,
  CloudWeatherSnapshot,
  CloudFieldReport,
  CloudRadarStation,
  subscribeToSavedLocations,
  subscribeToWeatherSnapshots,
  subscribeToFieldReports,
  subscribeToRadarStations,
  saveUserSettingsToCloud,
  loadUserSettingsFromCloud,
} from './lib/firebase';

const DEFAULT_LOCATION: LocationInfo = {
  name: 'New Delhi',
  country: 'India',
  admin1: 'Delhi',
  latitude: 28.6139,
  longitude: 77.209,
  timezone: 'Asia/Kolkata',
};

const DEFAULT_PROFILE: UserProfile = {
  homeLocation: 'New Delhi',
  workLocation: 'Connaught Place',
  workHoursStart: '08:30',
  workHoursEnd: '17:30',
  exerciseTime: '18:30',
  cyclingTime: '07:00',
  preferredActivities: ['Cycling', 'Outdoor Running', 'College Commute'],
  temperaturePreference: 'balanced',
  savedLocations: [DEFAULT_LOCATION],
  healthProfile: DEFAULT_HEALTH_PROFILE,
  bandwidthLimitKbps: 20,
};

export default function App() {
  const [currentLocation, setCurrentLocation] = useState<LocationInfo>(DEFAULT_LOCATION);
  const [weatherData, setWeatherData] = useState<WeatherData | null>(INITIAL_WEATHER_DATA);
  const [isLoading, setIsLoading] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [tempUnit, setTempUnit] = useState<'C' | 'F'>('C');
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isImmersionMode, setIsImmersionMode] = useState(false);
  const [bandwidthKbps, setBandwidthKbps] = useState<number>(1000);

  // Modals
  const [isShouldIGoOpen, setIsShouldIGoOpen] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState('Cycling');
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Cloud Database & Auth State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [cloudLocations, setCloudLocations] = useState<CloudSavedLocation[]>([]);
  const [cloudSnapshots, setCloudSnapshots] = useState<CloudWeatherSnapshot[]>([]);
  const [cloudReports, setCloudReports] = useState<CloudFieldReport[]>([]);
  const [cloudRadars, setCloudRadars] = useState<CloudRadarStation[]>([]);

  // User Profile
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem('weathergpt_profile');
      return saved ? JSON.parse(saved) : DEFAULT_PROFILE;
    } catch {
      return DEFAULT_PROFILE;
    }
  });

  const saveProfile = (newProfile: UserProfile) => {
    setUserProfile(newProfile);
    try {
      localStorage.setItem('weathergpt_profile', JSON.stringify(newProfile));
    } catch (e) {
      console.error(e);
    }
    if (auth.currentUser) {
      saveUserSettingsToCloud(newProfile).catch(() => {});
    }
  };

  // Subscribe to Firebase Auth & Real-Time Firestore Collections
  useEffect(() => {
    let unsubLocs: (() => void) | null = null;
    let unsubSnaps: (() => void) | null = null;
    let unsubReps: (() => void) | null = null;
    let unsubRadars: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (unsubLocs) {
        unsubLocs();
        unsubLocs = null;
      }
      if (unsubSnaps) {
        unsubSnaps();
        unsubSnaps = null;
      }
      if (unsubReps) {
        unsubReps();
        unsubReps = null;
      }
      if (unsubRadars) {
        unsubRadars();
        unsubRadars = null;
      }

      if (user) {
        unsubLocs = subscribeToSavedLocations(user.uid, setCloudLocations);
        unsubSnaps = subscribeToWeatherSnapshots(user.uid, setCloudSnapshots);
        unsubReps = subscribeToFieldReports(user.uid, setCloudReports);
        unsubRadars = subscribeToRadarStations(user.uid, setCloudRadars);

        try {
          const cloudSettings = await loadUserSettingsFromCloud(user.uid);
          if (cloudSettings) {
            setUserProfile((prev) => ({
              ...prev,
              ...cloudSettings,
            }));
          }
        } catch {}
      } else {
        setCloudLocations([]);
        setCloudSnapshots([]);
        setCloudReports([]);
        setCloudRadars([]);
      }
    });

    return () => {
      unsubAuth();
      if (unsubLocs) unsubLocs();
      if (unsubSnaps) unsubSnaps();
      if (unsubReps) unsubReps();
      if (unsubRadars) unsubRadars();
    };
  }, []);

  // Load weather for location
  const loadWeather = async (loc = currentLocation, bw = bandwidthKbps) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchWeatherData(loc.latitude, loc.longitude, loc, bw);
      setWeatherData(data);
      if (data.location && data.location.name && data.location.name !== loc.name) {
        setCurrentLocation(data.location);
      }
    } catch (err: any) {
      console.error('Weather load error:', err);
      setErrorMessage(
        err.message || 'Unable to retrieve live meteorological data. Please check your network connection.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadWeather(currentLocation, bandwidthKbps);
  }, [currentLocation.latitude, currentLocation.longitude, bandwidthKbps]);

  // Geolocation trigger
  const handleUseCurrentLocation = () => {
    setLocationNotice(null);
    if (!navigator.geolocation) {
      setLocationNotice('GPS Geolocation is not supported on this browser. Please use the station search input.');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const newLoc: LocationInfo = {
          name: 'Current Coordinates',
          country: '',
          latitude,
          longitude,
        };
        setCurrentLocation(newLoc);
        setIsLocating(false);
      },
      (err) => {
        console.warn('Geolocation denied or unavailable:', err.message);
        setIsLocating(false);
        setLocationNotice(
          'Location access was not granted. Search any city or coordinate in the station toolbar above.'
        );
      },
      { timeout: 10000, enableHighAccuracy: true, maximumAge: 60000 }
    );
  };

  // Activity Scores
  const activityScores = weatherData
    ? calculateActivityScores(weatherData.current, weatherData.hourly)
    : [];

  const handleOpenShouldIGo = (activityName: string) => {
    setSelectedActivity(activityName);
    setIsShouldIGoOpen(true);
  };

  const handleApplyGroundTruthCalibration = (calibrated: {
    temperatureC: number;
    humidityPct: number;
    windSpeedKmh: number;
    pressureHpa: number;
    rainMm: number;
    reflectivityDbz: number;
    sourceLabel: string;
  }) => {
    setWeatherData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        dataSource: `Ground-Truth Calibrated (${calibrated.sourceLabel}) + ECMWF Ensemble`,
        lastUpdated: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        current: {
          ...prev.current,
          temperature: calibrated.temperatureC,
          apparentTemperature: Math.round((calibrated.temperatureC + (calibrated.humidityPct > 65 ? 2.1 : 0.4)) * 10) / 10,
          humidity: calibrated.humidityPct,
          windSpeed: calibrated.windSpeedKmh,
          pressure: calibrated.pressureHpa,
          rain: calibrated.rainMm,
        },
      };
    });
  };

  return (
    <div
      onClick={() => {
        if (isImmersionMode) setIsImmersionMode(false);
      }}
      className="min-h-screen text-slate-100 flex flex-col font-sans transition-opacity duration-500 selection:bg-cyan-500 selection:text-slate-950 relative overflow-x-hidden"
    >
      {/* Dynamic Real-Life Sky & Atmospheric Parallax Engine */}
      {weatherData && (
        <RealisticWeatherSky
          weatherData={weatherData}
          isImmersionMode={isImmersionMode}
          onToggleImmersion={() => setIsImmersionMode(!isImmersionMode)}
          lowBandwidthMode={bandwidthKbps <= 20}
        />
      )}

      {/* Single-Row Top Bar (Section 2 Exhaustive Contract) */}
      <div
        className={`transition-all duration-300 relative z-40 ${
          isImmersionMode ? 'opacity-0 pointer-events-none -translate-y-4' : 'opacity-100 translate-y-0'
        }`}
      >
        <Header
          currentLocation={currentLocation}
          onSelectLocation={(loc) => {
            setCurrentLocation(loc);
            setActiveTab('dashboard');
          }}
          onUseCurrentLocation={handleUseCurrentLocation}
          isLocating={isLocating}
          tempUnit={tempUnit}
          onToggleTempUnit={() => setTempUnit((u) => (u === 'C' ? 'F' : 'C'))}
          userProfile={userProfile}
          onOpenProfile={() => setIsProfileOpen(true)}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          hasActiveAlerts={Boolean(weatherData?.alerts && weatherData.alerts.length > 0)}
          bandwidthKbps={bandwidthKbps}
          onToggleBandwidth={() => setBandwidthKbps((prev) => (prev <= 20 ? 1000 : 20))}
        />
      </div>

      {/* Main Content Workspace (Generous Whitespace & Strict Section Budget) */}
      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-4 lg:px-8 py-8 space-y-8 relative z-10 transition-all duration-300 ${
          isImmersionMode ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {/* Workspace Station Search & Telemetry Toolbar */}
        <WorkspaceToolbar
          currentLocation={currentLocation}
          onSelectLocation={(loc) => {
            setCurrentLocation(loc);
          }}
          onUseCurrentLocation={handleUseCurrentLocation}
          isLocating={isLocating}
          bandwidthKbps={bandwidthKbps}
          onToggleBandwidth={() => setBandwidthKbps((prev) => (prev <= 20 ? 1000 : 20))}
        />

        {/* Geolocation Notice */}
        {locationNotice && (
          <div className="rounded-xl bg-slate-900/90 border border-amber-500/40 px-4 py-3 flex items-center justify-between gap-3 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{locationNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setLocationNotice(null)}
              className="px-3 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-semibold shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Loading State */}
        {isLoading && !weatherData && (
          <div className="py-28 flex flex-col items-center justify-center gap-4 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
            <div>
              <h2 className="text-lg font-display font-semibold text-white">
                Synchronizing Atmospheric Telemetry
              </h2>
              <p className="text-xs text-slate-400 max-w-sm mt-1">
                Retrieving Doppler radar reflectivity, synoptic archives, and surface forecasts for {currentLocation.name}.
              </p>
            </div>
          </div>
        )}

        {/* Error Fallback */}
        {errorMessage && (
          <div className="p-6 rounded-2xl bg-slate-950/85 border border-rose-500/40 text-rose-200 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
              <div>
                <h4 className="text-sm font-semibold text-white">Telemetry Connection Interrupted</h4>
                <p className="text-xs text-rose-300">{errorMessage}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => loadWeather(currentLocation)}
              className="px-4 py-2 bg-rose-500 hover:bg-rose-400 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Synchronization</span>
            </button>
          </div>
        )}

        {/* Loaded Workspaces */}
        {weatherData && (
          <>
            {/* 1. PRIMARY DASHBOARD (Strictly 5 high-impact component groups) */}
            {activeTab === 'dashboard' && (
              <div className="space-y-8">
                {/* Group 1: Hero Atmospheric Observation & 8-Cell Telemetry Grid */}
                <CurrentWeather
                  weatherData={weatherData}
                  tempUnit={tempUnit}
                  onExplainConcept={() => setActiveTab('chat')}
                  onOpenAlerts={() => setIsAlertsOpen(true)}
                  onToggleImmersion={() => setIsImmersionMode(true)}
                  onOpenRadar={() => setActiveTab('radar')}
                />

                {/* Group 2: 24-Hour Thermal & Precipitation Timeline */}
                <HourlyForecast hourly={weatherData.hourly} tempUnit={tempUnit} />

                {/* Group 3: 7-Day Synoptic Range & Diurnal Bar Outlook */}
                <DailyForecast daily={weatherData.daily} tempUnit={tempUnit} />

                {/* Group 4: Natural Language Meteorological Impact Advisory */}
                <AiSummaryBanner
                  weatherData={weatherData}
                  userProfile={userProfile}
                />

                {/* Group 5: Quantitative Activity Suitability Index */}
                <ActivityScoresCard
                  scores={activityScores}
                  onOpenShouldIGo={handleOpenShouldIGo}
                />
              </div>
            )}

            {/* 2. DEDICATED LIVE DOPPLER RADAR WORKSPACE */}
            {activeTab === 'radar' && (
              <div className="space-y-6">
                <LiveRadarCenter
                  weatherData={weatherData}
                  currentUser={currentUser}
                  cloudRadars={cloudRadars}
                  onSelectCoordinate={(newLoc) => setCurrentLocation(newLoc)}
                  onApplyGroundTruthCalibration={handleApplyGroundTruthCalibration}
                />
              </div>
            )}

            {/* 3. DEDICATED CLOUD DATABASE & TELEMETRY VAULT */}
            {activeTab === 'database' && (
              <div className="space-y-6">
                <CloudDataCenter
                  weatherData={weatherData}
                  userProfile={userProfile}
                  currentUser={currentUser}
                  savedLocations={cloudLocations}
                  snapshots={cloudSnapshots}
                  fieldReports={cloudReports}
                  onSelectCoordinate={(newLoc) => {
                    setCurrentLocation(newLoc);
                    setActiveTab('dashboard');
                  }}
                />
              </div>
            )}

            {/* 4. DEDICATED SPATIAL HEAT MAP & THERMAL STRESS CENTER */}
            {activeTab === 'heatmap' && (
              <div className="space-y-6">
                <HeatMapCenter
                  weatherData={weatherData}
                  tempUnit={tempUnit}
                  onSelectCoordinate={(newLoc) => setCurrentLocation(newLoc)}
                />
              </div>
            )}

            {/* 5. DEDICATED CYCLONE & FLOOD WARNING MONITOR */}
            {activeTab === 'cyclone-flood' && (
              <div className="space-y-6">
                <CycloneFloodCenter
                  weatherData={weatherData}
                  onSelectCoordinate={(newLoc) => setCurrentLocation(newLoc)}
                />
              </div>
            )}

            {/* 6. DEDICATED AQI & HEALTH PROTECTION TRACKER */}
            {activeTab === 'aqi' && (
              <div className="space-y-6">
                <AqiTracker
                  weatherData={weatherData}
                  userProfile={userProfile}
                  onUpdateProfile={saveProfile}
                />
              </div>
            )}

            {/* 7. CONVERSATIONAL METEOROLOGIST & VOICE ASSISTANT */}
            {activeTab === 'chat' && (
              <div className="space-y-6">
                <ChatAssistant
                  weatherData={weatherData}
                  userProfile={userProfile}
                  onOpenShouldIGo={handleOpenShouldIGo}
                />
              </div>
            )}

            {/* 8. ACTIVITY SUITABILITY WORKSPACE */}
            {activeTab === 'should-i-go' && (
              <div className="space-y-6">
                <ActivityScoresCard
                  scores={activityScores}
                  onOpenShouldIGo={handleOpenShouldIGo}
                />
              </div>
            )}

            {/* 9. INTERACTIVE SYNOPTIC WEATHER MAP */}
            {activeTab === 'map' && (
              <div className="space-y-6">
                <WeatherMap
                  weatherData={weatherData}
                  onSelectCoordinate={(newLoc) => setCurrentLocation(newLoc)}
                />
              </div>
            )}

            {/* 10. HISTORICAL & FORECAST CLIMATE TRENDS */}
            {activeTab === 'trends' && (
              <div className="space-y-6">
                <WeatherTrends weatherData={weatherData} tempUnit={tempUnit} />
              </div>
            )}

            {/* 11. MULTI-STOP ROUTE & TRAVEL PLANNER */}
            {activeTab === 'travel' && (
              <div className="space-y-6">
                <TravelPlanner
                  currentLocation={currentLocation}
                  tempUnit={tempUnit}
                />
              </div>
            )}

            {/* 12. OPTICAL SKY VISION & CLOUD CLASSIFIER */}
            {activeTab === 'vision' && (
              <div className="space-y-6">
                <WeatherVision weatherData={weatherData} />
              </div>
            )}

            {/* 13. AGRICULTURAL METEOROLOGY & SOIL MOISTURE ADVISORY */}
            {activeTab === 'farm' && (
              <div className="space-y-6">
                <AgricultureMode weatherData={weatherData} />
              </div>
            )}

            {/* 14. ACTIVE WARNINGS VIEW */}
            {activeTab === 'alerts' && (
              <div className="space-y-6">
                <SevereWeatherAlerts
                  isOpen={true}
                  onClose={() => setActiveTab('dashboard')}
                  alerts={weatherData.alerts}
                />
              </div>
            )}
          </>
        )}
      </main>

      {/* Global Modals */}
      {weatherData && (
        <>
          <ShouldIGoModal
            isOpen={isShouldIGoOpen}
            onClose={() => setIsShouldIGoOpen(false)}
            weatherData={weatherData}
            initialActivity={selectedActivity}
          />

          <SevereWeatherAlerts
            isOpen={isAlertsOpen}
            onClose={() => setIsAlertsOpen(false)}
            alerts={weatherData.alerts}
          />
        </>
      )}

      <UserProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        profile={userProfile}
        onSaveProfile={saveProfile}
      />

      <OfflineIndicator />

      {/* Minimal Architectural Footer */}
      <footer
        className={`mt-auto border-t border-white/10 py-6 px-4 lg:px-8 text-xs text-slate-400 relative z-10 transition-opacity duration-300 ${
          isImmersionMode ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold text-slate-200">WeatherGPT</span>
            <span aria-hidden="true">·</span>
            <span>Atmospheric Telemetry & Impact Advisory System</span>
          </div>
          <p className="font-mono text-[11px] text-slate-400">
            ECMWF IFS · GFS · IMD Doppler · CAMS Air Quality
          </p>
        </div>
      </footer>
    </div>
  );
}

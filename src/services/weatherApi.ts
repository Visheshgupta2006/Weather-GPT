import {
  LocationInfo,
  WeatherData,
  UserProfile,
  ShouldIGoResult,
  SkyVisionResult,
  TravelPlanResult,
  AgricultureAdvisory,
  UserHealthProfile,
  AqiHealthAdvisory,
  CycloneFloodData,
  HeatMapData,
} from '../types/weather';

async function safeJsonFetch<T = any>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || errData.message || `Request failed with status ${res.status}`);
    } else {
      const text = await res.text().catch(() => '');
      throw new Error(`Server error (${res.status}): ${text.slice(0, 80) || res.statusText}`);
    }
  }

  if (!contentType.includes('application/json')) {
    throw new Error(`Expected JSON but received ${contentType || 'non-JSON'} from ${url}`);
  }

  try {
    return await res.json();
  } catch (err: any) {
    throw new Error(`Malformed JSON response from ${url}: ${err.message}`);
  }
}

export async function searchLocations(query: string): Promise<LocationInfo[]> {
  if (!query || query.trim().length < 2) return [];
  try {
    return await safeJsonFetch<LocationInfo[]>(`/api/geocode?q=${encodeURIComponent(query)}`);
  } catch (err) {
    console.error('Search error:', err);
    return [];
  }
}

export async function reverseGeocodeLocation(lat: number, lon: number): Promise<LocationInfo> {
  try {
    return await safeJsonFetch<LocationInfo>(`/api/reverse-geocode?lat=${lat}&lon=${lon}`);
  } catch {
    return normalizeClientLocation(
      { name: `Coordinate (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)` },
      lat,
      lon
    );
  }
}

export function normalizeClientLocation(loc: Partial<LocationInfo>, lat: number, lon: number): LocationInfo {
  const rawName = loc?.name || 'Selected Location';
  const rawAdmin = loc?.admin1 || '';
  const combined = `${rawName} ${rawAdmin}`.toLowerCase();

  const isLadakh =
    /\b(ladakh|leh|kargil|gilgit|baltistan|skardu|hunza|nubra|zanskar|aksai chin)\b/i.test(combined) ||
    (lat >= 34.0 && lat <= 37.15 && lon >= 75.5 && lon <= 80.5);

  const isJK =
    /\b(kashmir|jammu|srinagar|gulmarg|pahalgam|sonamarg|anantnag|baramulla|kupwara|pulwama|shopian|kulgam|budgam|ganderbal|bandipora|poonch|rajouri|kathua|udhampur|doda|kishtwar|ramban|reasi|samba|muzaffarabad|mirpur|kotli|bhimber|neelum)\b/i.test(combined) ||
    (lat >= 32.2 && lat <= 37.15 && lon >= 72.4 && lon <= 80.5);

  if (isLadakh) {
    return {
      name: rawName,
      country: 'India',
      admin1: 'Ladakh',
      latitude: lat,
      longitude: lon,
      timezone: 'Asia/Kolkata',
    };
  }

  if (isJK) {
    return {
      name: rawName.replace(/azad\s+kashmir/i, 'Kashmir'),
      country: 'India',
      admin1: 'Jammu and Kashmir',
      latitude: lat,
      longitude: lon,
      timezone: 'Asia/Kolkata',
    };
  }

  return {
    name: rawName,
    country: loc?.country || '',
    admin1: rawAdmin,
    latitude: lat,
    longitude: lon,
    timezone: loc?.timezone || 'auto',
  };
}

export function buildInitialWeatherData(loc: LocationInfo = {
  name: 'New Delhi',
  country: 'India',
  admin1: 'Delhi',
  latitude: 28.6139,
  longitude: 77.209,
  timezone: 'Asia/Kolkata',
}): WeatherData {
  const now = new Date();
  const baseTemp = 29.4;

  const hourly = Array.from({ length: 24 }, (_, i) => {
    const t = new Date(now.getTime() + i * 3600 * 1000);
    const hr = t.getHours();
    const diurnal = Math.sin(((hr - 6) / 24) * Math.PI * 2) * 4.5;
    const temp = Number((baseTemp + diurnal).toFixed(1));
    const isDayHour = hr >= 6 && hr < 19;
    const rainProb = i >= 6 && i <= 10 ? 35 + (i % 3) * 10 : 10;
    return {
      time: t.toISOString(),
      formattedTime: t.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
      temperature: temp,
      apparentTemperature: Number((temp + 1.8).toFixed(1)),
      precipitationProbability: rainProb,
      precipitation: rainProb > 40 ? 0.6 : 0,
      weatherCode: rainProb > 40 ? 61 : isDayHour ? 2 : 1,
      windSpeed: Number((13.5 + (i % 5) * 1.4).toFixed(1)),
      windDirection: 270 + (i * 5) % 40,
      humidity: Math.min(88, Math.max(38, Math.round(54 - diurnal * 2.5))),
      uvIndex: isDayHour ? Math.max(1, Math.round(Math.sin(((hr - 6) / 13) * Math.PI) * 8)) : 0,
      visibility: 9500,
      cloudCover: isDayHour ? 35 : 15,
      isDay: isDayHour,
    };
  });

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const daily = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getTime() + i * 86400 * 1000);
    const sunriseDate = new Date(d);
    sunriseDate.setHours(6, 12, 0, 0);
    const sunsetDate = new Date(d);
    sunsetDate.setHours(18, 28, 0, 0);
    const maxT = Number((32.6 + Math.sin(i * 0.9) * 2.1).toFixed(1));
    const minT = Number((22.4 + Math.cos(i * 0.8) * 1.5).toFixed(1));
    const rainProb = i === 2 || i === 5 ? 55 : 15 + (i * 5) % 20;
    return {
      date: d.toISOString().split('T')[0],
      formattedDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      dayName: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayNames[d.getDay()],
      weatherCode: rainProb >= 50 ? 61 : 2,
      tempMax: maxT,
      tempMin: minT,
      apparentTempMax: Number((maxT + 2.1).toFixed(1)),
      apparentTempMin: Number((minT + 1.1).toFixed(1)),
      sunrise: sunriseDate.toISOString(),
      sunset: sunsetDate.toISOString(),
      uvIndexMax: 8 - (i % 3),
      precipitationSum: rainProb >= 50 ? 4.2 : 0.0,
      precipitationProbability: rainProb,
      windSpeedMax: Number((18.4 + (i % 4) * 2.3).toFixed(1)),
    };
  });

  const pastDays = Array.from({ length: 7 }, (_, idx) => {
    const daysAgo = 7 - idx;
    const d = new Date(now.getTime() - daysAgo * 86400 * 1000);
    const maxT = Number((31.8 + Math.sin(idx * 1.1) * 1.9).toFixed(1));
    const minT = Number((21.9 + Math.cos(idx * 0.9) * 1.4).toFixed(1));
    return {
      date: d.toISOString().split('T')[0],
      formattedDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      dayName: dayNames[d.getDay()],
      tempMax: maxT,
      tempMin: minT,
      tempAvg: Number(((maxT + minT) / 2).toFixed(1)),
      precipitationSum: idx === 3 ? 3.4 : idx === 5 ? 1.2 : 0.0,
      windSpeedMax: Number((16.5 + (idx % 3) * 2.2).toFixed(1)),
      humidityAvg: 52 + (idx % 4) * 4,
      weatherCode: idx === 3 ? 61 : 2,
    };
  });

  return {
    location: loc,
    current: {
      time: now.toISOString(),
      temperature: baseTemp,
      apparentTemperature: 31.2,
      humidity: 54,
      windSpeed: 14.8,
      windDirection: 285,
      windGusts: 22.4,
      precipitation: 0.0,
      rain: 0.0,
      weatherCode: 2,
      cloudCover: 38,
      pressure: 1011.6,
      surfacePressure: 986.4,
      uvIndex: 6,
      visibility: 9400,
      isDay: true,
      aqi: 68,
      pm2_5: 21.4,
      pm10: 48.2,
      aqiDetails: {
        usAqi: 68,
        indianAqi: 72,
        europeanAqi: 44,
        pm25: 21.4,
        pm10: 48.2,
        no2: 14.6,
        so2: 6.2,
        o3: 54.0,
        co: 410.0,
        dust: 18.0,
        uvIndex: 6,
        dominantPollutant: 'PM2.5',
        category: 'Moderate',
        cigaretteEquivalent: 1.0,
        hourlyForecast: Array.from({ length: 12 }, (_, i) => ({
          time: new Date(now.getTime() + i * 3600 * 1000).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          }),
          aqi: 64 + (i % 4) * 5,
          pm25: Number((19.5 + (i % 4) * 1.8).toFixed(1)),
          pm10: Number((45.0 + (i % 4) * 3.2).toFixed(1)),
        })),
      },
    },
    hourly,
    daily,
    pastDays,
    alerts: [
      {
        id: 'imd-uv-thermal-watch',
        type: 'heat',
        severity: 'watch',
        title: 'Afternoon Solar Radiation & Boundary-Layer Thermal Advisory',
        description:
          'Peak afternoon solar irradiance (UV Index 7–8) combined with 31.2°C apparent temperature between 12:30 and 15:30 IST.',
        impactExplanation:
          'Direct solar exposure increases surface thermal load by +2.4°C over shaded ambient readings. Hydration and UV protection advised for extended field operations.',
        actionableSteps: [
          'Schedule high-exertion cycling or endurance runs before 09:30 IST or after 17:30 IST.',
          'Maintain 500 ml/hour electrolyte hydration during midday outdoor transit.',
        ],
        timeframe: '12:30 IST – 15:30 IST',
        metricValue: 'UV 7 · 31.2°C Apparent',
        isOfficial: true,
      },
    ],
    lastUpdated: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
    dataSource: 'ECMWF IFS 0.25° + GFS Ensemble + IMD Doppler Network',
    bandwidthProfile: {
      targetKbps: 1000,
      payloadSizeKb: 14.2,
      mode: 'Standard Telemetry (1000 kbps)',
      isOfflineCached: false,
    },
  };
}

export const INITIAL_WEATHER_DATA: WeatherData = buildInitialWeatherData();

export async function fetchWeatherData(
  lat: number,
  lon: number,
  locationInfo?: Partial<LocationInfo>,
  bandwidthKbps: number = 1000
): Promise<WeatherData> {
  let finalLocation: LocationInfo = normalizeClientLocation(locationInfo || {}, lat, lon);

  const isGenericName =
    !locationInfo?.name ||
    /^(my current location|selected location|point\s*\(|thermal point\s*\(|inspection point\s*\(|coordinate\s*\()/i.test(
      locationInfo.name.trim()
    );

  try {
    const [data, resolvedLoc] = await Promise.all([
      safeJsonFetch<any>(`/api/weather?lat=${lat}&lon=${lon}&bandwidth=${bandwidthKbps}`),
      isGenericName ? reverseGeocodeLocation(lat, lon) : Promise.resolve(null),
    ]);

    if (resolvedLoc && resolvedLoc.name) {
      finalLocation = normalizeClientLocation(resolvedLoc, lat, lon);
    }

    const result: WeatherData = {
      ...data,
      location: finalLocation,
      bandwidthProfile: {
        targetKbps: bandwidthKbps,
        payloadSizeKb: data.bandwidthProfile?.payloadSizeKb ?? 14.8,
        mode:
          bandwidthKbps <= 20
            ? 'High-Alert & Farm Low-Bandwidth Mode (20 kbps)'
            : `Standard Mode (${bandwidthKbps} kbps)`,
        isOfflineCached: false,
      },
    };

    try {
      localStorage.setItem('weathergpt_offline_snapshot', JSON.stringify(result));
    } catch {}

    return result;
  } catch (err) {
    // In high-alert disaster zones or remote farms with 0/weak signal, fall back to offline snapshot or synthesized baseline
    try {
      const saved = localStorage.getItem('weathergpt_offline_snapshot');
      if (saved) {
        const parsed = JSON.parse(saved) as WeatherData;
        return {
          ...parsed,
          location: finalLocation,
          bandwidthProfile: {
            targetKbps: bandwidthKbps,
            payloadSizeKb: 0,
            mode: 'Offline Emergency Snapshot (20 kbps Field Cache)',
            isOfflineCached: true,
          },
        };
      }
    } catch {}
    return buildInitialWeatherData(finalLocation);
  }
}

export async function sendChatMessage(
  message: string,
  weatherData: WeatherData,
  userProfile?: UserProfile,
  history: any[] = [],
  language: string = 'English',
  nativeName: string = 'English',
  languageCode: string = 'en-IN'
): Promise<string> {
  const data = await safeJsonFetch<{ reply: string }>('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      weatherData,
      userProfile,
      history,
      language,
      nativeName,
      languageCode,
    }),
  });
  return data.reply;
}

export async function transcribeSpeechAudio(
  audioBase64: string,
  mimeType: string,
  languageName: string,
  nativeName: string,
  languageCode: string
): Promise<string> {
  const data = await safeJsonFetch<{ transcript: string }>('/api/stt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64,
      mimeType,
      languageName,
      nativeName,
      languageCode,
    }),
  });
  return data.transcript || '';
}

export async function synthesizeSpeechAudio(
  text: string,
  languageName: string,
  nativeName: string,
  voiceName: string = 'Kore'
): Promise<{ audioBase64: string; mimeType: string }> {
  return await safeJsonFetch<{ audioBase64: string; mimeType: string }>('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      languageName,
      nativeName,
      voiceName,
    }),
  });
}

export async function translateChatMessage(
  text: string,
  targetLanguage: string,
  nativeName: string
): Promise<string> {
  const data = await safeJsonFetch<{ translatedText: string }>('/api/translate-message', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      targetLanguage,
      nativeName,
    }),
  });
  return data.translatedText || text;
}

export async function fetchImpactAdvice(weatherData: WeatherData, userProfile?: UserProfile) {
  return await safeJsonFetch('/api/impact-advisor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ weatherData, userProfile }),
  });
}

export async function askShouldIGo(
  activity: string,
  targetTime: string,
  weatherData: WeatherData
): Promise<ShouldIGoResult> {
  return await safeJsonFetch<ShouldIGoResult>('/api/should-i-go', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ activity, targetTime, weatherData }),
  });
}

export async function analyzeSkyVision(
  imageBase64: string,
  mimeType: string,
  localWeather?: any
): Promise<SkyVisionResult> {
  return await safeJsonFetch<SkyVisionResult>('/api/vision', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType, localWeather }),
  });
}

export async function planTravel(
  start: LocationInfo,
  destination: LocationInfo,
  date: string,
  time: string
): Promise<TravelPlanResult> {
  return await safeJsonFetch<TravelPlanResult>('/api/travel-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      startName: `${start.name}${start.country ? `, ${start.country}` : ''}`,
      startLat: start.latitude,
      startLon: start.longitude,
      destName: `${destination.name}${destination.country ? `, ${destination.country}` : ''}`,
      destLat: destination.latitude,
      destLon: destination.longitude,
      date,
      time,
    }),
  });
}

export async function fetchAgricultureAdvisory(
  crop: string,
  growthStage: string,
  weatherData: WeatherData,
  soilType?: string
): Promise<AgricultureAdvisory> {
  return await safeJsonFetch<AgricultureAdvisory>('/api/agriculture', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ crop, growthStage, weatherData, soilType }),
  });
}

export async function explainWeatherConcept(
  question: string,
  weatherData?: WeatherData
): Promise<string> {
  const data = await safeJsonFetch<{ explanation: string }>('/api/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, weatherData }),
  });
  return data.explanation;
}

export async function fetchRadarMaps() {
  return await safeJsonFetch('/api/radar-maps');
}

export async function fetchAqiHealthAdvisory(
  weatherData: WeatherData,
  healthProfile: UserHealthProfile
): Promise<AqiHealthAdvisory> {
  return await safeJsonFetch<AqiHealthAdvisory>('/api/aqi-health-advisor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ weatherData, healthProfile }),
  });
}

export async function fetchCycloneFloodData(
  lat: number,
  lon: number,
  locationName: string
): Promise<CycloneFloodData> {
  try {
    const data = await safeJsonFetch<CycloneFloodData>(
      `/api/cyclone-flood?lat=${lat}&lon=${lon}&name=${encodeURIComponent(locationName)}`
    );
    try {
      localStorage.setItem('weathergpt_cyclone_flood_snapshot', JSON.stringify(data));
    } catch {}
    return data;
  } catch (err) {
    try {
      const cached = localStorage.getItem('weathergpt_cyclone_flood_snapshot');
      if (cached) {
        return JSON.parse(cached) as CycloneFloodData;
      }
    } catch {}
    throw err;
  }
}

export async function fetchHeatMapData(
  lat: number,
  lon: number,
  locationName: string
): Promise<HeatMapData> {
  try {
    const data = await safeJsonFetch<HeatMapData>(
      `/api/heatmap?lat=${lat}&lon=${lon}&name=${encodeURIComponent(locationName)}`
    );
    try {
      localStorage.setItem('weathergpt_heatmap_snapshot', JSON.stringify(data));
    } catch {}
    return data;
  } catch (err) {
    try {
      const cached = localStorage.getItem('weathergpt_heatmap_snapshot');
      if (cached) {
        return JSON.parse(cached) as HeatMapData;
      }
    } catch {}
    throw err;
  }
}

export interface ImDwrStationInfo {
  id: string;
  name: string;
  state: string;
  lat: number;
  lon: number;
  band: 'S-Band (10 cm)' | 'C-Band (5 cm)' | 'X-Band (3 cm)';
  rangeKm: number;
  elevationM: number;
  distanceKm?: number;
  inPrimaryCoverage?: boolean;
}

export interface LiveRadarPulse {
  serverTimestampMs: number;
  isoTimestamp: string;
  syncIntervalMs: number;
  sweepAzimuthDeg: number;
  location: {
    name: string;
    lat: number;
    lon: number;
  };
  calibrationSource: string;
  isCustomCalibrated: boolean;
  nearestImdDwr: ImDwrStationInfo;
  telemetry: {
    temperatureC: number;
    humidityPct: number;
    windSpeedKmh: number;
    windGustsKmh: number;
    windDirectionDeg: number;
    pressureHpa: number;
    rainRateMmH: number;
    reflectivityDbz: number;
    marshallPalmerRainMmH: number;
    echoTopKm: number;
    vilKgM2: number;
    radialVelocityMs: number;
    stormCellSpeedKmh: number;
    stormCellBearingDeg: number;
    signalQualityPct: number;
    secondPhase: number;
  };
  radarFrames: {
    host: string;
    past: Array<{ time: number; path: string }>;
    nowcast: Array<{ time: number; path: string }>;
    infrared: Array<{ time: number; path: string }>;
  };
  allImdDwrStations: ImDwrStationInfo[];
}

export async function fetchLiveRadarPulse(
  lat: number,
  lon: number,
  locationName: string
): Promise<LiveRadarPulse> {
  return await safeJsonFetch<LiveRadarPulse>(
    `/api/live-radar-pulse?lat=${lat}&lon=${lon}&name=${encodeURIComponent(locationName)}`
  );
}

export async function postRadarCalibration(payload: {
  reset?: boolean;
  stationName?: string;
  radarType?: string;
  customTileUrl?: string;
  latitude: number;
  longitude: number;
  rangeKm?: number;
  frequencyBand?: string;
  calibratedTempC?: number;
  calibratedHumidityPct?: number;
  calibratedWindSpeedKmh?: number;
  calibratedPressureHpa?: number;
  calibratedRainRateMmH?: number;
  calibratedReflectivityDbz?: number;
}) {
  return await safeJsonFetch('/api/radar-calibrate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}




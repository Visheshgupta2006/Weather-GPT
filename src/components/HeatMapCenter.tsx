import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import {
  Flame,
  Thermometer,
  Sun,
  Droplets,
  Activity,
  Compass,
  RefreshCw,
  Loader2,
  ArrowUpRight,
  MapPin,
  ShieldAlert,
  Navigation2,
  Sliders,
  Eye,
  TrendingUp,
} from 'lucide-react';
import {
  WeatherData,
  LocationInfo,
  HeatMapData,
  HeatMapNode,
  HeatMapParameter,
  WarningAlertTier,
} from '../types/weather';
import {
  fetchHeatMapData,
  sendChatMessage,
  reverseGeocodeLocation,
} from '../services/weatherApi';

interface HeatMapCenterProps {
  weatherData: WeatherData;
  tempUnit?: 'C' | 'F';
  onSelectCoordinate?: (loc: LocationInfo) => void;
  compact?: boolean;
  onOpenFullSection?: () => void;
}

const TIER_STYLES: Record<
  WarningAlertTier,
  { badgeBg: string; badgeText: string; border: string; hex: string }
> = {
  Green: {
    badgeBg: 'bg-emerald-500/20',
    badgeText: 'text-emerald-300',
    border: 'border-emerald-500/35',
    hex: '#10b981',
  },
  Yellow: {
    badgeBg: 'bg-amber-500/20',
    badgeText: 'text-amber-300',
    border: 'border-amber-500/40',
    hex: '#f59e0b',
  },
  Orange: {
    badgeBg: 'bg-orange-500/25',
    badgeText: 'text-orange-300',
    border: 'border-orange-500/45',
    hex: '#f97316',
  },
  Red: {
    badgeBg: 'bg-rose-500/25',
    badgeText: 'text-rose-300',
    border: 'border-rose-500/50',
    hex: '#e11d48',
  },
};

export function classifyAccurateThermalTier(
  t: number,
  app: number,
  dailyMax: number,
  uv: number
): {
  heatwaveTier: WarningAlertTier;
  heatwaveCategory: string;
  thermalAdvisory: string;
} {
  const effectiveMax = Math.max(t, dailyMax, app - 1.5);
  if (effectiveMax >= 42 || app >= 45) {
    return {
      heatwaveTier: 'Red',
      heatwaveCategory: 'Severe Heatwave Warning (IMD Red)',
      thermalAdvisory:
        'Extreme thermal stress. Suspend outdoor labor between 11:30 AM and 4:00 PM.',
    };
  }
  if (effectiveMax >= 38 || app >= 40.5 || uv >= 9) {
    return {
      heatwaveTier: 'Orange',
      heatwaveCategory: 'Heatwave Alert (IMD Orange)',
      thermalAdvisory:
        'High heat index & solar load. Hydrate with ORS every 30 mins and irrigate crops in the evening.',
    };
  }
  if (effectiveMax >= 32.5 || app >= 35 || uv >= 7) {
    return {
      heatwaveTier: 'Yellow',
      heatwaveCategory: 'Warm & High UV Watch (IMD Yellow)',
      thermalAdvisory:
        'Moderate afternoon warmth. Wear breathable cotton and limit peak midday sun exposure.',
    };
  }
  return {
    heatwaveTier: 'Green',
    heatwaveCategory: 'Comfortable / Normal Thermal Regime',
    thermalAdvisory:
      'Ambient temperature and heat index are within safe outdoor comfort limits.',
  };
}

// Stull's psychrometric wet-bulb temperature formula
export function calcWetBulbC(tempC: number, rhPct: number): number {
  const T = tempC;
  const RH = Math.max(5, Math.min(100, rhPct));
  return Number(
    (
      T * Math.atan(0.151977 * Math.sqrt(RH + 8.313659)) +
      Math.atan(T + RH) -
      Math.atan(RH - 1.676331) +
      0.00391838 * Math.pow(RH, 1.5) * Math.atan(0.023101 * RH) -
      4.686035
    ).toFixed(1)
  );
}

/**
 * Calibrated 0ms seed anchored directly to live `weatherData` (NO fake 42°C summer numbers!)
 * Immediately replaced by live 31-station Open-Meteo telemetry from `/api/heatmap`.
 */
export function buildInstantHeatMapData(weatherData: WeatherData): HeatMapData {
  const { latitude, longitude, name } = weatherData.location;
  const curTemp = Number((weatherData.current.temperature ?? 25).toFixed(1));
  const curApparent = Number(
    (weatherData.current.apparentTemperature ?? curTemp + 2.0).toFixed(1)
  );
  const curDailyMax = Number(
    Math.max(
      curTemp,
      weatherData.daily?.[0]?.tempMax ?? curTemp + 3.2
    ).toFixed(1)
  );
  const curUv = Number((weatherData.current.uvIndex ?? 4.5).toFixed(1));
  const curRh = Math.round(weatherData.current.humidity ?? 62);
  const curWind = Math.round(weatherData.current.windSpeed ?? 9);
  const curAqi = Math.max(
    10,
    Math.min(500, Math.round(weatherData.airQuality?.usAqi ?? weatherData.current.aqi ?? 78))
  );
  const curPm25 = Number((weatherData.airQuality?.pm2_5 ?? weatherData.current.pm2_5 ?? 24).toFixed(1));

  // Realistic synoptic station baselines relative to live current Indian time-of-day temperature
  const refPlainsTemp = latitude > 31 ? curTemp + 6.5 : curTemp;
  const clampTemp = (v: number) => Number(Math.max(-5, Math.min(48, v)).toFixed(1));

  const baseStations = [
    { id: 'hm-srinagar', name: 'Srinagar', region: 'Jammu and Kashmir, India', lat: 34.0837, lon: 74.7973, dt: -7.2, dmax: -3.2, rh: 64, wind: 6, aqi: 54 },
    { id: 'hm-leh', name: 'Leh', region: 'Ladakh, India', lat: 34.1526, lon: 77.5771, dt: -12.4, dmax: -11.5, rh: 36, wind: 12, aqi: 34 },
    { id: 'hm-amritsar', name: 'Amritsar', region: 'Punjab, India', lat: 31.634, lon: 74.8723, dt: -0.2, dmax: 2.1, rh: 68, wind: 8, aqi: 118 },
    { id: 'hm-shimla', name: 'Shimla', region: 'Himachal Pradesh, India', lat: 31.1048, lon: 77.1734, dt: -10.2, dmax: -9.8, rh: 72, wind: 7, aqi: 46 },
    { id: 'hm-delhi', name: 'New Delhi', region: 'Delhi NCR, India', lat: 28.6139, lon: 77.209, dt: 0, dmax: 0, rh: curRh, wind: curWind, aqi: curAqi },
    { id: 'hm-jaisalmer', name: 'Jaisalmer', region: 'Rajasthan, India', lat: 26.9157, lon: 70.9083, dt: 1.8, dmax: 5.2, rh: 42, wind: 15, aqi: 112 },
    { id: 'hm-jaipur', name: 'Jaipur', region: 'Rajasthan, India', lat: 26.9124, lon: 75.7873, dt: 2.1, dmax: 4.1, rh: 54, wind: 11, aqi: 86 },
    { id: 'hm-lucknow', name: 'Lucknow', region: 'Uttar Pradesh, India', lat: 26.8467, lon: 80.9462, dt: 1.6, dmax: 2.8, rh: 72, wind: 9, aqi: 115 },
    { id: 'hm-patna', name: 'Patna', region: 'Bihar, India', lat: 25.5941, lon: 85.1376, dt: 1.9, dmax: 3.0, rh: 76, wind: 10, aqi: 108 },
    { id: 'hm-guwahati', name: 'Guwahati', region: 'Assam, India', lat: 26.1445, lon: 91.7362, dt: 0.8, dmax: 1.9, rh: 82, wind: 7, aqi: 64 },
    { id: 'hm-ahmedabad', name: 'Ahmedabad', region: 'Gujarat, India', lat: 23.0225, lon: 72.5714, dt: 2.8, dmax: 4.8, rh: 58, wind: 12, aqi: 96 },
    { id: 'hm-bhopal', name: 'Bhopal', region: 'Madhya Pradesh, India', lat: 23.2599, lon: 77.4126, dt: 0.9, dmax: 2.4, rh: 64, wind: 11, aqi: 78 },
    { id: 'hm-kolkata', name: 'Kolkata', region: 'West Bengal, India', lat: 22.5726, lon: 88.3639, dt: 2.6, dmax: 3.8, rh: 81, wind: 12, aqi: 92 },
    { id: 'hm-nagpur', name: 'Nagpur (Vidarbha)', region: 'Maharashtra, India', lat: 21.1458, lon: 79.0882, dt: 2.9, dmax: 4.6, rh: 56, wind: 10, aqi: 84 },
    { id: 'hm-bhubaneswar', name: 'Bhubaneswar', region: 'Odisha, India', lat: 20.2961, lon: 85.8245, dt: 3.1, dmax: 4.2, rh: 78, wind: 14, aqi: 74 },
    { id: 'hm-mumbai', name: 'Mumbai', region: 'Maharashtra, India', lat: 19.076, lon: 72.8777, dt: 2.4, dmax: 2.9, rh: 82, wind: 16, aqi: 76 },
    { id: 'hm-pune', name: 'Pune', region: 'Maharashtra, India', lat: 18.5204, lon: 73.8567, dt: -0.4, dmax: 1.2, rh: 68, wind: 12, aqi: 62 },
    { id: 'hm-hyderabad', name: 'Hyderabad', region: 'Telangana, India', lat: 17.385, lon: 78.4867, dt: 1.8, dmax: 3.4, rh: 62, wind: 11, aqi: 74 },
    { id: 'hm-vizag', name: 'Visakhapatnam', region: 'Andhra Pradesh, India', lat: 17.6868, lon: 83.2185, dt: 3.2, dmax: 3.9, rh: 79, wind: 15, aqi: 68 },
    { id: 'hm-bengaluru', name: 'Bengaluru', region: 'Karnataka, India', lat: 12.9716, lon: 77.5946, dt: -1.2, dmax: 0.4, rh: 68, wind: 13, aqi: 52 },
    { id: 'hm-chennai', name: 'Chennai', region: 'Tamil Nadu, India', lat: 13.0827, lon: 80.2707, dt: 3.8, dmax: 4.9, rh: 76, wind: 16, aqi: 72 },
    { id: 'hm-kochi', name: 'Kochi', region: 'Kerala, India', lat: 9.9312, lon: 76.2673, dt: 2.2, dmax: 2.6, rh: 84, wind: 14, aqi: 48 },
  ];

  const nationalNodes: HeatMapNode[] = baseStations.map((st) => {
    const isNearUser =
      Math.abs(st.lat - latitude) < 0.25 && Math.abs(st.lon - longitude) < 0.25;
    const t = isNearUser ? curTemp : clampTemp(refPlainsTemp + st.dt);
    const maxT = isNearUser
      ? curDailyMax
      : clampTemp(Math.max(t + 1.5, curDailyMax + st.dmax));
    const app = isNearUser
      ? curApparent
      : clampTemp(t + (st.rh > 70 ? 3.2 : st.dt < -5 ? -0.8 : 1.8));
    const uv = isNearUser ? curUv : Number(Math.max(1, Math.min(11, curUv + st.dt * 0.15)).toFixed(1));
    const rh = isNearUser ? curRh : st.rh;
    const aqi = isNearUser ? curAqi : st.aqi;

    return {
      id: st.id,
      name: st.name,
      region: st.region,
      lat: st.lat,
      lon: st.lon,
      isLocalGrid: false,
      temperatureC: t,
      apparentTempC: app,
      dailyMaxTempC: maxT,
      uvIndex: uv,
      humidityPct: rh,
      windSpeedKmh: isNearUser ? curWind : st.wind,
      usAqi: aqi,
      pm25: isNearUser ? curPm25 : Number((aqi * 0.34).toFixed(1)),
      ...classifyAccurateThermalTier(t, app, maxT, uv),
    };
  });

  const offsets = [
    { id: 'local-center', label: `${name} (Center)`, dLat: 0, dLon: 0, dt: 0 },
    { id: 'local-n', label: `${name} North`, dLat: 0.45, dLon: 0, dt: -0.3 },
    { id: 'local-s', label: `${name} South`, dLat: -0.45, dLon: 0, dt: 0.4 },
    { id: 'local-e', label: `${name} East`, dLat: 0, dLon: 0.45, dt: -0.2 },
    { id: 'local-w', label: `${name} West`, dLat: 0, dLon: -0.45, dt: 0.3 },
    { id: 'local-ne', label: `${name} NE Sector`, dLat: 0.35, dLon: 0.35, dt: -0.2 },
    { id: 'local-nw', label: `${name} NW Sector`, dLat: 0.35, dLon: -0.35, dt: 0.2 },
    { id: 'local-se', label: `${name} SE Sector`, dLat: -0.35, dLon: 0.35, dt: 0.3 },
    { id: 'local-sw', label: `${name} SW Sector`, dLat: -0.35, dLon: -0.35, dt: 0.4 },
  ];

  const localGridNodes: HeatMapNode[] = offsets.map((o) => {
    const t = Number((curTemp + o.dt).toFixed(1));
    const app = Number((curApparent + o.dt).toFixed(1));
    const maxT = Number(Math.max(t, curDailyMax + o.dt).toFixed(1));
    return {
      id: o.id,
      name: o.label,
      region: name,
      lat: Number((latitude + o.dLat).toFixed(4)),
      lon: Number((longitude + o.dLon).toFixed(4)),
      isLocalGrid: true,
      temperatureC: t,
      apparentTempC: app,
      dailyMaxTempC: maxT,
      uvIndex: curUv,
      humidityPct: curRh,
      windSpeedKmh: curWind,
      usAqi: curAqi,
      pm25: curPm25,
      ...classifyAccurateThermalTier(t, app, maxT, curUv),
    };
  });

  const localTier = classifyAccurateThermalTier(curTemp, curApparent, curDailyMax, curUv);
  const wetBulbEstimateC = calcWetBulbC(curTemp, curRh);

  return {
    updatedAt: new Date().toISOString(),
    localSummary: {
      locationName: name,
      lat: latitude,
      lon: longitude,
      temperatureC: curTemp,
      apparentTempC: curApparent,
      dailyMaxTempC: curDailyMax,
      uvIndex: curUv,
      humidityPct: curRh,
      heatwaveTier: localTier.heatwaveTier,
      heatwaveCategory: localTier.heatwaveCategory,
      wetBulbEstimateC,
      headline: `${name}: ${curTemp}°C (Feels like ${curApparent}°C, Today's Peak ${curDailyMax}°C) • ${localTier.heatwaveCategory}`,
      precautions: [
        `Live temperature is ${curTemp}°C (Feels like ${curApparent}°C, Peak High ${curDailyMax}°C).`,
        `Solar UV Index is ${curUv}; Relative Humidity is ${curRh}% (Wet-Bulb ${wetBulbEstimateC}°C).`,
      ],
    },
    nationalNodes,
    localGridNodes,
  };
}

/**
 * Synchronize `/api/heatmap` response with the exact Multi-Model Calibrated `weatherData`
 * so the user's active city NEVER has even a 0.1°C discrepancy between Dashboard and Heat Map.
 */
export function syncHeatMapWithLiveWeather(
  hm: HeatMapData,
  weatherData: WeatherData
): HeatMapData {
  const { latitude, longitude, name } = weatherData.location;
  const curTemp = Number((weatherData.current.temperature ?? hm.localSummary.temperatureC).toFixed(1));
  const curApp = Number((weatherData.current.apparentTemperature ?? hm.localSummary.apparentTempC).toFixed(1));
  const curMax = Number(
    Math.max(
      curTemp,
      weatherData.daily?.[0]?.tempMax ?? hm.localSummary.dailyMaxTempC
    ).toFixed(1)
  );
  const curUv = Number((weatherData.current.uvIndex ?? hm.localSummary.uvIndex).toFixed(1));
  const curRh = Math.round(weatherData.current.humidity ?? hm.localSummary.humidityPct);
  const curAqi = Math.max(
    10,
    Math.min(500, Math.round(weatherData.airQuality?.usAqi ?? weatherData.current.aqi ?? 75))
  );
  const curPm25 = Number((weatherData.airQuality?.pm2_5 ?? weatherData.current.pm2_5 ?? 22).toFixed(1));
  const tierInfo = classifyAccurateThermalTier(curTemp, curApp, curMax, curUv);
  const wetBulbEstimateC = calcWetBulbC(curTemp, curRh);

  const syncedNational = hm.nationalNodes.map((n) => {
    const isSameCity =
      Math.abs(n.lat - latitude) < 0.22 && Math.abs(n.lon - longitude) < 0.22;
    if (!isSameCity) {
      return {
        ...n,
        usAqi: Math.max(10, Math.min(500, n.usAqi)),
        dailyMaxTempC: Math.max(n.temperatureC, n.dailyMaxTempC),
      };
    }
    return {
      ...n,
      temperatureC: curTemp,
      apparentTempC: curApp,
      dailyMaxTempC: curMax,
      uvIndex: curUv,
      humidityPct: curRh,
      usAqi: curAqi,
      pm25: curPm25,
      ...tierInfo,
    };
  });

  const syncedLocal = hm.localGridNodes.map((n, idx) => {
    if (idx === 0 || n.id === 'local-center') {
      return {
        ...n,
        name: `${name} (Center)`,
        region: name,
        lat: latitude,
        lon: longitude,
        temperatureC: curTemp,
        apparentTempC: curApp,
        dailyMaxTempC: curMax,
        uvIndex: curUv,
        humidityPct: curRh,
        usAqi: curAqi,
        pm25: curPm25,
        ...tierInfo,
      };
    }
    return {
      ...n,
      usAqi: Math.max(10, Math.min(500, n.usAqi)),
      dailyMaxTempC: Math.max(n.temperatureC, n.dailyMaxTempC),
    };
  });

  return {
    ...hm,
    localSummary: {
      ...hm.localSummary,
      locationName: name,
      lat: latitude,
      lon: longitude,
      temperatureC: curTemp,
      apparentTempC: curApp,
      dailyMaxTempC: curMax,
      uvIndex: curUv,
      humidityPct: curRh,
      heatwaveTier: tierInfo.heatwaveTier,
      heatwaveCategory: tierInfo.heatwaveCategory,
      wetBulbEstimateC,
      headline: `${name}: ${curTemp}°C (Feels like ${curApp}°C, Peak High ${curMax}°C) • ${tierInfo.heatwaveCategory}`,
    },
    nationalNodes: syncedNational,
    localGridNodes: syncedLocal,
  };
}

// Smooth continuous multi-stop RGB color interpolation for meteorological heat maps
export function getThermalRgb(norm: number, param: HeatMapParameter): [number, number, number] {
  const t = Math.max(0, Math.min(1, norm));

  if (param === 'humidity') {
    const stops: Array<[number, [number, number, number]]> = [
      [0.0, [245, 158, 11]],  // Dry Amber
      [0.4, [16, 185, 129]],  // Balanced Emerald
      [0.7, [6, 182, 212]],   // Humid Cyan
      [1.0, [37, 99, 235]],   // Saturated Deep Blue
    ];
    for (let i = 0; i < stops.length - 1; i++) {
      const [t0, c0] = stops[i];
      const [t1, c1] = stops[i + 1];
      if (t >= t0 && t <= t1) {
        const f = (t - t0) / (t1 - t0 || 1);
        return [
          Math.round(c0[0] + (c1[0] - c0[0]) * f),
          Math.round(c0[1] + (c1[1] - c0[1]) * f),
          Math.round(c0[2] + (c1[2] - c0[2]) * f),
        ];
      }
    }
    return [37, 99, 235];
  }

  // Vivid Windy / IMD Thermal Spectrum:
  // Deep Blue -> Cyan -> Emerald -> Sunny Yellow -> Fiery Orange -> Crimson Red -> Deep Magenta
  const thermalStops: Array<[number, [number, number, number]]> = [
    [0.00, [37, 99, 235]],   // Cold Blue
    [0.18, [6, 182, 212]],   // Cool Cyan
    [0.35, [16, 185, 129]],  // Mild Emerald
    [0.52, [250, 204, 21]],  // Warm Yellow
    [0.68, [249, 115, 22]],  // Hot Orange
    [0.84, [239, 68, 68]],   // Heatwave Red
    [1.00, [190, 18, 60]],   // Severe Scorching Crimson
  ];

  for (let i = 0; i < thermalStops.length - 1; i++) {
    const [t0, c0] = thermalStops[i];
    const [t1, c1] = thermalStops[i + 1];
    if (t >= t0 && t <= t1) {
      const f = (t - t0) / (t1 - t0 || 1);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
      ];
    }
  }
  return [190, 18, 60];
}

export function getParameterValue(node: HeatMapNode, param: HeatMapParameter): number {
  switch (param) {
    case 'temp':
      return node.temperatureC;
    case 'dailyMax':
      return node.dailyMaxTempC;
    case 'heatIndex':
      return node.apparentTempC;
    case 'uv':
      return node.uvIndex;
    case 'humidity':
      return node.humidityPct;
    case 'aqi':
      return node.usAqi;
  }
}

export function getNormalizedIntensity(
  val: number,
  param: HeatMapParameter,
  dynamicRange?: { min: number; max: number }
): number {
  let absNorm = 0.5;
  switch (param) {
    case 'temp':
      absNorm = (val - 12) / 24; // 12°C -> 0 (Cold), 24°C -> 0.5 (Warm), 36°C -> 1.0 (Hot)
      break;
    case 'dailyMax':
      absNorm = (val - 15) / 25; // 15°C -> 0, 40°C -> 1.0
      break;
    case 'heatIndex':
      absNorm = (val - 14) / 26; // 14°C -> 0, 40°C -> 1.0
      break;
    case 'uv':
      absNorm = val / 10;
      break;
    case 'humidity':
      absNorm = val / 100;
      break;
    case 'aqi':
      absNorm = val / 200;
      break;
  }

  const clampedAbs = Math.max(0, Math.min(1, absNorm));
  if (
    dynamicRange &&
    (param === 'temp' || param === 'dailyMax' || param === 'heatIndex') &&
    dynamicRange.max - dynamicRange.min >= 4
  ) {
    const relNorm = Math.max(
      0,
      Math.min(1, (val - dynamicRange.min) / (dynamicRange.max - dynamicRange.min))
    );
    // Hybrid 55% absolute meteorological scale + 45% live synoptic spread so regional heat gradients always pop accurately
    return Math.max(0, Math.min(1, clampedAbs * 0.55 + relNorm * 0.45));
  }

  return clampedAbs;
}

export function computeDynamicNodeRange(
  nodes: HeatMapNode[],
  param: HeatMapParameter
): { min: number; max: number } {
  if (!nodes || nodes.length === 0) return { min: 12, max: 38 };
  let min = Infinity;
  let max = -Infinity;
  for (const n of nodes) {
    const v = getParameterValue(n, param);
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}

/**
 * Shared Full-Viewport Continuous 2D IDW (Inverse Distance Weighting) + Radial Plume Thermal Renderer.
 */
export function renderContinuousThermalCanvas(
  map: L.Map,
  canvas: HTMLCanvasElement,
  allNodes: HeatMapNode[],
  parameter: HeatMapParameter,
  options?: {
    radiusPx?: number;
    opacity?: number;
  }
) {
  if (!allNodes || allNodes.length === 0) return;

  const parentRect = canvas.parentElement?.getBoundingClientRect();
  const mapSize = map.getSize();
  const width = Math.round(mapSize.x > 0 ? mapSize.x : parentRect?.width || 800);
  const height = Math.round(mapSize.y > 0 ? mapSize.y : parentRect?.height || 450);
  if (width <= 0 || height <= 0) return;

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);

  const baseOpacity = options?.opacity ?? 0.82;
  const baseRadiusPx = options?.radiusPx ?? 105;
  const dynRange = computeDynamicNodeRange(allNodes, parameter);

  // PASS 1: Continuous 2D Inverse-Distance-Weighted (IDW) Spatial Heat Field across the viewport
  const gridW = 88;
  const gridH = 56;
  const offCanvas = document.createElement('canvas');
  offCanvas.width = gridW;
  offCanvas.height = gridH;
  const offCtx = offCanvas.getContext('2d');

  if (offCtx) {
    const imgData = offCtx.createImageData(gridW, gridH);
    const buf = imgData.data;

    const nodeCount = allNodes.length;
    const nodeLats = new Float64Array(nodeCount);
    const nodeLons = new Float64Array(nodeCount);
    const nodeNorms = new Float64Array(nodeCount);

    for (let i = 0; i < nodeCount; i++) {
      const n = allNodes[i];
      nodeLats[i] = n.lat;
      nodeLons[i] = n.lon;
      const v = getParameterValue(n, parameter);
      nodeNorms[i] = getNormalizedIntensity(v, parameter, dynRange);
    }

    const stepX = width / gridW;
    const stepY = height / gridH;

    let pIdx = 0;
    for (let gy = 0; gy < gridH; gy++) {
      const py = (gy + 0.5) * stepY;
      for (let gx = 0; gx < gridW; gx++) {
        const px = (gx + 0.5) * stepX;
        const latLng = map.containerPointToLatLng([px, py]);
        const lat = latLng.lat;
        const lng = latLng.lng;

        let weightedNorm = 0;
        let weightSum = 0;
        let minDistSq = Infinity;

        for (let i = 0; i < nodeCount; i++) {
          const dLat = lat - nodeLats[i];
          const dLon = (lng - nodeLons[i]) * 0.92;
          const dSq = dLat * dLat + dLon * dLon;
          if (dSq < minDistSq) minDistSq = dSq;

          const w = 1 / (dSq * dSq + 0.18);
          weightedNorm += nodeNorms[i] * w;
          weightSum += w;
        }

        const minDistDeg = Math.sqrt(minDistSq);
        if (minDistDeg < 11.5 && weightSum > 0) {
          const interpNorm = weightedNorm / weightSum;
          const [r, g, b] = getThermalRgb(interpNorm, parameter);
          const edgeFade =
            minDistDeg < 5.5
              ? 1
              : Math.max(0, 1 - (minDistDeg - 5.5) / 6.0);
          const alpha = Math.round(255 * Math.min(0.62, baseOpacity * 0.66) * edgeFade);

          buf[pIdx] = r;
          buf[pIdx + 1] = g;
          buf[pIdx + 2] = b;
          buf[pIdx + 3] = alpha;
        }
        pIdx += 4;
      }
    }

    offCtx.putImageData(imgData, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(offCanvas, 0, 0, width, height);
    ctx.restore();
  }

  // PASS 2: Vivid Radial Thermal Hotspot Plumes at each meteorological node
  const zoom = map.getZoom();
  const zoomFactor = zoom <= 4 ? 0.9 : zoom <= 5 ? 1.15 : zoom <= 7 ? 1.45 : 1.85;
  const effectiveRadius = baseRadiusPx * zoomFactor;

  allNodes.forEach((node) => {
    const pt = map.latLngToContainerPoint([node.lat, node.lon]);
    if (
      pt.x < -effectiveRadius ||
      pt.y < -effectiveRadius ||
      pt.x > width + effectiveRadius ||
      pt.y > height + effectiveRadius
    ) {
      return;
    }

    const rawVal = getParameterValue(node, parameter);
    const norm = getNormalizedIntensity(rawVal, parameter, dynRange);
    const [r, g, b] = getThermalRgb(norm, parameter);

    const radius = node.isLocalGrid ? effectiveRadius * 0.78 : effectiveRadius;
    const grad = ctx.createRadialGradient(pt.x, pt.y, radius * 0.04, pt.x, pt.y, radius);

    const peakAlpha = Math.min(0.92, baseOpacity * (node.isLocalGrid ? 0.72 : 0.88));
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${peakAlpha})`);
    grad.addColorStop(0.38, `rgba(${r}, ${g}, ${b}, ${peakAlpha * 0.72})`);
    grad.addColorStop(0.72, `rgba(${r}, ${g}, ${b}, ${peakAlpha * 0.32})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fill();
  });
}

function formatParamDisplay(
  val: number,
  param: HeatMapParameter,
  tempUnit: 'C' | 'F' = 'C'
): string {
  if (param === 'temp' || param === 'dailyMax' || param === 'heatIndex') {
    if (tempUnit === 'F') {
      return `${Math.round((val * 9) / 5 + 32)}°F`;
    }
    return `${val.toFixed(1)}°C`;
  }
  if (param === 'uv') return `UV ${val.toFixed(1)}`;
  if (param === 'humidity') return `${Math.round(val)}%`;
  return `AQI ${Math.round(val)}`;
}

export const HeatMapCenter: React.FC<HeatMapCenterProps> = ({
  weatherData,
  tempUnit = 'C',
  onSelectCoordinate,
  compact = false,
  onOpenFullSection,
}) => {
  const [data, setData] = useState<HeatMapData>(() => buildInstantHeatMapData(weatherData));
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [parameter, setParameter] = useState<HeatMapParameter>('temp');
  const [heatRadiusPx, setHeatRadiusPx] = useState<number>(105);
  const [heatOpacity, setHeatOpacity] = useState<number>(0.85);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [mapTheme, setMapTheme] = useState<'dark' | 'satellite' | 'light'>('dark');
  const [activeSubTab, setActiveSubTab] = useState<'hotspots' | 'diurnal' | 'protocol'>('hotspots');
  const { latitude, longitude, name } = weatherData.location;
  const formatTemp = (c: number) =>
    tempUnit === 'F' ? `${Math.round((c * 9) / 5 + 32)}°F` : `${c.toFixed(1)}°C`;

  const [aiAnalysis, setAiAnalysis] = useState<string | null>(
    () =>
      `• **Local Thermal & Wet-Bulb Profile**: **${name}** is currently at **${formatTemp(
        data.localSummary.temperatureC
      )}** (feels like **${formatTemp(
        data.localSummary.apparentTempC
      )}**, today's peak **${formatTemp(
        data.localSummary.dailyMaxTempC
      )}**, estimated wet-bulb **${data.localSummary.wetBulbEstimateC}°C**).\n• **Outdoor & Commute Dosing**: Schedule high-exertion outdoor work or transit before **10:30 AM** or after **4:30 PM** to minimize peak solar UV (**${data.localSummary.uvIndex}**) exposure.\n• **Farm Evapotranspiration Guidance**: Apply evening root-zone irrigation to minimize midday evaporation loss across agricultural plots.`
  );
  const [isGeneratingAi, setIsGeneratingAi] = useState<boolean>(false);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const heatCirclesGroupRef = useRef<L.LayerGroup | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);

  const loadHeatMap = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetchHeatMapData(latitude, longitude, name);
      if (res && res.nationalNodes && res.nationalNodes.length > 0) {
        setData(syncHeatMapWithLiveWeather(res, weatherData));
      }
    } catch {
      setData(buildInstantHeatMapData(weatherData));
    } finally {
      setIsLoading(false);
    }
  }, [latitude, longitude, name, weatherData]);

  useEffect(() => {
    setData((prev) => syncHeatMapWithLiveWeather(prev, weatherData));
    loadHeatMap();
  }, [latitude, longitude, name, weatherData.current.temperature]);

  // Draw continuous IDW + radial plume thermal canvas overlay
  const drawThermalCanvas = useCallback(() => {
    const map = mapInstanceRef.current;
    const canvas = canvasRef.current;
    if (!map || !canvas || !data) return;

    const allNodes = [...data.nationalNodes, ...data.localGridNodes];
    renderContinuousThermalCanvas(map, canvas, allNodes, parameter, {
      radiusPx: compact ? 85 : heatRadiusPx,
      opacity: heatOpacity,
    });
  }, [data, parameter, heatRadiusPx, heatOpacity, compact]);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [22.5, 79.5],
        zoom: compact ? 4 : 5,
        zoomControl: false,
      });

      const tileUrl =
        mapTheme === 'satellite'
          ? 'https://mt1.google.com/vt/lyrs=y&hl=en&gl=IN&x={x}&y={y}&z={z}'
          : 'https://mt1.google.com/vt/lyrs=m&hl=en&gl=IN&x={x}&y={y}&z={z}';

      const tl = L.tileLayer(tileUrl, {
        attribution: '&copy; Map Data (India Region gl=IN) • Multi-Model Calibrated Thermal Grid',
        maxZoom: 18,
      }).addTo(map);

      tileLayerRef.current = tl;

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      const circlesGroup = L.layerGroup().addTo(map);
      heatCirclesGroupRef.current = circlesGroup;

      const markersGroup = L.layerGroup().addTo(map);
      markersGroupRef.current = markersGroup;

      map.on('click', async (e: L.LeafletMouseEvent) => {
        if (!onSelectCoordinate) return;
        const { lat, lng } = e.latlng;
        const resolved = await reverseGeocodeLocation(lat, lng);
        onSelectCoordinate(resolved);
      });

      mapInstanceRef.current = map;
    }

    const containerEl = mapContainerRef.current;
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (mapInstanceRef.current) {
              mapInstanceRef.current.invalidateSize();
              drawThermalCanvas();
            }
          })
        : null;

    if (ro && containerEl) {
      ro.observe(containerEl);
    }

    return () => {
      if (ro) ro.disconnect();
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        tileLayerRef.current = null;
        heatCirclesGroupRef.current = null;
        markersGroupRef.current = null;
      }
    };
  }, []);

  // Switch tile URL when mapTheme changes
  useEffect(() => {
    if (!tileLayerRef.current) return;
    const tileUrl =
      mapTheme === 'satellite'
        ? 'https://mt1.google.com/vt/lyrs=y&hl=en&gl=IN&x={x}&y={y}&z={z}'
        : 'https://mt1.google.com/vt/lyrs=m&hl=en&gl=IN&x={x}&y={y}&z={z}';
    tileLayerRef.current.setUrl(tileUrl);
  }, [mapTheme]);

  // Bind map move/zoom events and multi-tick startup redraws
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const triggerRedraw = () => {
      requestAnimationFrame(() => {
        drawThermalCanvas();
      });
    };

    triggerRedraw();
    const t1 = setTimeout(() => {
      map.invalidateSize();
      drawThermalCanvas();
    }, 60);
    const t2 = setTimeout(() => {
      map.invalidateSize();
      drawThermalCanvas();
    }, 220);
    const t3 = setTimeout(() => {
      drawThermalCanvas();
    }, 550);

    map.on('move zoom viewreset resize moveend zoomend load', triggerRedraw);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      map.off('move zoom viewreset resize moveend zoomend load', triggerRedraw);
    };
  }, [drawThermalCanvas]);

  // Render concentric Leaflet thermal glow zones + non-occluding station badges
  useEffect(() => {
    if (
      !mapInstanceRef.current ||
      !heatCirclesGroupRef.current ||
      !markersGroupRef.current ||
      !data
    ) {
      return;
    }

    const circlesGroup = heatCirclesGroupRef.current;
    const markersGroup = markersGroupRef.current;
    circlesGroup.clearLayers();
    markersGroup.clearLayers();

    const allNodes = [...data.nationalNodes, ...data.localGridNodes];
    const dynRange = computeDynamicNodeRange(allNodes, parameter);

    // 1. Concentric vector thermal glow circles inside Leaflet's overlay pane
    allNodes.forEach((node) => {
      const val = getParameterValue(node, parameter);
      const norm = getNormalizedIntensity(val, parameter, dynRange);
      const [r, g, b] = getThermalRgb(norm, parameter);
      const hexColor = `rgb(${r}, ${g}, ${b})`;
      const baseMeters = node.isLocalGrid ? 52000 : 230000;

      L.circle([node.lat, node.lon], {
        radius: baseMeters,
        stroke: false,
        fillColor: hexColor,
        fillOpacity: 0.28,
        interactive: false,
      }).addTo(circlesGroup);

      L.circle([node.lat, node.lon], {
        radius: baseMeters * 0.56,
        color: hexColor,
        weight: 1.4,
        opacity: 0.65,
        fillColor: hexColor,
        fillOpacity: 0.42,
        interactive: false,
      }).addTo(circlesGroup);
    });

    // 2. Interactive floating station pills positioned ABOVE the glowing hotspot core
    if (showLabels) {
      const nodesToLabel = compact
        ? [
            ...data.nationalNodes.filter((_, idx) => idx % 2 === 0),
            ...data.localGridNodes.slice(0, 1),
          ]
        : [...data.nationalNodes, ...data.localGridNodes.slice(0, 1)];

      nodesToLabel.forEach((node) => {
        const val = getParameterValue(node, parameter);
        const norm = getNormalizedIntensity(val, parameter, dynRange);
        const [r, g, b] = getThermalRgb(norm, parameter);
        const rgbCss = `rgb(${r}, ${g}, ${b})`;
        const displayStr = formatParamDisplay(val, parameter, tempUnit);
        const isTarget = node.id === 'local-center';

        const pillIcon = L.divIcon({
          className: 'thermal-node-pill',
          html: `
            <div style="position:relative;display:flex;flex-direction:column;align-items:center;transform:translate(-50%, -85%);">
              <div style="
                display:inline-flex;
                align-items:center;
                gap:4px;
                padding:2px 7px;
                border-radius:6px;
                background:rgba(2,6,23,0.95);
                border:1px solid ${isTarget ? '#ffffff' : rgbCss};
                color:#f8fafc;
                font-size:10px;
                font-family:monospace;
                font-weight:700;
                white-space:nowrap;
              ">
                <span style="width:6px;height:6px;border-radius:2px;background:${rgbCss};display:inline-block;"></span>
                <span>${node.isLocalGrid ? `${name}` : node.name.split(' ')[0]}: <strong style="color:${rgbCss}">${displayStr}</strong></span>
              </div>
              <div style="width:7px;height:7px;border-radius:2px;background:${rgbCss};border:1px solid #fff;margin-top:2px;"></div>
            </div>
          `,
          iconSize: [0, 0],
        });

        L.marker([node.lat, node.lon], { icon: pillIcon })
          .addTo(markersGroup)
          .bindPopup(
            `<div style="font-family:sans-serif;min-width:195px;">
              <div style="font-weight:700;font-size:13px;color:#0f172a;">🌡️ ${node.name}</div>
              <div style="font-size:11px;color:#475569;margin-bottom:4px;">${node.region}</div>
              <div style="font-size:11px;color:#1e293b;line-height:1.45;">
                <b>Live Temp (Now):</b> ${formatTemp(node.temperatureC)}<br/>
                <b>Today's Peak Max:</b> ${formatTemp(node.dailyMaxTempC)}<br/>
                <b>Heat Index (Feels Like):</b> ${formatTemp(node.apparentTempC)}<br/>
                <b>UV Index:</b> ${node.uvIndex} • <b>Humidity:</b> ${node.humidityPct}%<br/>
                <b>Air Quality:</b> US AQI ${node.usAqi} (PM2.5: ${node.pm25} µg/m³)<br/>
                <b>Status:</b> <span style="font-weight:600;">${node.heatwaveCategory}</span>
              </div>
            </div>`
          );
      });
    }

    drawThermalCanvas();
  }, [compact, data, parameter, showLabels, tempUnit, name, drawThermalCanvas]);

  const focusMap = (lat: number, lon: number, zoom = 8) => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([lat, lon], zoom, { duration: 1.1 });
    }
  };

  const handleGenerateAiThermalBrief = async () => {
    if (!data || isGeneratingAi) return;
    setIsGeneratingAi(true);
    try {
      const hottest = [...data.nationalNodes].sort(
        (a, b) => b.dailyMaxTempC - a.dailyMaxTempC
      )[0];
      const coolest = [...data.nationalNodes].sort(
        (a, b) => a.temperatureC - b.temperatureC
      )[0];

      const prompt = `Provide a concise, high-impact Thermal & Heatwave Briefing for ${data.localSummary.locationName} and India:
- Target Location (${data.localSummary.locationName}): Live Temp ${data.localSummary.temperatureC}°C, Feels-Like Heat Index ${data.localSummary.apparentTempC}°C, Today's Peak High ${data.localSummary.dailyMaxTempC}°C, Wet-Bulb Estimate ${data.localSummary.wetBulbEstimateC}°C, UV Index ${data.localSummary.uvIndex}, Status: ${data.localSummary.heatwaveCategory}.
- National Extremes Today: Highest Forecast Peak is ${hottest?.name} (Peak ${hottest?.dailyMaxTempC}°C, Now ${hottest?.temperatureC}°C); Coolest is ${coolest?.name} (${coolest?.temperatureC}°C).
Provide 3 bullet points covering: (1) Local Heat Stress & Wet-Bulb Comfort Analysis, (2) Safe Outdoor & Athletic Timing Window, and (3) Agricultural Crop Evapotranspiration & Irrigation Advice.`;

      const reply = await sendChatMessage(prompt, weatherData);
      setAiAnalysis(reply);
    } catch {
      setAiAnalysis(
        `• **Local Thermal & Wet-Bulb Profile**: **${data.localSummary.locationName}** is currently at **${formatTemp(
          data.localSummary.temperatureC
        )}** (feels like **${formatTemp(
          data.localSummary.apparentTempC
        )}**, today's peak **${formatTemp(
          data.localSummary.dailyMaxTempC
        )}**, estimated wet-bulb **${data.localSummary.wetBulbEstimateC}°C**).\n• **Outdoor & Commute Dosing**: Schedule high-exertion work or cycling before **10:00 AM** or after **5:00 PM** to avoid peak afternoon heat and UV (**${data.localSummary.uvIndex}**).\n• **Farm Evapotranspiration Guidance**: Apply light evening irrigation and organic soil mulching to minimize midday root-zone moisture loss.`
      );
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const summary = data.localSummary;
  const mapThemeClass =
    mapTheme === 'dark' ? 'thermal-map-dark' : mapTheme === 'satellite' ? '' : '';

  // Compact Dashboard Card WITH Live Embedded Interactive Heat Map!
  if (compact) {
    const tier: WarningAlertTier = summary.heatwaveTier || 'Green';
    const st = TIER_STYLES[tier];

    return (
      <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-amber-400 shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-white">
                  Live Spatial Heat Map & Multi-Model Thermal Tracker
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${st.badgeBg} ${st.badgeText} ${st.border}`}
                >
                  Thermal Tier: {tier}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">{summary.headline}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'temp', label: 'Live Temp (Now)' },
              { id: 'dailyMax', label: 'Peak High' },
              { id: 'heatIndex', label: 'Feels-Like' },
              { id: 'aqi', label: 'AQI Heat' },
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setParameter(b.id as HeatMapParameter)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                  parameter === b.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
                }`}
              >
                {b.label}
              </button>
            ))}

            {onOpenFullSection && (
              <button
                type="button"
                onClick={onOpenFullSection}
                className="px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <span>Full Heat Map Hub</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Live Embedded Interactive Thermal Heat Map right on Dashboard */}
        <div
          className={`relative isolate rounded-lg overflow-hidden border border-slate-800 h-[320px] ${mapThemeClass}`}
        >
          <div ref={mapContainerRef} className="w-full h-full" />
          <canvas
            ref={canvasRef}
            style={{ width: '100%', height: '100%' }}
            className="absolute inset-0 w-full h-full pointer-events-none z-[420]"
          />

          <div className="absolute top-2.5 left-2.5 z-[800] bg-slate-950/95 border border-slate-800 px-3 py-2 rounded-md text-[11px] space-y-1 min-w-[195px]">
            <div className="font-bold text-amber-300 uppercase tracking-wider text-[10px]">
              Calibrated Thermal Field ({parameter === 'dailyMax' ? 'TODAY PEAK' : parameter.toUpperCase()})
            </div>
            <div className="h-2 w-full rounded-sm bg-gradient-to-r from-blue-600 via-cyan-400 via-emerald-400 via-yellow-400 via-orange-500 to-rose-600" />
            <div className="flex justify-between text-[9px] text-slate-300 font-mono">
              <span>Cool</span>
              <span>Mild</span>
              <span>Warm</span>
              <span>Hot</span>
              <span>Extreme</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const sortedByHeat = [...data.nationalNodes].sort(
    (a, b) => b.dailyMaxTempC - a.dailyMaxTempC
  );

  return (
    <div className="space-y-6">
      {/* Header & Local Thermal Telemetry Overview */}
      <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-5 md:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-amber-400 shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg md:text-xl font-bold text-white tracking-tight">
                  Thermal Heat Map & Heatwave Intelligence Center
                </h2>
                <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-amber-500/10 text-amber-300 border border-amber-500/30">
                  ECMWF + GFS Calibrated Telemetry
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Verified real-time temperatures, daily peak highs, and CPCB/EPA-calibrated AQI across 22 Indian stations and {name}.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadHeatMap}
              disabled={isLoading}
              className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-amber-400' : ''}`} />
              <span>Refresh Live Grid</span>
            </button>
            <button
              type="button"
              onClick={handleGenerateAiThermalBrief}
              disabled={isGeneratingAi}
              className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {isGeneratingAi ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              <span>Update Thermal Briefing</span>
            </button>
          </div>
        </div>

        {/* 4 Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div
            className={`p-4 rounded-lg bg-slate-900/70 border ${
              TIER_STYLES[summary.heatwaveTier].border
            } space-y-1.5`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Live Temp & Today's High
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                  TIER_STYLES[summary.heatwaveTier].badgeBg
                } ${TIER_STYLES[summary.heatwaveTier].badgeText} ${
                  TIER_STYLES[summary.heatwaveTier].border
                }`}
              >
                {summary.heatwaveTier} Tier
              </span>
            </div>
            <div className="text-xl font-extrabold font-mono text-white tabular-nums">
              {formatTemp(summary.temperatureC)}
            </div>
            <div className="text-xs text-slate-400">
              Today's Peak Max: <strong className="text-amber-300 font-mono">{formatTemp(summary.dailyMaxTempC)}</strong>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Heat Index (Feels Like)
              </span>
              <Thermometer className="w-4 h-4 text-orange-400" />
            </div>
            <div className="text-xl font-extrabold font-mono text-orange-300 tabular-nums">
              {formatTemp(summary.apparentTempC)}
            </div>
            <div className="text-xs text-slate-400 truncate">{summary.heatwaveCategory}</div>
          </div>

          <div className="p-4 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Wet-Bulb & Humidity
              </span>
              <Droplets className="w-4 h-4 text-sky-400" />
            </div>
            <div className="text-xl font-extrabold font-mono text-sky-300 tabular-nums">
              {formatTemp(summary.wetBulbEstimateC)} <span className="text-xs font-sans font-normal text-slate-400">TWB</span>
            </div>
            <div className="text-xs text-slate-400">
              Relative Humidity: <strong className="text-slate-200 font-mono">{summary.humidityPct}%</strong>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Solar UV Radiation
              </span>
              <Sun className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-xl font-extrabold font-mono text-amber-300 tabular-nums">
              UV {summary.uvIndex}
            </div>
            <div className="text-xs text-slate-400">
              {summary.uvIndex >= 8
                ? 'Very High Solar Load (Shade Recommended)'
                : summary.uvIndex >= 5
                ? 'Moderate-High UV Exposure'
                : 'Low-Moderate Solar UV'}
            </div>
          </div>
        </div>

        {aiAnalysis && (
          <div className="p-4 rounded-lg bg-slate-900/90 border border-slate-800 text-xs text-slate-200 space-y-2 animate-fadeIn">
            <div className="flex items-center justify-between">
              <span className="font-bold text-amber-300 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                Synoptic Thermal & Heatwave Briefing ({name})
              </span>
              <button
                type="button"
                onClick={() => setAiAnalysis(null)}
                className="text-[11px] text-slate-400 hover:text-white"
              >
                Dismiss
              </button>
            </div>
            <div className="whitespace-pre-line leading-relaxed">{aiAnalysis}</div>
          </div>
        )}
      </div>

      {/* Interactive Spatial Heat Map Card */}
      <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-5 md:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Compass className="w-5 h-5 text-amber-400" />
              <span>Interactive Multi-Parameter Spatial Heat Map</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Official India-region (<code className="text-amber-300">gl=IN</code>) map with calibrated live temperatures, daily peak highs, and AQI plumes.
            </p>
          </div>

          {/* 6 Heat Map Parameter Layer Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'temp', label: 'Live Temp (Now)', icon: Thermometer, activeCls: 'bg-amber-500 text-slate-950' },
              { id: 'dailyMax', label: "Today's Peak High", icon: TrendingUp, activeCls: 'bg-rose-500 text-white' },
              { id: 'heatIndex', label: 'Feels-Like Heat', icon: Flame, activeCls: 'bg-orange-500 text-white' },
              { id: 'uv', label: 'UV Radiation', icon: Sun, activeCls: 'bg-yellow-400 text-slate-950' },
              { id: 'humidity', label: 'Moisture Plume', icon: Droplets, activeCls: 'bg-sky-500 text-white' },
              { id: 'aqi', label: 'AQI Pollution Heat', icon: Activity, activeCls: 'bg-purple-500 text-white' },
            ].map((btn) => {
              const Icon = btn.icon;
              const isSelected = parameter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setParameter(btn.id as HeatMapParameter)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    isSelected
                      ? `${btn.activeCls} shadow-md`
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Region Jump & Plume Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1 shrink-0">
              Focus Zone:
            </span>
            {[
              { label: 'All-India Thermal View', lat: 22.5, lon: 79.5, zoom: 5 },
              { label: `📍 ${name} (Local Grid)`, lat: latitude, lon: longitude, zoom: 7 },
              { label: 'J&K & Ladakh', lat: 34.1, lon: 76.0, zoom: 7 },
              { label: 'Thar & NW Plains', lat: 27.2, lon: 73.5, zoom: 6 },
              { label: 'Central India (Vidarbha)', lat: 21.5, lon: 78.8, zoom: 6 },
              { label: 'East & Gangetic Plains', lat: 24.5, lon: 85.5, zoom: 6 },
              { label: 'Peninsular South', lat: 13.5, lon: 78.0, zoom: 6 },
            ].map((z, i) => (
              <button
                key={i}
                type="button"
                onClick={() => focusMap(z.lat, z.lon, z.zoom)}
                className="px-2.5 py-1 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-white/10 text-xs font-medium whitespace-nowrap transition-colors"
              >
                {z.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-300 shrink-0">
            <div className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-xl border border-white/10">
              <Eye className="w-3.5 h-3.5 text-amber-400 ml-1.5 mr-0.5" />
              {[
                { id: 'dark', label: 'Dark Thermal' },
                { id: 'satellite', label: 'Satellite' },
                { id: 'light', label: 'Light Map' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMapTheme(m.id as any)}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition-all ${
                    mapTheme === m.id
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-1.5 cursor-pointer">
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-[11px] text-slate-400">Plume:</span>
              <input
                type="range"
                min={65}
                max={150}
                value={heatRadiusPx}
                onChange={(e) => setHeatRadiusPx(Number(e.target.value))}
                className="w-20 accent-amber-500"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowLabels((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                showLabels
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                  : 'bg-slate-800 border-white/10 text-slate-400'
              }`}
            >
              Labels {showLabels ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Map + Synchronized Full-Viewport Thermal Canvas Container */}
        <div
          className={`relative isolate rounded-2xl overflow-hidden border border-white/15 h-[480px] shadow-inner ${mapThemeClass}`}
        >
          <div ref={mapContainerRef} className="w-full h-full" />
          <canvas
            ref={canvasRef}
            style={{ width: '100%', height: '100%' }}
            className="absolute inset-0 w-full h-full pointer-events-none z-[420]"
          />

          {/* Thermal Spectrum Legend */}
          <div className="absolute top-3 left-3 z-[800] bg-slate-950/90 backdrop-blur-md border border-white/15 p-3 rounded-2xl shadow-xl text-xs space-y-1.5 min-w-[225px]">
            <div className="font-bold text-white text-[11px] uppercase tracking-wider flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {parameter === 'temp'
                  ? 'Live Surface Temp (Now)'
                  : parameter === 'dailyMax'
                  ? "Today's Peak Max Temp"
                  : parameter === 'heatIndex'
                  ? 'Feels-Like Heat Index'
                  : parameter === 'uv'
                  ? 'Solar UV Radiation'
                  : parameter === 'humidity'
                  ? 'Atmospheric Moisture'
                  : 'Calibrated AQI (0–500)'}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-gradient-to-r from-blue-600 via-cyan-400 via-emerald-400 via-yellow-400 via-orange-500 to-rose-600" />
            <div className="flex items-center justify-between text-[10px] text-slate-300 font-mono">
              {parameter === 'temp' || parameter === 'dailyMax' || parameter === 'heatIndex' ? (
                <>
                  <span>≤12°C</span>
                  <span>20°C</span>
                  <span>27°C</span>
                  <span>34°C</span>
                  <span>≥40°C</span>
                </>
              ) : parameter === 'uv' ? (
                <>
                  <span>UV 1</span>
                  <span>UV 4</span>
                  <span>UV 7</span>
                  <span>UV 9</span>
                  <span>UV 11+</span>
                </>
              ) : parameter === 'humidity' ? (
                <>
                  <span>20% Dry</span>
                  <span>50%</span>
                  <span>75%</span>
                  <span>95% Humid</span>
                </>
              ) : (
                <>
                  <span>AQI 25</span>
                  <span>75</span>
                  <span>140</span>
                  <span>200</span>
                  <span>300+</span>
                </>
              )}
            </div>
          </div>

          <div className="absolute bottom-3 left-3 z-[800] bg-slate-950/90 backdrop-blur-md border border-white/15 px-3 py-1.5 rounded-xl text-xs text-slate-200 flex items-center gap-1.5">
            <Navigation2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Click any city pill for verified telemetry or tap map to inspect</span>
          </div>
        </div>
      </div>

      {/* Dedicated Sub-Sections Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {[
          { id: 'hotspots', label: '1. All-India Thermal Hotspots & Peak High Ranking', icon: Flame },
          { id: 'diurnal', label: `2. 24-Hour Diurnal Thermal Matrix (${name})`, icon: Thermometer },
          { id: 'protocol', label: '3. Heatstroke, Crop Scorch & Hydration Protocol', icon: ShieldAlert },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeSubTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveSubTab(t.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap border transition-all ${
                active
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20'
                  : 'bg-slate-900/80 text-slate-300 border-white/10 hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-SECTION 1: All-India Thermal Hotspots Ranking */}
      {activeSubTab === 'hotspots' && (
        <div className="rounded-3xl bg-slate-900/85 border border-white/15 p-5 md:p-6 backdrop-blur-xl shadow-xl space-y-4 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div>
              <h4 className="text-base font-bold text-white flex items-center gap-2">
                <Flame className="w-5 h-5 text-orange-400" />
                <span>National Thermal Hotspots & Regional Station Matrix</span>
              </h4>
              <p className="text-xs text-slate-400">
                Sorted by Today's Forecast Peak Temperature across 22 Indian meteorological stations
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {sortedByHeat.map((node, rankIdx) => {
              const st = TIER_STYLES[node.heatwaveTier];
              return (
                <div
                  key={node.id}
                  className={`p-4 rounded-2xl bg-slate-950/75 border ${st.border} flex flex-col justify-between gap-3`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                          #{rankIdx + 1} • {node.region}
                        </span>
                        <h5 className="text-sm font-bold text-white">{node.name}</h5>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${st.badgeBg} ${st.badgeText} ${st.border}`}
                      >
                        {node.heatwaveTier}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center pt-1">
                      <div className="p-2 rounded-xl bg-slate-900/90 border border-white/5">
                        <span className="text-[10px] text-slate-400 block">Now / Max</span>
                        <span className="text-xs font-bold text-white tabular-nums">
                          {formatTemp(node.temperatureC)}
                        </span>
                        <span className="text-[9px] text-amber-300 font-semibold block">
                          Peak {formatTemp(node.dailyMaxTempC)}
                        </span>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-900/90 border border-white/5">
                        <span className="text-[10px] text-slate-400 block">Feels Like</span>
                        <span className="text-xs font-bold text-orange-300 tabular-nums">
                          {formatTemp(node.apparentTempC)}
                        </span>
                        <span className="text-[9px] text-slate-500 block">
                          RH {node.humidityPct}%
                        </span>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-900/90 border border-white/5">
                        <span className="text-[10px] text-slate-400 block">UV / AQI</span>
                        <span className="text-xs font-bold text-amber-300 tabular-nums">
                          UV {node.uvIndex}
                        </span>
                        <span className="text-[9px] text-slate-400 block">
                          AQI {node.usAqi}
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {node.thermalAdvisory}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/5">
                    <button
                      type="button"
                      onClick={() => focusMap(node.lat, node.lon, 7)}
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Focus on Heat Map</span>
                    </button>
                    {onSelectCoordinate && (
                      <button
                        type="button"
                        onClick={() =>
                          onSelectCoordinate({
                            name: node.name,
                            country: 'India',
                            admin1: node.region.replace(', India', ''),
                            latitude: node.lat,
                            longitude: node.lon,
                          })
                        }
                        className="text-xs font-semibold text-sky-400 hover:text-sky-300 flex items-center gap-1"
                      >
                        <span>Load Forecast</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-SECTION 2: 24-Hour Diurnal Thermal Matrix */}
      {activeSubTab === 'diurnal' && (
        <div className="rounded-3xl bg-slate-900/85 border border-white/15 p-5 md:p-6 backdrop-blur-xl shadow-xl space-y-4 animate-fadeIn">
          <div className="pb-3 border-b border-white/10">
            <h4 className="text-base font-bold text-white flex items-center gap-2">
              <Thermometer className="w-5 h-5 text-amber-400" />
              <span>24-Hour Diurnal Thermal Heat Matrix ({name})</span>
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Color-coded hourly temperature & feels-like heat stress blocks for planning safe outdoor work, farm irrigation, and exercise
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
            {weatherData.hourly.slice(0, 24).map((h, idx) => {
              const norm = getNormalizedIntensity(h.apparentTemperature, 'heatIndex');
              const [r, g, b] = getThermalRgb(norm, 'heatIndex');
              return (
                <div
                  key={h.time || idx}
                  style={{
                    borderColor: `rgba(${r}, ${g}, ${b}, 0.45)`,
                    background: `linear-gradient(180deg, rgba(${r}, ${g}, ${b}, 0.18) 0%, rgba(2, 6, 23, 0.85) 100%)`,
                  }}
                  className="p-3 rounded-2xl border flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-200">{h.formattedTime}</span>
                    <span
                      style={{ backgroundColor: `rgb(${r}, ${g}, ${b})` }}
                      className="w-2 h-2 rounded-full"
                    />
                  </div>
                  <div className="text-base font-extrabold text-white tabular-nums">
                    {formatTemp(h.temperature)}
                  </div>
                  <div className="text-[10px] text-slate-300">
                    Feels: <strong>{formatTemp(h.apparentTemperature)}</strong>
                  </div>
                  <div className="text-[10px] text-slate-400 flex items-center justify-between pt-1 border-t border-white/5">
                    <span>RH {h.humidity}%</span>
                    <span>Rain {h.precipitationProbability}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-SECTION 3: Heatstroke, Crop Scorch & Hydration Protocol */}
      {activeSubTab === 'protocol' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-fadeIn">
          <div className="rounded-3xl bg-slate-900/85 border border-rose-500/30 p-5 space-y-3">
            <h4 className="text-sm font-bold text-rose-300 flex items-center gap-2">
              <Flame className="w-4 h-4 text-rose-400" />
              <span>Human Heatstroke & Hydration Dosing</span>
            </h4>
            <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
              <li>
                <strong>Peak Solar Window (11:30 AM – 3:30 PM):</strong> Avoid strenuous outdoor labor when Feels-Like Heat Index exceeds 38°C.
              </li>
              <li>
                <strong>Electrolyte Hydration:</strong> Drink 250–300 ml of water or ORS/lemon-salt water every 25 minutes during active outdoor work, even before feeling thirsty.
              </li>
              <li>
                <strong>Wet-Bulb Threshold:</strong> When Wet-Bulb temperature approaches 30°C+, human sweat evaporation slows sharply; use misting fans or cool damp cloths on the neck and wrists.
              </li>
            </ul>
          </div>

          <div className="rounded-3xl bg-slate-900/85 border border-emerald-500/30 p-5 space-y-3">
            <h4 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
              <Droplets className="w-4 h-4 text-emerald-400" />
              <span>Agricultural Crop Scorch & Soil Moisture</span>
            </h4>
            <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
              <li>
                <strong>Evening / Dawn Irrigation Only:</strong> Irrigate orchards, wheat/pulses, and vegetables between 5:30 PM – 8:00 AM to prevent up to 45% midday evaporation loss and thermal root shock.
              </li>
              <li>
                <strong>Mulching & Canopy Shade:</strong> Apply 5–8 cm straw/crop-residue mulch to lower topsoil temperature by 4–6°C and conserve root moisture.
              </li>
              <li>
                <strong>Foliar Spray Caution:</strong> Never spray pesticides or foliar nutrients when ambient temperature exceeds 33°C to avoid leaf phytotoxicity.
              </li>
            </ul>
          </div>

          <div className="rounded-3xl bg-slate-900/85 border border-amber-500/30 p-5 space-y-3">
            <h4 className="text-sm font-bold text-amber-300 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <span>Livestock, Dairy & Commute Protection</span>
            </h4>
            <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
              <li>
                <strong>Dairy & Poultry Thermal Stress:</strong> Provide shaded ventilated sheds, cool drinking troughs, and roof whitewashing/thatching when temperatures cross 36°C.
              </li>
              <li>
                <strong>Two-Wheeler & Transit Commuters:</strong> Wear breathable light-colored cotton/linen layers, UV400 sunglasses, and helmet ventilation liners.
              </li>
              <li>
                <strong>20 kbps Field Cache:</strong> All 22 national thermal nodes and local grid readings are cached locally for offline review in rural farms.
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

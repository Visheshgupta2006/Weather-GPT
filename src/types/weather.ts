export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface LocationInfo {
  name: string;
  country: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export interface HourlyAqiItem {
  time: string;
  formattedTime: string;
  usAqi: number;
  europeanAqi: number;
  pm2_5: number;
  pm10: number;
  no2: number;
  o3: number;
}

export interface AirQualityData {
  usAqi: number;
  europeanAqi: number;
  indianNaqi: number;
  category: 'Good' | 'Moderate' | 'Unhealthy for Sensitive Groups' | 'Unhealthy' | 'Very Unhealthy' | 'Hazardous';
  dominantPollutant: string;
  pm2_5: number;
  pm10: number;
  no2: number;
  so2: number;
  o3: number;
  co: number;
  dust?: number;
  ammonia?: number;
  hourly: HourlyAqiItem[];
  cleanestWindow?: {
    time: string;
    usAqi: number;
    pm2_5: number;
  };
  peakPollutionWindow?: {
    time: string;
    usAqi: number;
    pm2_5: number;
  };
}

export interface CurrentWeather {
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  isDay: boolean;
  precipitation: number;
  rain: number;
  weatherCode: number;
  cloudCover: number;
  pressure: number;
  surfacePressure?: number;
  windSpeed: number;
  windDirection: number;
  windGusts: number;
  uvIndex: number;
  visibility: number;
  aqi?: number;
  europeanAqi?: number;
  aqiCategory?: string;
  pm2_5?: number;
  pm10?: number;
  no2?: number;
  so2?: number;
  o3?: number;
  co?: number;
  dust?: number;
  aqiDetails?: any;
  time: string;
}

export interface HourlyForecastItem {
  time: string;
  formattedTime: string;
  temperature: number;
  apparentTemperature: number;
  precipitationProbability: number;
  precipitation: number;
  weatherCode: number;
  windSpeed: number;
  windDirection: number;
  uvIndex: number;
  humidity: number;
  visibility: number;
  cloudCover: number;
  isDay: boolean;
}

export interface DailyForecastItem {
  date: string;
  formattedDate: string;
  dayName: string;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  apparentTempMax: number;
  apparentTempMin: number;
  precipitationProbability: number;
  precipitationSum: number;
  uvIndexMax: number;
  windSpeedMax: number;
  sunrise: string;
  sunset: string;
}

export interface HistoricalDay {
  date: string;
  formattedDate: string;
  dayName: string;
  tempMax: number;
  tempMin: number;
  tempAvg: number;
  precipitationSum: number;
  windSpeedMax: number;
  humidityAvg: number;
  weatherCode: number;
}

export interface WeatherAlert {
  id: string;
  title: string;
  severity: 'warning' | 'watch' | 'advisory' | 'info';
  type: 'rain' | 'thunderstorm' | 'wind' | 'heat' | 'cold' | 'visibility' | 'uv' | 'air_quality';
  timeframe: string;
  description: string;
  impactExplanation: string;
  actionableSteps: string[];
  metricValue?: string;
  isOfficial: boolean;
}

export interface WeatherData {
  location: LocationInfo;
  current: CurrentWeather;
  airQuality?: AirQualityData;
  hourly: HourlyForecastItem[];
  daily: DailyForecastItem[];
  pastDays: HistoricalDay[];
  alerts: WeatherAlert[];
  lastUpdated: string;
  dataSource: string;
  bandwidthProfile?: {
    targetKbps: number;
    payloadSizeKb: number;
    mode: string;
    isOfflineCached?: boolean;
  };
}

export interface UserHealthProfile {
  conditions: string[];
  sensitivityLevel: 'normal' | 'moderate' | 'high';
  ageGroup: 'youth' | 'adult' | 'senior';
  hasAirPurifier: boolean;
  preferredMaskType: 'N95 / KN95' | 'Surgical / Cloth' | 'None';
}

export interface UserProfile {
  homeLocation?: string;
  workLocation?: string;
  workHoursStart?: string; // e.g. "08:00"
  workHoursEnd?: string;   // e.g. "17:00"
  exerciseTime?: string;   // e.g. "06:30"
  cyclingTime?: string;    // e.g. "18:00"
  preferredActivities: string[];
  temperaturePreference: 'prefer_cool' | 'balanced' | 'prefer_warm';
  savedLocations: LocationInfo[];
  healthProfile?: UserHealthProfile;
  bandwidthLimitKbps?: number;
}

export interface AqiProtectiveMeasure {
  category: 'mask' | 'indoor' | 'exercise' | 'medication' | 'commute';
  title: string;
  detail: string;
  priority: 'essential' | 'recommended' | 'optional';
}

export interface AqiHealthAdvisory {
  riskLevel: 'Low' | 'Moderate' | 'High' | 'Severe';
  personalizedHeadline: string;
  maskRecommendation: string;
  indoorPurifierGuidance: string;
  outdoorExerciseGuidance: string;
  pollutantBreakdownInsight: string;
  protectiveMeasures: AqiProtectiveMeasure[];
  disclaimer: string;
}

export interface ActivityScore {
  activity: string;
  score: number; // 0 - 100
  rating: 'Excellent' | 'Good' | 'Fair' | 'Poor';
  icon: string;
  color: string;
  factors: {
    name: string;
    status: 'optimal' | 'moderate' | 'unfavorable';
    detail: string;
  }[];
  briefAdvice: string;
}

export interface ShouldIGoResult {
  activity: string;
  suitability: 'Good' | 'Moderate' | 'Poor';
  summary: string;
  reasons: {
    metric: string;
    value: string;
    impact: 'positive' | 'neutral' | 'negative';
  }[];
  advice: string;
  bestTimeWindow?: string;
}

export interface TravelStop {
  locationName: string;
  lat: number;
  lon: number;
  temperature: number;
  weatherCode: number;
  rainProbability: number;
  condition: string;
  windSpeed: number;
  timeLabel?: string;
  alerts?: string;
}

export interface TravelPlanResult {
  start: TravelStop;
  intermediate: TravelStop[];
  destination: TravelStop;
  journeySummary: string;
  hazards: string[];
  recommendedGear: string[];
}

export interface SkyVisionResult {
  cloudCoverage: string;
  cloudTypes: string[];
  visibility: string;
  skyCondition: string;
  description: string;
  meteorologicalContext: string;
  disclaimer: string;
}

export interface AgricultureAdvisory {
  crop: string;
  growthStage?: string;
  overallSuitability: 'Favorable' | 'Moderate Risk' | 'High Risk';
  summary: string;
  irrigationGuidance: string;
  sprayWindowGuidance: string;
  pestDiseaseRisk: string;
  frostHeatRisk: string;
  keyWeatherFactors: {
    name: string;
    value: string;
    impact: string;
  }[];
  disclaimer: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  timestamp: string;
  text: string;
  structuredCard?: {
    type: 'activity' | 'alert' | 'comparison' | 'travel' | 'explanation';
    title: string;
    subtitle?: string;
    suitability?: 'Good' | 'Moderate' | 'Poor';
    metrics?: { label: string; value: string; icon?: string }[];
    badge?: string;
    advice?: string;
  };
}

export type WarningAlertTier = 'Green' | 'Yellow' | 'Orange' | 'Red';

export interface CycloneZonePoint {
  id: string;
  name: string;
  basin: 'Bay of Bengal' | 'Arabian Sea' | 'Indian Ocean';
  region: string;
  lat: number;
  lon: number;
  windSpeedKmh: number;
  windGustsKmh: number;
  windDirection: number;
  pressureHpa: number;
  rain24hMm: number;
  imdCategory: string;
  alertTier: WarningAlertTier;
  stormSurgeRiskMeters: number;
  advisory: string;
}

export interface FloodBasinPoint {
  id: string;
  name: string;
  riverBasin: string;
  stateRegion: string;
  lat: number;
  lon: number;
  riverDischargeM3s: number;
  meanDischargeM3s: number;
  maxForecastDischargeM3s: number;
  rain24hMm: number;
  rain72hMm: number;
  alertTier: WarningAlertTier;
  floodType: 'Riverine' | 'Flash Flood' | 'Coastal / Urban' | 'Normal';
  advisory: string;
}

export interface LocalFloodDischargeDay {
  date: string;
  dayName: string;
  dischargeM3s: number;
  meanDischargeM3s: number;
  maxDischargeM3s: number;
  precipMm: number;
}

export interface CycloneFloodData {
  updatedAt: string;
  localAssessment: {
    locationName: string;
    lat: number;
    lon: number;
    cycloneTier: WarningAlertTier;
    cycloneCategory: string;
    floodTier: WarningAlertTier;
    floodStatus: string;
    currentDischargeM3s: number;
    meanDischargeM3s: number;
    peak7DayDischargeM3s: number;
    rain24hMm: number;
    rain72hMm: number;
    pressureHpa: number;
    windSpeedKmh: number;
    windGustsKmh: number;
    waterloggingRisk: 'Low' | 'Moderate' | 'High' | 'Severe';
    summaryHeadline: string;
    recommendedActions: string[];
    dischargeTimeline: LocalFloodDischargeDay[];
  };
  cycloneZones: CycloneZonePoint[];
  floodBasins: FloodBasinPoint[];
}

export type HeatMapParameter = 'temp' | 'dailyMax' | 'heatIndex' | 'uv' | 'humidity' | 'aqi';

export interface HeatMapNode {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
  isLocalGrid?: boolean;
  temperatureC: number;
  apparentTempC: number;
  dailyMaxTempC: number;
  uvIndex: number;
  humidityPct: number;
  windSpeedKmh: number;
  usAqi: number;
  pm25: number;
  heatwaveTier: WarningAlertTier;
  heatwaveCategory: string;
  thermalAdvisory: string;
}

export interface HeatMapData {
  updatedAt: string;
  localSummary: {
    locationName: string;
    lat: number;
    lon: number;
    temperatureC: number;
    apparentTempC: number;
    dailyMaxTempC: number;
    uvIndex: number;
    humidityPct: number;
    heatwaveTier: WarningAlertTier;
    heatwaveCategory: string;
    wetBulbEstimateC: number;
    headline: string;
    precautions: string[];
  };
  nationalNodes: HeatMapNode[];
  localGridNodes: HeatMapNode[];
}



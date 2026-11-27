import React, { useState, useEffect, useMemo } from 'react';
import {
  Wind,
  ShieldCheck,
  ShieldAlert,
  HeartPulse,
  Sparkles,
  Activity,
  Home,
  Clock,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  SlidersHorizontal,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import {
  WeatherData,
  UserProfile,
  UserHealthProfile,
  AqiHealthAdvisory,
  AqiProtectiveMeasure,
} from '../types/weather';
import { fetchAqiHealthAdvisory } from '../services/weatherApi';

export const HEALTH_CONDITION_OPTIONS = [
  {
    id: 'General Wellness',
    label: 'General Wellness',
    desc: 'Standard adult respiratory baseline',
  },
  {
    id: 'Asthma / Bronchial Sensitivity',
    label: 'Asthma / Bronchial',
    desc: 'Reactive airways sensitive to PM2.5, SO₂ & cold air',
  },
  {
    id: 'Seasonal Allergies / Sinusitis',
    label: 'Allergies & Sinus',
    desc: 'Sensitive to coarse dust (PM10), pollen & ozone',
  },
  {
    id: 'Cardiovascular Sensitivity',
    label: 'Heart / Vascular',
    desc: 'Sensitive to ultrafine particulates & CO',
  },
  {
    id: 'COPD / Chronic Respiratory',
    label: 'COPD / Chronic Lung',
    desc: 'Strict threshold for particulate & NO₂ exposure',
  },
  {
    id: 'Endurance Runner / Cyclist',
    label: 'Runner / Cyclist',
    desc: 'High ventilation rate (3–5× resting air intake)',
  },
  {
    id: 'Children / Elderly in Household',
    label: 'Children / Seniors',
    desc: 'Developing or vulnerable pulmonary defense',
  },
];

export const DEFAULT_HEALTH_PROFILE: UserHealthProfile = {
  conditions: ['General Wellness'],
  sensitivityLevel: 'normal',
  ageGroup: 'adult',
  hasAirPurifier: false,
  preferredMaskType: 'N95 / KN95',
};

interface AqiBandInfo {
  label: string;
  shortLabel: string;
  colorClass: string;
  bgClass: string;
  borderClass: string;
  barColor: string;
  range: string;
  description: string;
}

export function getAqiBandInfo(aqi: number): AqiBandInfo {
  if (aqi <= 50) {
    return {
      label: 'Good',
      shortLabel: 'Good',
      colorClass: 'text-emerald-300',
      bgClass: 'bg-emerald-500/15',
      borderClass: 'border-emerald-500/30',
      barColor: '#10b981',
      range: '0–50',
      description: 'Clean atmospheric conditions with minimal particulate load.',
    };
  }
  if (aqi <= 100) {
    return {
      label: 'Moderate',
      shortLabel: 'Moderate',
      colorClass: 'text-amber-300',
      bgClass: 'bg-amber-500/15',
      borderClass: 'border-amber-500/30',
      barColor: '#f59e0b',
      range: '51–100',
      description: 'Acceptable air quality; hyper-sensitive individuals may experience mild irritation during prolonged cardio.',
    };
  }
  if (aqi <= 150) {
    return {
      label: 'Unhealthy for Sensitive Groups',
      shortLabel: 'Sensitive Alert',
      colorClass: 'text-orange-300',
      bgClass: 'bg-orange-500/15',
      borderClass: 'border-orange-500/35',
      barColor: '#f97316',
      range: '101–150',
      description: 'People with asthma, allergies, heart conditions, children, and endurance athletes face elevated airway stress.',
    };
  }
  if (aqi <= 200) {
    return {
      label: 'Unhealthy',
      shortLabel: 'Unhealthy',
      colorClass: 'text-rose-300',
      bgClass: 'bg-rose-500/15',
      borderClass: 'border-rose-500/35',
      barColor: '#f43f5e',
      range: '151–200',
      description: 'Everyone may begin to experience respiratory discomfort; sensitive groups risk acute symptoms.',
    };
  }
  if (aqi <= 300) {
    return {
      label: 'Very Unhealthy',
      shortLabel: 'Very Unhealthy',
      colorClass: 'text-purple-300',
      bgClass: 'bg-purple-500/20',
      borderClass: 'border-purple-500/40',
      barColor: '#a855f7',
      range: '201–300',
      description: 'Health alert: High particulate concentration affecting lung function across all population groups.',
    };
  }
  return {
    label: 'Hazardous',
    shortLabel: 'Hazardous',
    colorClass: 'text-red-300',
    bgClass: 'bg-red-900/30',
    borderClass: 'border-red-500/50',
    barColor: '#dc2626',
    range: '301+',
    description: 'Emergency atmospheric pollution levels. Avoid all outdoor physical exposure.',
  };
}

// Deterministic clinical & environmental protective rule engine based on live pollutants + user health profile
function buildBaselineHealthAdvisory(
  weatherData: WeatherData,
  healthProfile: UserHealthProfile
): AqiHealthAdvisory {
  const aq = weatherData.airQuality;
  const usAqi = aq?.usAqi ?? weatherData.current.aqi ?? 48;
  const pm25 = aq?.pm2_5 ?? weatherData.current.pm2_5 ?? 12;
  const pm10 = aq?.pm10 ?? weatherData.current.pm10 ?? 28;
  const no2 = aq?.no2 ?? weatherData.current.no2 ?? 14;
  const o3 = aq?.o3 ?? weatherData.current.o3 ?? 45;
  const cleanest = aq?.cleanestWindow?.time || '6:00 AM – 8:00 AM';

  const conds = healthProfile.conditions || ['General Wellness'];
  const hasAsthmaOrCopd = conds.some(
    (c) => c.includes('Asthma') || c.includes('COPD')
  );
  const hasAllergies = conds.some((c) => c.includes('Allergies'));
  const hasCardio = conds.some((c) => c.includes('Cardiovascular'));
  const isAthlete = conds.some((c) => c.includes('Runner'));
  const hasVulnerableAge =
    conds.some((c) => c.includes('Children')) ||
    healthProfile.ageGroup === 'senior' ||
    healthProfile.ageGroup === 'youth';

  const isHighSensitivity =
    healthProfile.sensitivityLevel === 'high' ||
    hasAsthmaOrCopd ||
    hasCardio ||
    hasVulnerableAge;
  const isModerateSensitivity =
    healthProfile.sensitivityLevel === 'moderate' || hasAllergies || isAthlete;

  // Effective threshold shifts lower for sensitive users
  const effectiveAqi =
    usAqi + (isHighSensitivity ? 35 : isModerateSensitivity ? 20 : 0);

  let riskLevel: 'Low' | 'Moderate' | 'High' | 'Severe' = 'Low';
  if (effectiveAqi > 200) riskLevel = 'Severe';
  else if (effectiveAqi > 130) riskLevel = 'High';
  else if (effectiveAqi > 75) riskLevel = 'Moderate';

  const maskRecommendation =
    effectiveAqi > 140
      ? 'Wear a well-fitted N95 / KN95 / FFP2 respirator outdoors, especially near traffic corridors.'
      : effectiveAqi > 90
      ? `Carry an ${healthProfile.preferredMaskType !== 'None' ? healthProfile.preferredMaskType : 'N95 / KN95'} mask for commuting or dusty areas (PM2.5 is ${pm25} µg/m³).`
      : 'No respirator mask required for normal outdoor errands under current particulate levels.';

  const indoorPurifierGuidance =
    effectiveAqi > 120
      ? healthProfile.hasAirPurifier
        ? `Keep windows closed during peak traffic hours and run your HEPA air purifier on Medium/High (outdoor PM2.5 is ${pm25} µg/m³).`
        : `Keep street-facing windows closed during peak pollution (${aq?.peakPollutionWindow?.time || 'evening'}); ventilate briefly only around ${cleanest}.`
      : `Natural cross-ventilation is safe, ideally around ${cleanest} when AQI dips to ~${aq?.cleanestWindow?.usAqi ?? usAqi}.`;

  const outdoorExerciseGuidance =
    effectiveAqi > 150
      ? 'Switch high-intensity cardio and running indoors today to prevent deep alveolar PM2.5 deposition.'
      : effectiveAqi > 95
      ? `Reduce outdoor sprint intensity by 25–30% and schedule sessions around ${cleanest} (lowest AQI window).`
      : `Conditions are favorable for outdoor running, cycling, and walking. Best window: ${cleanest}.`;

  const measures: AqiProtectiveMeasure[] = [
    {
      category: 'mask',
      title:
        effectiveAqi > 100
          ? 'Particulate Filtration Mask (N95 / FFP2)'
          : 'Breathable Outdoor Exposure',
      detail: maskRecommendation,
      priority: effectiveAqi > 130 ? 'essential' : effectiveAqi > 85 ? 'recommended' : 'optional',
    },
    {
      category: 'exercise',
      title: isAthlete
        ? 'Endurance Athlete Ventilation Dosing'
        : 'Outdoor Activity & Exercise Pacing',
      detail: outdoorExerciseGuidance,
      priority: effectiveAqi > 120 ? 'essential' : 'recommended',
    },
    {
      category: 'indoor',
      title: healthProfile.hasAirPurifier
        ? 'HEPA Air Purifier & Window Protocol'
        : 'Home Ventilation Timing',
      detail: indoorPurifierGuidance,
      priority: effectiveAqi > 110 ? 'essential' : 'recommended',
    },
  ];

  if (hasAsthmaOrCopd) {
    measures.push({
      category: 'medication',
      title: 'Bronchial & Rescue Inhaler Readiness',
      detail:
        pm25 > 25 || no2 > 25
          ? `PM2.5 (${pm25} µg/m³) and NO₂ (${no2} µg/m³) can trigger bronchospasm. Keep your prescribed reliever inhaler accessible and avoid cold/dry gust exposure.`
          : `Airway irritants are currently low (PM2.5: ${pm25} µg/m³), but keep controller/rescue inhalers on hand during outdoor workouts.`,
      priority: pm25 > 25 ? 'essential' : 'recommended',
    });
  } else if (hasAllergies) {
    measures.push({
      category: 'medication',
      title: 'Sinus & Coarse Dust (PM10) Barrier',
      detail:
        pm10 > 45
          ? `Coarse dust (PM10: ${pm10} µg/m³) is elevated. Rinse nasal passages with saline spray after returning indoors and wear wraparound eyewear in wind.`
          : `Coarse dust (PM10: ${pm10} µg/m³) is within comfortable limits; routine nasal hygiene is sufficient.`,
      priority: pm10 > 45 ? 'essential' : 'optional',
    });
  } else if (hasCardio) {
    measures.push({
      category: 'commute',
      title: 'Traffic Corridor & Exhaust Avoidance',
      detail: `Avoid walking or cycling along congested arterial roads where NO₂ (${no2} µg/m³) and ultrafine soot peak; choose park routes or cabin recirculation.`,
      priority: effectiveAqi > 90 ? 'essential' : 'recommended',
    });
  } else {
    measures.push({
      category: 'commute',
      title: 'Commute Cabin Recirculation',
      detail:
        usAqi > 90
          ? `Set vehicle AC to "Inner Recirculation" mode in heavy traffic to block NO₂ (${no2} µg/m³) and tailpipe particulates.`
          : `Low highway pollutant buildup; standard cabin airflow is suitable.`,
      priority: usAqi > 90 ? 'recommended' : 'optional',
    });
  }

  const personalizedHeadline =
    riskLevel === 'Severe' || riskLevel === 'High'
      ? `Elevated respiratory risk (${riskLevel}) for your profile (${conds.join(', ')}) at AQI ${usAqi}—prioritize indoor filtration and N95 protection outdoors.`
      : riskLevel === 'Moderate'
      ? `Moderate air quality impact for ${conds.join(', ')} at AQI ${usAqi} (PM2.5: ${pm25} µg/m³)—plan intense outdoor activity around ${cleanest}.`
      : `Favorable air quality (AQI ${usAqi}, PM2.5: ${pm25} µg/m³) for your health profile (${conds.join(', ')}) with low respiratory stress.`;

  return {
    riskLevel,
    personalizedHeadline,
    maskRecommendation,
    indoorPurifierGuidance,
    outdoorExerciseGuidance,
    pollutantBreakdownInsight: `Primary driver is ${aq?.dominantPollutant || 'PM2.5'} with fine particulates at ${pm25} µg/m³, coarse PM10 at ${pm10} µg/m³, NO₂ at ${no2} µg/m³, and surface O₃ at ${o3} µg/m³.`,
    protectiveMeasures: measures,
    disclaimer:
      'Grounded in live CAMS atmospheric telemetry & WHO/CPCB reference breakpoints. Informational guidance only—always follow your physician’s advice.',
  };
}

interface AqiTrackerProps {
  weatherData: WeatherData;
  userProfile: UserProfile;
  onUpdateProfile: (updated: UserProfile) => void;
  compact?: boolean;
  onExpandFullTracker?: () => void;
}

export const AqiTracker: React.FC<AqiTrackerProps> = ({
  weatherData,
  userProfile,
  onUpdateProfile,
  compact = false,
  onExpandFullTracker,
}) => {
  const healthProfile: UserHealthProfile =
    userProfile.healthProfile || DEFAULT_HEALTH_PROFILE;

  const [aiAdvisory, setAiAdvisory] = useState<AqiHealthAdvisory | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [isEditingHealth, setIsEditingHealth] = useState(false);

  const aq = weatherData.airQuality;
  const usAqi = aq?.usAqi ?? weatherData.current.aqi ?? 45;
  const indianNaqi = aq?.indianNaqi ?? Math.round(usAqi * 0.95);
  const euroAqi = aq?.europeanAqi ?? Math.round(usAqi * 0.7);
  const pm25 = aq?.pm2_5 ?? weatherData.current.pm2_5 ?? 12;
  const pm10 = aq?.pm10 ?? weatherData.current.pm10 ?? 28;
  const no2 = aq?.no2 ?? weatherData.current.no2 ?? 14;
  const so2 = aq?.so2 ?? weatherData.current.so2 ?? 5;
  const o3 = aq?.o3 ?? weatherData.current.o3 ?? 48;
  const co = aq?.co ?? weatherData.current.co ?? 310;

  const bandInfo = useMemo(() => getAqiBandInfo(usAqi), [usAqi]);

  // Baseline deterministic advisory (instant zero-latency calculation whenever profile or AQI changes)
  const baselineAdvisory = useMemo(
    () => buildBaselineHealthAdvisory(weatherData, healthProfile),
    [weatherData, healthProfile]
  );

  const activeAdvisory = aiAdvisory || baselineAdvisory;

  // Cigarette equivalence (Berkeley Earth rule of thumb: 22 µg/m³ PM2.5 over 24h ≈ 1 cigarette)
  const cigaretteEquiv = Number((pm25 / 22).toFixed(1));

  // Clear cached AI advisory when location or health conditions change
  useEffect(() => {
    setAiAdvisory(null);
  }, [
    weatherData.location.name,
    usAqi,
    healthProfile.conditions.join(','),
    healthProfile.sensitivityLevel,
    healthProfile.hasAirPurifier,
  ]);

  const handleRequestAiAdvisory = async () => {
    setIsGeneratingAi(true);
    try {
      const res = await fetchAqiHealthAdvisory(weatherData, healthProfile);
      if (res && res.personalizedHeadline) {
        setAiAdvisory(res);
      }
    } catch {
      // Keep baseline deterministic advisory if rate-limited
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const toggleCondition = (condId: string) => {
    let current = [...(healthProfile.conditions || ['General Wellness'])];
    if (condId === 'General Wellness') {
      current = ['General Wellness'];
    } else {
      current = current.filter((c) => c !== 'General Wellness');
      if (current.includes(condId)) {
        current = current.filter((c) => c !== condId);
        if (current.length === 0) current = ['General Wellness'];
      } else {
        current.push(condId);
      }
    }

    onUpdateProfile({
      ...userProfile,
      healthProfile: {
        ...healthProfile,
        conditions: current,
      },
    });
  };

  const updateHealthField = <K extends keyof UserHealthProfile>(
    key: K,
    value: UserHealthProfile[K]
  ) => {
    onUpdateProfile({
      ...userProfile,
      healthProfile: {
        ...healthProfile,
        [key]: value,
      },
    });
  };

  // Position on 0–350 AQI spectrum bar
  const gaugePercent = Math.min(98, Math.max(2, Math.round((usAqi / 350) * 100)));

  // -------------------------------------------------------------------------
  // COMPACT DASHBOARD SUMMARY CARD
  // -------------------------------------------------------------------------
  if (compact) {
    return (
      <div className="rounded-3xl bg-slate-950/45 border border-white/15 p-5 md:p-6 backdrop-blur-2xl shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl ${bandInfo.bgClass} border ${bandInfo.borderClass} flex flex-col items-center justify-center shrink-0`}
            >
              <span className={`text-lg font-extrabold tabular-nums leading-none ${bandInfo.colorClass}`}>
                {usAqi}
              </span>
              <span className="text-[9px] text-slate-300 font-semibold mt-0.5">US AQI</span>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-white">
                  Real-Time Air Quality & Health Protection
                </h3>
                <span className={`text-xs font-semibold ${bandInfo.colorClass}`}>
                  · {bandInfo.label} (Indian NAQI: {indianNaqi})
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {activeAdvisory.personalizedHeadline}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsEditingHealth(!isEditingHealth)}
              className="px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-xs font-semibold text-slate-200 border border-white/10 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <HeartPulse className="w-3.5 h-3.5 text-rose-400" />
              <span>Health Profile ({healthProfile.conditions.length})</span>
            </button>
            {onExpandFullTracker && (
              <button
                type="button"
                onClick={onExpandFullTracker}
                className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-xs font-bold text-white flex items-center gap-1.5 transition-colors shadow-lg shadow-sky-500/20 whitespace-nowrap"
              >
                <span>Full AQI & Health Tracker</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Quick Health Condition Switcher (Collapsible on Dashboard) */}
        {isEditingHealth && (
          <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2.5 animate-fadeIn">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-semibold flex items-center gap-1.5">
                <HeartPulse className="w-3.5 h-3.5 text-rose-400" />
                Select Your Respiratory / Health Profile for Tailored Advice:
              </span>
              <button
                type="button"
                onClick={() => setIsEditingHealth(false)}
                className="text-sky-400 hover:text-sky-300 text-xs font-medium"
              >
                Done
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {HEALTH_CONDITION_OPTIONS.map((opt) => {
                const selected = healthProfile.conditions.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleCondition(opt.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                      selected
                        ? 'bg-sky-500 text-white border-sky-400 shadow-sm'
                        : 'bg-slate-950/80 text-slate-300 border-white/10 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Key Pollutant Metrics + Top 3 Protective Measures */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-1">
          {[
            { label: 'PM2.5 Fine', value: `${pm25} µg/m³`, sub: pm25 <= 15 ? 'Within WHO 24h' : `${(pm25 / 15).toFixed(1)}× WHO limit` },
            { label: 'PM10 Coarse', value: `${pm10} µg/m³`, sub: pm10 <= 45 ? 'Within WHO 24h' : 'Elevated Dust' },
            { label: 'NO₂ Traffic', value: `${no2} µg/m³`, sub: no2 <= 25 ? 'Low Exhaust' : 'High Traffic NO₂' },
            { label: 'O₃ Ozone', value: `${o3} µg/m³`, sub: o3 <= 100 ? 'Safe Level' : 'Smog Alert' },
            { label: 'Cleanest Window', value: aq?.cleanestWindow?.time || 'Morning', sub: `AQI ~${aq?.cleanestWindow?.usAqi ?? usAqi}` },
            { label: 'Mask Advice', value: activeAdvisory.riskLevel === 'Low' ? 'Optional' : 'N95 / KN95', sub: `Risk: ${activeAdvisory.riskLevel}` },
          ].map((m, idx) => (
            <div
              key={idx}
              className="p-3 rounded-2xl bg-slate-900/65 border border-white/10 flex flex-col justify-between"
            >
              <span className="text-[11px] text-slate-400">{m.label}</span>
              <span className="text-sm font-bold text-white tabular-nums mt-0.5">{m.value}</span>
              <span className="text-[10px] text-slate-400 mt-0.5 truncate">{m.sub}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // FULL AQI & HEALTH PROTECTION TRACKER VIEW
  // -------------------------------------------------------------------------
  const pollutants = [
    {
      symbol: 'PM2.5',
      name: 'Fine Particulate Matter',
      value: pm25,
      unit: 'µg/m³',
      whoLimit: 15,
      cpcbLimit: 60,
      source: 'Combustion, vehicle exhaust, biomass smoke (<2.5 microns)',
      healthImpact: 'Penetrates deep into lung alveoli and bloodstream.',
    },
    {
      symbol: 'PM10',
      name: 'Coarse Respirable Dust',
      value: pm10,
      unit: 'µg/m³',
      whoLimit: 45,
      cpcbLimit: 100,
      source: 'Road dust, construction, windblown soil & pollen (<10 microns)',
      healthImpact: 'Irritates upper respiratory tract, sinuses, and eyes.',
    },
    {
      symbol: 'NO₂',
      name: 'Nitrogen Dioxide',
      value: no2,
      unit: 'µg/m³',
      whoLimit: 25,
      cpcbLimit: 80,
      source: 'Diesel/petrol traffic corridors & thermal power plants',
      healthImpact: 'Inflames airway lining and heightens asthma reactivity.',
    },
    {
      symbol: 'O₃',
      name: 'Ground-Level Ozone',
      value: o3,
      unit: 'µg/m³',
      whoLimit: 100,
      cpcbLimit: 100,
      source: 'Photochemical reaction of sunlight with VOCs & NOx',
      healthImpact: 'Reduces lung capacity during afternoon outdoor exercise.',
    },
    {
      symbol: 'SO₂',
      name: 'Sulphur Dioxide',
      value: so2,
      unit: 'µg/m³',
      whoLimit: 40,
      cpcbLimit: 80,
      source: 'Industrial emissions & coal/oil combustion',
      healthImpact: 'Triggers rapid bronchoconstriction in asthmatic individuals.',
    },
    {
      symbol: 'CO',
      name: 'Carbon Monoxide',
      value: co,
      unit: 'µg/m³',
      whoLimit: 4000,
      cpcbLimit: 2000,
      source: 'Incomplete vehicular & residential fuel combustion',
      healthImpact: 'Reduces oxygen delivery to heart and muscle tissue.',
    },
  ];

  const hourlyList = aq?.hourly || [];
  const maxHourlyAqi = Math.max(150, ...hourlyList.map((h) => h.usAqi));

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* 1. Hero Real-Time AQI Gauge & Atmospheric Telemetry Card */}
      <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 md:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-800">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-cyan-400 font-semibold">
              <Wind className="w-4 h-4" />
              <span>CAMS Atmospheric Composition & Health Protection Engine</span>
              <span>·</span>
              <span>{weatherData.location.name}</span>
            </div>
            <h2 className="text-2xl font-display font-bold text-white tracking-tight">
              Real-Time Air Quality & Health Protection Tracker
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              {bandInfo.description}
            </p>
          </div>

          {/* Multi-Standard AQI Readout Cluster */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`px-5 py-3.5 rounded-lg ${bandInfo.bgClass} border ${bandInfo.borderClass} flex flex-col items-center justify-center min-w-[115px]`}
            >
              <span className="text-[11px] text-slate-300 font-medium">US EPA AQI</span>
              <span className={`text-3xl font-mono font-bold tabular-nums ${bandInfo.colorClass}`}>
                {usAqi}
              </span>
              <span className={`text-xs font-semibold mt-0.5 ${bandInfo.colorClass}`}>
                {bandInfo.shortLabel}
              </span>
            </div>

            <div className="px-4 py-3.5 rounded-lg bg-slate-900/70 border border-slate-800 flex flex-col items-center justify-center min-w-[110px]">
              <span className="text-[11px] text-slate-400 font-medium">Indian NAQI</span>
              <span className="text-2xl font-mono font-bold text-white tabular-nums">{indianNaqi}</span>
              <span className="text-[11px] text-slate-400 mt-0.5">CPCB Scale</span>
            </div>

            <div className="px-4 py-3.5 rounded-lg bg-slate-900/70 border border-slate-800 flex flex-col items-center justify-center min-w-[110px]">
              <span className="text-[11px] text-slate-400 font-medium">Euro EAQI</span>
              <span className="text-2xl font-mono font-bold text-white tabular-nums">{euroAqi}</span>
              <span className="text-[11px] text-slate-400 mt-0.5">CAMS Index</span>
            </div>
          </div>
        </div>

        {/* Visual AQI Spectrum Bar (0 to 350+) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>
              Primary Pollutant Driver:{' '}
              <strong className="text-white">
                {aq?.dominantPollutant || 'PM2.5 (Fine Particulates)'}
              </strong>
            </span>
            <span className="font-mono tabular-nums text-slate-400">
              24h PM2.5 Exposure ≈{' '}
              <strong className="text-amber-300">{cigaretteEquiv} cigarettes/day</strong>
            </span>
          </div>

          <div className="relative pt-3 pb-1">
            <div className="h-2.5 w-full rounded-sm overflow-hidden flex">
              <div className="h-full bg-emerald-500 flex-1" title="Good (0-50)" />
              <div className="h-full bg-amber-500 flex-1" title="Moderate (51-100)" />
              <div className="h-full bg-orange-500 flex-1" title="Sensitive Groups (101-150)" />
              <div className="h-full bg-rose-500 flex-1" title="Unhealthy (151-200)" />
              <div className="h-full bg-purple-600 flex-1" title="Very Unhealthy (201-300)" />
              <div className="h-full bg-red-700 flex-1" title="Hazardous (301+)" />
            </div>
            {/* Live Indicator Pin */}
            <div
              className="absolute top-1 -translate-x-1/2 flex flex-col items-center transition-all duration-500"
              style={{ left: `${gaugePercent}%` }}
            >
              <div className="w-3.5 h-3.5 rounded-sm bg-white border-2 border-slate-950" />
            </div>
          </div>

          <div className="grid grid-cols-6 text-[10px] font-mono text-slate-400 tabular-nums">
            <span>0–50 Good</span>
            <span>51–100 Mod</span>
            <span>101–150 Sens</span>
            <span>151–200 Unhlthy</span>
            <span>201–300 Very</span>
            <span className="text-right">301+ Haz</span>
          </div>
        </div>

        {/* Cleanest vs Peak Window Highlights */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-lg bg-emerald-950/30 border border-emerald-500/30 flex items-center justify-between">
            <div>
              <span className="text-xs text-emerald-300 font-semibold block">
                Best Outdoor & Ventilation Window
              </span>
              <span className="text-lg font-mono font-bold text-white tabular-nums mt-0.5 block">
                {aq?.cleanestWindow?.time || '06:00'}
              </span>
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                Forecast AQI ~{aq?.cleanestWindow?.usAqi ?? usAqi} · PM2.5: {aq?.cleanestWindow?.pm2_5 ?? pm25} µg/m³
              </span>
            </div>
            <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
          </div>

          <div className="p-4 rounded-lg bg-rose-950/30 border border-rose-500/30 flex items-center justify-between">
            <div>
              <span className="text-xs text-rose-300 font-semibold block">
                Peak Pollution Window (24h)
              </span>
              <span className="text-lg font-mono font-bold text-white tabular-nums mt-0.5 block">
                {aq?.peakPollutionWindow?.time || '20:00'}
              </span>
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                Forecast AQI ~{aq?.peakPollutionWindow?.usAqi ?? usAqi} · PM2.5: {aq?.peakPollutionWindow?.pm2_5 ?? pm25} µg/m³
              </span>
            </div>
            <ShieldAlert className="w-6 h-6 text-rose-400 shrink-0" />
          </div>

          <div className="p-4 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-xs text-cyan-300 font-semibold block">
                Atmospheric Dispersion Rate
              </span>
              <span className="text-lg font-mono font-bold text-white tabular-nums mt-0.5 block">
                {Math.round(weatherData.current.windSpeed)} km/h Wind · {weatherData.current.humidity}% RH
              </span>
              <span className="text-xs text-slate-400">
                {weatherData.current.windSpeed < 8
                  ? 'Stagnant air—pollutants trap near surface'
                  : 'Moderate wind aiding particulate dispersion'}
              </span>
            </div>
            <Wind className="w-6 h-6 text-cyan-400 shrink-0" />
          </div>
        </div>
      </div>

      {/* 2. User Health Profile & Personalized Protective Measures */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Interactive Health Profile Selector */}
        <div className="lg:col-span-5 rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <HeartPulse className="w-5 h-5 text-rose-400" />
                <div>
                  <h3 className="text-base font-display font-semibold text-white">Health & Sensitivity Profile</h3>
                  <p className="text-xs text-slate-400">
                    Customize conditions to calibrate protective thresholds
                  </p>
                </div>
              </div>
            </div>

            {/* Condition Toggles */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 block">
                Respiratory, Cardiovascular & Activity Factors
              </label>
              <div className="grid grid-cols-1 gap-2">
                {HEALTH_CONDITION_OPTIONS.map((opt) => {
                  const isSelected = healthProfile.conditions.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleCondition(opt.id)}
                      className={`w-full p-3 rounded-lg border text-left transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                        isSelected
                          ? 'bg-cyan-950/60 border-cyan-500/40 text-white'
                          : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-900 hover:text-white'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold text-white">{opt.label}</div>
                        <div className="text-[11px] text-slate-400">{opt.desc}</div>
                      </div>
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          isSelected ? 'text-cyan-400' : 'text-slate-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sensitivity Tier & Indoor Air Purifier */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Sensitivity Level
                </label>
                <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                  {(['normal', 'moderate', 'high'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => updateHealthField('sensitivityLevel', lvl)}
                      className={`flex-1 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                        healthProfile.sensitivityLevel === lvl
                          ? 'bg-cyan-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Indoor HEPA Purifier
                </label>
                <button
                  type="button"
                  onClick={() =>
                    updateHealthField('hasAirPurifier', !healthProfile.hasAirPurifier)
                  }
                  className={`w-full py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                    healthProfile.hasAirPurifier
                      ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <span>{healthProfile.hasAirPurifier ? 'HEPA Active' : 'No Purifier'}</span>
                  <Home className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Refresh Clinical/Environmental Synthesis */}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-400">
              Profile auto-saved to preferences
            </span>
            <button
              type="button"
              onClick={handleRequestAiAdvisory}
              disabled={isGeneratingAi}
              className="px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-xs font-semibold text-slate-950 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              {isGeneratingAi ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Recalculating...</span>
                </>
              ) : (
                <span>Recalculate Clinical Guidance</span>
              )}
            </button>
          </div>
        </div>

        {/* Right Column: Recommended Protective Measures for Health Profile */}
        <div className="lg:col-span-7 rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-white">
                    Recommended Protective Measures
                  </h3>
                  <span
                    className={`text-xs font-bold ${
                      activeAdvisory.riskLevel === 'Severe' || activeAdvisory.riskLevel === 'High'
                        ? 'text-rose-300'
                        : activeAdvisory.riskLevel === 'Moderate'
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    · {activeAdvisory.riskLevel} Personal Risk
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Calibrated for: <strong className="text-slate-200">{healthProfile.conditions.join(', ')}</strong>
                </p>
              </div>
            </div>

            {/* Headline Verdict Box */}
            <div className="p-4 rounded-2xl bg-slate-950/75 border border-white/10 space-y-2">
              <p className="text-sm font-semibold text-white leading-relaxed">
                {activeAdvisory.personalizedHeadline}
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                {activeAdvisory.pollutantBreakdownInsight}
              </p>
            </div>

            {/* Protective Action Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeAdvisory.protectiveMeasures.map((measure, i) => (
                <div
                  key={i}
                  className="p-4 rounded-2xl bg-slate-950/60 border border-white/10 flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{measure.title}</span>
                      <span
                        className={`text-[10px] font-semibold capitalize ${
                          measure.priority === 'essential'
                            ? 'text-rose-300'
                            : measure.priority === 'recommended'
                            ? 'text-sky-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {measure.priority}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {measure.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-slate-400 pt-3 border-t border-white/10">
            {activeAdvisory.disclaimer}
          </p>
        </div>
      </div>

      {/* 3. Real-Time 6-Pollutant Concentration Breakdown vs WHO Guidelines */}
      <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-display font-semibold text-white">
              Real-Time Pollutant Concentrations & WHO Reference Limits
            </h3>
            <p className="text-xs text-slate-400">
              Live surface-layer chemical & particulate concentrations in microgram per cubic meter (µg/m³)
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            Updated: {weatherData.lastUpdated}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {pollutants.map((p) => {
            const ratio = p.value / p.whoLimit;
            const pct = Math.min(100, Math.max(4, Math.round((p.value / (p.whoLimit * 2.5)) * 100)));
            const isSafe = ratio <= 1;
            const isModerate = ratio > 1 && ratio <= 2.2;

            return (
              <div
                key={p.symbol}
                className="p-4 rounded-lg bg-slate-900/60 border border-slate-800 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-sm font-mono font-bold text-white">{p.symbol}</span>
                      <span className="text-xs text-slate-400 ml-1.5">· {p.name}</span>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        isSafe
                          ? 'text-emerald-300'
                          : isModerate
                          ? 'text-amber-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {isSafe ? 'Within WHO Limit' : isModerate ? 'Elevated' : 'Above Guideline'}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-mono font-bold text-white tabular-nums">
                      {p.value}{' '}
                      <span className="text-xs font-normal text-slate-400">{p.unit}</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      WHO 24h: {p.whoLimit} {p.unit} · CPCB: {p.cpcbLimit}
                    </span>
                  </div>

                  {/* Concentration bar */}
                  <div className="w-full h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                    <div
                      className={`h-full rounded-sm ${
                        isSafe
                          ? 'bg-emerald-500'
                          : isModerate
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1 pt-2 border-t border-slate-800 text-[11px]">
                  <p className="text-slate-300">{p.healthImpact}</p>
                  <p className="text-slate-400">Source: {p.source}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. 24-Hour Hourly AQI & PM2.5 Forecast Timeline */}
      {hourlyList.length > 0 && (
        <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-display font-semibold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400" />
                <span>24-Hour Air Quality & PM2.5 Forecast Curve</span>
              </h3>
              <p className="text-xs text-slate-400">
                Plan outdoor runs, cycling, or home window ventilation during low-particulate intervals
              </p>
            </div>
            <div className="text-xs font-mono text-slate-300 tabular-nums">
              Cleanest: <strong className="text-emerald-300">{aq?.cleanestWindow?.time}</strong> (AQI{' '}
              {aq?.cleanestWindow?.usAqi})
            </div>
          </div>

          <div className="flex items-end gap-2 overflow-x-auto pb-2 pt-4 min-h-[170px]">
            {hourlyList.map((item, idx) => {
              const barHeight = Math.max(
                14,
                Math.round((item.usAqi / maxHourlyAqi) * 105)
              );
              const itemBand = getAqiBandInfo(item.usAqi);
              return (
                <div
                  key={idx}
                  className="flex flex-col items-center justify-end gap-1.5 min-w-[46px] shrink-0 group"
                >
                  <span className="text-[10px] font-bold text-slate-200 tabular-nums">
                    {item.usAqi}
                  </span>
                  <div className="w-full flex items-end justify-center h-[110px] bg-slate-950/50 rounded-xl p-1 border border-white/5">
                    <div
                      className="w-full rounded-lg transition-all duration-300"
                      style={{
                        height: `${barHeight}px`,
                        backgroundColor: itemBand.barColor,
                      }}
                      title={`${item.formattedTime}: US AQI ${item.usAqi}, PM2.5 ${item.pm2_5} µg/m³`}
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {item.pm2_5}µg
                  </span>
                  <span className="text-[10px] font-medium text-slate-300 whitespace-nowrap">
                    {item.formattedTime}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

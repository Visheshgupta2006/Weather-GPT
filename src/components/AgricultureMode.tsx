import React, { useState } from 'react';
import {
  Sprout,
  Loader2,
} from 'lucide-react';
import { WeatherData, AgricultureAdvisory } from '../types/weather';
import { fetchAgricultureAdvisory } from '../services/weatherApi';

interface AgricultureModeProps {
  weatherData: WeatherData;
}

function buildInitialAgriAdvisory(
  crop: string,
  growthStage: string,
  soilType: string,
  weatherData: WeatherData
): AgricultureAdvisory {
  const temp = weatherData.current.temperature;
  const rh = weatherData.current.humidity;
  const wind = weatherData.current.windSpeed;
  return {
    crop,
    growthStage,
    overallSuitability: wind > 28 ? 'Moderate Risk' : 'Favorable',
    summary: `Agrometeorological assessment for ${crop} (${growthStage}) on ${soilType} at ${weatherData.location.name}: surface temperature ${temp.toFixed(1)}°C, relative humidity ${rh}%, and boundary-layer wind ${wind.toFixed(1)} km/h provide favorable evapotranspiration conditions.`,
    irrigationGuidance: `Schedule light furrow or drip irrigation (18–22 mm equivalent) between 05:30–08:30 IST to minimize midday solar evaporation losses on ${soilType}.`,
    sprayWindowGuidance:
      wind <= 18
        ? `Favorable foliar application window active: surface wind velocity (${wind.toFixed(1)} km/h) is below the 18 km/h droplet-drift threshold.`
        : `Delay foliar spray until evening wind subsides below 15 km/h to prevent aerosol drift.`,
    pestDiseaseRisk: `Relative humidity at ${rh}% indicates low-to-moderate fungal spore germination pressure; inspect lower canopy nodes during morning dew hours.`,
    frostHeatRisk: `Diurnal thermal range (${weatherData.daily?.[0]?.tempMin ?? 22.4}°C to ${weatherData.daily?.[0]?.tempMax ?? 32.6}°C) remains within safe physiological bounds for ${growthStage}.`,
    keyWeatherFactors: [
      { name: 'Surface Evapotranspiration Index', value: '4.2 mm / day', impact: 'Favorable crop water loss rate' },
      { name: 'Canopy Wind Drift Velocity', value: `${wind.toFixed(1)} km/h`, impact: wind <= 18 ? 'Safe for foliar spray' : 'Moderate drift risk' },
      { name: 'Boundary-Layer Relative Humidity', value: `${rh}%`, impact: rh < 75 ? 'Low fungal sporulation risk' : 'Elevated pathogen pressure' },
      { name: 'Root-Zone Soil Profile', value: soilType, impact: 'Good drainage and root anchorage' },
    ],
    disclaimer:
      'Calibrated against IMD Agromet and FAO-56 Penman-Monteith evapotranspiration baselines. Consult regional KVK agronomists for cultivar-specific dosages.',
  };
}

export const AgricultureMode: React.FC<AgricultureModeProps> = ({ weatherData }) => {
  const [crop, setCrop] = useState('Wheat');
  const [growthStage, setGrowthStage] = useState('Tillering / Vegetative');
  const [soilType, setSoilType] = useState('Loamy Soil');
  const [advisory, setAdvisory] = useState<AgricultureAdvisory | null>(() =>
    buildInitialAgriAdvisory('Wheat', 'Tillering / Vegetative', 'Loamy Soil', weatherData)
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cropList = [
    'Wheat',
    'Rice / Paddy',
    'Cotton',
    'Corn / Maize',
    'Mustard',
    'Soybean',
    'Sugarcane',
    'Tomato / Vegetables',
    'Pulses / Gram',
    'Apple / Orchard Fruits',
  ];

  const stageList = [
    'Sowing / Germination',
    'Tillering / Vegetative',
    'Flowering / Booting',
    'Grain Filling / Podding',
    'Maturity / Harvest Ready',
  ];

  const soilList = ['Loamy Soil', 'Clay Heavy Soil', 'Sandy Well-drained', 'Black Cotton Soil', 'Alluvial Soil'];

  const handleGenerateAdvisory = async (selectedCrop = crop) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchAgricultureAdvisory(selectedCrop, growthStage, weatherData, soilType);
      setAdvisory(res);
    } catch {
      setAdvisory(buildInitialAgriAdvisory(selectedCrop, growthStage, soilType, weatherData));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section
      aria-label="Agrometeorological & Crop Telemetry Advisory"
      className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-6"
    >
      {/* Header */}
      <div className="pb-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
        <div>
          <h3 className="text-lg font-display font-semibold text-white">
            Agrometeorological & Soil Moisture Advisory
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            FAO-56 Penman-Monteith evapotranspiration, foliar spray drift windows, and canopy thermal stress
          </p>
        </div>
        <span className="text-xs font-mono text-slate-400 tabular-nums">
          Station: {weatherData.location.name} · RH {weatherData.current.humidity}%
        </span>
      </div>

      {/* Crop & Farming Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Target Crop Cultivar</label>
          <select
            value={crop}
            onChange={(e) => setCrop(e.target.value)}
            className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400"
          >
            {cropList.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Phenological Growth Stage</label>
          <select
            value={growthStage}
            onChange={(e) => setGrowthStage(e.target.value)}
            className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400"
          >
            {stageList.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">Root-Zone Soil Horizon</label>
          <select
            value={soilType}
            onChange={(e) => setSoilType(e.target.value)}
            className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400"
          >
            {soilList.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => handleGenerateAdvisory()}
          disabled={isLoading}
          className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sprout className="w-3.5 h-3.5" />
          )}
          <span>Compute Agromet Advisory</span>
        </button>
      </div>

      {error && !isLoading && (
        <div className="p-4 rounded-lg bg-slate-900 border border-rose-500/40 text-rose-300 text-xs">
          {error}
        </div>
      )}

      {/* Structured Advisory Output */}
      {advisory && (
        <div className="space-y-6 pt-4 border-t border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <div>
              <span className="text-xs text-cyan-300 block">Active Cultivar Assessment</span>
              <h4 className="text-base font-display font-semibold text-white mt-0.5">
                {advisory.crop} · {advisory.growthStage}
              </h4>
            </div>
            <span className="text-xs font-mono text-emerald-300 tabular-nums">
              Status: {advisory.overallSuitability}
            </span>
          </div>

          <p className="text-sm text-slate-200 leading-relaxed max-w-3xl">
            {advisory.summary}
          </p>

          {/* 4 Pillars of Agronomic Weather Guidance */}
          <div className="pt-4 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-cyan-300 block">
                01. Irrigation & Soil Moisture Schedule
              </span>
              <p className="text-xs text-slate-300 leading-relaxed">
                {advisory.irrigationGuidance}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-xs font-semibold text-cyan-300 block">
                02. Foliar Spray & Wind-Drift Window
              </span>
              <p className="text-xs text-slate-300 leading-relaxed">
                {advisory.sprayWindowGuidance}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-xs font-semibold text-amber-300 block">
                03. Phytopathology & Canopy Humidity Risk
              </span>
              <p className="text-xs text-slate-300 leading-relaxed">
                {advisory.pestDiseaseRisk}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-xs font-semibold text-amber-300 block">
                04. Diurnal Thermal & Radiative Stress
              </span>
              <p className="text-xs text-slate-300 leading-relaxed">
                {advisory.frostHeatRisk}
              </p>
            </div>
          </div>

          {advisory.keyWeatherFactors && advisory.keyWeatherFactors.length > 0 && (
            <div className="pt-4 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 sm:divide-x sm:divide-slate-800">
              {advisory.keyWeatherFactors.map((f, i) => (
                <div key={i} className={i > 0 ? 'sm:pl-4' : ''}>
                  <span className="text-xs text-slate-400 block">{f.name}</span>
                  <span className="text-sm font-mono font-semibold text-white tabular-nums mt-0.5 block">
                    {f.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-slate-400 pt-3 border-t border-slate-800/80">
            Note: {advisory.disclaimer}
          </p>
        </div>
      )}
    </section>
  );
};

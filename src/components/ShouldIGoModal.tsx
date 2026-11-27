import React, { useState, useEffect } from 'react';
import {
  Compass,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Send,
} from 'lucide-react';
import { WeatherData, ShouldIGoResult } from '../types/weather';
import { askShouldIGo } from '../services/weatherApi';

interface ShouldIGoModalProps {
  isOpen: boolean;
  onClose: () => void;
  weatherData: WeatherData;
  initialActivity?: string;
}

function buildInitialShouldIGo(
  act: string,
  time: string,
  weatherData: WeatherData
): ShouldIGoResult {
  const c = weatherData.current;
  const rainProb = weatherData.hourly?.[0]?.precipitationProbability ?? 12;
  const isRainy = c.rain > 1.5 || rainProb > 55;
  const isWindy = c.windSpeed > 28;
  const isHot = c.apparentTemperature > 36;

  const suitability: 'Good' | 'Moderate' | 'Poor' =
    isRainy && isWindy ? 'Poor' : isRainy || isWindy || isHot ? 'Moderate' : 'Good';

  return {
    activity: act,
    suitability,
    summary: `Atmospheric telemetry at ${weatherData.location.name} for ${act} (${time}) shows surface temperature ${c.temperature.toFixed(1)}°C (feels ${c.apparentTemperature.toFixed(1)}°C), wind velocity ${c.windSpeed.toFixed(1)} km/h, and ${rainProb}% precipitation probability.`,
    reasons: [
      {
        metric: 'Apparent Thermal Index',
        value: `${c.apparentTemperature.toFixed(1)}°C`,
        impact: isHot ? 'negative' : 'positive',
      },
      {
        metric: 'Boundary-Layer Wind',
        value: `${c.windSpeed.toFixed(1)} km/h (Gusts ${c.windGusts.toFixed(1)} km/h)`,
        impact: isWindy ? 'negative' : 'positive',
      },
      {
        metric: 'Precipitation Probability',
        value: `${rainProb}% (${c.rain.toFixed(1)} mm)`,
        impact: isRainy ? 'negative' : 'positive',
      },
      {
        metric: 'Optical Visibility',
        value: `${(c.visibility / 1000).toFixed(1)} km`,
        impact: c.visibility >= 5000 ? 'positive' : 'neutral',
      },
    ],
    advice:
      suitability === 'Good'
        ? `Conditions are well within optimal physiological and aerodynamic thresholds for ${act}. Carry standard hydration and UV protection.`
        : `Adjust intensity for elevated thermal or wind load during ${time}, and monitor Doppler reflectivity before departure.`,
    bestTimeWindow: '06:30 – 09:30 Local Station Time',
  };
}

export const ShouldIGoModal: React.FC<ShouldIGoModalProps> = ({
  isOpen,
  onClose,
  weatherData,
  initialActivity = 'Cycling',
}) => {
  const [activity, setActivity] = useState(initialActivity);
  const [targetTime, setTargetTime] = useState('Now / Next 3 Hours');
  const [result, setResult] = useState<ShouldIGoResult | null>(() =>
    buildInitialShouldIGo(initialActivity, 'Now / Next 3 Hours', weatherData)
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialActivity && isOpen) {
      setActivity(initialActivity);
      setResult(buildInitialShouldIGo(initialActivity, targetTime, weatherData));
      handleAnalyze(initialActivity, targetTime);
    }
  }, [initialActivity, isOpen]);

  const handleAnalyze = async (act = activity, time = targetTime) => {
    if (!act.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await askShouldIGo(act, time, weatherData);
      setResult(res);
    } catch {
      setResult(buildInitialShouldIGo(act, time, weatherData));
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const quickActivities = [
    'Cycling',
    'Outdoor Running',
    'Football / Soccer',
    'Family Picnic',
    'Motorbike Highway Travel',
    'Open-air Photography',
    'Drying Laundry Outdoors',
    'Swimming / Beach',
  ];

  const timeOptions = [
    'Now / Next 3 Hours',
    'Today Late Afternoon (4 PM - 7 PM)',
    'Tonight (After 8 PM)',
    'Tomorrow Morning (6 AM - 9 AM)',
    'Tomorrow Afternoon',
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-fadeIn">
      <div className="w-full max-w-2xl rounded-xl bg-slate-950 border border-slate-800 p-6 md:p-8 space-y-6 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <Compass className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-lg font-display font-semibold text-white">
                Activity Suitability & Go/No-Go Matrix
              </h2>
              <p className="text-xs text-slate-400">
                Quantitative evaluation of outdoor plans against live meteorological thresholds
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-900 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Input & Options Form */}
        <div className="space-y-4">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Target Activity
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={activity}
                onChange={(e) => setActivity(e.target.value)}
                placeholder="e.g., Cycling, Travel by bike, Football, Picnic..."
                className="flex-1 px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
              />
              <button
                type="button"
                onClick={() => handleAnalyze()}
                disabled={isLoading || !activity.trim()}
                className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Evaluate</span>
              </button>
            </div>
          </div>

          {/* Quick Preset Buttons */}
          <div className="flex flex-wrap gap-1.5">
            {quickActivities.map((act) => (
              <button
                key={act}
                type="button"
                onClick={() => {
                  setActivity(act);
                  handleAnalyze(act, targetTime);
                }}
                className={`text-xs px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                  activity.toLowerCase() === act.toLowerCase()
                    ? 'bg-cyan-950/60 text-cyan-300 border-cyan-500/40 font-semibold'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 border-slate-800 hover:bg-slate-800'
                }`}
              >
                {act}
              </button>
            ))}
          </div>

          {/* Target Time selector */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Target Execution Window
            </label>
            <div className="flex flex-wrap gap-1.5">
              {timeOptions.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTargetTime(t);
                    handleAnalyze(activity, t);
                  }}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                    targetTime === t
                      ? 'bg-cyan-950/60 text-cyan-300 border-cyan-500/40 font-semibold'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Error State */}
        {error && !isLoading && (
          <div className="p-4 rounded-lg bg-rose-950/40 border border-rose-500/40 text-rose-300 text-xs">
            {error}
          </div>
        )}

        {/* Structured Result Display */}
        {result && (
          <div className="rounded-lg bg-slate-900/60 border border-slate-800 p-5 space-y-4">
            {/* Suitability Banner */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Evaluated Activity
                </span>
                <h3 className="text-base font-display font-semibold text-white capitalize flex items-center gap-2">
                  <span>{result.activity}</span>
                  {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 font-medium">Suitability Status:</span>
                <span
                  className={`px-2.5 py-1 rounded text-xs font-mono font-bold uppercase tracking-wider border flex items-center gap-1.5 ${
                    result.suitability === 'Good'
                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                      : result.suitability === 'Moderate'
                      ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                      : 'bg-rose-950/60 text-rose-300 border-rose-500/40'
                  }`}
                >
                  {result.suitability === 'Good' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : result.suitability === 'Moderate' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-rose-400" />
                  )}
                  {result.suitability}
                </span>
              </div>
            </div>

            {/* Summary */}
            <p className="text-sm text-slate-200 leading-relaxed max-w-[68ch]">
              {result.summary}
            </p>

            {/* Reasons with Metric Values */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Governing Meteorological Parameters
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-slate-800 border border-slate-800 rounded-lg overflow-hidden">
                {result.reasons?.map((reason, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-slate-950 flex items-center justify-between gap-2"
                  >
                    <span className="text-xs text-slate-400">{reason.metric}</span>
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums ${
                        reason.impact === 'positive'
                          ? 'text-emerald-300'
                          : reason.impact === 'negative'
                          ? 'text-rose-300'
                          : 'text-amber-300'
                      }`}
                    >
                      {reason.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Practical Advice */}
            <div className="pt-2 border-t border-slate-800 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400 block">
                Operational Recommendation
              </span>
              <p className="text-xs text-slate-200 leading-relaxed max-w-[68ch]">{result.advice}</p>
            </div>

            {/* Best Window if available */}
            {result.bestTimeWindow && (
              <div className="flex items-center gap-2 text-xs text-cyan-300 font-mono tabular-nums pt-1">
                <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>Optimal Window: {result.bestTimeWindow}</span>
              </div>
            )}

            {/* Mandatory Disclaimer */}
            <p className="pt-2 border-t border-slate-800 text-[11px] text-slate-400">
              Recommendation is calculated from live meteorological parameters and does not constitute a medical or emergency safety guarantee.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

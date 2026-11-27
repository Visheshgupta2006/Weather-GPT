import React from 'react';
import {
  ShieldAlert,
  X,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Info,
  Wind,
  CloudRain,
  Sun,
  Eye,
  Activity,
} from 'lucide-react';
import { WeatherAlert } from '../types/weather';

interface SevereWeatherAlertsProps {
  isOpen: boolean;
  onClose: () => void;
  alerts: WeatherAlert[];
}

export const SevereWeatherAlerts: React.FC<SevereWeatherAlertsProps> = ({
  isOpen,
  onClose,
  alerts,
}) => {
  if (!isOpen) return null;

  const getAlertIcon = (type: string) => {
    switch (type) {
      case 'wind':
        return Wind;
      case 'rain':
      case 'thunderstorm':
        return CloudRain;
      case 'heat':
      case 'cold':
        return Sun;
      case 'visibility':
        return Eye;
      case 'air_quality':
        return Activity;
      default:
        return AlertTriangle;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-fadeIn">
      <div className="w-full max-w-2xl rounded-xl bg-slate-950 border border-slate-800 p-6 md:p-8 space-y-6 max-h-[85vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
            <div>
              <h2 className="text-lg font-display font-semibold text-white">
                Severe Meteorological Alerts & Advisories
              </h2>
              <p className="text-xs text-slate-400">
                Decoded safety warnings from live meteorological and atmospheric sensors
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

        {/* Alerts List */}
        {alerts && alerts.length > 0 ? (
          <div className="space-y-4">
            {alerts.map((alert) => {
              const Icon = getAlertIcon(alert.type);
              const isWarning = alert.severity === 'warning';

              return (
                <div
                  key={alert.id}
                  className={`rounded-lg border p-5 space-y-3 ${
                    isWarning
                      ? 'bg-rose-950/30 border-rose-500/40'
                      : 'bg-amber-950/25 border-amber-500/40'
                  }`}
                >
                  {/* Top Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`text-[11px] font-mono font-bold uppercase tracking-wider ${
                          isWarning ? 'text-rose-300' : 'text-amber-300'
                        }`}
                      >
                        {alert.severity}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="text-xs text-slate-300 font-mono tabular-nums flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>{alert.timeframe}</span>
                      </span>
                    </div>

                    <span className="text-[11px] font-mono text-slate-400">
                      {alert.isOfficial ? 'Official Bulletin' : 'Threshold Advisory'}
                    </span>
                  </div>

                  <h3 className="text-base font-display font-semibold text-white flex items-center gap-2">
                    <Icon className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{alert.title}</span>
                  </h3>

                  <p className="text-xs text-slate-300 leading-relaxed max-w-[68ch]">
                    {alert.description}
                  </p>

                  {/* What it means */}
                  <div className="pt-2 border-t border-slate-800/80 space-y-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-300 flex items-center gap-1">
                      <Info className="w-3.5 h-3.5" />
                      <span>Atmospheric Impact</span>
                    </span>
                    <p className="text-xs text-slate-200 leading-relaxed max-w-[68ch]">
                      {alert.impactExplanation}
                    </p>
                  </div>

                  {/* Actionable steps */}
                  {alert.actionableSteps && alert.actionableSteps.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                        Recommended Precautions
                      </span>
                      <ul className="space-y-1">
                        {alert.actionableSteps.map((step, idx) => (
                          <li
                            key={idx}
                            className="text-xs text-slate-200 flex items-start gap-2 py-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-400" />
            <h4 className="text-sm font-display font-semibold text-white">No Active Severe Weather Warnings</h4>
            <p className="text-xs text-slate-400 max-w-sm">
              All atmospheric parameters (wind velocity, convective storm indices, precipitation accumulation, and temperatures) are within standard safety thresholds.
            </p>
          </div>
        )}

        {/* Footer Disclaimer */}
        <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
          <span>
            Meteorological alerts are synthesized from ECMWF IFS & IMD atmospheric models.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { HourlyForecastItem } from '../types/weather';
import { formatTemp, getWeatherInfo } from '../utils/weatherCodes';

interface HourlyForecastProps {
  hourly: HourlyForecastItem[];
  tempUnit: 'C' | 'F';
}

export const HourlyForecast: React.FC<HourlyForecastProps> = ({ hourly, tempUnit }) => {
  return (
    <section
      aria-label="Hourly Forecast"
      className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-slate-800">
        <h3 className="text-lg font-display font-semibold text-white">
          Hourly Forecast — Next 24 Hours
        </h3>
        <span className="text-xs text-slate-400">
          Precipitation Probability · Thermal Curve · Surface Wind
        </span>
      </div>

      <div className="flex items-stretch divide-x divide-slate-800 overflow-x-auto no-scrollbar pb-1">
        {hourly.map((hour, idx) => {
          const info = getWeatherInfo(hour.weatherCode);
          const hasRainRisk = hour.precipitationProbability > 20;

          return (
            <div
              key={`${hour.time}-${idx}`}
              className={`shrink-0 w-28 px-3.5 py-2 flex flex-col justify-between gap-2 ${
                idx === 0 ? 'bg-cyan-500/5' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`text-xs font-mono tabular-nums ${
                    idx === 0 ? 'text-cyan-300 font-semibold' : 'text-slate-400'
                  }`}
                >
                  {idx === 0 ? 'Now' : hour.formattedTime}
                </span>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    hasRainRisk ? 'text-cyan-300 font-semibold' : 'text-slate-400'
                  }`}
                >
                  {hour.precipitationProbability}%
                </span>
              </div>

              <div>
                <p className="text-lg font-mono font-semibold text-white tabular-nums">
                  {formatTemp(hour.temperature, tempUnit)}
                </p>
                <p className="text-xs text-slate-300 truncate mt-0.5" title={info.label}>
                  {info.label}
                </p>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      hour.precipitationProbability > 50
                        ? 'bg-cyan-400'
                        : hour.precipitationProbability > 20
                        ? 'bg-cyan-500/60'
                        : 'bg-slate-700'
                    }`}
                    style={{ width: `${Math.min(100, hour.precipitationProbability)}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono text-slate-400 block tabular-nums">
                  {Math.round(hour.windSpeed)} km/h
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

import React from 'react';
import { DailyForecastItem } from '../types/weather';
import { formatTemp, getWeatherInfo } from '../utils/weatherCodes';

interface DailyForecastProps {
  daily: DailyForecastItem[];
  tempUnit: 'C' | 'F';
}

export const DailyForecast: React.FC<DailyForecastProps> = ({ daily, tempUnit }) => {
  const allMins = daily.map((d) => d.tempMin);
  const allMaxs = daily.map((d) => d.tempMax);
  const globalMin = Math.min(...allMins);
  const globalMax = Math.max(...allMaxs);
  const tempRange = Math.max(1, globalMax - globalMin);

  return (
    <section
      aria-label="7-Day Meteorological Outlook"
      className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-slate-800">
        <h3 className="text-lg font-display font-semibold text-white">
          7-Day Synoptic Outlook
        </h3>
        <span className="text-xs text-slate-400">
          Diurnal Temperature Range · Precipitation Sum · Peak Wind
        </span>
      </div>

      <div className="divide-y divide-slate-800">
        {daily.map((day, idx) => {
          const info = getWeatherInfo(day.weatherCode);
          const leftPercent = Math.max(0, ((day.tempMin - globalMin) / tempRange) * 100);
          const widthPercent = Math.max(10, ((day.tempMax - day.tempMin) / tempRange) * 100);

          return (
            <div
              key={`${day.date}-${idx}`}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
            >
              <div className="w-32 shrink-0 flex sm:block items-baseline justify-between">
                <p className="text-sm font-semibold text-white">
                  {idx === 0 ? 'Today' : idx === 1 ? 'Tomorrow' : day.dayName}
                </p>
                <p className="text-xs font-mono text-slate-400 tabular-nums">
                  {day.formattedDate}
                </p>
              </div>

              <div className="flex items-center gap-2 w-48 shrink-0 text-xs">
                <span className="font-medium text-slate-200 truncate">{info.label}</span>
                {day.precipitationProbability > 15 && (
                  <>
                    <span aria-hidden="true" className="text-slate-500">
                      ·
                    </span>
                    <span className="font-mono text-cyan-300 tabular-nums">
                      {day.precipitationProbability}%
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-3 flex-1 min-w-[180px]">
                <span className="text-xs font-mono text-slate-400 w-10 text-right tabular-nums">
                  {formatTemp(day.tempMin, tempUnit)}
                </span>

                <div className="relative flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-cyan-400 via-amber-400 to-rose-400"
                    style={{
                      left: `${leftPercent}%`,
                      width: `${Math.min(100 - leftPercent, widthPercent)}%`,
                    }}
                  />
                </div>

                <span className="text-xs font-mono font-semibold text-white w-10 text-left tabular-nums">
                  {formatTemp(day.tempMax, tempUnit)}
                </span>
              </div>

              <div className="hidden md:flex items-center gap-2 text-xs font-mono text-slate-400 w-44 justify-end tabular-nums">
                <span className={day.precipitationSum > 0 ? 'text-cyan-300' : 'text-slate-400'}>
                  {day.precipitationSum.toFixed(1)} mm
                </span>
                <span aria-hidden="true">·</span>
                <span>UV {day.uvIndexMax}</span>
                <span aria-hidden="true">·</span>
                <span>{Math.round(day.windSpeedMax)} km/h</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

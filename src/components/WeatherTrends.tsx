import React, { useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Loader2,
} from 'lucide-react';
import { WeatherData } from '../types/weather';
import { formatTemp } from '../utils/weatherCodes';
import { sendChatMessage } from '../services/weatherApi';

interface WeatherTrendsProps {
  weatherData: WeatherData;
  tempUnit: 'C' | 'F';
}

export const WeatherTrends: React.FC<WeatherTrendsProps> = ({
  weatherData,
  tempUnit,
}) => {
  const { pastDays, current, daily, location } = weatherData;
  const [selectedMetric, setSelectedMetric] = useState<'temp' | 'rain' | 'wind'>('temp');
  const [isAiExplaining, setIsAiExplaining] = useState(false);
  const [trendExplanation, setTrendExplanation] = useState<string | null>(null);

  const todayEntry = {
    date: 'Today',
    formattedDate: 'Today',
    dayName: 'Today',
    tempMax: daily[0]?.tempMax ?? current.temperature,
    tempMin: daily[0]?.tempMin ?? current.temperature,
    tempAvg: Number(current.temperature.toFixed(1)),
    precipitationSum: current.rain || daily[0]?.precipitationSum || 0,
    windSpeedMax: daily[0]?.windSpeedMax || current.windSpeed,
    humidityAvg: current.humidity,
    weatherCode: current.weatherCode,
  };

  const chartDays = [...(pastDays || []), todayEntry];

  const yesterday = pastDays && pastDays.length > 0 ? pastDays[pastDays.length - 1] : null;
  const todayMax = todayEntry.tempMax;
  const yesterdayMax = yesterday ? yesterday.tempMax : todayMax;
  const tempDiff = Number((todayMax - yesterdayMax).toFixed(1));

  const totalWeekRain = chartDays.reduce((acc, d) => acc + (d.precipitationSum || 0), 0);
  const avgWeekTemp = Number(
    (chartDays.reduce((acc, d) => acc + d.tempMax, 0) / Math.max(1, chartDays.length)).toFixed(1)
  );

  const maxTempInChart = Math.max(...chartDays.map((d) => d.tempMax), 30);
  const minTempInChart = Math.min(...chartDays.map((d) => d.tempMin), 10);
  const tempRange = Math.max(1, maxTempInChart - minTempInChart);

  const maxRainInChart = Math.max(...chartDays.map((d) => d.precipitationSum), 5);
  const maxWindInChart = Math.max(...chartDays.map((d) => d.windSpeedMax), 20);

  const handleAskTrendAI = async (query: string) => {
    setIsAiExplaining(true);
    setTrendExplanation(null);
    try {
      const prompt = `Weather Trend Analysis Query: "${query}".
Location: ${location.name}.
Actual Historical Recorded Data (Past 7 Days + Today):
${chartDays.map((d) => `${d.dayName} (${d.formattedDate}): Max ${d.tempMax}°C, Min ${d.tempMin}°C, Rain ${d.precipitationSum}mm, Wind ${d.windSpeedMax}km/h`).join('\n')}

Summary Metrics:
- Today vs Yesterday Max Temp: ${todayMax}°C vs ${yesterdayMax}°C (Diff: ${tempDiff > 0 ? `+${tempDiff}` : tempDiff}°C)
- 7-Day Rainfall Total: ${totalWeekRain.toFixed(1)} mm
- 7-Day Average Daytime Peak Temp: ${avgWeekTemp}°C

Provide a concise, simple, factual explanation of these trends. Never fabricate numbers outside these recorded values.`;

      const response = await sendChatMessage(prompt, weatherData);
      setTrendExplanation(response);
    } catch {
      setTrendExplanation(
        `Over the 8-day synoptic window at ${location.name}, daytime peak temperatures averaged ${avgWeekTemp}°C with a ${tempDiff >= 0 ? `+${tempDiff}` : tempDiff}°C delta between yesterday and today, and cumulative precipitation of ${totalWeekRain.toFixed(1)} mm.`
      );
    } finally {
      setIsAiExplaining(false);
    }
  };

  return (
    <section
      aria-label="Climate Trends & Synoptic Archive"
      className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h3 className="text-lg font-display font-semibold text-white">
            Synoptic Climate Trends & 8-Day Archive
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Recorded meteorological time-series (Past 7 Days + Live Surface Observation)
          </p>
        </div>

        {/* Metric Switcher */}
        <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
          {[
            { id: 'temp', label: 'Temperature' },
            { id: 'rain', label: 'Precipitation' },
            { id: 'wind', label: 'Wind Velocity' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMetric(m.id as any)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedMetric === m.id
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Hairline-Separated Summary Telemetry */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 sm:divide-x sm:divide-slate-800">
        <div className="space-y-1">
          <span className="text-xs text-slate-400 block">24-Hour Peak Thermal Delta</span>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-mono font-semibold text-white tabular-nums">
              {tempDiff > 0 ? `+${tempDiff}` : tempDiff}
              <span className="text-xs text-slate-400 ml-1">°C</span>
            </span>
            {tempDiff > 0 ? (
              <TrendingUp className="w-4 h-4 text-amber-400" />
            ) : tempDiff < 0 ? (
              <TrendingDown className="w-4 h-4 text-cyan-400" />
            ) : null}
          </div>
          <p className="text-xs font-mono text-slate-400 tabular-nums">
            Yesterday {formatTemp(yesterdayMax, tempUnit)} · Today {formatTemp(todayMax, tempUnit)}
          </p>
        </div>

        <div className="sm:pl-6 space-y-1">
          <span className="text-xs text-slate-400 block">8-Day Cumulative Precipitation</span>
          <p className="text-2xl font-mono font-semibold text-white tabular-nums">
            {totalWeekRain.toFixed(1)}
            <span className="text-xs text-slate-400 ml-1">mm</span>
          </p>
          <p className="text-xs text-slate-400">
            {totalWeekRain > 15 ? 'Active precipitation cycle' : 'Dry boundary-layer regime'}
          </p>
        </div>

        <div className="sm:pl-6 space-y-1">
          <span className="text-xs text-slate-400 block">8-Day Mean Diurnal High</span>
          <p className="text-2xl font-mono font-semibold text-white tabular-nums">
            {formatTemp(avgWeekTemp, tempUnit)}
          </p>
          <p className="text-xs text-slate-400">Synoptic baseline across station archive</p>
        </div>
      </div>

      {/* Interactive Bar Chart */}
      <div className="pt-4 border-t border-slate-800 space-y-3">
        <span className="text-xs text-slate-400 block">
          8-Day Diurnal Distribution ({selectedMetric === 'temp' ? 'Peak Temperature' : selectedMetric === 'rain' ? 'Precipitation Sum' : 'Peak Wind Gust'})
        </span>
        <div className="pt-6 pb-2 px-2">
          <div className="flex items-end justify-between gap-3 h-44">
            {chartDays.map((d, idx) => {
              const isToday = idx === chartDays.length - 1;

              let barHeight = 0;
              let labelValue = '';
              let barColor = '';

              if (selectedMetric === 'temp') {
                barHeight = Math.max(15, ((d.tempMax - minTempInChart) / tempRange) * 100);
                labelValue = formatTemp(d.tempMax, tempUnit);
                barColor = isToday ? 'bg-amber-400' : 'bg-slate-700 hover:bg-amber-400/80';
              } else if (selectedMetric === 'rain') {
                barHeight = Math.max(8, (d.precipitationSum / maxRainInChart) * 100);
                labelValue = `${d.precipitationSum.toFixed(1)} mm`;
                barColor = isToday ? 'bg-cyan-400' : 'bg-slate-700 hover:bg-cyan-400/80';
              } else {
                barHeight = Math.max(15, (d.windSpeedMax / maxWindInChart) * 100);
                labelValue = `${Math.round(d.windSpeedMax)} km/h`;
                barColor = isToday ? 'bg-emerald-400' : 'bg-slate-700 hover:bg-emerald-400/80';
              }

              return (
                <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                  <span className="text-[11px] font-mono text-slate-300 tabular-nums">
                    {labelValue}
                  </span>
                  <div
                    className={`w-full max-w-[32px] rounded-t transition-colors ${barColor}`}
                    style={{ height: `${barHeight}%` }}
                  />
                  <div className="text-center pt-1">
                    <p className={`text-xs font-semibold ${isToday ? 'text-cyan-300' : 'text-slate-300'}`}>
                      {d.dayName}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 tabular-nums">{d.formattedDate}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Synoptic Trend Inquiries */}
      <div className="pt-4 border-t border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 mr-1">Synoptic trend analysis:</span>
          {[
            'How has the weather shifted this week compared to baseline?',
            'Compare today with yesterday in terms of thermal comfort and rain.',
            'Explain the wind and temperature trajectory over the past 7 days.',
          ].map((prompt, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleAskTrendAI(prompt)}
              disabled={isAiExplaining}
              className="text-xs px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {isAiExplaining && (
          <div className="flex items-center gap-2 text-xs text-cyan-300 pt-2">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
            <span>Evaluating synoptic time-series archive...</span>
          </div>
        )}

        {trendExplanation && !isAiExplaining && (
          <div className="pt-3 border-t border-slate-800 text-xs text-slate-200 leading-relaxed whitespace-pre-line max-w-3xl">
            {trendExplanation}
          </div>
        )}
      </div>
    </section>
  );
};

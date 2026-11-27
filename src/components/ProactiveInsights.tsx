import React from 'react';
import {
  Sparkles,
  CloudRain,
  Sun,
  Wind,
  TrendingUp,
  TrendingDown,
  Clock,
  Bike,
  Compass,
} from 'lucide-react';
import { WeatherData, UserProfile } from '../types/weather';

interface ProactiveInsightsProps {
  weatherData: WeatherData;
  userProfile: UserProfile;
  onSelectAction?: (actionId: string) => void;
}

export const ProactiveInsights: React.FC<ProactiveInsightsProps> = ({
  weatherData,
  userProfile,
  onSelectAction,
}) => {
  const { current, hourly, daily, pastDays } = weatherData;

  const insights: {
    id: string;
    icon: any;
    iconColor: string;
    bgColor: string;
    borderColor: string;
    title: string;
    description: string;
    actionLabel?: string;
    actionTarget?: string;
  }[] = [];

  // 1. Rain Expected in next 1-4 hours
  const upcomingHours = hourly.slice(1, 6);
  const rainHourIndex = upcomingHours.findIndex((h) => h.precipitationProbability >= 45 || h.precipitation > 0.3);
  if (rainHourIndex !== -1 && current.rain === 0) {
    const hoursAway = rainHourIndex + 1;
    insights.push({
      id: 'rain-soon',
      icon: CloudRain,
      iconColor: 'text-sky-400',
      bgColor: 'bg-sky-500/10',
      borderColor: 'border-sky-500/30',
      title: `Rain expected in ~${hoursAway} hour${hoursAway > 1 ? 's' : ''}`,
      description: `Precipitation probability climbs to ${upcomingHours[rainHourIndex].precipitationProbability}% around ${upcomingHours[rainHourIndex].formattedTime}. Carry an umbrella if heading out.`,
      actionLabel: 'Check Hourly Rain',
      actionTarget: 'hourly',
    });
  }

  // 2. High UV Alert this afternoon
  const peakUvHour = hourly.slice(0, 10).find((h) => h.uvIndex >= 6);
  if (peakUvHour) {
    insights.push({
      id: 'peak-uv',
      icon: Sun,
      iconColor: 'text-amber-400',
      bgColor: 'bg-amber-500/10',
      borderColor: 'border-amber-500/30',
      title: `High UV index (${peakUvHour.uvIndex}) expected at ${peakUvHour.formattedTime}`,
      description: `Solar ultraviolet radiation reaches hazardous levels for unshielded skin. Seek shade and apply SPF 30+ if outdoors.`,
      actionLabel: 'Clothing Advice',
      actionTarget: 'clothing',
    });
  }

  // 3. Cycling Conditions Comparison (Today vs Tomorrow)
  const tomorrowForecast = daily[1];
  if (tomorrowForecast) {
    const todayWind = current.windSpeed;
    const tomorrowWind = tomorrowForecast.windSpeedMax;
    const tomorrowRain = tomorrowForecast.precipitationProbability;

    if (tomorrowWind < todayWind - 5 && tomorrowRain < 25) {
      insights.push({
        id: 'better-cycling-tomorrow',
        icon: Bike,
        iconColor: 'text-emerald-400',
        bgColor: 'bg-emerald-500/10',
        borderColor: 'border-emerald-500/30',
        title: 'Tomorrow morning offers calmer cycling conditions',
        description: `Winds will drop from ${Math.round(todayWind)} km/h today down to ~${Math.round(tomorrowWind)} km/h with low rain risk.`,
        actionLabel: 'Evaluate Cycling',
        actionTarget: 'should-i-go',
      });
    }
  }

  // 4. Wind Gust Warning
  if (current.windGusts >= 38 || current.windSpeed >= 28) {
    insights.push({
      id: 'strong-winds',
      icon: Wind,
      iconColor: 'text-teal-400',
      bgColor: 'bg-teal-500/10',
      borderColor: 'border-teal-500/30',
      title: `Gusty winds active (${Math.round(current.windGusts)} km/h)`,
      description: `Noticeable aerodynamic drag on highways, flyovers, and elevated balconies. Secure lightweight outdoor furniture.`,
    });
  }

  // 5. Temperature comparison vs yesterday
  const yesterday = pastDays && pastDays.length > 0 ? pastDays[pastDays.length - 1] : null;
  if (yesterday) {
    const todayMax = daily[0]?.tempMax ?? current.temperature;
    const diff = Math.round(todayMax - yesterday.tempMax);
    if (Math.abs(diff) >= 3) {
      insights.push({
        id: 'temp-delta-yesterday',
        icon: diff > 0 ? TrendingUp : TrendingDown,
        iconColor: diff > 0 ? 'text-rose-400' : 'text-blue-400',
        bgColor: diff > 0 ? 'bg-rose-500/10' : 'bg-blue-500/10',
        borderColor: diff > 0 ? 'border-rose-500/30' : 'border-blue-500/30',
        title: `Today is ~${Math.abs(diff)}°C ${diff > 0 ? 'warmer' : 'cooler'} than yesterday`,
        description: `Yesterday's peak was ${Math.round(yesterday.tempMax)}°C versus today's projected ${Math.round(todayMax)}°C. Adjust your layers accordingly.`,
        actionLabel: 'Compare Trends',
        actionTarget: 'trends',
      });
    }
  }

  // 6. Personalized Commute / College / Work Insight
  if (userProfile.workHoursEnd) {
    const commuteHour = parseInt(userProfile.workHoursEnd.split(':')[0], 10);
    // Find forecast around commute hour
    const commuteForecast = hourly.find((h) => {
      const hDate = new Date(h.time);
      return hDate.getHours() === commuteHour;
    });

    if (commuteForecast && commuteForecast.precipitationProbability >= 40) {
      insights.push({
        id: 'commute-rain',
        icon: Clock,
        iconColor: 'text-amber-400',
        bgColor: 'bg-amber-500/10',
        borderColor: 'border-amber-500/30',
        title: `Rain probability climbs around your ${userProfile.workHoursEnd} departure`,
        description: `${commuteForecast.precipitationProbability}% chance of rain near your evening commute time. Keep a rain poncho in your bag.`,
        actionLabel: 'Ask WeatherGPT',
        actionTarget: 'chat',
      });
    }
  }

  // If no specific anomalies are present, show a solid positive insight grounded in real data
  if (insights.length === 0) {
    insights.push({
      id: 'stable-weather',
      icon: Sun,
      iconColor: 'text-sky-400',
      bgColor: 'bg-sky-500/10',
      borderColor: 'border-sky-500/30',
      title: 'Stable atmospheric profile today',
      description: `Temperatures hover comfortably near ${Math.round(current.temperature)}°C with minimal rain probability (${Math.round(current.rain)} mm). Ideal for all planned outdoor schedules.`,
      actionLabel: 'Explore Activities',
      actionTarget: 'should-i-go',
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-sky-400" />
          <span>WeatherGPT Proactive Insights</span>
        </h3>
        <span className="text-xs text-slate-400 font-medium">
          {insights.length} active observation{insights.length > 1 ? 's' : ''}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {insights.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.id}
              className={`p-4 rounded-2xl ${item.bgColor} border ${item.borderColor} backdrop-blur-xl transition-all hover:scale-[1.01] flex items-start justify-between gap-3 shadow-lg`}
            >
              <div className="flex items-start gap-3">
                <div className={`p-2 rounded-xl bg-slate-900/80 border ${item.borderColor} ${item.iconColor} shrink-0 mt-0.5`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white leading-tight">
                    {item.title}
                  </h4>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>

              {item.actionLabel && onSelectAction && (
                <button
                  onClick={() => onSelectAction(item.actionTarget || 'dashboard')}
                  className="shrink-0 text-[11px] font-semibold text-sky-300 hover:text-white px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-white/10 transition-colors whitespace-nowrap"
                >
                  {item.actionLabel}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

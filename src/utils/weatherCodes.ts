export interface WeatherCodeInfo {
  code: number;
  label: string;
  description: string;
  icon: string;
  theme: 'sunny' | 'cloudy' | 'rainy' | 'stormy' | 'snowy' | 'foggy';
}

export const WMO_WEATHER_CODES: Record<number, WeatherCodeInfo> = {
  0: { code: 0, label: 'Clear Sky', description: 'Cloudless sunny skies', icon: 'Sun', theme: 'sunny' },
  1: { code: 1, label: 'Mainly Clear', description: 'Mostly sunny with scattered thin clouds', icon: 'SunMedium', theme: 'sunny' },
  2: { code: 2, label: 'Partly Cloudy', description: 'Mix of sun and passing clouds', icon: 'CloudSun', theme: 'cloudy' },
  3: { code: 3, label: 'Overcast', description: 'Full cloud blanket, minimal sunlight', icon: 'Cloud', theme: 'cloudy' },
  45: { code: 45, label: 'Foggy', description: 'Dense ground-level fog reduces visibility', icon: 'CloudFog', theme: 'foggy' },
  48: { code: 48, label: 'Depositing Rime Fog', description: 'Freezing fog creating frosty layers', icon: 'CloudFog', theme: 'foggy' },
  51: { code: 51, label: 'Light Drizzle', description: 'Gentle fine mist-like precipitation', icon: 'CloudDrizzle', theme: 'rainy' },
  53: { code: 53, label: 'Moderate Drizzle', description: 'Steady fine drizzle', icon: 'CloudDrizzle', theme: 'rainy' },
  55: { code: 55, label: 'Dense Drizzle', description: 'Heavy drizzle, wet ground', icon: 'CloudDrizzle', theme: 'rainy' },
  56: { code: 56, label: 'Freezing Drizzle', description: 'Sub-zero drizzle causing icy glaze', icon: 'CloudSnow', theme: 'snowy' },
  57: { code: 57, label: 'Dense Freezing Drizzle', description: 'Heavy freezing drizzle, hazardous surfaces', icon: 'CloudSnow', theme: 'snowy' },
  61: { code: 61, label: 'Slight Rain', description: 'Light intermittent rain showers', icon: 'CloudRain', theme: 'rainy' },
  62: { code: 62, label: 'Rain', description: 'Moderate continuous rainfall', icon: 'CloudRain', theme: 'rainy' },
  63: { code: 63, label: 'Moderate Rain', description: 'Steady rain accumulation', icon: 'CloudRain', theme: 'rainy' },
  65: { code: 65, label: 'Heavy Rain', description: 'Intense downpour, umbrella necessary', icon: 'CloudRain', theme: 'rainy' },
  66: { code: 66, label: 'Freezing Rain', description: 'Icy cold rain freezing on contact', icon: 'CloudSnow', theme: 'snowy' },
  67: { code: 67, label: 'Heavy Freezing Rain', description: 'Severe freezing rain hazard', icon: 'CloudSnow', theme: 'snowy' },
  71: { code: 71, label: 'Slight Snow Fall', description: 'Gentle drifting snowflakes', icon: 'Snowflake', theme: 'snowy' },
  73: { code: 73, label: 'Moderate Snow', description: 'Steady snowfall gathering on surfaces', icon: 'Snowflake', theme: 'snowy' },
  75: { code: 75, label: 'Heavy Snow Fall', description: 'Heavy blizzard conditions, high accumulation', icon: 'Snowflake', theme: 'snowy' },
  77: { code: 77, label: 'Snow Grains', description: 'Tiny icy frozen particles', icon: 'Snowflake', theme: 'snowy' },
  80: { code: 80, label: 'Slight Rain Showers', description: 'Scattered brief rain showers', icon: 'CloudRain', theme: 'rainy' },
  81: { code: 81, label: 'Moderate Rain Showers', description: 'Passing moderate rain bands', icon: 'CloudRain', theme: 'rainy' },
  82: { code: 82, label: 'Violent Rain Showers', description: 'Sudden intense torrential showers', icon: 'CloudLightning', theme: 'stormy' },
  85: { code: 85, label: 'Slight Snow Showers', description: 'Brief passing snow squall', icon: 'Snowflake', theme: 'snowy' },
  86: { code: 86, label: 'Heavy Snow Showers', description: 'Intense snow squalls', icon: 'Snowflake', theme: 'snowy' },
  95: { code: 95, label: 'Thunderstorm', description: 'Active thunder, lightning & gusty winds', icon: 'CloudLightning', theme: 'stormy' },
  96: { code: 96, label: 'Thunderstorm with Slight Hail', description: 'Thunderstorm accompanied by small hail', icon: 'CloudLightning', theme: 'stormy' },
  99: { code: 99, label: 'Thunderstorm with Heavy Hail', description: 'Severe convective storm with damaging hail', icon: 'CloudLightning', theme: 'stormy' },
};

export function getWeatherInfo(code: number): WeatherCodeInfo {
  return WMO_WEATHER_CODES[code] || {
    code,
    label: 'Variable Clouds',
    description: 'Mixed atmospheric conditions',
    icon: 'CloudSun',
    theme: 'cloudy'
  };
}

export function formatTemp(temp: number, unit: 'C' | 'F' = 'C'): string {
  if (unit === 'F') {
    return `${Math.round((temp * 9) / 5 + 32)}°F`;
  }
  return `${Math.round(temp)}°C`;
}

export function getWindCompass(degrees: number): string {
  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const index = Math.round(degrees / 22.5) % 16;
  return directions[index];
}

export function getAqiDetails(aqi?: number): { label: string; color: string; badge: string } {
  if (aqi === undefined || aqi === null) {
    return { label: 'Good (Est.)', color: 'text-emerald-400', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' };
  }
  if (aqi <= 50) return { label: 'Good', color: 'text-emerald-400', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' };
  if (aqi <= 100) return { label: 'Moderate', color: 'text-yellow-400', badge: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30' };
  if (aqi <= 150) return { label: 'Unhealthy for Sensitive', color: 'text-amber-500', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/30' };
  if (aqi <= 200) return { label: 'Unhealthy', color: 'text-red-400', badge: 'bg-red-500/20 text-red-300 border-red-500/30' };
  if (aqi <= 300) return { label: 'Very Unhealthy', color: 'text-purple-400', badge: 'bg-purple-500/20 text-purple-300 border-purple-500/30' };
  return { label: 'Hazardous', color: 'text-rose-500', badge: 'bg-rose-500/20 text-rose-300 border-rose-500/30' };
}

export function getThemeGradients(theme: 'sunny' | 'cloudy' | 'rainy' | 'stormy' | 'snowy' | 'foggy', isDay = true): {
  bgGradient: string;
  cardBg: string;
  accent: string;
} {
  if (!isDay) {
    return {
      bgGradient: 'from-slate-950 via-indigo-950 to-slate-900',
      cardBg: 'bg-slate-900/60 backdrop-blur-xl border-slate-800/80',
      accent: 'from-indigo-400 to-sky-400'
    };
  }

  switch (theme) {
    case 'sunny':
      return {
        bgGradient: 'from-sky-500 via-blue-600 to-indigo-700',
        cardBg: 'bg-white/10 backdrop-blur-xl border-white/20',
        accent: 'from-amber-300 to-orange-400'
      };
    case 'rainy':
      return {
        bgGradient: 'from-slate-800 via-sky-900 to-slate-900',
        cardBg: 'bg-slate-900/60 backdrop-blur-xl border-sky-800/30',
        accent: 'from-sky-400 to-blue-500'
      };
    case 'stormy':
      return {
        bgGradient: 'from-gray-950 via-purple-950 to-slate-900',
        cardBg: 'bg-slate-900/70 backdrop-blur-xl border-purple-800/30',
        accent: 'from-purple-400 to-fuchsia-400'
      };
    case 'snowy':
      return {
        bgGradient: 'from-slate-800 via-cyan-950 to-slate-900',
        cardBg: 'bg-white/10 backdrop-blur-xl border-cyan-400/20',
        accent: 'from-cyan-300 to-blue-300'
      };
    case 'foggy':
      return {
        bgGradient: 'from-slate-700 via-zinc-800 to-slate-900',
        cardBg: 'bg-zinc-900/60 backdrop-blur-xl border-zinc-700/40',
        accent: 'from-zinc-300 to-slate-400'
      };
    case 'cloudy':
    default:
      return {
        bgGradient: 'from-slate-800 via-blue-900 to-slate-900',
        cardBg: 'bg-slate-900/60 backdrop-blur-xl border-white/10',
        accent: 'from-sky-300 to-indigo-300'
      };
  }
}

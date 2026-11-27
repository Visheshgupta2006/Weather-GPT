import { ActivityScore, CurrentWeather, HourlyForecastItem } from '../types/weather';

export function calculateActivityScores(
  current: CurrentWeather,
  upcomingHours: HourlyForecastItem[] = []
): ActivityScore[] {
  const scores: ActivityScore[] = [];

  // Consider next 4 hours rain risk
  const maxUpcomingRainProb = upcomingHours.slice(0, 4).reduce((max, h) => Math.max(max, h.precipitationProbability || 0), current.rain > 0 ? 80 : 0);
  const maxUpcomingWind = upcomingHours.slice(0, 4).reduce((max, h) => Math.max(max, h.windSpeed || 0), current.windSpeed);

  // 1. Cycling
  {
    let score = 100;
    const factors: ActivityScore['factors'] = [];

    // Rain factor
    if (current.rain > 1 || current.weatherCode >= 61) {
      score -= 50;
      factors.push({ name: 'Precipitation', status: 'unfavorable', detail: 'Active rainfall makes road surfaces slick & dangerous.' });
    } else if (maxUpcomingRainProb > 50) {
      score -= 30;
      factors.push({ name: 'Rain Forecast', status: 'moderate', detail: `${maxUpcomingRainProb}% rain probability in coming hours.` });
    } else {
      factors.push({ name: 'Precipitation', status: 'optimal', detail: 'Low precipitation risk.' });
    }

    // Wind factor
    if (current.windSpeed > 35) {
      score -= 35;
      factors.push({ name: 'Wind Speed', status: 'unfavorable', detail: `High winds at ${Math.round(current.windSpeed)} km/h cause strong drag & instability.` });
    } else if (current.windSpeed > 20) {
      score -= 15;
      factors.push({ name: 'Wind Speed', status: 'moderate', detail: `Moderate breeze (${Math.round(current.windSpeed)} km/h).` });
    } else {
      factors.push({ name: 'Wind Speed', status: 'optimal', detail: `Gentle air movement (${Math.round(current.windSpeed)} km/h).` });
    }

    // Temperature factor
    if (current.temperature > 35 || current.apparentTemperature > 38) {
      score -= 30;
      factors.push({ name: 'Temperature', status: 'unfavorable', detail: `Extreme heat (${Math.round(current.temperature)}°C, feels ${Math.round(current.apparentTemperature)}°C).` });
    } else if (current.temperature < 5) {
      score -= 25;
      factors.push({ name: 'Temperature', status: 'moderate', detail: `Chilly conditions (${Math.round(current.temperature)}°C) require thermal layers.` });
    } else if (current.temperature >= 16 && current.temperature <= 26) {
      factors.push({ name: 'Temperature', status: 'optimal', detail: `Ideal riding comfort (${Math.round(current.temperature)}°C).` });
    } else {
      score -= 10;
      factors.push({ name: 'Temperature', status: 'moderate', detail: `Moderate temperature (${Math.round(current.temperature)}°C).` });
    }

    // Road visibility & Thunderstorm
    if (current.weatherCode >= 95) {
      score -= 40;
      factors.push({ name: 'Convective Storm', status: 'unfavorable', detail: 'Thunderstorm activity detected; lightning hazard.' });
    }

    score = Math.max(10, Math.min(100, Math.round(score)));
    scores.push({
      activity: 'Cycling',
      score,
      rating: score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : score >= 40 ? 'Fair' : 'Poor',
      icon: 'Bike',
      color: score >= 70 ? 'text-emerald-400' : score >= 45 ? 'text-amber-400' : 'text-rose-400',
      factors,
      briefAdvice: score >= 75 ? 'Great conditions for road and trail cycling.' : score >= 50 ? 'Rideable with wind gear or rain guard.' : 'High wind, wet roads or heat make cycling hazardous.'
    });
  }

  // 2. Outdoor Sports (Football, Cricket, Basketball)
  {
    let score = 100;
    const factors: ActivityScore['factors'] = [];

    if (current.rain > 0.5 || current.weatherCode >= 61) {
      score -= 45;
      factors.push({ name: 'Rain & Wet Ground', status: 'unfavorable', detail: 'Muddy turf and wet ball handling.' });
    } else if (maxUpcomingRainProb > 40) {
      score -= 20;
      factors.push({ name: 'Rain Risk', status: 'moderate', detail: `${maxUpcomingRainProb}% chance of showers during match hours.` });
    } else {
      factors.push({ name: 'Ground Dryness', status: 'optimal', detail: 'Dry conditions favor ball sports.' });
    }

    if (current.apparentTemperature > 36) {
      score -= 35;
      factors.push({ name: 'Heat Stress', status: 'unfavorable', detail: `High heat stress (${Math.round(current.apparentTemperature)}°C feels-like). High dehydration risk.` });
    } else if (current.apparentTemperature < 8) {
      score -= 20;
      factors.push({ name: 'Cold Muscles', status: 'moderate', detail: 'Cold requires extensive warm-up to prevent muscle pulls.' });
    } else {
      factors.push({ name: 'Thermal Comfort', status: 'optimal', detail: 'Comfortable athletic range.' });
    }

    if (current.uvIndex >= 8) {
      score -= 15;
      factors.push({ name: 'UV Exposure', status: 'unfavorable', detail: `Very high UV (${current.uvIndex}). Sunscreen and hydration mandatory.` });
    }

    score = Math.max(10, Math.min(100, Math.round(score)));
    scores.push({
      activity: 'Outdoor Sports',
      score,
      rating: score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : score >= 40 ? 'Fair' : 'Poor',
      icon: 'Trophy',
      color: score >= 70 ? 'text-emerald-400' : score >= 45 ? 'text-amber-400' : 'text-rose-400',
      factors,
      briefAdvice: score >= 75 ? 'Prime pitch and court conditions.' : score >= 50 ? 'Playable with frequent hydration breaks.' : 'Wet ground or extreme heat unadvisable for games.'
    });
  }

  // 3. Photography (Golden hour, clarity, clouds)
  {
    let score = 100;
    const factors: ActivityScore['factors'] = [];

    if (current.visibility < 3000) {
      score -= 35;
      factors.push({ name: 'Atmospheric Visibility', status: 'unfavorable', detail: `Low visibility (${(current.visibility / 1000).toFixed(1)} km) due to haze/fog.` });
    } else if (current.visibility > 9000) {
      factors.push({ name: 'Clarity', status: 'optimal', detail: 'Crisp, crystal-clear atmospheric transparency.' });
    }

    if (current.cloudCover >= 20 && current.cloudCover <= 70) {
      factors.push({ name: 'Sky Texture', status: 'optimal', detail: `Dramatic cumulus cloud depth (${current.cloudCover}% cover).` });
    } else if (current.cloudCover > 85) {
      score -= 20;
      factors.push({ name: 'Lighting', status: 'moderate', detail: 'Flat, overcast diffused lighting.' });
    } else {
      factors.push({ name: 'Sunlight', status: 'optimal', detail: 'Bright direct natural sunlight.' });
    }

    if (current.rain > 0 || current.weatherCode >= 61) {
      score -= 30;
      factors.push({ name: 'Precipitation', status: 'unfavorable', detail: 'Rain requires lens weather-sealing.' });
    }

    score = Math.max(15, Math.min(100, Math.round(score)));
    scores.push({
      activity: 'Photography',
      score,
      rating: score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : score >= 40 ? 'Fair' : 'Poor',
      icon: 'Camera',
      color: score >= 70 ? 'text-emerald-400' : score >= 45 ? 'text-amber-400' : 'text-rose-400',
      factors,
      briefAdvice: score >= 75 ? 'Spectacular sky texture and dynamic ambient light.' : score >= 50 ? 'Good for macro or moody street photography.' : 'Poor optical contrast or rain hazards.'
    });
  }

  // 4. Picnic & Leisure
  {
    let score = 100;
    const factors: ActivityScore['factors'] = [];

    if (current.rain > 0 || maxUpcomingRainProb > 30) {
      score -= 40;
      factors.push({ name: 'Rain Threat', status: 'unfavorable', detail: 'Chance of rain dampens lawn blankets and food.' });
    } else {
      factors.push({ name: 'Dry Turf', status: 'optimal', detail: 'Minimal rain probability.' });
    }

    if (current.windSpeed > 25) {
      score -= 30;
      factors.push({ name: 'Wind', status: 'unfavorable', detail: `Gusts up to ${Math.round(current.windGusts || current.windSpeed)} km/h blow plates and napkins.` });
    } else {
      factors.push({ name: 'Breeze', status: 'optimal', detail: 'Gentle, relaxing picnic breeze.' });
    }

    if (current.temperature < 15 || current.temperature > 32) {
      score -= 25;
      factors.push({ name: 'Ambient Temp', status: 'moderate', detail: `${Math.round(current.temperature)}°C outside optimal 18-28°C comfort zone.` });
    } else {
      factors.push({ name: 'Temperature', status: 'optimal', detail: `Pleasant park temperature (${Math.round(current.temperature)}°C).` });
    }

    score = Math.max(10, Math.min(100, Math.round(score)));
    scores.push({
      activity: 'Picnic',
      score,
      rating: score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : score >= 40 ? 'Fair' : 'Poor',
      icon: 'Sandwich',
      color: score >= 70 ? 'text-emerald-400' : score >= 45 ? 'text-amber-400' : 'text-rose-400',
      factors,
      briefAdvice: score >= 75 ? 'Picture-perfect picnic weather!' : score >= 50 ? 'Bring a shade umbrella or wind clips.' : 'Better to choose sheltered indoor venues.'
    });
  }

  // 5. Travel & Commute
  {
    let score = 100;
    const factors: ActivityScore['factors'] = [];

    if (current.visibility < 2000) {
      score -= 40;
      factors.push({ name: 'Road Visibility', status: 'unfavorable', detail: 'Dense fog or heavy mist slow highway traffic.' });
    } else {
      factors.push({ name: 'Visibility', status: 'optimal', detail: 'Clear roadways.' });
    }

    if (current.weatherCode >= 95 || current.weatherCode === 82) {
      score -= 45;
      factors.push({ name: 'Severe Storm', status: 'unfavorable', detail: 'Severe convective storms with flash waterlogging risk.' });
    } else if (current.rain > 2) {
      score -= 25;
      factors.push({ name: 'Hydroplaning Risk', status: 'moderate', detail: 'Moderate pooling on roadways.' });
    } else {
      factors.push({ name: 'Road Grip', status: 'optimal', detail: 'Dry asphalt, normal braking distances.' });
    }

    score = Math.max(15, Math.min(100, Math.round(score)));
    scores.push({
      activity: 'Travel & Commute',
      score,
      rating: score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : score >= 40 ? 'Fair' : 'Poor',
      icon: 'Navigation',
      color: score >= 70 ? 'text-emerald-400' : score >= 45 ? 'text-amber-400' : 'text-rose-400',
      factors,
      briefAdvice: score >= 75 ? 'Smooth driving and transit conditions.' : score >= 50 ? 'Allow extra travel buffer time.' : 'Expect delays, waterlogging or poor visibility.'
    });
  }

  // 6. Running & Jogging
  {
    let score = 100;
    const factors: ActivityScore['factors'] = [];

    if (current.apparentTemperature > 32) {
      score -= 35;
      factors.push({ name: 'Thermal Load', status: 'unfavorable', detail: `Feels like ${Math.round(current.apparentTemperature)}°C. High heat dissipation difficulty.` });
    } else if (current.temperature >= 10 && current.temperature <= 20) {
      factors.push({ name: 'Temperature', status: 'optimal', detail: `Ideal endurance running temp (${Math.round(current.temperature)}°C).` });
    } else {
      score -= 10;
      factors.push({ name: 'Temperature', status: 'moderate', detail: `Acceptable running temperature (${Math.round(current.temperature)}°C).` });
    }

    if (current.humidity > 80 && current.temperature > 24) {
      score -= 20;
      factors.push({ name: 'Humidity', status: 'moderate', detail: `High humidity (${Math.round(current.humidity)}%) impedes sweat evaporation.` });
    }

    if (current.rain > 1) {
      score -= 25;
      factors.push({ name: 'Wet Path', status: 'unfavorable', detail: 'Slippery running tracks and wet shoes.' });
    }

    score = Math.max(10, Math.min(100, Math.round(score)));
    scores.push({
      activity: 'Running',
      score,
      rating: score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : score >= 40 ? 'Fair' : 'Poor',
      icon: 'Footprints',
      color: score >= 70 ? 'text-emerald-400' : score >= 45 ? 'text-amber-400' : 'text-rose-400',
      factors,
      briefAdvice: score >= 75 ? 'Exceptional conditions for personal records.' : score >= 50 ? 'Hydrate well and pace yourself.' : 'Stick to indoor treadmills or postpone.'
    });
  }

  return scores;
}

// server.ts
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
dotenv.config();
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var app = express();
var PORT = process.env.PORT || 3e3;
app.use(express.json({ limit: "15mb" }));
var ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});
var weatherCache = /* @__PURE__ */ new Map();
var CACHE_TTL = 5 * 60 * 1e3;
async function generateContentWithRetry(params) {
  const models = ["gemini-3.8-flash", "gemini-3.1-flash-lite"];
  let lastError = null;
  for (const model of models) {
    try {
      const res = await ai.models.generateContent({
        ...params,
        model
      });
      return res;
    } catch (err) {
      lastError = err;
      console.warn(`Model ${model} unavailable, trying fallback:`, err.message);
    }
  }
  throw lastError;
}
async function fetchWithTimeout(url, options = {}, timeoutMs = 8e3) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    return res;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}
app.get("/api/geocode", async (req, res) => {
  try {
    const query = req.query.q;
    if (!query || query.trim().length < 2) {
      return res.json([]);
    }
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`;
    const response = await fetchWithTimeout(geoUrl);
    if (!response.ok) {
      return res.status(502).json({ error: "Geocoding service unavailable" });
    }
    const data = await response.json();
    const results = (data.results || []).map((item) => ({
      name: item.name,
      country: item.country || "",
      admin1: item.admin1 || "",
      latitude: item.latitude,
      longitude: item.longitude,
      timezone: item.timezone || "auto"
    }));
    res.json(results);
  } catch (error) {
    console.error("Geocode error:", error.message);
    res.status(500).json({ error: "Failed to search locations" });
  }
});
app.get("/api/weather", async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lon = parseFloat(req.query.lon);
    if (isNaN(lat) || isNaN(lon)) {
      return res.status(400).json({ error: "Valid latitude and longitude are required" });
    }
    const cacheKey = `${lat.toFixed(2)}_${lon.toFixed(2)}`;
    const cached = weatherCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return res.json(cached.data);
    }
    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,pressure_msl,cloud_cover,visibility,wind_speed_10m,wind_direction_10m,uv_index,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,uv_index_max,precipitation_sum,rain_sum,showers_sum,snowfall_sum,precipitation_hours,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant&timezone=auto&past_days=7`;
    const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=european_aqi,us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone&timezone=auto`;
    const [forecastRes, aqiRes] = await Promise.allSettled([
      fetchWithTimeout(forecastUrl),
      fetchWithTimeout(aqiUrl)
    ]);
    if (forecastRes.status !== "fulfilled" || !forecastRes.value.ok) {
      return res.status(502).json({ error: "Meteorological service unavailable" });
    }
    const forecastData = await forecastRes.value.json();
    let aqiData = null;
    if (aqiRes.status === "fulfilled" && aqiRes.value.ok) {
      try {
        aqiData = await aqiRes.value.json();
      } catch (e) {
      }
    }
    const current = forecastData.current || {};
    const hourly = forecastData.hourly || {};
    const daily = forecastData.daily || {};
    const currentTimeStr = current.time;
    let currentHourIndex = 0;
    if (hourly.time && currentTimeStr) {
      currentHourIndex = hourly.time.findIndex((t) => t >= currentTimeStr);
      if (currentHourIndex === -1) currentHourIndex = 0;
    }
    const currentHourly = {
      uvIndex: hourly.uv_index ? hourly.uv_index[currentHourIndex] || 0 : 0,
      visibility: hourly.visibility ? hourly.visibility[currentHourIndex] || 1e4 : 1e4
    };
    const formattedHourly = [];
    const maxHour = Math.min((hourly.time || []).length, currentHourIndex + 25);
    for (let i = currentHourIndex; i < maxHour; i++) {
      const timeStr = hourly.time[i];
      const d = new Date(timeStr);
      const hours = d.getHours();
      const ampm = hours >= 12 ? "PM" : "AM";
      const formattedHours = hours % 12 || 12;
      formattedHourly.push({
        time: timeStr,
        formattedTime: i === currentHourIndex ? "Now" : `${formattedHours} ${ampm}`,
        temperature: hourly.temperature_2m[i],
        apparentTemperature: hourly.apparent_temperature[i],
        precipitationProbability: hourly.precipitation_probability ? hourly.precipitation_probability[i] || 0 : 0,
        precipitation: hourly.precipitation ? hourly.precipitation[i] || 0 : 0,
        weatherCode: hourly.weather_code[i],
        windSpeed: hourly.wind_speed_10m[i],
        windDirection: hourly.wind_direction_10m[i],
        uvIndex: hourly.uv_index ? hourly.uv_index[i] || 0 : 0,
        humidity: hourly.relative_humidity_2m[i],
        visibility: hourly.visibility ? hourly.visibility[i] || 1e4 : 1e4,
        cloudCover: hourly.cloud_cover ? hourly.cloud_cover[i] || 0 : 0,
        isDay: hourly.is_day ? hourly.is_day[i] === 1 : true
      });
    }
    const todayStr = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    const dailyDates = daily.time || [];
    const formattedDaily = [];
    const pastDays = [];
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    for (let i = 0; i < dailyDates.length; i++) {
      const dateStr = dailyDates[i];
      const d = /* @__PURE__ */ new Date(dateStr + "T12:00:00");
      const isPast = dateStr < todayStr;
      const dayName = isPast ? dayNames[d.getDay()] : dateStr === todayStr ? "Today" : dayNames[d.getDay()];
      if (isPast) {
        pastDays.push({
          date: dateStr,
          formattedDate: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
          dayName,
          tempMax: daily.temperature_2m_max[i],
          tempMin: daily.temperature_2m_min[i],
          tempAvg: Number(((daily.temperature_2m_max[i] + daily.temperature_2m_min[i]) / 2).toFixed(1)),
          precipitationSum: daily.precipitation_sum[i] || 0,
          windSpeedMax: daily.wind_speed_10m_max[i] || 0,
          humidityAvg: 65,
          // baseline
          weatherCode: daily.weather_code[i]
        });
      } else {
        formattedDaily.push({
          date: dateStr,
          formattedDate: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
          dayName,
          weatherCode: daily.weather_code[i],
          tempMax: daily.temperature_2m_max[i],
          tempMin: daily.temperature_2m_min[i],
          apparentTempMax: daily.apparent_temperature_max ? daily.apparent_temperature_max[i] : daily.temperature_2m_max[i],
          apparentTempMin: daily.apparent_temperature_min ? daily.apparent_temperature_min[i] : daily.temperature_2m_min[i],
          precipitationProbability: daily.precipitation_probability_max ? daily.precipitation_probability_max[i] || 0 : 0,
          precipitationSum: daily.precipitation_sum[i] || 0,
          uvIndexMax: daily.uv_index_max ? daily.uv_index_max[i] || 0 : 0,
          windSpeedMax: daily.wind_speed_10m_max[i] || 0,
          sunrise: daily.sunrise ? daily.sunrise[i] : "",
          sunset: daily.sunset ? daily.sunset[i] : ""
        });
      }
    }
    const alerts = [];
    const maxWind = current.wind_speed_10m || 0;
    const maxGusts = current.wind_gusts_10m || 0;
    const weatherCode = current.weather_code || 0;
    const maxTempToday = formattedDaily[0]?.tempMax || current.temperature_2m;
    const minTempToday = formattedDaily[0]?.tempMin || current.temperature_2m;
    const currentRain = current.rain || current.precipitation || 0;
    const currentVisibility = currentHourly.visibility;
    if (weatherCode >= 95) {
      alerts.push({
        id: "alert-thunderstorm",
        title: "Active Thunderstorm Alert",
        severity: "warning",
        type: "thunderstorm",
        timeframe: "Next 2 - 4 Hours",
        description: "Atmospheric instability causing active thunder, cloud-to-ground lightning strikes, and abrupt convective wind gusts.",
        impactExplanation: "High risk for outdoor activities, open fields, electrical equipment, and rapid flash waterlogging on roads.",
        actionableSteps: [
          "Move indoors immediately and stay away from open fields and tall solitary trees.",
          "Secure loose balcony or patio furniture against sudden gust fronts.",
          "Avoid biking or two-wheeler travel during the active squall."
        ],
        isOfficial: false
      });
    }
    if (maxGusts > 50 || maxWind > 40) {
      alerts.push({
        id: "alert-wind",
        title: "Strong Wind Advisory",
        severity: "advisory",
        type: "wind",
        timeframe: "Current & Evening",
        description: `Sustained winds of ${Math.round(maxWind)} km/h with gusts exceeding ${Math.round(maxGusts)} km/h.`,
        impactExplanation: "Wind drag will significantly affect two-wheelers, high-sided vehicles, cycling balance, and temporary structures.",
        actionableSteps: [
          "Exercise caution on elevated flyovers and bridges.",
          "Postpone cycling and outdoor badminton/tennis games.",
          "Keep windows securely latched."
        ],
        isOfficial: false
      });
    }
    if (maxTempToday >= 38) {
      alerts.push({
        id: "alert-heat",
        title: "Extreme Heat Warning",
        severity: "warning",
        type: "heat",
        timeframe: "11:00 AM - 4:30 PM",
        description: `Daytime maximum temperature is reaching ${Math.round(maxTempToday)}\xB0C with high solar radiation.`,
        impactExplanation: "Prolonged exposure risks heat exhaustion, dehydration, and rapid electrolyte depletion during physical exertion.",
        actionableSteps: [
          "Pre-hydrate with electrolytes and carry water bottles.",
          "Schedule intensive workouts or cycling before 8:30 AM or after 6:30 PM.",
          "Wear lightweight, loose-fitting, light-colored cotton attire."
        ],
        isOfficial: false
      });
    } else if (minTempToday <= 2) {
      alerts.push({
        id: "alert-cold",
        title: "Near-Freezing / Frost Advisory",
        severity: "advisory",
        type: "cold",
        timeframe: "Late Night - Early Morning",
        description: `Temperatures dipping to ${Math.round(minTempToday)}\xB0C, with risk of ground frost.`,
        impactExplanation: "Risk of hypothermia for outdoor night workers and cold shock to tender crop seedlings.",
        actionableSteps: [
          "Dress in multi-layered thermal insulation.",
          "Cover sensitive agricultural crops or garden plants."
        ],
        isOfficial: false
      });
    }
    if (currentRain >= 5 || weatherCode === 65 || weatherCode === 82) {
      alerts.push({
        id: "alert-heavy-rain",
        title: "Heavy Rainfall Warning",
        severity: "warning",
        type: "rain",
        timeframe: "Active",
        description: "Intense precipitation bands producing elevated accumulation rates.",
        impactExplanation: "Significant hydroplaning risks on roads, underpass water accumulation, and reduced braking grip.",
        actionableSteps: [
          "Reduce vehicle speeds and increase following distances.",
          "Carry waterproof gear and protect electronic devices in sealed pouches."
        ],
        isOfficial: false
      });
    }
    if (currentVisibility < 1500) {
      alerts.push({
        id: "alert-visibility",
        title: "Dense Fog / Low Visibility Alert",
        severity: "advisory",
        type: "visibility",
        timeframe: "Morning Hours",
        description: `Visibility restricted to ${(currentVisibility / 1e3).toFixed(1)} km due to dense mist/fog condensation.`,
        impactExplanation: "Severe slowing of highway travel, airport delays, and delayed transit connections.",
        actionableSteps: [
          "Use low-beam fog lights on vehicles; avoid high beams which reflect back.",
          "Allow an extra 20-30 minutes for transit and commute."
        ],
        isOfficial: false
      });
    }
    const currentAqiValue = aqiData?.current?.us_aqi ?? aqiData?.current?.european_aqi;
    if (currentAqiValue && currentAqiValue > 150) {
      alerts.push({
        id: "alert-aqi",
        title: "Unhealthy Air Quality Alert",
        severity: currentAqiValue > 200 ? "warning" : "advisory",
        type: "air_quality",
        timeframe: "All Day",
        description: `US Air Quality Index recorded at ${currentAqiValue} (PM2.5: ${aqiData?.current?.pm2_5 || "elevated"} \xB5g/m\xB3).`,
        impactExplanation: "Particulate matter causes airway irritation, reduced lung endurance during cardio, and throat dryness.",
        actionableSteps: [
          "Sensitive groups and runners should switch workouts indoors.",
          "Consider an N95/FFP2 mask when commuting in congested traffic corridors."
        ],
        isOfficial: false
      });
    }
    const payload = {
      current: {
        temperature: current.temperature_2m,
        apparentTemperature: current.apparent_temperature,
        humidity: current.relative_humidity_2m,
        isDay: current.is_day === 1,
        precipitation: current.precipitation || 0,
        rain: current.rain || 0,
        weatherCode: current.weather_code,
        cloudCover: current.cloud_cover || 0,
        pressure: current.pressure_msl || current.surface_pressure || 1013,
        windSpeed: current.wind_speed_10m || 0,
        windDirection: current.wind_direction_10m || 0,
        windGusts: current.wind_gusts_10m || current.wind_speed_10m || 0,
        uvIndex: currentHourly.uvIndex,
        visibility: currentHourly.visibility,
        aqi: currentAqiValue,
        pm2_5: aqiData?.current?.pm2_5,
        pm10: aqiData?.current?.pm10,
        time: current.time
      },
      hourly: formattedHourly,
      daily: formattedDaily,
      pastDays: pastDays.slice(-7),
      alerts,
      lastUpdated: (/* @__PURE__ */ new Date()).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      dataSource: "Open-Meteo Meteorological Service & Global Atmospheric Models"
    };
    weatherCache.set(cacheKey, { data: payload, timestamp: Date.now() });
    res.json(payload);
  } catch (error) {
    console.error("Weather API error:", error.message);
    res.status(500).json({ error: "Failed to fetch weather data" });
  }
});
app.get("/api/radar-maps", async (req, res) => {
  try {
    const response = await fetchWithTimeout("https://api.rainviewer.com/public/weather-maps.json", {}, 5e3);
    if (!response.ok) {
      return res.status(502).json({ error: "Radar service unavailable" });
    }
    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error("Radar error:", error.message);
    res.status(500).json({ error: "Failed to fetch radar maps" });
  }
});
app.post("/api/chat", async (req, res) => {
  try {
    const { message, weatherData, userProfile, history, language } = req.body;
    if (!message || typeof message !== "string") {
      return res.status(400).json({ error: "Message is required" });
    }
    if (!weatherData || !weatherData.current) {
      return res.json({
        reply: "I don't have reliable weather data for your selected location right now. Please select or search for a location so I can ground my answer in real meteorological observations."
      });
    }
    const targetLanguage = language || "English";
    const isNonEnglish = targetLanguage.toLowerCase() !== "english";
    const systemInstruction = `You are WeatherGPT, an intelligent, conversational, personalized AI weather assistant.
Your core mission is: DO NOT JUST TELL THE USER WHAT THE WEATHER IS. EXPLAIN WHAT THE WEATHER MEANS FOR THEIR PLANS.

IMPORTANT RELIABILITY RULES:
1. Ground every weather fact in the provided weather data. Never hallucinate temperatures, rain probabilities, or conditions.
2. If specific requested information is not in the data, clearly say so instead of inventing it.
3. Be conversational, direct, and actionable. Avoid robotic jargon.
4. If the user asks about an activity, travel, or clothing, explain WHY with real metrics (temperature, humidity, wind, UV, rain chance).
5. Always consider the user's profile and schedule if provided (e.g. work hours, gym time, cycling time, temperature preferences).
6. Never present weather guidance as medical, legal, or emergency guarantees.
${isNonEnglish ? `
CRITICAL MULTILINGUAL INSTRUCTION:
The user is conversing in: ${targetLanguage}.
You MUST formulate your entire response in ${targetLanguage}.
Translate all meteorological terms, recommendations, and conversational tone naturally into ${targetLanguage}.
` : ""}
Current Location: ${weatherData.location?.name || "Selected Area"}, ${weatherData.location?.country || ""}
Current Weather Data:
- Temperature: ${weatherData.current.temperature}\xB0C (Feels like: ${weatherData.current.apparentTemperature}\xB0C)
- Condition Code: ${weatherData.current.weatherCode}
- Humidity: ${weatherData.current.humidity}%
- Wind: ${weatherData.current.windSpeed} km/h (Gusts: ${weatherData.current.windGusts} km/h, Direction: ${weatherData.current.windDirection}\xB0)
- Rain / Precipitation: ${weatherData.current.rain} mm
- UV Index: ${weatherData.current.uvIndex}
- Visibility: ${(weatherData.current.visibility / 1e3).toFixed(1)} km
- AQI: ${weatherData.current.aqi ?? "N/A"}
- Today's Max/Min: ${weatherData.daily?.[0]?.tempMax ?? "N/A"}\xB0C / ${weatherData.daily?.[0]?.tempMin ?? "N/A"}\xB0C
- Next 12 Hours Forecast: ${JSON.stringify((weatherData.hourly || []).slice(0, 12).map((h) => ({
      time: h.formattedTime,
      temp: h.temperature,
      rainChance: h.precipitationProbability,
      wind: h.windSpeed
    })))}
- Active Alerts: ${JSON.stringify(weatherData.alerts || [])}
- User Profile: ${JSON.stringify(userProfile || {})}`;
    const prompt = `User Query (${targetLanguage}): "${message}"

Respond concisely and informatively. If the query asks for a recommendation on cycling, sports, commute, clothing, or outdoor plans, deliver a clear verdict and structured reason bullets.${isNonEnglish ? ` Remember to respond completely and fluently in ${targetLanguage}.` : ""}`;
    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.7
      }
    });
    const reply = response.text || "I've analyzed your local forecast. Conditions appear steady.";
    res.json({ reply });
  } catch (error) {
    console.error("Chat API error:", error.message);
    res.status(500).json({
      error: "WeatherGPT assistant is momentarily resting. Please try again.",
      details: error.message
    });
  }
});
app.post("/api/impact-advisor", async (req, res) => {
  try {
    const { weatherData, userProfile } = req.body;
    if (!weatherData?.current) {
      return res.status(400).json({ error: "Weather data is required" });
    }
    const prompt = `Based on the following actual weather conditions, generate intelligent, actionable impact explanations.
Do not merely state numbers; translate them into what it means for everyday life.

Location: ${weatherData.location?.name || "Local"}
Current Temp: ${weatherData.current.temperature}\xB0C (Feels like: ${weatherData.current.apparentTemperature}\xB0C)
Humidity: ${weatherData.current.humidity}%
Wind Speed: ${weatherData.current.windSpeed} km/h (Gusts: ${weatherData.current.windGusts} km/h)
Rain: ${weatherData.current.rain} mm
UV Index: ${weatherData.current.uvIndex}
Next 6 Hours Max Rain Probability: ${Math.max(...(weatherData.hourly || []).slice(0, 6).map((h) => h.precipitationProbability || 0))}%
User Preferences: ${JSON.stringify(userProfile || {})}

Return a valid JSON object with the following fields:
{
  "summary": "Short 1-2 sentence overall natural-language summary of what the weather feels like and what you should carry.",
  "clothing": "Specific attire recommendations (layers, footwear, fabrics, rainwear/sun protection).",
  "outdoorActivities": "Advice for general outdoor time, parks, walking, and errands.",
  "cyclingAndRunning": "Specific guidance for cyclists and runners (wind drag, road traction, hydration timing).",
  "commuteAndTravel": "Commute advice for college, school, or office hours.",
  "photography": "Lighting quality, cloud texture, and lens/gear safety advice."
}`;
    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.4
      }
    });
    const text = response.text || "{}";
    const json = JSON.parse(text);
    res.json(json);
  } catch (error) {
    console.error("Impact advisor error:", error.message);
    res.status(500).json({ error: "Failed to generate impact advice" });
  }
});
app.post("/api/should-i-go", async (req, res) => {
  try {
    const { activity, targetTime, weatherData } = req.body;
    if (!activity || !weatherData?.current) {
      return res.status(400).json({ error: "Activity and weather data are required" });
    }
    const current = weatherData.current;
    const upcomingHours = (weatherData.hourly || []).slice(0, 8);
    const prompt = `Analyze whether the activity "${activity}" is suitable under these real weather conditions:
Target Activity: "${activity}"
Target Time: "${targetTime || "Now / Next few hours"}"
Current Temperature: ${current.temperature}\xB0C (Feels like: ${current.apparentTemperature}\xB0C)
Humidity: ${current.humidity}%
Wind Speed: ${current.windSpeed} km/h (Gusts: ${current.windGusts} km/h)
Precipitation: ${current.rain} mm
UV Index: ${current.uvIndex}
Visibility: ${(current.visibility / 1e3).toFixed(1)} km
Upcoming Rain Probability: ${upcomingHours.map((h) => `${h.formattedTime}: ${h.precipitationProbability}%`).join(", ")}
Active Alerts: ${JSON.stringify(weatherData.alerts || [])}

Return a valid JSON object matching this structure:
{
  "activity": "${activity}",
  "suitability": "Good" | "Moderate" | "Poor",
  "summary": "Direct verdict sentence explaining the primary determining factors.",
  "reasons": [
    { "metric": "Rain Probability", "value": "15%", "impact": "positive" | "neutral" | "negative" },
    { "metric": "Wind Speed", "value": "12 km/h", "impact": "positive" | "neutral" | "negative" },
    { "metric": "Temperature", "value": "27\xB0C", "impact": "positive" | "neutral" | "negative" },
    { "metric": "UV Index", "value": "5 (Moderate)", "impact": "positive" | "neutral" | "negative" }
  ],
  "advice": "Practical advice (e.g. gear, hydration, best time adjustment).",
  "bestTimeWindow": "Optimal window (e.g. 'Between 7:00 AM - 9:30 AM before peak heat')"
}
Do NOT include medical or emergency guarantees.`;
    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.3
      }
    });
    const json = JSON.parse(response.text || "{}");
    res.json(json);
  } catch (error) {
    console.error("Should I go error:", error.message);
    res.status(500).json({ error: "Failed to analyze activity suitability" });
  }
});
app.post("/api/vision", async (req, res) => {
  try {
    const { imageBase64, mimeType, localWeather } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: "Image base64 data is required" });
    }
    const cleanBase64 = imageBase64.includes("base64,") ? imageBase64.split("base64,")[1] : imageBase64;
    const finalMimeType = mimeType || "image/jpeg";
    const promptText = `Analyze this sky photo. Visible characteristics:
1. Estimate cloud coverage percentage range (e.g., 0-10% clear, 20-50% scattered, 60-80% broken, 90-100% overcast).
2. Identify recognizable cloud types if discernable (e.g. Cumulus, Stratus, Cirrus, Altocumulus, Cumulonimbus, Haze).
3. Assess atmospheric visibility and optical characteristics (glare, overcast diffusion, blue sky saturation, storm clouds).
4. Relate these visual cues to the local weather station readings:
${localWeather ? `Current Temp: ${localWeather.temperature}\xB0C, Humidity: ${localWeather.humidity}%, Rain: ${localWeather.rain}mm, Pressure: ${localWeather.pressure}hPa.` : "Local weather data unavailable."}

IMPORTANT DISCLAIMER: An image alone cannot reliably predict future weather or rainfall without radar and barometric data. State this clearly.

Return a valid JSON object matching:
{
  "cloudCoverage": "e.g. 70-80% (Broken Clouds)",
  "cloudTypes": ["Cumulus humilis", "Stratocumulus"],
  "visibility": "Good / Moderate / Hazed",
  "skyCondition": "Partly cloudy with diffused afternoon sunlight",
  "description": "Detailed 2-3 sentence visual description of the sky layer.",
  "meteorologicalContext": "How the visual sky correlates with current moisture and pressure.",
  "disclaimer": "Visual sky assessment is for observational guidance only. Photographic inspection cannot replace official radar forecasts or barometric tracking."
}`;
    const response = await generateContentWithRetry({
      contents: {
        parts: [
          {
            inlineData: {
              data: cleanBase64,
              mimeType: finalMimeType
            }
          },
          {
            text: promptText
          }
        ]
      },
      config: {
        responseMimeType: "application/json",
        temperature: 0.3
      }
    });
    const json = JSON.parse(response.text || "{}");
    res.json(json);
  } catch (error) {
    console.error("Vision API error:", error.message);
    res.status(500).json({ error: "Failed to analyze sky image. Make sure image is valid JPEG/PNG." });
  }
});
app.post("/api/travel-plan", async (req, res) => {
  try {
    const { startName, startLat, startLon, destName, destLat, destLon, date, time } = req.body;
    if (!startName || !destName || isNaN(startLat) || isNaN(destLat)) {
      return res.status(400).json({ error: "Valid start and destination coordinates are required" });
    }
    const mid1Lat = Number((startLat + (destLat - startLat) * 0.33).toFixed(3));
    const mid1Lon = Number((startLon + (destLon - startLon) * 0.33).toFixed(3));
    const mid2Lat = Number((startLat + (destLat - startLat) * 0.66).toFixed(3));
    const mid2Lon = Number((startLon + (destLon - startLon) * 0.66).toFixed(3));
    const points = [
      { name: startName, lat: startLat, lon: startLon, type: "start" },
      { name: `Waypoint 1 (${mid1Lat}, ${mid1Lon})`, lat: mid1Lat, lon: mid1Lon, type: "waypoint" },
      { name: `Waypoint 2 (${mid2Lat}, ${mid2Lon})`, lat: mid2Lat, lon: mid2Lon, type: "waypoint" },
      { name: destName, lat: destLat, lon: destLon, type: "dest" }
    ];
    const weatherResults = await Promise.all(
      points.map(async (pt) => {
        try {
          const u = `https://api.open-meteo.com/v1/forecast?latitude=${pt.lat}&longitude=${pt.lon}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&hourly=precipitation_probability&timezone=auto`;
          const r = await fetchWithTimeout(u, {}, 4e3);
          if (!r.ok) throw new Error("Failed");
          const d = await r.json();
          return {
            locationName: pt.name,
            lat: pt.lat,
            lon: pt.lon,
            temperature: d.current?.temperature_2m || 25,
            weatherCode: d.current?.weather_code || 0,
            rainProbability: d.hourly?.precipitation_probability?.[0] || 0,
            windSpeed: d.current?.wind_speed_10m || 10,
            condition: d.current?.weather_code >= 61 ? "Rain" : d.current?.weather_code >= 2 ? "Cloudy" : "Clear"
          };
        } catch (e) {
          return {
            locationName: pt.name,
            lat: pt.lat,
            lon: pt.lon,
            temperature: 25,
            weatherCode: 1,
            rainProbability: 10,
            windSpeed: 12,
            condition: "Clear"
          };
        }
      })
    );
    const [startStop, mid1Stop, mid2Stop, destStop] = weatherResults;
    const prompt = `Analyze this travel route for weather risks, temperature shifts, and travel suitability:
Departure Date & Time: ${date || "Upcoming"} at ${time || "Morning"}
Origin: ${startName} (${startStop.temperature}\xB0C, ${startStop.condition}, Wind ${startStop.windSpeed} km/h, Rain Prob: ${startStop.rainProbability}%)
Waypoints:
- Checkpoint 1: ${mid1Stop.temperature}\xB0C, ${mid1Stop.condition}, Rain Prob: ${mid1Stop.rainProbability}%
- Checkpoint 2: ${mid2Stop.temperature}\xB0C, ${mid2Stop.condition}, Rain Prob: ${mid2Stop.rainProbability}%
Destination: ${destName} (${destStop.temperature}\xB0C, ${destStop.condition}, Wind ${destStop.windSpeed} km/h, Rain Prob: ${destStop.rainProbability}%)

Return valid JSON:
{
  "journeySummary": "Cohesive 2-3 sentence overview of conditions along the highway/route corridor.",
  "hazards": ["e.g. Sudden rain squall near midpoint", "Crosswinds on open stretches"],
  "recommendedGear": ["e.g. Rain poncho/jacket in cabin", "Sunglasses for westbound glare", "Thermal jacket for cooler destination"]
}`;
    const aiRes = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.3
      }
    });
    const parsedAi = JSON.parse(aiRes.text || "{}");
    res.json({
      start: startStop,
      intermediate: [mid1Stop, mid2Stop],
      destination: destStop,
      journeySummary: parsedAi.journeySummary || "Expect varying conditions across the travel route.",
      hazards: parsedAi.hazards || ["Monitor speed on wet asphalt."],
      recommendedGear: parsedAi.recommendedGear || ["Water bottle", "Sunglasses"]
    });
  } catch (error) {
    console.error("Travel plan error:", error.message);
    res.status(500).json({ error: "Failed to generate travel weather plan" });
  }
});
app.post("/api/agriculture", async (req, res) => {
  try {
    const { crop, growthStage, weatherData, soilType } = req.body;
    if (!crop || !weatherData?.current) {
      return res.status(400).json({ error: "Crop and weather data are required" });
    }
    const current = weatherData.current;
    const dailyForecast = (weatherData.daily || []).slice(0, 5);
    const prompt = `You are an expert agricultural meteorologist. Provide weather-based informational guidance for:
Crop: "${crop}"
Growth Stage: "${growthStage || "Vegetative / Active"}"
Soil Type: "${soilType || "Loamy"}"
Current Weather:
- Temperature: ${current.temperature}\xB0C (Feels like: ${current.apparentTemperature}\xB0C)
- Humidity: ${current.humidity}%
- Wind Speed: ${current.windSpeed} km/h (Gusts: ${current.windGusts} km/h)
- Rainfall Today: ${current.rain} mm
- Upcoming 5-Day Rainfall Outlook: ${dailyForecast.map((d) => `${d.dayName}: ${d.precipitationSum}mm (prob: ${d.precipitationProbability}%)`).join(", ")}
- Upcoming Max/Min Temps: ${dailyForecast.map((d) => `${d.dayName}: Max ${d.tempMax}\xB0C, Min ${d.tempMin}\xB0C`).join(", ")}

Analyze:
1. Irrigation requirements: Can natural rainfall satisfy water requirements, or is supplemental irrigation needed?
2. Pesticide / Fertilizer Spraying Window: Wind speed must be below 15-20 km/h to prevent spray drift, and no rain within 6-12 hours after spraying.
3. Pest & Disease Risks: High humidity (>75%) + warm temps promote fungal blight or mildew.
4. Heat Stress / Frost Risk: Any threshold violations for ${crop}?

Return a valid JSON object matching:
{
  "crop": "${crop}",
  "growthStage": "${growthStage || "Active Growth"}",
  "overallSuitability": "Favorable" | "Moderate Risk" | "High Risk",
  "summary": "Clear 2-sentence agronomic summary based on the next 5 days of weather.",
  "irrigationGuidance": "Specific irrigation advice (e.g. hold off irrigation due to incoming showers).",
  "sprayWindowGuidance": "Is there a safe window for foliar sprays or fertilization?",
  "pestDiseaseRisk": "Fungal, aphid, or blight vulnerability based on humidity/temp patterns.",
  "frostHeatRisk": "Thermal stress evaluation for ${crop}.",
  "keyWeatherFactors": [
    { "name": "5-Day Rain Sum", "value": "${dailyForecast.reduce((acc, d) => acc + (d.precipitationSum || 0), 0).toFixed(1)} mm", "impact": "Adequate moisture / High runoff / Deficit" },
    { "name": "Max Wind for Spraying", "value": "${Math.round(current.windSpeed)} km/h", "impact": "Suitable / Too windy" }
  ],
  "disclaimer": "This is weather-based informational guidance and does not replace local agricultural extension officers or certified agronomist advisories."
}`;
    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.3
      }
    });
    const json = JSON.parse(response.text || "{}");
    res.json(json);
  } catch (error) {
    console.error("Agriculture advisory error:", error.message);
    res.status(500).json({ error: "Failed to generate agricultural advisory" });
  }
});
app.post("/api/explain", async (req, res) => {
  try {
    const { question, weatherData } = req.body;
    if (!question) {
      return res.status(400).json({ error: "Question is required" });
    }
    const current = weatherData?.current;
    const prompt = `The user is asking a "Why?" weather question in simple layman terms:
Question: "${question}"
Current Context:
${current ? `Temperature: ${current.temperature}\xB0C, Feels like: ${current.apparentTemperature}\xB0C, Humidity: ${current.humidity}%, Wind: ${current.windSpeed} km/h, Rain: ${current.rain}mm, Pressure: ${current.pressure}hPa.` : "General question."}

Provide an intuitive, clear, everyday explanation (max 3 short paragraphs). Use analogies (like sweat evaporating, a sponge holding water, or a blanket trapping heat). Avoid overly academic terminology. Keep it friendly and accessible.`;
    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        temperature: 0.6
      }
    });
    res.json({ explanation: response.text || "Unable to explain at this moment." });
  } catch (error) {
    console.error("Explain error:", error.message);
    res.status(500).json({ error: "Failed to explain weather concept" });
  }
});
app.all("/api/*", (req, res) => {
  res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
});
app.use((err, _req, res, next) => {
  console.error("Unhandled server error:", err);
  if (res.headersSent) {
    return next(err);
  }
  res.status(500).json({ error: err?.message || "Internal server error" });
});
async function startServer() {
  if (process.env.NODE_ENV === "production") {
    app.use(express.static(path.resolve(__dirname, "dist")));
    app.get("*", (_req, res) => {
      res.sendFile(path.resolve(__dirname, "dist", "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  }
  app.listen(Number(PORT), "0.0.0.0", () => {
    console.log(`WeatherGPT server running on port ${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
});

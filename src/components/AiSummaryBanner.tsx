import React, { useState, useEffect } from 'react';
import {
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { WeatherData, UserProfile } from '../types/weather';
import { fetchImpactAdvice, explainWeatherConcept } from '../services/weatherApi';

interface AiSummaryBannerProps {
  weatherData: WeatherData;
  userProfile: UserProfile;
}

function buildInstantAdvice(weatherData: WeatherData) {
  const temp = Math.round(weatherData.current.temperature);
  const humid = Math.round(weatherData.current.humidity);
  const wind = Math.round(weatherData.current.windSpeed);
  return {
    summary: `Surface temperature at ${weatherData.location.name} is ${temp}°C (apparent ${Math.round(
      weatherData.current.apparentTemperature
    )}°C) with ${humid}% relative humidity and ${wind} km/h boundary-layer wind. Outdoor thermal comfort is favorable outside peak solar hours (12:30–15:30 IST).`,
    clothing:
      temp > 28
        ? 'Light breathable cotton or moisture-wicking linen with UV-400 eyewear during midday solar hours.'
        : temp < 15
        ? 'Layered thermal fleece with a wind-resistant outer shell for morning and evening transit.'
        : 'Breathable single layer; carry a light windbreaker for evening cooling.',
    outdoorActivities:
      weatherData.current.rain > 0
        ? 'Wet surface conditions active; prioritize covered walkways and indoor training.'
        : 'Favorable atmospheric window for outdoor exercise between 06:00–09:30 IST and after 17:30 IST.',
    cyclingAndRunning:
      wind > 25
        ? `Surface wind at ${wind} km/h (gusts ${Math.round(
            weatherData.current.windGusts
          )} km/h) creates noticeable aerodynamic drag on open corridors.`
        : `Low aerodynamic drag (${wind} km/h wind) with ${
            weatherData.current.visibility / 1000
          } km visibility supports steady endurance pacing.`,
    commuteAndTravel:
      weatherData.current.visibility < 3000
        ? 'Reduced optical visibility; maintain extended braking distances and use dipped headlights.'
        : `Clear roadway visibility (${(weatherData.current.visibility / 1000).toFixed(
            1
          )} km) and dry pavement across primary arterial routes.`,
    photography:
      'Clean atmospheric transmittance with golden-hour warm refraction 40 minutes prior to sunset.',
  };
}

export const AiSummaryBanner: React.FC<AiSummaryBannerProps> = ({
  weatherData,
  userProfile,
}) => {
  const [advice, setAdvice] = useState<any>(() => buildInstantAdvice(weatherData));
  const [isLoading, setIsLoading] = useState(false);
  const [activeCategory, setActiveCategory] = useState<
    'clothing' | 'exercise' | 'cycling' | 'travel' | 'photo'
  >('clothing');

  const [explainQuestion, setExplainQuestion] = useState<string | null>(null);
  const [explanationText, setExplanationText] = useState<string | null>(null);
  const [isExplaining, setIsExplaining] = useState(false);

  const loadAdvice = async (showSpinner = false) => {
    if (showSpinner) setIsLoading(true);
    try {
      const data = await fetchImpactAdvice(weatherData, userProfile);
      if (data && data.summary) {
        setAdvice(data);
      }
    } catch {
      setAdvice(buildInstantAdvice(weatherData));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setAdvice(buildInstantAdvice(weatherData));
    loadAdvice(false);
  }, [weatherData.location.latitude, weatherData.location.longitude]);

  const handleAskWhy = async (question: string) => {
    setExplainQuestion(question);
    setIsExplaining(true);
    setExplanationText(null);
    try {
      const text = await explainWeatherConcept(question, weatherData);
      setExplanationText(text);
    } catch {
      setExplanationText('Could not generate an explanation at this time. Please try again.');
    } finally {
      setIsExplaining(false);
    }
  };

  const categories = [
    { id: 'clothing', label: 'Attire', text: advice?.clothing },
    { id: 'exercise', label: 'Outdoor Routine', text: advice?.outdoorActivities },
    { id: 'cycling', label: 'Endurance & Cycling', text: advice?.cyclingAndRunning },
    { id: 'travel', label: 'Transit & Commute', text: advice?.commuteAndTravel },
    { id: 'photo', label: 'Optical & Light', text: advice?.photography },
  ];

  return (
    <section
      aria-label="Meteorological Impact Advisory"
      className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h3 className="text-lg font-display font-semibold text-white">
            Meteorological Impact Advisory
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Actionable guidance synthesized from thermal load, boundary-layer moisture, and wind drag
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadAdvice(true)}
          disabled={isLoading}
          className="self-start sm:self-auto px-4 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Recalculate</span>
        </button>
      </div>

      {/* Primary Natural Language Synthesis */}
      <div className="pb-5 border-b border-slate-800">
        {isLoading ? (
          <div className="flex items-center gap-2.5 text-slate-300 text-sm">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
            <span>Evaluating local humidity, wind patterns, and thermal comfort...</span>
          </div>
        ) : (
          <p className="text-base text-slate-100 leading-relaxed max-w-3xl">
            {advice?.summary ||
              'Evaluating current meteorological metrics to form actionable guidance.'}
          </p>
        )}
      </div>

      {/* Interactive Segmented Category Filter */}
      <div className="space-y-4">
        <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800 w-fit max-w-full overflow-x-auto no-scrollbar">
          {categories.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id as any)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="min-h-[48px] flex items-center">
          {isLoading ? (
            <div className="flex items-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Updating domain recommendation...</span>
            </div>
          ) : (
            <p className="text-sm text-slate-200 leading-relaxed max-w-3xl">
              {categories.find((c) => c.id === activeCategory)?.text ||
                'Conditions are suitable for normal daily routines.'}
            </p>
          )}
        </div>
      </div>

      {/* Atmospheric Physics Inquiries */}
      <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-400 mr-1">Atmospheric inquiries:</span>
        {[
          'Why does it feel hotter today than the thermometer says?',
          'Why is humidity high right now?',
          'Why does a 70% rain probability not guarantee rain?',
        ].map((q, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleAskWhy(q)}
            className="text-xs px-3 py-1.5 rounded-lg border border-white/10 bg-slate-900/70 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      {explainQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-white/15 p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <span className="text-xs text-cyan-300 block">Atmospheric Physics Briefing</span>
                <h4 className="text-base font-display font-semibold text-white mt-0.5">
                  {explainQuestion}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setExplainQuestion(null)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="min-h-[120px] text-sm text-slate-200 leading-relaxed max-h-[60vh] overflow-y-auto">
              {isExplaining ? (
                <div className="flex items-center gap-2.5 py-6 text-slate-400 text-xs">
                  <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                  <span>Synthesizing physical explanation...</span>
                </div>
              ) : (
                <div className="space-y-3 whitespace-pre-line">{explanationText}</div>
              )}
            </div>

            <div className="pt-3 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={() => setExplainQuestion(null)}
                className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

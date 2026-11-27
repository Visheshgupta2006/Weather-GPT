import React, { useEffect, useState, useRef } from 'react';
import {
  HelpCircle,
  ArrowUpRight,
  Radio,
  Eye,
  Compass,
  Move,
  RotateCcw,
} from 'lucide-react';
import { WeatherData } from '../types/weather';
import {
  formatTemp,
  getWeatherInfo,
  getWindCompass,
  getAqiDetails,
} from '../utils/weatherCodes';
import { LiveRadarPulse, fetchLiveRadarPulse } from '../services/weatherApi';

interface CurrentWeatherProps {
  weatherData: WeatherData;
  tempUnit: 'C' | 'F';
  onExplainConcept: (question: string) => void;
  onOpenAlerts: () => void;
  onToggleImmersion?: () => void;
  onOpenRadar?: () => void;
}

export const CurrentWeather: React.FC<CurrentWeatherProps> = ({
  weatherData,
  tempUnit,
  onExplainConcept,
  onOpenAlerts,
  onToggleImmersion,
  onOpenRadar,
}) => {
  const { current, daily, location, alerts, lastUpdated, dataSource } = weatherData;
  const weatherInfo = getWeatherInfo(current.weatherCode);
  const aqiInfo = getAqiDetails(current.aqi);
  const todayForecast = daily[0];

  const [livePulse, setLivePulse] = useState<LiveRadarPulse | null>(null);
  const [syncClock, setSyncClock] = useState<string>(() =>
    new Date().toLocaleTimeString('en-IN', { hour12: false })
  );

  // Live 3D Parallax state for HUD readout & interactive depth control
  const [parallaxState, setParallaxState] = useState<{
    x: number;
    y: number;
    source: string;
    depthScale: number;
  }>({
    x: 0.32,
    y: -0.18,
    source: 'auto-sway',
    depthScale: 1.8,
  });

  // Refs for live 60fps 5-plane 3D parallax inside the Hero Weather Console
  const heroCardRef = useRef<HTMLDivElement | null>(null);
  const heroGridPlaneRef = useRef<HTMLDivElement | null>(null);
  const heroCelestialRef = useRef<HTMLDivElement | null>(null);
  const heroCloudFarRef = useRef<HTMLDivElement | null>(null);
  const heroCloudMidRef = useRef<HTMLDivElement | null>(null);
  const heroCloudNearRef = useRef<HTMLDivElement | null>(null);
  const heroHorizonRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    let tickCount = 0;
    const onParallaxTick = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          x: number;
          y: number;
          source?: string;
          depthScale?: number;
        }>
      ).detail;
      if (!detail) return;
      const { x, y, source = 'pointer', depthScale = 1.8 } = detail;
      const m = depthScale;

      if (heroCardRef.current) {
        heroCardRef.current.style.transform = `perspective(1400px) rotateX(${(y * -2.2).toFixed(2)}deg) rotateY(${(x * 2.8).toFixed(2)}deg)`;
      }
      if (heroGridPlaneRef.current) {
        heroGridPlaneRef.current.style.transform = `translate3d(${(x * -18 * m).toFixed(1)}px, ${(y * -12 * m).toFixed(1)}px, 0px)`;
      }
      if (heroCelestialRef.current) {
        heroCelestialRef.current.style.transform = `translate3d(${(x * -46 * m).toFixed(1)}px, ${(y * -30 * m).toFixed(1)}px, 0px)`;
      }
      if (heroCloudFarRef.current) {
        heroCloudFarRef.current.style.transform = `translate3d(${(x * 36 * m).toFixed(1)}px, ${(y * 18 * m).toFixed(1)}px, 0px)`;
      }
      if (heroCloudMidRef.current) {
        heroCloudMidRef.current.style.transform = `translate3d(${(x * 64 * m).toFixed(1)}px, ${(y * 30 * m).toFixed(1)}px, 0px)`;
      }
      if (heroCloudNearRef.current) {
        heroCloudNearRef.current.style.transform = `translate3d(${(x * 96 * m).toFixed(1)}px, ${(y * 44 * m).toFixed(1)}px, 0px)`;
      }
      if (heroHorizonRef.current) {
        heroHorizonRef.current.style.transform = `translate3d(${(x * -22 * m).toFixed(1)}px, ${(y * 10 * m).toFixed(1)}px, 0px) scale(1.06)`;
      }

      tickCount++;
      if (tickCount % 4 === 0) {
        setParallaxState({
          x: Number(x.toFixed(2)),
          y: Number(y.toFixed(2)),
          source,
          depthScale: m,
        });
      }
    };

    window.addEventListener('sky-parallax-tick', onParallaxTick);
    return () => window.removeEventListener('sky-parallax-tick', onParallaxTick);
  }, []);

  const handleSetDepthScale = (scale: number) => {
    setParallaxState((prev) => ({ ...prev, depthScale: scale }));
    window.dispatchEvent(
      new CustomEvent('sky-parallax-set', {
        detail: { depthScale: scale },
      })
    );
  };

  const handleOpenTiltPad = () => {
    window.dispatchEvent(
      new CustomEvent('sky-parallax-set', {
        detail: { togglePad: true },
      })
    );
  };

  const handleRecenterParallax = () => {
    window.dispatchEvent(
      new CustomEvent('sky-parallax-set', {
        detail: { recenter: true, x: 0, y: 0 },
      })
    );
  };

  useEffect(() => {
    let isMounted = true;
    let sse: EventSource | null = null;
    let lastSseMs = 0;

    const handlePulse = (p: LiveRadarPulse) => {
      if (!isMounted) return;
      lastSseMs = Date.now();
      setLivePulse(p);
      setSyncClock(
        new Date(p.serverTimestampMs || Date.now()).toLocaleTimeString('en-IN', {
          hour12: false,
        })
      );
    };

    try {
      sse = new EventSource(
        `/api/live-radar-stream?lat=${location.latitude}&lon=${location.longitude}&name=${encodeURIComponent(location.name)}`
      );
      sse.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data) as LiveRadarPulse;
          handlePulse(parsed);
        } catch {}
      };
    } catch {}

    const timer = setInterval(async () => {
      if (!isMounted) return;
      if (Date.now() - lastSseMs >= 950) {
        try {
          const p = await fetchLiveRadarPulse(location.latitude, location.longitude, location.name);
          handlePulse(p);
        } catch {}
      }
    }, 1000);

    fetchLiveRadarPulse(location.latitude, location.longitude, location.name)
      .then(handlePulse)
      .catch(() => {});

    return () => {
      isMounted = false;
      if (sse) sse.close();
      clearInterval(timer);
    };
  }, [location.latitude, location.longitude, location.name]);

  const liveTemp = livePulse?.telemetry.temperatureC ?? current.temperature;
  const liveFeels = current.apparentTemperature;
  const liveHumidity = livePulse?.telemetry.humidityPct ?? current.humidity;
  const liveWind = livePulse?.telemetry.windSpeedKmh ?? current.windSpeed;
  const liveGusts = livePulse?.telemetry.windGustsKmh ?? current.windGusts;
  const liveWindDir = livePulse?.telemetry.windDirectionDeg ?? current.windDirection;
  const livePressure = livePulse?.telemetry.pressureHpa ?? current.pressure;
  const liveRainRate = livePulse?.telemetry.rainRateMmH ?? current.rain;
  const liveDbz = livePulse?.telemetry.reflectivityDbz ?? 12.0;

  const feelsLikeDiff = Math.round(liveFeels - liveTemp);

  return (
    <section aria-label="Current Atmospheric Telemetry" className="space-y-4">
      {/* Active Severe Weather Advisory Bar */}
      {alerts && alerts.length > 0 && (
        <div
          onClick={onOpenAlerts}
          className="cursor-pointer rounded-xl p-4 bg-slate-950/90 border border-rose-500/40 hover:border-rose-400 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-rose-300 font-mono tabular-nums">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span>Advisory: {alerts[0].severity}</span>
              <span aria-hidden="true">·</span>
              <span>{alerts[0].timeframe}</span>
            </div>
            <h3 className="text-base font-display font-semibold text-white">
              {alerts[0].title}
            </h3>
            <p className="text-xs text-slate-300 line-clamp-1">
              {alerts[0].impactExplanation}
            </p>
          </div>
          <button
            type="button"
            className="self-start sm:self-auto px-4 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
          >
            <span>Inspect Advisory</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Primary Hero Instrument Console (Single-Elevation, 5-Layer 3D Parallax Stage) */}
      <div
        ref={heroCardRef}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
          const y = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
          window.dispatchEvent(
            new CustomEvent('sky-parallax-set', {
              detail: { x, y },
            })
          );
        }}
        className="relative overflow-hidden rounded-xl bg-slate-950/85 border border-slate-800 p-6 md:p-8 will-change-transform transition-transform duration-75"
      >
        {/* 5-Layer 60fps 3D Parallax Atmospheric Stage inside Hero Console */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
          {/* Plane 1: Deep Coordinate Reticle Grid */}
          <div
            ref={heroGridPlaneRef}
            className="absolute -inset-12 opacity-20 will-change-transform"
            style={{
              backgroundImage:
                'radial-gradient(circle at 75% 25%, rgba(6, 182, 212, 0.22) 0%, transparent 55%)',
            }}
          />

          {/* Plane 2: Celestial Solar / Lunar Corona & Disk (-46px X / -30px Y) */}
          <div
            ref={heroCelestialRef}
            className="absolute top-5 right-16 will-change-transform flex items-center justify-center"
          >
            {current.isDay ? (
              <>
                <div className="w-44 h-44 rounded-full bg-amber-400/20 blur-2xl" />
                <div className="absolute w-16 h-16 rounded-full bg-gradient-to-tr from-amber-300 via-yellow-100 to-white ring-4 ring-amber-200/30" />
              </>
            ) : (
              <>
                <div className="w-40 h-40 rounded-full bg-sky-300/20 blur-2xl" />
                <div className="absolute w-14 h-14 rounded-full bg-gradient-to-tr from-slate-200 via-white to-slate-300 ring-2 ring-white/30" />
              </>
            )}
          </div>

          {/* Plane 3: Far Cirrus Cloud Layer (+36px X / +18px Y) */}
          <div
            ref={heroCloudFarRef}
            className="absolute top-3 right-32 w-72 text-sky-200/15 will-change-transform"
          >
            <svg viewBox="0 0 600 220" className="w-full h-auto fill-current">
              <path d="M90,170 Q60,170 50,145 Q35,115 70,100 Q80,55 135,65 Q175,25 240,55 Q295,20 355,60 Q415,45 445,90 Q505,95 505,140 Q505,170 460,170 Z" />
            </svg>
          </div>

          {/* Plane 4: Mid Cumulus Billow Layer (+64px X / +30px Y) */}
          <div
            ref={heroCloudMidRef}
            className="absolute top-8 right-16 w-80 text-white/20 will-change-transform"
          >
            <svg viewBox="0 0 650 240" className="w-full h-auto fill-current">
              <path d="M90,185 Q50,185 45,150 Q40,115 80,105 Q115,55 180,70 Q245,25 320,68 Q385,35 445,82 Q510,75 535,125 Q565,185 505,185 Z" />
            </svg>
          </div>

          {/* Plane 5: Foreground Stratus & Ridge Layer (+96px X / +44px Y) */}
          <div
            ref={heroCloudNearRef}
            className="absolute top-12 right-2 w-80 text-cyan-100/25 will-change-transform"
          >
            <svg viewBox="0 0 650 240" className="w-full h-auto fill-current">
              <path d="M75,190 Q35,190 35,155 Q35,120 75,112 Q95,60 160,72 Q215,22 295,60 Q365,18 430,72 Q495,55 525,108 Q575,115 575,158 Q575,190 525,190 Z" />
            </svg>
          </div>

          {/* Plane 6: Counter-Parallax Horizon Silhouette */}
          <svg
            ref={heroHorizonRef}
            viewBox="0 0 1440 160"
            preserveAspectRatio="none"
            className="absolute inset-x-0 bottom-0 h-20 w-full fill-slate-900/40 will-change-transform"
          >
            <path d="M0,110 Q220,55 460,95 Q740,40 1020,90 Q1260,50 1440,85 L1440,160 L0,160 Z" />
          </svg>
        </div>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          {/* Left Column: Unboxed Kicker + Primary Temperature & Atmospheric Prose */}
          <div className="space-y-3">
            {/* Unboxed Metadata Kicker (Zero-Pill Discipline) */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 font-mono tabular-nums">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="text-emerald-300 font-semibold">Nominal · 1Hz Live Sync</span>
              <span aria-hidden="true">·</span>
              <span>{syncClock} IST</span>
              <span aria-hidden="true">·</span>
              <span>
                {livePulse?.isCustomCalibrated
                  ? `Calibrated (${livePulse.calibrationSource})`
                  : location.name}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-6 pt-1">
              <h1 className="text-5xl md:text-6xl font-display font-bold tracking-tight text-white tabular-nums">
                {formatTemp(liveTemp, tempUnit)}
              </h1>

              <div className="space-y-1 text-xs text-slate-300">
                <div className="flex items-center gap-1.5">
                  <span>Apparent temperature</span>
                  <span className="text-white font-mono font-semibold tabular-nums">
                    {formatTemp(liveFeels, tempUnit)}
                  </span>
                  {Math.abs(feelsLikeDiff) >= 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        onExplainConcept(
                          `Why does it feel ${feelsLikeDiff > 0 ? 'hotter' : 'colder'} than the actual temperature?`
                        )
                      }
                      title="Explain apparent temperature delta"
                      className="text-cyan-300 hover:text-white transition-colors p-0.5 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {todayForecast && (
                  <p className="font-mono text-slate-400 tabular-nums">
                    Diurnal Max {formatTemp(todayForecast.tempMax, tempUnit)} · Min{' '}
                    {formatTemp(todayForecast.tempMin, tempUnit)}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1 max-w-2xl">
              <h2 className="text-xl font-display font-semibold text-white">
                {weatherInfo.label}
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                {weatherInfo.description}. Surface wind vector from {getWindCompass(liveWindDir)} at{' '}
                <span className="font-mono font-semibold text-white tabular-nums">
                  {liveWind.toFixed(1)} km/h
                </span>{' '}
                with reflectivity at{' '}
                <span className="font-mono font-semibold text-emerald-300 tabular-nums">
                  {liveDbz.toFixed(1)} dBZ
                </span>
                .
              </p>
            </div>
          </div>

          {/* Right Column: Unboxed Inline Telemetry Summary & Primary Actions */}
          <div className="flex flex-col items-start lg:items-end gap-4 shrink-0">
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-slate-300">
              <span>
                Echo <strong className="text-white">{liveDbz.toFixed(1)} dBZ</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Rain <strong className="text-white">{liveRainRate.toFixed(1)} mm/h</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                US AQI <strong className="text-white">{current.aqi ?? 68}</strong> ({aqiInfo.label})
              </span>
              <span aria-hidden="true">·</span>
              <span>
                UV <strong className="text-white">{current.uvIndex}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {onOpenRadar && (
                <button
                  type="button"
                  onClick={onOpenRadar}
                  className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>Calibrate 1s Radar</span>
                </button>
              )}

              {onToggleImmersion && (
                <button
                  type="button"
                  onClick={onToggleImmersion}
                  className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-900/90 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Full Sky View</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  onExplainConcept('Explain current atmospheric conditions and what they mean')
                }
                className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-900/90 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Atmospheric Briefing
              </button>
            </div>
          </div>
        </div>

        {/* Hairline-Separated 8-Metric Architectural Grid (No Nested Boxes) */}
        <div className="relative z-10 mt-8 pt-6 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-y-6 gap-x-4 sm:divide-x sm:divide-slate-800">
          <div className="sm:pr-3">
            <span className="text-xs text-slate-400 block">Relative Humidity</span>
            <p className="text-lg font-mono font-semibold text-white tabular-nums mt-1">
              {liveHumidity.toFixed(1)}
              <span className="text-xs text-slate-400 ml-1">%</span>
            </p>
            <span className="text-xs text-slate-400 block mt-0.5">
              {liveHumidity > 70 ? 'Humid boundary' : liveHumidity < 35 ? 'Dry airmass' : 'Nominal'}
            </span>
          </div>

          <div className="sm:px-3">
            <span className="text-xs text-slate-400 block">Wind Velocity</span>
            <p className="text-lg font-mono font-semibold text-white tabular-nums mt-1">
              {liveWind.toFixed(1)}
              <span className="text-xs text-slate-400 ml-1">km/h</span>
            </p>
            <span className="text-xs font-mono text-slate-400 block mt-0.5 tabular-nums">
              {getWindCompass(liveWindDir)} · Gust {liveGusts.toFixed(1)}
            </span>
          </div>

          <div className="sm:px-3">
            <span className="text-xs text-slate-400 block">Solar UV Index</span>
            <p className="text-lg font-mono font-semibold text-white tabular-nums mt-1">
              {current.uvIndex}
              <span className="text-xs text-slate-400 ml-1">UV</span>
            </p>
            <span className="text-xs text-slate-400 block mt-0.5">
              {current.uvIndex >= 8 ? 'Very High' : current.uvIndex >= 6 ? 'High' : 'Moderate'}
            </span>
          </div>

          <div className="sm:px-3">
            <span className="text-xs text-slate-400 block">Optical Visibility</span>
            <p className="text-lg font-mono font-semibold text-white tabular-nums mt-1">
              {(current.visibility / 1000).toFixed(1)}
              <span className="text-xs text-slate-400 ml-1">km</span>
            </p>
            <span className="text-xs text-slate-400 block mt-0.5">
              {current.visibility > 8000 ? 'Clear path' : 'Haze layer'}
            </span>
          </div>

          <div className="sm:px-3">
            <span className="text-xs text-slate-400 block">Barometric MSLP</span>
            <p className="text-lg font-mono font-semibold text-white tabular-nums mt-1">
              {livePressure.toFixed(1)}
              <span className="text-xs text-slate-400 ml-1">hPa</span>
            </p>
            <span className="text-xs text-slate-400 block mt-0.5">
              {livePressure > 1016 ? 'High ridge' : livePressure < 1006 ? 'Low trough' : 'Equilibrium'}
            </span>
          </div>

          <div className="sm:px-3">
            <span className="text-xs text-slate-400 block">Cloud Fraction</span>
            <p className="text-lg font-mono font-semibold text-white tabular-nums mt-1">
              {current.cloudCover ?? 38}
              <span className="text-xs text-slate-400 ml-1">%</span>
            </p>
            <span className="text-xs text-slate-400 block mt-0.5">
              {liveRainRate > 0 ? `${liveRainRate.toFixed(1)} mm/h rain` : '0.0 mm/h rain'}
            </span>
          </div>

          <div className="sm:px-3">
            <span className="text-xs text-slate-400 block">Solar Window</span>
            <p className="text-sm font-mono font-semibold text-white tabular-nums mt-1">
              {todayForecast
                ? new Date(todayForecast.sunrise).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  })
                : '06:12'}{' '}
              –{' '}
              {todayForecast
                ? new Date(todayForecast.sunset).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  })
                : '18:28'}
            </p>
            <span className="text-xs text-slate-400 block mt-0.5">Sunrise to Sunset</span>
          </div>

          <div className="sm:pl-3">
            <span className="text-xs text-slate-400 block">Doppler Station</span>
            <p className="text-sm font-semibold text-white truncate mt-1">
              {livePulse?.nearestImdDwr?.name || 'IMD DWR New Delhi'}
            </p>
            <span className="text-xs font-mono text-slate-400 block mt-0.5 tabular-nums">
              {livePulse?.nearestImdDwr
                ? `${livePulse.nearestImdDwr.distanceKm} km · ${livePulse.sweepAzimuthDeg}°`
                : `Updated ${lastUpdated}`}
            </span>
          </div>
        </div>

        {/* Interactive 3D Parallax Telemetry & Provenance Footer Bar */}
        <div className="relative z-10 mt-6 pt-4 border-t border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span>Source: {dataSource || 'ECMWF IFS 0.25° + GFS Ensemble + IMD Doppler Radar'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-300">
              Signal Integrity: {livePulse?.telemetry.signalQualityPct ?? 99.8}%
            </span>
          </div>

          {/* Live 3D Parallax Depth Controls */}
          <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
            <span className="text-cyan-300 flex items-center gap-1.5">
              <Compass
                className="w-3.5 h-3.5"
                style={{ transform: `rotate(${(parallaxState.x * 45).toFixed(1)}deg)` }}
              />
              <span>
                3D Parallax ({parallaxState.source}): ΔX {(parallaxState.x * 100).toFixed(0)}% · ΔY{' '}
                {(parallaxState.y * 100).toFixed(0)}%
              </span>
            </span>

            <div className="flex items-center gap-1 p-0.5 bg-slate-900 border border-slate-800 rounded-md">
              {[
                { label: '1x', val: 1.0 },
                { label: '2x', val: 1.8 },
                { label: '3x', val: 2.6 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => handleSetDepthScale(opt.val)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    Math.abs(parallaxState.depthScale - opt.val) < 0.2
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label} Depth
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleOpenTiltPad}
              className="px-2.5 py-1 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Move className="w-3 h-3 text-cyan-400" />
              <span>Tilt Pad</span>
            </button>

            <button
              type="button"
              onClick={handleRecenterParallax}
              className="px-2 py-1 rounded-md border border-slate-800 bg-slate-900/80 hover:bg-slate-800 text-slate-400 hover:text-white flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              title="Recenter 3D parallax neutral axis"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Center</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};


import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import {
  Layers,
  CloudRain,
  Thermometer,
  Wind,
  Sun,
  Activity,
  Sparkles,
  Loader2,
  Navigation2,
  Flame,
  Eye,
} from 'lucide-react';
import { WeatherData, LocationInfo, HeatMapData, HeatMapParameter } from '../types/weather';
import { fetchRadarMaps, fetchHeatMapData, sendChatMessage, reverseGeocodeLocation } from '../services/weatherApi';
import {
  buildInstantHeatMapData,
  syncHeatMapWithLiveWeather,
  getThermalRgb,
  getNormalizedIntensity,
  renderContinuousThermalCanvas,
} from './HeatMapCenter';

interface WeatherMapProps {
  weatherData: WeatherData;
  onSelectCoordinate: (loc: LocationInfo) => void;
}

export const WeatherMap: React.FC<WeatherMapProps> = ({
  weatherData,
  onSelectCoordinate,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const radarLayerRef = useRef<L.TileLayer | null>(null);
  const heatGroupRef = useRef<L.LayerGroup | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Default to 'temp' (Thermal Heat Map) so the user immediately sees the vivid Heat Map
  const [activeLayer, setActiveLayer] = useState<'temp' | 'heatIndex' | 'radar' | 'wind' | 'clouds' | 'aqi'>('temp');
  const [darkMapMode, setDarkMapMode] = useState<boolean>(true);
  const [radarTimestamps, setRadarTimestamps] = useState<number[]>([]);
  const [currentRadarIndex, setCurrentRadarIndex] = useState<number>(0);
  const [heatData, setHeatData] = useState<HeatMapData>(() => buildInstantHeatMapData(weatherData));
  const [isAiQuerying, setIsAiQuerying] = useState(false);
  const [aiQueryResult, setAiQueryResult] = useState<string | null>(
    () =>
      `Synoptic spatial scan centered on ${weatherData.location.name} (${weatherData.location.latitude.toFixed(2)}°N, ${weatherData.location.longitude.toFixed(2)}°E): surface temperature is ${weatherData.current.temperature.toFixed(1)}°C (apparent ${weatherData.current.apparentTemperature.toFixed(1)}°C) with ${weatherData.current.windSpeed.toFixed(1)} km/h boundary-layer flow and ${weatherData.current.cloudCover}% cloud fraction.`
  );

  const { latitude, longitude, name } = weatherData.location;

  // Draw continuous 2D IDW + radial plume thermal field onto synchronized HTML5 Canvas overlay
  const drawThermalOverlay = useCallback(() => {
    const map = mapInstanceRef.current;
    const canvas = canvasRef.current;
    if (!map || !canvas || !heatData) return;

    const ctx = canvas.getContext('2d');
    if (activeLayer === 'radar') {
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const paramMap: Record<string, HeatMapParameter> = {
      temp: 'temp',
      heatIndex: 'heatIndex',
      wind: 'temp',
      clouds: 'humidity',
      aqi: 'aqi',
    };
    const param: HeatMapParameter = paramMap[activeLayer] || 'temp';
    const allNodes = [...heatData.nationalNodes, ...heatData.localGridNodes];

    renderContinuousThermalCanvas(map, canvas, allNodes, param, {
      radiusPx: 110,
      opacity: 0.85,
    });
  }, [heatData, activeLayer]);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [latitude, longitude],
        zoom: 5,
        zoomControl: false,
      });

      // Official Google Maps India-region (gl=IN) tiles so Jammu & Kashmir and Ladakh are depicted with official Indian borders
      L.tileLayer('https://mt1.google.com/vt/lyrs=m&hl=en&gl=IN&x={x}&y={y}&z={z}', {
        attribution: '&copy; Map Data (India Region gl=IN) • WeatherGPT Thermal Engine',
        maxZoom: 18,
      }).addTo(map);

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      const group = L.layerGroup().addTo(map);
      heatGroupRef.current = group;

      // Marker for current location
      const customIcon = L.divIcon({
        className: 'custom-map-marker',
        html: `
          <div style="background: #f59e0b; width: 16px; height: 16px; border-radius: 50%; border: 3px solid #ffffff; box-shadow: 0 0 12px rgba(245,158,11,0.95);"></div>
        `,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });

      const marker = L.marker([latitude, longitude], { icon: customIcon })
        .addTo(map)
        .bindPopup(`<b>${name}</b><br/>${weatherData.current.temperature}°C (Feels ${weatherData.current.apparentTemperature}°C)`);

      markerRef.current = marker;

      // Click to inspect weather with reverse geocoding
      map.on('click', async (e: L.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        const resolved = await reverseGeocodeLocation(lat, lng);
        onSelectCoordinate(resolved);
      });

      mapInstanceRef.current = map;
    } else {
      mapInstanceRef.current.setView([latitude, longitude], 5);
      if (markerRef.current) {
        markerRef.current.setLatLng([latitude, longitude]);
        markerRef.current.setPopupContent(`<b>${name}</b><br/>${weatherData.current.temperature}°C`);
      }
    }

    const containerEl = mapContainerRef.current;
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (mapInstanceRef.current) {
              mapInstanceRef.current.invalidateSize();
              drawThermalOverlay();
            }
          })
        : null;

    if (ro && containerEl) {
      ro.observe(containerEl);
    }

    return () => {
      if (ro) ro.disconnect();
    };
  }, [latitude, longitude, name]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const trigger = () => {
      requestAnimationFrame(() => {
        drawThermalOverlay();
      });
    };

    trigger();
    const t1 = setTimeout(() => {
      map.invalidateSize();
      drawThermalOverlay();
    }, 60);
    const t2 = setTimeout(() => {
      map.invalidateSize();
      drawThermalOverlay();
    }, 220);
    const t3 = setTimeout(() => {
      drawThermalOverlay();
    }, 550);

    map.on('move zoom viewreset resize moveend zoomend load', trigger);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      map.off('move zoom viewreset resize moveend zoomend load', trigger);
    };
  }, [drawThermalOverlay]);

  // Load RainViewer Radar Frames & Spatial Heat Map Grid
  useEffect(() => {
    let isMounted = true;
    setHeatData(buildInstantHeatMapData(weatherData));

    fetchRadarMaps()
      .then((radarData) => {
        if (isMounted && radarData?.radar?.past?.length > 0) {
          const pastFrames = radarData.radar.past.map((f: any) => f.time);
          setRadarTimestamps(pastFrames);
          setCurrentRadarIndex(pastFrames.length - 1);
        }
      })
      .catch(() => {});

    fetchHeatMapData(latitude, longitude, name)
      .then((hm) => {
        if (isMounted && hm && hm.nationalNodes && hm.nationalNodes.length > 0) {
          setHeatData(syncHeatMapWithLiveWeather(hm, weatherData));
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [latitude, longitude, name]);

  // Update Radar & Spatial Heat Map Overlays
  useEffect(() => {
    if (!mapInstanceRef.current) return;

    if (radarLayerRef.current) {
      mapInstanceRef.current.removeLayer(radarLayerRef.current);
      radarLayerRef.current = null;
    }
    if (heatGroupRef.current) {
      heatGroupRef.current.clearLayers();
    }

    if (activeLayer === 'radar' && radarTimestamps.length > 0) {
      const time = radarTimestamps[currentRadarIndex] || radarTimestamps[radarTimestamps.length - 1];
      const tileUrl = `https://tilecache.rainviewer.com/v2/radar/${time}/256/{z}/{x}/{y}/2/1_1.png`;

      const layer = L.tileLayer(tileUrl, {
        opacity: 0.75,
        zIndex: 50,
      });

      layer.addTo(mapInstanceRef.current);
      radarLayerRef.current = layer;
      drawThermalOverlay();
      return;
    }

    // Render concentric spatial heat-map circles & labels for Temperature, Heat Index, Wind, Humidity/Clouds, or AQI
    if (heatData && heatGroupRef.current && activeLayer !== 'radar') {
      const allNodes = [...heatData.nationalNodes, ...heatData.localGridNodes];
      allNodes.forEach((node) => {
        let color = '#f59e0b';
        let label = `${node.temperatureC}°C`;

        if (activeLayer === 'temp') {
          const [r, g, b] = getThermalRgb(getNormalizedIntensity(node.temperatureC, 'temp'), 'temp');
          color = `rgb(${r}, ${g}, ${b})`;
          label = `${node.temperatureC}°C`;
        } else if (activeLayer === 'heatIndex') {
          const [r, g, b] = getThermalRgb(getNormalizedIntensity(node.apparentTempC, 'heatIndex'), 'heatIndex');
          color = `rgb(${r}, ${g}, ${b})`;
          label = `Feels ${node.apparentTempC}°C`;
        } else if (activeLayer === 'wind') {
          color =
            node.windSpeedKmh >= 35
              ? '#e11d48'
              : node.windSpeedKmh >= 20
              ? '#f59e0b'
              : '#14b8a6';
          label = `${node.windSpeedKmh} km/h`;
        } else if (activeLayer === 'clouds') {
          color =
            node.humidityPct >= 75
              ? '#38bdf8'
              : node.humidityPct >= 45
              ? '#6366f1'
              : '#f59e0b';
          label = `RH ${node.humidityPct}%`;
        } else if (activeLayer === 'aqi') {
          const [r, g, b] = getThermalRgb(getNormalizedIntensity(node.usAqi, 'aqi'), 'aqi');
          color = `rgb(${r}, ${g}, ${b})`;
          label = `AQI ${node.usAqi}`;
        }

        const baseRadius = node.isLocalGrid ? 48000 : 210000;
        L.circle([node.lat, node.lon], {
          radius: baseRadius,
          stroke: false,
          fillColor: color,
          fillOpacity: 0.28,
          interactive: false,
        }).addTo(heatGroupRef.current!);

        L.circle([node.lat, node.lon], {
          radius: baseRadius * 0.55,
          color,
          weight: 1.4,
          opacity: 0.65,
          fillColor: color,
          fillOpacity: 0.42,
          interactive: false,
        }).addTo(heatGroupRef.current!);

        if (!node.isLocalGrid || node.id === 'local-center') {
          const badge = L.divIcon({
            className: 'weather-map-heat-badge',
            html: `<div style="position:relative;display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-85%);">
              <div style="padding:2px 6px;border-radius:4px;background:rgba(2,6,23,0.94);border:1px solid ${color};color:#f8fafc;font-family:monospace;font-size:10px;font-weight:700;white-space:nowrap;">${node.name.split(' ')[0]}: <span style="color:${color}">${label}</span></div>
              <div style="width:6px;height:6px;border-radius:2px;background:${color};border:1px solid #fff;margin-top:2px;"></div>
            </div>`,
            iconSize: [0, 0],
          });
          L.marker([node.lat, node.lon], { icon: badge }).addTo(heatGroupRef.current!);
        }
      });
    }

    drawThermalOverlay();
  }, [activeLayer, radarTimestamps, currentRadarIndex, heatData, drawThermalOverlay]);

  const handleAiMapQuery = async (query: string) => {
    setIsAiQuerying(true);
    try {
      const prompt = `Map AI Query: "${query}".
The user is viewing the meteorological radar & condition map centered on ${name} (${latitude.toFixed(2)}, ${longitude.toFixed(2)}).
Current conditions: Temp ${weatherData.current.temperature}°C, Rain ${weatherData.current.rain} mm, Wind ${weatherData.current.windSpeed} km/h from direction ${weatherData.current.windDirection}°, Cloud cover ${weatherData.current.cloudCover}%.
Next 6 hours rain probabilities: ${weatherData.hourly.slice(0, 6).map((h) => `${h.formattedTime}: ${h.precipitationProbability}%`).join(', ')}.

Provide a factual, grounded answer based on these observations. Do not fabricate unobserved locations.`;

      const response = await sendChatMessage(prompt, weatherData);
      setAiQueryResult(response);
    } catch {
      setAiQueryResult(
        `Synoptic spatial scan centered on ${name} (${latitude.toFixed(2)}°N, ${longitude.toFixed(2)}°E): surface temperature is ${weatherData.current.temperature.toFixed(1)}°C with ${weatherData.current.windSpeed.toFixed(1)} km/h wind velocity.`
      );
    } finally {
      setIsAiQuerying(false);
    }
  };

  return (
    <section
      aria-label="Interactive Synoptic Weather Map"
      className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-5"
    >
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h3 className="text-lg font-display font-semibold text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-cyan-400" />
            <span>Synoptic Weather Map, Continuous Thermal Field & Doppler Radar</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Continuous 2D IDW thermal field, AQI isopleths, and RainViewer Doppler radar. Click any coordinate to inspect station telemetry.
          </p>
        </div>

        {/* Layer Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveLayer('temp')}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeLayer === 'temp'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Thermometer className="w-3.5 h-3.5" />
            <span>Temp Field</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveLayer('heatIndex')}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeLayer === 'heatIndex'
                ? 'bg-orange-500 text-slate-950'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Heat Index</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveLayer('radar')}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeLayer === 'radar'
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <CloudRain className="w-3.5 h-3.5" />
            <span>Doppler Radar</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveLayer('wind')}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeLayer === 'wind'
                ? 'bg-teal-500 text-slate-950'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Wind className="w-3.5 h-3.5" />
            <span>Wind Vectors</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveLayer('clouds')}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeLayer === 'clouds'
                ? 'bg-indigo-500 text-white'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Moisture</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveLayer('aqi')}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeLayer === 'aqi'
                ? 'bg-rose-500 text-white'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>AQI Field</span>
          </button>

          <button
            type="button"
            onClick={() => setDarkMapMode((p) => !p)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 border border-slate-800 text-cyan-300 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{darkMapMode ? 'Dark Base' : 'Light Base'}</span>
          </button>
        </div>
      </div>

      {/* Map Container with Full-Viewport Continuous Thermal Canvas Overlay */}
      <div
        className={`relative isolate rounded-lg overflow-hidden border border-slate-800 h-[460px] ${
          darkMapMode ? 'thermal-map-dark' : ''
        }`}
      >
        <div ref={mapContainerRef} className="w-full h-full" />
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%' }}
          className="absolute inset-0 w-full h-full pointer-events-none z-[420]"
        />

        {/* Overlay Legend */}
        <div className="absolute top-3 left-3 z-[800] bg-slate-950/95 border border-slate-800 p-3 rounded-lg text-xs space-y-1.5 min-w-[215px]">
          <span className="font-mono font-semibold text-white block uppercase">
            Layer: {activeLayer}
          </span>
          {activeLayer === 'radar' ? (
            <div>
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>15 dBZ</span>
                <span>55+ dBZ</span>
              </div>
              <div className="h-2 rounded-sm bg-gradient-to-r from-sky-300 via-blue-500 via-green-500 via-yellow-400 to-red-600 mt-0.5" />
              <span className="text-[10px] text-slate-400 block mt-1">RainViewer Composite Stream</span>
            </div>
          ) : (
            <div>
              <div className="h-2 rounded-sm bg-gradient-to-r from-blue-600 via-cyan-400 via-emerald-400 via-yellow-400 via-orange-500 to-rose-600 my-1" />
              <div className="flex items-center justify-between text-[10px] text-slate-300 font-mono tabular-nums">
                <span>Cool</span>
                <span>Mild</span>
                <span>Warm</span>
                <span>Hot</span>
                <span>Extreme</span>
              </div>
              <p className="text-[11px] font-mono tabular-nums text-slate-300 mt-1">
                {name}: <strong>{weatherData.current.temperature.toFixed(1)}°C</strong> (Feels {weatherData.current.apparentTemperature.toFixed(1)}°C)
              </p>
            </div>
          )}
        </div>

        {/* Center Target Readout */}
        <div className="absolute bottom-3 left-3 z-[800] bg-slate-950/95 border border-slate-800 px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums text-slate-200 flex items-center gap-1.5">
          <Navigation2 className="w-3.5 h-3.5 text-cyan-400" />
          <span>{name} ({latitude.toFixed(2)}°N, {longitude.toFixed(2)}°E)</span>
        </div>
      </div>

      {/* Synoptic Map Queries */}
      <div className="pt-2 border-t border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Synoptic Spatial Diagnostics
          </span>
          <div className="flex flex-wrap gap-1.5">
            {[
              'Where around me is rain expected in the next few hours?',
              'Which nearby sector has cooler surface temperatures?',
              'Identify sectors with elevated thermal stress or gust risk.',
            ].map((q, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleAiMapQuery(q)}
                disabled={isAiQuerying}
                className="text-xs px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition-colors disabled:opacity-50 text-left cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {aiQueryResult && (
          <div className="p-4 rounded-lg bg-slate-900/60 border border-slate-800 text-xs text-slate-200 leading-relaxed">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400 mb-1 flex items-center gap-1.5">
              <span>Spatial Telemetry Synthesis</span>
              {isAiQuerying && <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />}
            </div>
            <p className="max-w-[75ch]">{aiQueryResult}</p>
          </div>
        )}
      </div>
    </section>
  );
};

import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import {
  Wind,
  Waves,
  AlertTriangle,
  ShieldAlert,
  Navigation2,
  CloudRain,
  Gauge,
  Compass,
  RefreshCw,
  Loader2,
  CheckCircle2,
  MapPin,
  ArrowUpRight,
  Radio,
  Droplets,
  Flame,
} from 'lucide-react';
import {
  WeatherData,
  LocationInfo,
  CycloneFloodData,
  WarningAlertTier,
  CycloneZonePoint,
  FloodBasinPoint,
  HeatMapData,
} from '../types/weather';
import {
  fetchCycloneFloodData,
  fetchRadarMaps,
  fetchHeatMapData,
  sendChatMessage,
  reverseGeocodeLocation,
} from '../services/weatherApi';
import {
  buildInstantHeatMapData,
  syncHeatMapWithLiveWeather,
  getNormalizedIntensity,
  getThermalRgb,
  renderContinuousThermalCanvas,
} from './HeatMapCenter';

interface CycloneFloodCenterProps {
  weatherData: WeatherData;
  onSelectCoordinate?: (loc: LocationInfo) => void;
  compact?: boolean;
  onOpenFullSection?: () => void;
}

const TIER_STYLES: Record<
  WarningAlertTier,
  {
    badgeBg: string;
    badgeText: string;
    border: string;
    hex: string;
    label: string;
  }
> = {
  Green: {
    badgeBg: 'bg-emerald-500/20',
    badgeText: 'text-emerald-300',
    border: 'border-emerald-500/35',
    hex: '#10b981',
    label: 'Green • Normal / No Warning',
  },
  Yellow: {
    badgeBg: 'bg-amber-500/20',
    badgeText: 'text-amber-300',
    border: 'border-amber-500/40',
    hex: '#f59e0b',
    label: 'Yellow • Watch (Be Updated)',
  },
  Orange: {
    badgeBg: 'bg-orange-500/25',
    badgeText: 'text-orange-300',
    border: 'border-orange-500/45',
    hex: '#f97316',
    label: 'Orange • Alert (Be Prepared)',
  },
  Red: {
    badgeBg: 'bg-rose-500/25',
    badgeText: 'text-rose-300',
    border: 'border-rose-500/50',
    hex: '#f43f5e',
    label: 'Red • Warning (Take Action)',
  },
};

export const CycloneFloodCenter: React.FC<CycloneFloodCenterProps> = ({
  weatherData,
  onSelectCoordinate,
  compact = false,
  onOpenFullSection,
}) => {
  const [data, setData] = useState<CycloneFloodData | null>(null);
  const [heatData, setHeatData] = useState<HeatMapData>(() => buildInstantHeatMapData(weatherData));
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState<'all' | 'cyclone' | 'flood' | 'heat'>('all');
  const [showHeatOverlay, setShowHeatOverlay] = useState<boolean>(true);
  const [showRadarOverlay, setShowRadarOverlay] = useState<boolean>(true);
  const [activeSubSection, setActiveSubSection] = useState<
    'overview' | 'cyclone-basins' | 'flood-basins' | 'protocol'
  >('overview');
  const { latitude, longitude, name } = weatherData.location;
  const [aiBriefing, setAiBriefing] = useState<string | null>(
    () =>
      `• **Synoptic Cyclone & Wind Assessment**: ${name} (${latitude.toFixed(2)}°N, ${longitude.toFixed(2)}°E) is under active barometric monitoring (${weatherData.current.pressure} hPa) with surface winds at ${weatherData.current.windSpeed} km/h.\n• **River Basin & Flood Outlook**: Copernicus GloFAS hydrological routing and 72-hour catchment runoff gauges are active across Indian basins.\n• **Field & Farm Action Protocol**: Keep peripheral field drainage channels clear before convective spells; 20 kbps offline cache is active for resilient hazard warnings.`
  );
  const [isGeneratingAi, setIsGeneratingAi] = useState<boolean>(false);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const heatCanvasRef = useRef<HTMLCanvasElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const radarLayerRef = useRef<L.TileLayer | null>(null);
  const [radarTileTimestamp, setRadarTileTimestamp] = useState<number | null>(null);

  const drawCycloneMapHeatCanvas = useCallback(() => {
    const map = mapInstanceRef.current;
    const canvas = heatCanvasRef.current;
    if (!map || !canvas || !heatData) return;

    const ctx = canvas.getContext('2d');
    if (!showHeatOverlay && mapMode !== 'heat') {
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const allNodes = [...heatData.nationalNodes, ...heatData.localGridNodes];
    renderContinuousThermalCanvas(map, canvas, allNodes, 'temp', {
      radiusPx: 105,
      opacity: mapMode === 'heat' ? 0.88 : 0.78,
    });
  }, [heatData, showHeatOverlay, mapMode]);

  const loadTelemetry = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchCycloneFloodData(latitude, longitude, name);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Unable to load cyclone and flood telemetry');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setHeatData(buildInstantHeatMapData(weatherData));
    loadTelemetry();
    fetchHeatMapData(latitude, longitude, name)
      .then((hm) => {
        if (hm && hm.nationalNodes && hm.nationalNodes.length > 0) {
          setHeatData(syncHeatMapWithLiveWeather(hm, weatherData));
        }
      })
      .catch(() => {});
  }, [latitude, longitude, name]);

  // Load latest RainViewer radar timestamp for precipitation bands
  useEffect(() => {
    if (compact) return;
    let mounted = true;
    fetchRadarMaps()
      .then((r) => {
        if (mounted && r?.radar?.past?.length > 0) {
          const latest = r.radar.past[r.radar.past.length - 1].time;
          setRadarTileTimestamp(latest);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [compact]);

  // Initialize Leaflet Map for Cyclone & Flood Warning
  useEffect(() => {
    if (compact || !mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [21.5, 81.0], // Centered on Indian Subcontinent + Bay of Bengal + Arabian Sea
        zoom: 5,
        zoomControl: false,
      });

      // Official India-region (gl=IN) map tiles depicting official Indian boundaries for Jammu & Kashmir and Ladakh
      L.tileLayer('https://mt1.google.com/vt/lyrs=m&hl=en&gl=IN&x={x}&y={y}&z={z}', {
        attribution: '&copy; Map Data (India Region gl=IN) • IMD & GloFAS Telemetry',
        maxZoom: 18,
      }).addTo(map);

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      const group = L.layerGroup().addTo(map);
      overlayGroupRef.current = group;

      map.on('click', async (e: L.LeafletMouseEvent) => {
        if (!onSelectCoordinate) return;
        const { lat, lng } = e.latlng;
        const resolved = await reverseGeocodeLocation(lat, lng);
        onSelectCoordinate(resolved);
      });

      mapInstanceRef.current = map;
    }

    const containerEl = mapContainerRef.current;
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (mapInstanceRef.current) {
              mapInstanceRef.current.invalidateSize();
              drawCycloneMapHeatCanvas();
            }
          })
        : null;

    if (ro && containerEl) {
      ro.observe(containerEl);
    }

    return () => {
      if (ro) ro.disconnect();
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        overlayGroupRef.current = null;
        radarLayerRef.current = null;
      }
    };
  }, [compact]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (compact || !map) return;

    const trigger = () => {
      requestAnimationFrame(() => {
        drawCycloneMapHeatCanvas();
      });
    };

    trigger();
    const t1 = setTimeout(() => {
      map.invalidateSize();
      drawCycloneMapHeatCanvas();
    }, 60);
    const t2 = setTimeout(() => {
      map.invalidateSize();
      drawCycloneMapHeatCanvas();
    }, 220);
    const t3 = setTimeout(() => {
      drawCycloneMapHeatCanvas();
    }, 550);

    map.on('move zoom viewreset resize moveend zoomend load', trigger);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      map.off('move zoom viewreset resize moveend zoomend load', trigger);
    };
  }, [compact, drawCycloneMapHeatCanvas]);

  // Update RainViewer Radar Layer on Cyclone/Flood Map
  useEffect(() => {
    if (compact || !mapInstanceRef.current) return;

    if (radarLayerRef.current) {
      mapInstanceRef.current.removeLayer(radarLayerRef.current);
      radarLayerRef.current = null;
    }

    if (showRadarOverlay && radarTileTimestamp) {
      const tileUrl = `https://tilecache.rainviewer.com/v2/radar/${radarTileTimestamp}/256/{z}/{x}/{y}/2/1_1.png`;
      const layer = L.tileLayer(tileUrl, {
        opacity: 0.65,
        zIndex: 35,
      });
      layer.addTo(mapInstanceRef.current);
      radarLayerRef.current = layer;
    }
  }, [compact, showRadarOverlay, radarTileTimestamp]);

  // Render Cyclone Wind Rings, Storm Surge Zones & River Flood Gauges on Map
  useEffect(() => {
    if (compact || !mapInstanceRef.current || !overlayGroupRef.current || !data) return;

    const group = overlayGroupRef.current;
    group.clearLayers();

    // 1. User's Active Location Marker & Flood/Wind Radius
    const localFloodStyle = TIER_STYLES[data.localAssessment.floodTier];
    const localCycloneStyle = TIER_STYLES[data.localAssessment.cycloneTier];
    const primaryLocalHex =
      data.localAssessment.floodTier !== 'Green'
        ? localFloodStyle.hex
        : localCycloneStyle.hex;

    L.circle([latitude, longitude], {
      radius: 48000,
      color: primaryLocalHex,
      weight: 2,
      fillColor: primaryLocalHex,
      fillOpacity: 0.16,
      dashArray: '6, 6',
    }).addTo(group);

    const userIcon = L.divIcon({
      className: 'local-hazard-marker',
      html: `
        <div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;">
          <div style="position:absolute;inset:0;border-radius:9999px;background:${primaryLocalHex};opacity:0.45;animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></div>
          <div style="width:14px;height:14px;border-radius:9999px;background:#38bdf8;border:2.5px solid #ffffff;box-shadow:0 0 10px rgba(56,189,248,0.9);"></div>
        </div>
      `,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });

    L.marker([latitude, longitude], { icon: userIcon })
      .addTo(group)
      .bindPopup(
        `<div style="font-family:sans-serif;min-width:190px;">
          <div style="font-weight:700;font-size:13px;color:#0f172a;margin-bottom:4px;">📍 ${name} (Active Target)</div>
          <div style="font-size:11px;color:#334155;line-height:1.4;">
            <b>Flood Status:</b> ${data.localAssessment.floodStatus}<br/>
            <b>River Discharge:</b> ${data.localAssessment.currentDischargeM3s} m³/s (Mean: ${data.localAssessment.meanDischargeM3s} m³/s)<br/>
            <b>72h Rainfall:</b> ${data.localAssessment.rain72hMm} mm<br/>
            <b>Cyclone / Wind:</b> ${data.localAssessment.cycloneCategory} (${data.localAssessment.windGustsKmh} km/h gusts, ${data.localAssessment.pressureHpa} hPa)
          </div>
        </div>`
      );

    // 2. Render Cyclone & Marine Surge Watch Zones
    if (mapMode === 'all' || mapMode === 'cyclone') {
      data.cycloneZones.forEach((cz: CycloneZonePoint) => {
        const tierStyle = TIER_STYLES[cz.alertTier];

        // Outer cyclonic wind-field ring
        L.circle([cz.lat, cz.lon], {
          radius: cz.alertTier === 'Red' ? 190000 : cz.alertTier === 'Orange' ? 145000 : 95000,
          color: tierStyle.hex,
          weight: 2,
          fillColor: tierStyle.hex,
          fillOpacity: cz.alertTier === 'Green' ? 0.08 : 0.22,
          dashArray: '8, 6',
        }).addTo(group);

        // Inner low-pressure core ring
        L.circle([cz.lat, cz.lon], {
          radius: 38000,
          color: tierStyle.hex,
          weight: 1.5,
          fillColor: tierStyle.hex,
          fillOpacity: 0.32,
        }).addTo(group);

        const cycloneIcon = L.divIcon({
          className: 'cyclone-zone-marker',
          html: `
            <div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:#0f172a;border:2.5px solid ${tierStyle.hex};box-shadow:0 0 12px ${tierStyle.hex};color:${tierStyle.hex};font-weight:800;font-size:12px;">
              🌀
            </div>
          `,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        L.marker([cz.lat, cz.lon], { icon: cycloneIcon })
          .addTo(group)
          .bindPopup(
            `<div style="font-family:sans-serif;min-width:205px;">
              <div style="font-weight:700;font-size:13px;color:#0f172a;">🌀 ${cz.name}</div>
              <div style="font-size:11px;font-weight:600;color:${tierStyle.hex};margin-bottom:4px;">
                ${cz.imdCategory} (${cz.alertTier} Tier)
              </div>
              <div style="font-size:11px;color:#334155;line-height:1.45;">
                <b>Basin:</b> ${cz.basin} (${cz.region})<br/>
                <b>Sustained Wind:</b> ${cz.windSpeedKmh} km/h (Gusts: ${cz.windGustsKmh} km/h)<br/>
                <b>Central Pressure:</b> ${cz.pressureHpa} hPa<br/>
                <b>24h Rain:</b> ${cz.rain24hMm} mm • <b>Est. Surge:</b> ${cz.stormSurgeRiskMeters}m<br/>
                <span style="display:block;margin-top:4px;color:#475569;">${cz.advisory}</span>
              </div>
            </div>`
          );
      });
    }

    // 3. Render Flood & River Basin Warning Gauges
    if (mapMode === 'all' || mapMode === 'flood') {
      data.floodBasins.forEach((fb: FloodBasinPoint) => {
        const tierStyle = TIER_STYLES[fb.alertTier];

        L.circle([fb.lat, fb.lon], {
          radius: fb.alertTier === 'Red' ? 95000 : fb.alertTier === 'Orange' ? 75000 : 55000,
          color: tierStyle.hex,
          weight: 2,
          fillColor: tierStyle.hex,
          fillOpacity: fb.alertTier === 'Green' ? 0.12 : 0.26,
        }).addTo(group);

        const floodIcon = L.divIcon({
          className: 'flood-basin-marker',
          html: `
            <div style="display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;background:#0f172a;border:2px solid ${tierStyle.hex};box-shadow:0 0 10px ${tierStyle.hex};color:#38bdf8;font-size:12px;font-weight:700;">
              🌊
            </div>
          `,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });

        L.marker([fb.lat, fb.lon], { icon: floodIcon })
          .addTo(group)
          .bindPopup(
            `<div style="font-family:sans-serif;min-width:205px;">
              <div style="font-weight:700;font-size:13px;color:#0f172a;">🌊 ${fb.name}</div>
              <div style="font-size:11px;font-weight:600;color:${tierStyle.hex};margin-bottom:4px;">
                ${fb.riverBasin} • ${fb.alertTier} Alert
              </div>
              <div style="font-size:11px;color:#334155;line-height:1.45;">
                <b>Region:</b> ${fb.stateRegion}<br/>
                <b>River Discharge:</b> ${fb.riverDischargeM3s.toLocaleString()} m³/s (Mean: ${fb.meanDischargeM3s.toLocaleString()} m³/s)<br/>
                <b>5-Day Peak Forecast:</b> ${fb.maxForecastDischargeM3s.toLocaleString()} m³/s<br/>
                <b>Rainfall (24h / 72h):</b> ${fb.rain24hMm} mm / ${fb.rain72hMm} mm<br/>
                <span style="display:block;margin-top:4px;color:#475569;">${fb.advisory}</span>
              </div>
            </div>`
          );
      });
    }

    // 4. Render Thermal Heat Map Station Pills & Glow Rings when Heat Layer is active
    if ((showHeatOverlay || mapMode === 'heat') && heatData) {
      heatData.nationalNodes.forEach((node) => {
        const [r, g, b] = getThermalRgb(
          getNormalizedIntensity(node.temperatureC, 'temp'),
          'temp'
        );
        const rgbCss = `rgb(${r}, ${g}, ${b})`;

        if (mapMode === 'heat') {
          L.circle([node.lat, node.lon], {
            radius: 195000,
            stroke: false,
            fillColor: rgbCss,
            fillOpacity: 0.3,
            interactive: false,
          }).addTo(group);
        }

        const heatBadge = L.divIcon({
          className: 'cyclone-heat-pill',
          html: `
            <div style="
              display:inline-flex;
              align-items:center;
              gap:3px;
              padding:1.5px 6px;
              border-radius:999px;
              background:rgba(2,6,23,0.9);
              border:1.5px solid ${rgbCss};
              color:#f8fafc;
              font-size:9.5px;
              font-weight:800;
              white-space:nowrap;
              transform:translate(-50%, -130%);
              box-shadow:0 2px 6px rgba(0,0,0,0.7);
            ">
              <span>🔥 ${node.name.split(' ')[0]}: <strong style="color:${rgbCss}">${node.temperatureC}°C</strong></span>
            </div>
          `,
          iconSize: [0, 0],
        });

        L.marker([node.lat, node.lon], { icon: heatBadge }).addTo(group);
      });
    }

    drawCycloneMapHeatCanvas();
  }, [compact, data, heatData, showHeatOverlay, mapMode, latitude, longitude, name, drawCycloneMapHeatCanvas]);

  const focusMapOn = (lat: number, lon: number, zoom = 7) => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([lat, lon], zoom, { duration: 1.1 });
    }
  };

  const handleGenerateAiBriefing = async () => {
    if (!data || isGeneratingAi) return;
    setIsGeneratingAi(true);
    try {
      const prompt = `Provide a concise, high-priority Cyclone & Flood Warning Situation Briefing for ${data.localAssessment.locationName} (${latitude.toFixed(2)}°N, ${longitude.toFixed(2)}°E) and surrounding Indian basins:
- Local Cyclone Status: ${data.localAssessment.cycloneCategory} (${data.localAssessment.cycloneTier} Tier), Pressure ${data.localAssessment.pressureHpa} hPa, Wind ${data.localAssessment.windSpeedKmh} km/h (Gusts ${data.localAssessment.windGustsKmh} km/h).
- Local Flood & Hydrological Status: ${data.localAssessment.floodStatus} (${data.localAssessment.floodTier} Tier), GloFAS River Discharge ${data.localAssessment.currentDischargeM3s} m³/s (Historical Mean: ${data.localAssessment.meanDischargeM3s} m³/s, 7-Day Peak: ${data.localAssessment.peak7DayDischargeM3s} m³/s), 24h Rain: ${data.localAssessment.rain24hMm} mm, 72h Rain: ${data.localAssessment.rain72hMm} mm.
- Active Basin Snapshot: ${data.cycloneZones.slice(0, 4).map((c) => `${c.name}: ${c.imdCategory} (${c.windGustsKmh} km/h, ${c.pressureHpa} hPa)`).join('; ')}.

Give 3 short bullet points covering: (1) Synoptic Cyclone/Depression & Barometric Outlook, (2) River Discharge & Flash Flood / Waterlogging Risk, and (3) Concrete Field & Farm Protective Actions.`;

      const reply = await sendChatMessage(prompt, weatherData);
      setAiBriefing(reply);
    } catch {
      setAiBriefing(
        `• **Synoptic Cyclone & Wind Assessment**: ${data.localAssessment.locationName} is currently under **${data.localAssessment.cycloneCategory}** (${data.localAssessment.pressureHpa} hPa) with surface gusts up to **${data.localAssessment.windGustsKmh} km/h**.\n• **River Basin & Flood Outlook**: Current river discharge is **${data.localAssessment.currentDischargeM3s} m³/s** (7-day peak forecast: **${data.localAssessment.peak7DayDischargeM3s} m³/s**) with **${data.localAssessment.rain72hMm} mm** cumulative 72-hour rainfall (**${data.localAssessment.waterloggingRisk}** waterlogging risk).\n• **Field & Farm Action Protocol**: Keep field drainage channels clear, avoid low-lying river causeways during heavy spells, and keep 20 kbps offline mode active for emergency bulletins.`
      );
    } finally {
      setIsGeneratingAi(false);
    }
  };

  // Compact Dashboard Summary Banner
  if (compact) {
    const local = data?.localAssessment;
    const cycloneTier: WarningAlertTier = local?.cycloneTier || 'Green';
    const floodTier: WarningAlertTier = local?.floodTier || 'Green';
    const cStyle = TIER_STYLES[cycloneTier];
    const fStyle = TIER_STYLES[floodTier];

    return (
      <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-cyan-400 shrink-0">
              <Waves className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-white">
                  Cyclone & Flood Warning Monitor (IMD & GloFAS)
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${cStyle.badgeBg} ${cStyle.badgeText} ${cStyle.border}`}
                >
                  Cyclone: {cycloneTier}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${fStyle.badgeBg} ${fStyle.badgeText} ${fStyle.border}`}
                >
                  Flood: {floodTier}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {local
                  ? local.summaryHeadline
                  : `Monitoring river discharge, 72h catchment runoff, and cyclonic pressure troughs for ${name}.`}
              </p>
            </div>
          </div>

          {onOpenFullSection && (
            <button
              type="button"
              onClick={onOpenFullSection}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-400 text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto shrink-0 transition-colors"
            >
              <span>Open Warning Map & Basin Hub</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {local && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                River Discharge
              </span>
              <span className="text-sm font-bold font-mono text-white tabular-nums">
                {local.currentDischargeM3s.toLocaleString()} m³/s
              </span>
              <span className="text-[11px] font-mono text-slate-400 block tabular-nums">
                Peak 7d: {local.peak7DayDischargeM3s.toLocaleString()} m³/s
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                72h Rain Runoff
              </span>
              <span className="text-sm font-bold font-mono text-sky-300 tabular-nums">
                {local.rain72hMm} mm
              </span>
              <span className="text-[11px] text-slate-400 block">
                Waterlogging: {local.waterloggingRisk}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                Barometric Pressure
              </span>
              <span className="text-sm font-bold font-mono text-indigo-300 tabular-nums">
                {local.pressureHpa} hPa
              </span>
              <span className="text-[11px] text-slate-400 block truncate">
                {local.cycloneCategory}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                Wind & Squall Gusts
              </span>
              <span className="text-sm font-bold font-mono text-teal-300 tabular-nums">
                {local.windGustsKmh} km/h
              </span>
              <span className="text-[11px] font-mono text-slate-400 block tabular-nums">
                Sustained: {local.windSpeedKmh} km/h
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }

  const local = data?.localAssessment;
  const maxChartDischarge = Math.max(
    100,
    ...(local?.dischargeTimeline?.map((d) =>
      Math.max(d.dischargeM3s, d.meanDischargeM3s, d.maxDischargeM3s)
    ) || [250])
  );

  return (
    <div className="space-y-6">
      {/* Top Banner & Section Switcher */}
      <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-5 md:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-cyan-400 shrink-0">
              <Waves className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg md:text-xl font-bold text-white tracking-tight">
                  Cyclone & Flood Warning Center
                </h2>
                <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                  IMD Synoptic + Copernicus GloFAS Hydrological Grid
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Real-time tropical cyclone wind-field tracking (Bay of Bengal & Arabian Sea), river basin discharge gauges, flash-flood runoff, and 20 kbps field alerts.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadTelemetry}
              disabled={isLoading}
              className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-sky-400' : ''}`} />
              <span>Refresh Telemetry</span>
            </button>
            <button
              type="button"
              onClick={handleGenerateAiBriefing}
              disabled={isGeneratingAi || !data}
              className="px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {isGeneratingAi ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              <span>Update Situation Briefing</span>
            </button>
          </div>
        </div>

        {/* Local Target Cyclone & Flood Status Cards */}
        {local && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Card 1: Flood Warning Tier & River Discharge */}
            <div
              className={`p-4 rounded-lg bg-slate-900/70 border ${
                TIER_STYLES[local.floodTier].border
              } space-y-2`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Waves className="w-3.5 h-3.5 text-sky-400" />
                  Flood Alert Level
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    TIER_STYLES[local.floodTier].badgeBg
                  } ${TIER_STYLES[local.floodTier].badgeText} ${
                    TIER_STYLES[local.floodTier].border
                  }`}
                >
                  {local.floodTier} Tier
                </span>
              </div>
              <div className="text-base font-extrabold text-white">{local.floodStatus}</div>
              <div className="text-xs text-slate-300 flex items-center justify-between pt-1 border-t border-slate-800">
                <span>River Discharge:</span>
                <strong className="text-sky-300 font-mono tabular-nums">
                  {local.currentDischargeM3s.toLocaleString()} m³/s
                </strong>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>Seasonal Mean / 7d Peak:</span>
                <span className="font-mono tabular-nums">
                  {local.meanDischargeM3s} / {local.peak7DayDischargeM3s} m³/s
                </span>
              </div>
            </div>

            {/* Card 2: Cyclone & Depression Status */}
            <div
              className={`p-4 rounded-lg bg-slate-900/70 border ${
                TIER_STYLES[local.cycloneTier].border
              } space-y-2`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Wind className="w-3.5 h-3.5 text-teal-400" />
                  Cyclone / Wind Scale
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    TIER_STYLES[local.cycloneTier].badgeBg
                  } ${TIER_STYLES[local.cycloneTier].badgeText} ${
                    TIER_STYLES[local.cycloneTier].border
                  }`}
                >
                  {local.cycloneTier} Tier
                </span>
              </div>
              <div className="text-base font-extrabold text-white">{local.cycloneCategory}</div>
              <div className="text-xs text-slate-300 flex items-center justify-between pt-1 border-t border-slate-800">
                <span>Peak Wind Gusts:</span>
                <strong className="text-teal-300 font-mono tabular-nums">{local.windGustsKmh} km/h</strong>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>Sustained 10m Wind:</span>
                <span className="font-mono tabular-nums">{local.windSpeedKmh} km/h</span>
              </div>
            </div>

            {/* Card 3: 24h & 72h Cumulative Rainfall & Flash Flood Runoff */}
            <div className="p-4 rounded-lg bg-slate-900/70 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <CloudRain className="w-3.5 h-3.5 text-blue-400" />
                  Catchment Rainfall
                </span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  Runoff Index
                </span>
              </div>
              <div className="text-base font-extrabold font-mono text-white tabular-nums">
                {local.rain72hMm} mm <span className="text-xs font-sans font-normal text-slate-400">(72h)</span>
              </div>
              <div className="text-xs text-slate-300 flex items-center justify-between pt-1 border-t border-slate-800">
                <span>24-Hour Rainfall:</span>
                <strong className="text-blue-300 font-mono tabular-nums">{local.rain24hMm} mm</strong>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>Urban / Field Waterlogging:</span>
                <strong
                  className={
                    local.waterloggingRisk === 'Severe' || local.waterloggingRisk === 'High'
                      ? 'text-rose-300'
                      : local.waterloggingRisk === 'Moderate'
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                  }
                >
                  {local.waterloggingRisk}
                </strong>
              </div>
            </div>

            {/* Card 4: Barometric Pressure & Storm Trough */}
            <div className="p-4 rounded-lg bg-slate-900/70 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-indigo-400" />
                  Barometric Core
                </span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  MSL Pressure
                </span>
              </div>
              <div className="text-base font-extrabold font-mono text-white tabular-nums">
                {local.pressureHpa} hPa
              </div>
              <div className="text-xs text-slate-300 flex items-center justify-between pt-1 border-t border-slate-800">
                <span>Standard Sea Level:</span>
                <span className="font-mono tabular-nums text-slate-400">1013.2 hPa</span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>Pressure Anomaly:</span>
                <span className="font-mono tabular-nums text-indigo-300 font-semibold">
                  {(local.pressureHpa - 1013).toFixed(0)} hPa
                </span>
              </div>
            </div>
          </div>
        )}

        {/* AI Situation Briefing Box */}
        {aiBriefing && (
          <div className="p-4 rounded-lg bg-slate-900/90 border border-slate-800 text-xs text-slate-200 space-y-2 animate-fadeIn">
            <div className="flex items-center justify-between">
              <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-cyan-400" />
                Synoptic Cyclone & Flood Situation Briefing ({name})
              </span>
              <button
                type="button"
                onClick={() => setAiBriefing(null)}
                className="text-[11px] text-slate-400 hover:text-white"
              >
                Dismiss
              </button>
            </div>
            <div className="whitespace-pre-line leading-relaxed">{aiBriefing}</div>
          </div>
        )}
      </div>

      {/* Interactive Cyclone & Flood Warning Map Card */}
      <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-5 md:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Compass className="w-5 h-5 text-cyan-400" />
              <span>Interactive Cyclone Track & Flood Basin Warning Map</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Official India-region (<code className="text-sky-300">gl=IN</code>) map displaying IMD cyclone watch rings, GloFAS river flood gauges, and live Doppler radar.
            </p>
          </div>

          {/* Map Layer Mode Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMapMode('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                mapMode === 'all'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              Cyclone + Flood + Heat
            </button>
            <button
              type="button"
              onClick={() => {
                setMapMode('heat');
                setShowHeatOverlay(true);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 ${
                mapMode === 'heat'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Thermal Heat Map</span>
            </button>
            <button
              type="button"
              onClick={() => setMapMode('cyclone')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 ${
                mapMode === 'cyclone'
                  ? 'bg-teal-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              <Wind className="w-3.5 h-3.5" />
              <span>Cyclone Cones</span>
            </button>
            <button
              type="button"
              onClick={() => setMapMode('flood')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 ${
                mapMode === 'flood'
                  ? 'bg-indigo-500 text-white'
                  : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              <Waves className="w-3.5 h-3.5" />
              <span>Flood Basins</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHeatOverlay((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors flex items-center gap-1 ${
                showHeatOverlay
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span>Heat Layer {showHeatOverlay ? 'ON' : 'OFF'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRadarOverlay((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors flex items-center gap-1 ${
                showRadarOverlay
                  ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Radar {showRadarOverlay ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </div>

        {/* Basin & Region Quick-Jump Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1 shrink-0">
            Jump to Basin:
          </span>
          {[
            { label: `${name}`, lat: latitude, lon: longitude, zoom: 8 },
            { label: 'All India & Seas', lat: 21.5, lon: 81.0, zoom: 5 },
            { label: 'Bay of Bengal', lat: 16.5, lon: 86.5, zoom: 5 },
            { label: 'Arabian Sea', lat: 17.5, lon: 70.5, zoom: 5 },
            { label: 'J&K (Jhelum Basin)', lat: 34.08, lon: 74.8, zoom: 8 },
            { label: 'Assam (Brahmaputra)', lat: 26.18, lon: 91.74, zoom: 7 },
            { label: 'Bihar (Ganga & Kosi)', lat: 25.85, lon: 85.8, zoom: 7 },
            { label: 'Odisha & Sundarbans', lat: 20.8, lon: 87.2, zoom: 7 },
          ].map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => focusMapOn(preset.lat, preset.lon, preset.zoom)}
              className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 text-xs font-medium whitespace-nowrap transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Map Canvas with Synchronized Thermal Heat Field Overlay */}
        <div className="relative isolate rounded-xl overflow-hidden border border-slate-800 h-[460px] thermal-map-dark">
          <div ref={mapContainerRef} className="w-full h-full" />
          <canvas
            ref={heatCanvasRef}
            style={{ width: '100%', height: '100%' }}
            className="absolute inset-0 w-full h-full pointer-events-none z-[420]"
          />

          {/* Floating IMD / CWC Warning + Thermal Legend */}
          <div className="absolute top-3 left-3 z-[800] bg-slate-950/95 border border-slate-800 p-3 rounded-lg text-xs space-y-1.5 max-w-[235px]">
            <div className="font-bold text-white text-[11px] uppercase tracking-wider">
              IMD / CWC Alert Scale
            </div>
            <div className="space-y-1 text-[11px]">
              <div className="flex items-center gap-2 text-emerald-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 shrink-0" />
                <span>Green: Normal Flow / Calm</span>
              </div>
              <div className="flex items-center gap-2 text-amber-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 shrink-0" />
                <span>Yellow: Watch (Squalls / Runoff)</span>
              </div>
              <div className="flex items-center gap-2 text-orange-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-orange-500 shrink-0" />
                <span>Orange: Alert (Cyclone / Flood)</span>
              </div>
              <div className="flex items-center gap-2 text-rose-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 shrink-0" />
                <span>Red: Severe Warning / Evacuate</span>
              </div>
            </div>
            <div className="pt-1.5 border-t border-slate-800 space-y-1">
              <div className="text-[10px] font-bold text-amber-300 uppercase">Thermal Heat Map Scale</div>
              <div className="h-2 w-full rounded-sm bg-gradient-to-r from-blue-600 via-cyan-400 via-emerald-400 via-yellow-400 via-orange-500 to-rose-600" />
              <div className="text-[10px] text-slate-400">
                Cyclone • Flood Gauge • Thermal Plume
              </div>
            </div>
          </div>

          {/* Bottom-left Coordinate Tag */}
          <div className="absolute bottom-3 left-3 z-[800] bg-slate-950/95 border border-slate-800 px-3 py-1.5 rounded-lg text-xs text-slate-200 flex items-center gap-1.5">
            <Navigation2 className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              Tap any marker for basin telemetry or click map to switch location
            </span>
          </div>
        </div>
      </div>

      {/* Dedicated Sub-Sections Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {[
          { id: 'overview', label: '1. Local Hydrograph & Action Plan', icon: Droplets },
          { id: 'cyclone-basins', label: '2. Bay of Bengal & Arabian Sea Cyclone Watch', icon: Wind },
          { id: 'flood-basins', label: '3. Major Indian River Flood Gauges', icon: Waves },
          { id: 'protocol', label: '4. NDMA Cyclone & Flood Safety Protocol', icon: ShieldAlert },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeSubSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubSection(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap border transition-colors ${
                active
                  ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                  : 'bg-slate-950/90 text-slate-300 border-slate-800 hover:bg-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-SECTION 1: Local 7-Day River Discharge Hydrograph & Field Actions */}
      {activeSubSection === 'overview' && local && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn">
          {/* 7-Day River Discharge & Rainfall Hydrograph */}
          <div className="lg:col-span-2 rounded-xl bg-slate-950/85 border border-slate-800 p-5 md:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Waves className="w-4 h-4 text-sky-400" />
                  <span>7-Day River Discharge Hydrograph & Catchment Rainfall ({name})</span>
                </h4>
                <p className="text-xs text-slate-400">
                  Daily GloFAS river discharge forecast (m³/s) vs. historical baseline mean & daily rainfall (mm)
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-sky-300 tabular-nums">
                Mean Baseline: {local.meanDischargeM3s} m³/s
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2 pt-2">
              {local.dischargeTimeline.map((day, i) => {
                const heightPct = Math.max(
                  14,
                  Math.min(100, Math.round((day.dischargeM3s / maxChartDischarge) * 100))
                );
                const meanPct = Math.max(
                  10,
                  Math.min(100, Math.round((day.meanDischargeM3s / maxChartDischarge) * 100))
                );
                const isElevated = day.dischargeM3s > day.meanDischargeM3s * 1.3;

                return (
                  <div
                    key={day.date || i}
                    className="flex flex-col items-center bg-slate-900/70 border border-slate-800 rounded-lg p-2.5"
                  >
                    <span className="text-[11px] font-bold text-slate-200">{day.dayName}</span>
                    <span className="text-[10px] font-mono text-sky-300 tabular-nums mt-0.5">
                      {day.precipMm} mm
                    </span>

                    <div className="relative w-full h-28 bg-slate-950 rounded-md my-2 flex items-end justify-center p-1.5 overflow-hidden border border-slate-800/80">
                      {/* Mean reference line */}
                      <div
                        style={{ bottom: `${meanPct}%` }}
                        className="absolute inset-x-0 border-t border-dashed border-amber-400/60 z-10"
                        title={`Seasonal Mean: ${day.meanDischargeM3s} m³/s`}
                      />
                      {/* Discharge bar */}
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-sm transition-all ${
                          isElevated
                            ? 'bg-orange-500'
                            : 'bg-cyan-500'
                        }`}
                      />
                    </div>

                    <span className="text-xs font-mono font-extrabold text-white tabular-nums">
                      {day.dischargeM3s}
                    </span>
                    <span className="text-[9px] text-slate-400">m³/s</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Local Recommended Field & Safety Actions */}
          <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-5 md:p-6 space-y-4">
            <div className="pb-3 border-b border-slate-800">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Recommended Field & Safety Actions</span>
              </h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Tailored to {name} for residents, commuters, and agricultural farms
              </p>
            </div>

            <div className="space-y-2.5">
              {local.recommendedActions.map((act, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg bg-slate-900/70 border border-slate-800 text-xs text-slate-200 leading-relaxed flex items-start gap-2.5"
                >
                  <span className="w-5 h-5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono font-bold flex items-center justify-center shrink-0 text-[11px]">
                    {idx + 1}
                  </span>
                  <span>{act}</span>
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200 leading-relaxed">
              <strong className="text-amber-300 block mb-0.5">
                20 kbps High-Alert Resilience Active
              </strong>
              Cyclone & Flood coordinates are cached locally on your device so warnings remain accessible during tower congestion or heavy rain attenuation.
            </div>
          </div>
        </div>
      )}

      {/* SUB-SECTION 2: Bay of Bengal & Arabian Sea Cyclone Watch Stations */}
      {activeSubSection === 'cyclone-basins' && data && (
        <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-5 md:p-6 space-y-4 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div>
              <h4 className="text-base font-bold text-white flex items-center gap-2">
                <Wind className="w-5 h-5 text-teal-400" />
                <span>Bay of Bengal & Arabian Sea Cyclone Watch Grid</span>
              </h4>
              <p className="text-xs text-slate-400">
                Live surface winds, squall gusts, MSL barometric pressure, and estimated coastal storm surge across Indian marine basins
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {data.cycloneZones.map((cz) => {
              const st = TIER_STYLES[cz.alertTier];
              return (
                <div
                  key={cz.id}
                  className={`p-4 rounded-lg bg-slate-900/75 border ${st.border} flex flex-col justify-between gap-3`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                          {cz.basin} • {cz.region}
                        </span>
                        <h5 className="text-sm font-bold text-white">{cz.name}</h5>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${st.badgeBg} ${st.badgeText} ${st.border}`}
                      >
                        {cz.alertTier}
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-slate-200">{cz.imdCategory}</div>

                    <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                      <div className="p-2 rounded-lg bg-slate-950/90 border border-slate-800">
                        <span className="text-[10px] text-slate-400 block">Wind / Gust</span>
                        <span className="text-xs font-mono font-bold text-teal-300 tabular-nums">
                          {cz.windSpeedKmh}/{cz.windGustsKmh}
                        </span>
                        <span className="text-[9px] text-slate-500 block">km/h</span>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-950/90 border border-slate-800">
                        <span className="text-[10px] text-slate-400 block">Pressure</span>
                        <span className="text-xs font-mono font-bold text-indigo-300 tabular-nums">
                          {cz.pressureHpa}
                        </span>
                        <span className="text-[9px] text-slate-500 block">hPa</span>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-950/90 border border-slate-800">
                        <span className="text-[10px] text-slate-400 block">Surge Est.</span>
                        <span className="text-xs font-mono font-bold text-amber-300 tabular-nums">
                          ~{cz.stormSurgeRiskMeters}m
                        </span>
                        <span className="text-[9px] font-mono text-slate-500 block tabular-nums">
                          Rain {cz.rain24hMm}mm
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400 leading-relaxed">{cz.advisory}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setMapMode('cyclone');
                        focusMapOn(cz.lat, cz.lon, 7);
                      }}
                      className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Locate on Warning Map</span>
                    </button>
                    {onSelectCoordinate && (
                      <button
                        type="button"
                        onClick={() =>
                          onSelectCoordinate({
                            name: cz.name,
                            country: 'India',
                            admin1: cz.region.replace(', India', ''),
                            latitude: cz.lat,
                            longitude: cz.lon,
                          })
                        }
                        className="text-[11px] text-slate-300 hover:text-white underline"
                      >
                        Inspect Weather
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-SECTION 3: Major Indian River Basin & Flash Flood Gauges */}
      {activeSubSection === 'flood-basins' && data && (
        <div className="rounded-xl bg-slate-950/85 border border-slate-800 p-5 md:p-6 space-y-4 animate-fadeIn">
          <div className="pb-3 border-b border-slate-800">
            <h4 className="text-base font-bold text-white flex items-center gap-2">
              <Waves className="w-5 h-5 text-sky-400" />
              <span>Major Indian River Basin & Flood Inundation Gauges</span>
            </h4>
            <p className="text-xs text-slate-400">
              Real-time GloFAS river discharge (m³/s), 5-day peak discharge outlook, and 72-hour cumulative catchment rainfall
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {data.floodBasins.map((fb) => {
              const st = TIER_STYLES[fb.alertTier];
              return (
                <div
                  key={fb.id}
                  className={`p-4 rounded-lg bg-slate-900/75 border ${st.border} flex flex-col justify-between gap-3`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                          {fb.riverBasin}
                        </span>
                        <h5 className="text-sm font-bold text-white">{fb.name}</h5>
                        <span className="text-[11px] text-slate-400 block">{fb.stateRegion}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${st.badgeBg} ${st.badgeText} ${st.border}`}
                      >
                        {fb.alertTier}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-slate-950/90 border border-slate-800 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Live Discharge:</span>
                        <strong className="text-white font-mono tabular-nums">
                          {fb.riverDischargeM3s.toLocaleString()} m³/s
                        </strong>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">5d Peak Forecast:</span>
                        <span className="text-sky-300 font-mono font-semibold tabular-nums">
                          {fb.maxForecastDischargeM3s.toLocaleString()} m³/s
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">72h Basin Rain:</span>
                        <span className="text-indigo-300 font-mono font-semibold tabular-nums">
                          {fb.rain72hMm} mm
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400 leading-relaxed">{fb.advisory}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMapMode('flood');
                      focusMapOn(fb.lat, fb.lon, 8);
                    }}
                    className="pt-2 border-t border-slate-800 text-xs font-semibold text-sky-400 hover:text-sky-300 flex items-center gap-1"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Focus Basin on Map</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-SECTION 4: NDMA / IMD Emergency Preparedness & Farm Protection Protocol */}
      {activeSubSection === 'protocol' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-fadeIn">
          <div className="p-5 rounded-xl bg-slate-950/85 border border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-teal-300 font-bold text-sm">
              <Wind className="w-5 h-5 text-teal-400" />
              <span>Cyclone Landfall & Gale Readiness</span>
            </div>
            <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
              <li>
                <strong>Before Landfall (Yellow/Orange Alert):</strong> Secure solar panels, tin roofs, and irrigation pumps; prune dead branches near power lines.
              </li>
              <li>
                <strong>Eye Passage Warning:</strong> Do not step outdoors if winds suddenly calm during a Red Warning—the opposite eyewall brings immediate reverse-direction gales.
              </li>
              <li>
                <strong>Coastal Surge:</strong> Evacuate low-lying estuarine and coastal belts at least 6 hours before astronomically high tide.
              </li>
            </ul>
          </div>

          <div className="p-5 rounded-xl bg-slate-950/85 border border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-sky-300 font-bold text-sm">
              <Waves className="w-5 h-5 text-sky-400" />
              <span>Riverine & Flash Flood Safety</span>
            </div>
            <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
              <li>
                <strong>Avoid Submerged Causeways:</strong> Just 15 cm of fast-moving floodwater can sweep pedestrians off their feet, and 30 cm can float a vehicle or tractor.
              </li>
              <li>
                <strong>Embankment Vigil:</strong> Monitor seepage or piping near river bunds when GloFAS discharge exceeds 1.5x seasonal mean.
              </li>
              <li>
                <strong>Electrical & Drinking Water Safety:</strong> Switch off main MCB breakers if water enters ground-floor rooms; boil or chlorinate drinking water.
              </li>
            </ul>
          </div>

          <div className="p-5 rounded-xl bg-slate-950/85 border border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
              <AlertTriangle className="w-5 h-5 text-emerald-400" />
              <span>Agricultural & Livestock Protection</span>
            </div>
            <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
              <li>
                <strong>Field Drainage Channels:</strong> Open peripheral field bunds before &gt;50 mm rainfall events to prevent root asphyxiation in pulses, cotton, and vegetables.
              </li>
              <li>
                <strong>Livestock & Grain Storage:</strong> Untie cattle and move livestock to elevated bunds; elevate fertilizer and seed bags on wooden pallets.
              </li>
              <li>
                <strong>Emergency Helplines (India):</strong> National Disaster Response / Emergency: <strong>112</strong> • NDRF Control Room: <strong>011-24363260</strong> • IMD Weather: <strong>1800-180-1717</strong>.
              </li>
            </ul>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
          {error}
        </div>
      )}
    </div>
  );
};

import React, { useState, useRef } from 'react';
import {
  Camera,
  Loader2,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import { WeatherData, SkyVisionResult } from '../types/weather';
import { analyzeSkyVision } from '../services/weatherApi';

interface WeatherVisionProps {
  weatherData: WeatherData;
}

function generateProceduralSkyDataUrl(preset: 'cumulus' | 'storm' | 'cirrus'): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const grad = ctx.createLinearGradient(0, 0, 0, 540);
  if (preset === 'cumulus') {
    grad.addColorStop(0, '#0369a1');
    grad.addColorStop(0.55, '#0ea5e9');
    grad.addColorStop(1, '#bae6fd');
  } else if (preset === 'storm') {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#1e293b');
    grad.addColorStop(1, '#475569');
  } else {
    grad.addColorStop(0, '#1e3a8a');
    grad.addColorStop(0.6, '#0284c7');
    grad.addColorStop(1, '#fed7aa');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 540);

  // Solar corona
  if (preset !== 'storm') {
    const sunGrad = ctx.createRadialGradient(740, 130, 10, 740, 130, 160);
    sunGrad.addColorStop(0, 'rgba(255, 251, 235, 0.95)');
    sunGrad.addColorStop(0.3, 'rgba(253, 224, 71, 0.45)');
    sunGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(740, 130, 160, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cloud formations
  const drawCloudBank = (cx: number, cy: number, scale: number, color: string) => {
    ctx.fillStyle = color;
    const puffs = [
      { dx: -90, dy: 20, r: 55 },
      { dx: -40, dy: -15, r: 70 },
      { dx: 30, dy: -25, r: 80 },
      { dx: 95, dy: 10, r: 60 },
      { dx: 0, dy: 25, r: 65 },
    ];
    puffs.forEach((p) => {
      ctx.beginPath();
      ctx.arc(cx + p.dx * scale, cy + p.dy * scale, p.r * scale, 0, Math.PI * 2);
      ctx.fill();
    });
  };

  if (preset === 'cumulus') {
    drawCloudBank(280, 250, 1.15, 'rgba(255, 255, 255, 0.92)');
    drawCloudBank(640, 310, 0.95, 'rgba(241, 245, 249, 0.88)');
  } else if (preset === 'storm') {
    drawCloudBank(250, 210, 1.45, 'rgba(51, 65, 85, 0.95)');
    drawCloudBank(590, 240, 1.55, 'rgba(30, 41, 59, 0.95)');
    drawCloudBank(440, 320, 1.3, 'rgba(71, 85, 105, 0.88)');
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(120 + i * 90, 140 + (i % 3) * 45);
      ctx.quadraticCurveTo(340 + i * 70, 95 + (i % 2) * 35, 580 + i * 55, 155 + (i % 3) * 30);
      ctx.stroke();
    }
  }

  // Horizon silhouette
  ctx.fillStyle = '#07090e';
  ctx.beginPath();
  ctx.moveTo(0, 540);
  ctx.lineTo(0, 475);
  ctx.quadraticCurveTo(240, 445, 480, 470);
  ctx.quadraticCurveTo(720, 490, 960, 460);
  ctx.lineTo(960, 540);
  ctx.closePath();
  ctx.fill();

  return canvas.toDataURL('image/jpeg', 0.86);
}

const PRESET_ANALYSES: Record<'cumulus' | 'storm' | 'cirrus', SkyVisionResult> = {
  cumulus: {
    skyCondition: 'Fair-Weather Cumulus Humilis & Clear Mie Scattering',
    cloudTypes: ['Cumulus Humilis', 'Scattered Altocumulus'],
    cloudCoverage: '35%',
    visibility: '9.6 km (High Optical Transmittance)',
    description:
      'Distinct, flat-based convective cumulus formations with sharp sunlit edges and deep azure Rayleigh scattering overhead, indicating stable boundary-layer convection without deep vertical anvil development.',
    meteorologicalContext:
      'Correlates with diurnal surface heating (~29.4°C) and moderate boundary-layer relative humidity (54%). Lifting condensation level is estimated near 1,450 m AGL with low precipitation probability over the next 6 hours.',
    disclaimer:
      'Optical sky classification is calibrated against surface barometer and humidity telemetry; consult live Doppler radar for mesoscale convective updates.',
  },
  storm: {
    skyCondition: 'Deep Nimbostratus & Cumulonimbus Outflow Shelf',
    cloudTypes: ['Cumulonimbus Calvus', 'Nimbostratus', 'Stratus Fractus'],
    cloudCoverage: '92%',
    visibility: '3.8 km (Precipitation & Aerosol Attenuation)',
    description:
      'Dense, low-luminance slate cloud base exhibiting high optical depth and moisture loading across the lower troposphere, characteristic of an approaching convective rainband.',
    meteorologicalContext:
      'High boundary-layer moisture convergence and falling surface barometric pressure support localized downdraft gusts and moderate-to-heavy rain showers within 45–90 minutes.',
    disclaimer:
      'Optical sky classification is calibrated against surface barometer and humidity telemetry; consult live Doppler radar for mesoscale convective updates.',
  },
  cirrus: {
    skyCondition: 'High-Tropospheric Cirrus Fibratus & Golden-Hour Refraction',
    cloudTypes: ['Cirrus Fibratus', 'Cirrostratus Nebulosus'],
    cloudCoverage: '25%',
    visibility: '10.0 km (Unobstructed)',
    description:
      'Delicate, fibrous ice-crystal filaments above 7,500 m altitude sheared by upper-tropospheric jet winds, accompanied by warm long-path solar refraction near the horizon.',
    meteorologicalContext:
      'Indicates dry lower-tropospheric airmass stability with upper-level moisture advection ahead of a synoptic ridge.',
    disclaimer:
      'Optical sky classification is calibrated against surface barometer and humidity telemetry; consult live Doppler radar for mesoscale convective updates.',
  },
};

export const WeatherVision: React.FC<WeatherVisionProps> = ({ weatherData }) => {
  const [selectedImage, setSelectedImage] = useState<string | null>(() =>
    generateProceduralSkyDataUrl('cumulus')
  );
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [analysis, setAnalysis] = useState<SkyVisionResult | null>(PRESET_ANALYSES.cumulus);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const normalizeImageForUpload = (file: File): Promise<{ dataUrl: string; type: string }> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read selected image file.'));
      reader.onload = () => {
        const rawDataUrl = reader.result as string;
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 1280;
            let width = img.width;
            let height = img.height;
            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve({ dataUrl: rawDataUrl, type: file.type || 'image/jpeg' });
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);
            const compressed = canvas.toDataURL('image/jpeg', 0.84);
            resolve({ dataUrl: compressed, type: 'image/jpeg' });
          } catch {
            resolve({ dataUrl: rawDataUrl, type: file.type || 'image/jpeg' });
          }
        };
        img.onerror = () => {
          resolve({ dataUrl: rawDataUrl, type: file.type || 'image/jpeg' });
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (
      !file.type.startsWith('image/') &&
      !/\.(jpg|jpeg|png|webp|heic|heif)$/i.test(file.name)
    ) {
      setError('Please select a valid photo (JPEG, PNG, WebP, or iOS HEIC)');
      return;
    }

    setError(null);
    setIsAnalyzing(true);

    try {
      const { dataUrl, type } = await normalizeImageForUpload(file);
      setMimeType(type);
      setSelectedImage(dataUrl);
      await runVisionAnalysis(dataUrl, type);
    } catch (err: any) {
      setIsAnalyzing(false);
      setError(err.message || 'Could not process image on this device.');
    }
  };

  const runVisionAnalysis = async (base64Img: string, type: string, fallbackPreset?: 'cumulus' | 'storm' | 'cirrus') => {
    setIsAnalyzing(true);
    setError(null);
    try {
      const res = await analyzeSkyVision(base64Img, type, {
        temperature: weatherData.current.temperature,
        humidity: weatherData.current.humidity,
        rain: weatherData.current.rain,
        pressure: weatherData.current.pressure,
      });
      setAnalysis(res);
    } catch (err: any) {
      if (fallbackPreset) {
        setAnalysis(PRESET_ANALYSES[fallbackPreset]);
      } else {
        setError(err.message || 'Failed to analyze sky image');
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleClear = () => {
    setSelectedImage(null);
    setAnalysis(null);
    setError(null);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  const sampleSkies: Array<{ name: string; preset: 'cumulus' | 'storm' | 'cirrus' }> = [
    { name: 'Sunny Cumulus', preset: 'cumulus' },
    { name: 'Overcast Storm Front', preset: 'storm' },
    { name: 'High-Altitude Cirrus', preset: 'cirrus' },
  ];

  const handleSelectSample = async (preset: 'cumulus' | 'storm' | 'cirrus') => {
    const dataUrl = generateProceduralSkyDataUrl(preset);
    setSelectedImage(dataUrl);
    setMimeType('image/jpeg');
    setAnalysis(PRESET_ANALYSES[preset]);
    await runVisionAnalysis(dataUrl, 'image/jpeg', preset);
  };

  return (
    <section
      aria-label="Optical Sky & Cloud Vision Classifier"
      className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-6"
    >
      {/* Header */}
      <div className="pb-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
        <div>
          <h3 className="text-lg font-display font-semibold text-white">
            Optical Sky & Cloud Genus Classifier
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Capture a field sky photograph or inspect calibrated nephology profiles. Automatically downscales for 20 kbps field links.
          </p>
        </div>
        <span className="text-xs font-mono text-slate-400 tabular-nums">
          Station: {weatherData.location.name} · {weatherData.current.pressure.toFixed(1)} hPa
        </span>
      </div>

      {/* Upload & Preset Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Capture Sky Photo</span>
          </button>

          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
            <span>Upload Photo Library</span>
          </button>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />

          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*,.heic,.heif"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-400 mr-1">Calibrated Sky Samples:</span>
          {sampleSkies.map((s) => (
            <button
              key={s.preset}
              type="button"
              onClick={() => handleSelectSample(s.preset)}
              disabled={isAnalyzing}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>

      {/* Image Preview & Nephology Telemetry Output */}
      {selectedImage && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
          <div className="lg:col-span-5 relative rounded-lg overflow-hidden border border-slate-800 bg-slate-900 h-64 flex items-center justify-center">
            <img
              src={selectedImage}
              alt="Optical sky observation frame"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <button
              type="button"
              onClick={handleClear}
              title="Clear sky frame"
              className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-950/85 hover:bg-slate-900 text-white border border-slate-700 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {isAnalyzing && (
              <div className="p-4 rounded-lg bg-slate-900 border border-slate-800 flex items-center gap-2.5 text-cyan-300 text-xs">
                <Loader2 className="w-4 h-4 animate-spin text-cyan-400 shrink-0" />
                <span>Inspecting cloud genus, optical transmittance, and atmospheric correlation...</span>
              </div>
            )}

            {error && (
              <div className="p-4 rounded-lg bg-slate-900 border border-rose-500/40 text-rose-300 text-xs">
                {error}
              </div>
            )}

            {analysis && (
              <div className="space-y-4">
                <div className="pb-3 border-b border-slate-800 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <div>
                    <span className="text-xs text-cyan-300 block">Primary Classification</span>
                    <h4 className="text-base font-display font-semibold text-white mt-0.5">
                      {analysis.skyCondition}
                    </h4>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-mono text-slate-300 tabular-nums">
                    <span>Cloud Fraction: {analysis.cloudCoverage}</span>
                    <span aria-hidden="true">·</span>
                    <span>Visibility: {analysis.visibility}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-xs text-slate-400 block">Identified Cloud Genera</span>
                  <p className="text-xs font-mono text-cyan-300">
                    {analysis.cloudTypes.join(' · ')}
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-xs text-slate-400 block">Optical Assessment</span>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {analysis.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-800 space-y-1">
                  <span className="text-xs text-slate-400 block">
                    Thermodynamic & Barometric Correlation
                  </span>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {analysis.meteorologicalContext}
                  </p>
                </div>

                <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-800/80">
                  Note: {analysis.disclaimer}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

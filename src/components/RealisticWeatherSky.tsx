import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  Compass,
  RotateCcw,
  Move,
} from 'lucide-react';
import { WeatherData } from '../types/weather';

interface RealisticWeatherSkyProps {
  weatherData: WeatherData;
  isImmersionMode: boolean;
  onToggleImmersion: () => void;
  lowBandwidthMode?: boolean;
}

export const RealisticWeatherSky: React.FC<RealisticWeatherSkyProps> = ({
  weatherData,
  isImmersionMode,
  onToggleImmersion,
  lowBandwidthMode = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rainNodeRef = useRef<{ gain: GainNode; filter: BiquadFilterNode } | null>(null);

  // Direct 60fps DOM layer refs for zero-latency parallax transforms
  const starfieldLayerRef = useRef<HTMLDivElement | null>(null);
  const celestialLayerRef = useRef<HTMLDivElement | null>(null);
  const coronaLayerRef = useRef<HTMLDivElement | null>(null);
  const flareLayerRef = useRef<HTMLDivElement | null>(null);
  const cloudLayer1Ref = useRef<HTMLDivElement | null>(null);
  const cloudLayer2Ref = useRef<HTMLDivElement | null>(null);
  const cloudLayer3Ref = useRef<HTMLDivElement | null>(null);
  const fogLayerRef = useRef<HTMLDivElement | null>(null);
  const horizonLayerRef = useRef<SVGSVGElement | null>(null);

  const [soundEnabled, setSoundEnabled] = useState(false);
  const [lightningFlash, setLightningFlash] = useState(0);
  const [motionEnabled, setMotionEnabled] = useState(true);
  const [depthScale, setDepthScale] = useState<number>(1.8);
  const [showTiltPad, setShowTiltPad] = useState(false);
  const [sensorSource, setSensorSource] = useState<
    'accelerometer' | 'orientation' | 'pointer' | 'touch' | 'auto-sway'
  >('auto-sway');
  const [needsMotionPermission, setNeedsMotionPermission] = useState(false);
  const [parallax, setParallax] = useState<{ x: number; y: number }>({ x: 0.32, y: -0.18 });

  // High-frequency physics refs
  const targetParallaxRef = useRef<{ x: number; y: number }>({ x: 0.32, y: -0.18 });
  const currentParallaxRef = useRef<{ x: number; y: number }>({ x: 0.32, y: -0.18 });
  const depthScaleRef = useRef<number>(1.8);
  const sensorSourceRef = useRef<
    'accelerometer' | 'orientation' | 'pointer' | 'touch' | 'auto-sway'
  >('auto-sway');
  const calibrationOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 4.5 });
  const lastRawAccelRef = useRef<{ x: number; y: number }>({ x: 0, y: 4.5 });
  const lastHardwareTimestampRef = useRef<number>(0);
  const lastInputTimestampRef = useRef<number>(0);
  const isDraggingPadRef = useRef<boolean>(false);

  useEffect(() => {
    depthScaleRef.current = depthScale;
  }, [depthScale]);

  const { current, daily, location } = weatherData;
  const isDay = current.isDay;
  const code = current.weatherCode;
  const cloudCover = current.cloudCover ?? 25;
  const rainRate = current.rain || current.precipitation || 0;
  const windSpeed = current.windSpeed || 12;
  const windDir = current.windDirection || 0;

  // Determine weather type
  const isThunderstorm = code >= 95;
  const isSnow = (code >= 71 && code <= 77) || (code >= 85 && code <= 86);
  const isRain =
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    rainRate > 0.1 ||
    isThunderstorm;
  const isFog = code === 45 || code === 48 || (current.visibility < 2000 && !isRain);

  // Device Accelerometer, Gyroscope, Pointer, Touch & Ambient 3D Parallax Engine
  // Runs regardless of network bandwidth mode because 3D GPU transforms use 0 network bytes
  useEffect(() => {
    if (!motionEnabled) {
      targetParallaxRef.current = { x: 0, y: 0 };
      currentParallaxRef.current = { x: 0, y: 0 };
      setParallax({ x: 0, y: 0 });
      const resetEls = [
        starfieldLayerRef.current,
        celestialLayerRef.current,
        coronaLayerRef.current,
        flareLayerRef.current,
        cloudLayer1Ref.current,
        cloudLayer2Ref.current,
        cloudLayer3Ref.current,
        fogLayerRef.current,
      ];
      resetEls.forEach((el) => {
        if (el) el.style.transform = 'translate3d(0px, 0px, 0px)';
      });
      if (horizonLayerRef.current) {
        horizonLayerRef.current.style.transform = 'translate3d(0px, 0px, 0px) scale(1.06)';
      }
      return;
    }

    // Detect if iOS 13+ style permission request is available
    if (
      typeof window !== 'undefined' &&
      typeof (window as any).DeviceMotionEvent !== 'undefined' &&
      typeof (window as any).DeviceMotionEvent.requestPermission === 'function'
    ) {
      setNeedsMotionPermission(true);
    }

    const clamp = (val: number, min: number, max: number) =>
      Math.max(min, Math.min(max, val));

    const updateSource = (
      src: 'accelerometer' | 'orientation' | 'pointer' | 'touch' | 'auto-sway'
    ) => {
      sensorSourceRef.current = src;
      setSensorSource((prev) => (prev === src ? prev : src));
    };

    const applyAccelerometerReading = (rawX: number, rawY: number, rawZ: number) => {
      // Ignore synthetic all-zero desktop browser events
      if (rawX === 0 && rawY === 0 && rawZ === 0) return;

      lastHardwareTimestampRef.current = performance.now();
      lastInputTimestampRef.current = performance.now();
      lastRawAccelRef.current = { x: rawX, y: rawY };
      updateSource('accelerometer');

      const screenAngle =
        typeof window.screen?.orientation?.angle === 'number'
          ? window.screen.orientation.angle
          : typeof (window as any).orientation === 'number'
          ? (window as any).orientation
          : 0;

      let adjX = rawX - calibrationOffsetRef.current.x;
      let adjY = rawY - calibrationOffsetRef.current.y;

      if (screenAngle === 90) {
        const tmp = adjX;
        adjX = -adjY;
        adjY = tmp;
      } else if (screenAngle === -90 || screenAngle === 270) {
        const tmp = adjX;
        adjX = adjY;
        adjY = -tmp;
      }

      // High-sensitivity normalization (~3.5 m/s² for full [-1, 1] parallax range)
      const normX = clamp(-adjX / 3.5, -1, 1);
      const normY = clamp(adjY / 3.5, -1, 1);

      targetParallaxRef.current = { x: normX, y: normY };
    };

    // 1. Hardware DeviceMotionEvent Listener
    const handleDeviceMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity || event.acceleration;
      if (!acc || (acc.x === null && acc.y === null)) return;
      applyAccelerometerReading(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
    };

    // 2. W3C Generic Sensor API (Accelerometer / GravitySensor) for Chrome/Android
    let genericSensor: any = null;
    try {
      const SensorClass =
        (window as any).GravitySensor || (window as any).Accelerometer;
      if (typeof SensorClass === 'function') {
        genericSensor = new SensorClass({ frequency: 60 });
        genericSensor.addEventListener('reading', () => {
          applyAccelerometerReading(
            genericSensor.x ?? 0,
            genericSensor.y ?? 0,
            genericSensor.z ?? 0
          );
        });
        genericSensor.addEventListener('error', () => {});
        genericSensor.start();
      }
    } catch {}

    // 3. Hardware DeviceOrientationEvent Listener (gamma/beta inclinometer)
    const handleDeviceOrientation = (event: DeviceOrientationEvent) => {
      if (performance.now() - lastHardwareTimestampRef.current < 300) return;
      if (event.gamma === null && event.beta === null) return;
      if (event.gamma === 0 && event.beta === 0) return;

      lastHardwareTimestampRef.current = performance.now();
      lastInputTimestampRef.current = performance.now();
      updateSource('orientation');

      const gamma = event.gamma ?? 0; // Left/Right tilt [-90, 90]
      const beta = event.beta ?? 45; // Front/Back tilt [-180, 180]

      const normX = clamp(gamma / 22, -1, 1);
      const normY = clamp((beta - 42) / 22, -1, 1);

      targetParallaxRef.current = { x: normX, y: normY };
    };

    // 4. Desktop Pointer / Mouse Parallax
    const handlePointerMove = (event: PointerEvent | MouseEvent) => {
      if (isDraggingPadRef.current) return;
      if (performance.now() - lastHardwareTimestampRef.current < 1000) return;

      lastInputTimestampRef.current = performance.now();
      updateSource('pointer');

      const normX = clamp(
        (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2.35,
        -1,
        1
      );
      const normY = clamp(
        (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2.35,
        -1,
        1
      );

      targetParallaxRef.current = { x: normX, y: normY };
    };

    // 5. Mobile Touch Move Parallax Fallback
    const handleTouchMove = (event: TouchEvent) => {
      if (isDraggingPadRef.current) return;
      if (performance.now() - lastHardwareTimestampRef.current < 1000) return;
      const touch = event.touches[0];
      if (!touch) return;

      lastInputTimestampRef.current = performance.now();
      updateSource('touch');

      const normX = clamp(
        (touch.clientX / Math.max(1, window.innerWidth) - 0.5) * 2.35,
        -1,
        1
      );
      const normY = clamp(
        (touch.clientY / Math.max(1, window.innerHeight) - 0.5) * 2.35,
        -1,
        1
      );

      targetParallaxRef.current = { x: normX, y: normY };
    };

    // 6. Scroll Parallax Coupling
    const handleScroll = () => {
      lastInputTimestampRef.current = performance.now();
      const scrollNormY = clamp((window.scrollY % 700) / 350 - 0.5, -0.95, 0.95);
      const scrollNormX = Math.sin(window.scrollY * 0.004) * 0.45;
      targetParallaxRef.current = {
        x: scrollNormX,
        y: scrollNormY,
      };
    };

    // 7. Cross-component manual tilt / depth controls from Hero Console
    const handleExternalSet = (e: Event) => {
      const detail = (e as CustomEvent<{
        x?: number;
        y?: number;
        depthScale?: number;
        togglePad?: boolean;
        recenter?: boolean;
      }>).detail;
      if (!detail) return;
      if (typeof detail.depthScale === 'number') {
        depthScaleRef.current = detail.depthScale;
        setDepthScale(detail.depthScale);
      }
      if (detail.togglePad) {
        setShowTiltPad((prev) => !prev);
      }
      if (detail.recenter) {
        calibrationOffsetRef.current = {
          x: lastRawAccelRef.current.x,
          y: lastRawAccelRef.current.y,
        };
        targetParallaxRef.current = { x: 0, y: 0 };
      }
      if (typeof detail.x === 'number' && typeof detail.y === 'number') {
        lastInputTimestampRef.current = performance.now();
        targetParallaxRef.current = {
          x: clamp(detail.x, -1, 1),
          y: clamp(detail.y, -1, 1),
        };
        updateSource('pointer');
      }
    };

    // 8. 60fps Direct DOM Transform & Low-Pass Smoothing Loop
    let rafId: number;
    let frameCount = 0;

    const smoothLoop = (now: number) => {
      const idleMs = now - lastInputTimestampRef.current;

      // When idle (> 900ms), blend a continuous 3D figure-8 orbital atmospheric sway
      // so the multi-layer parallax is always visibly alive and verifiable
      let effectiveTargetX = targetParallaxRef.current.x;
      let effectiveTargetY = targetParallaxRef.current.y;

      if (idleMs > 900 && !isDraggingPadRef.current) {
        const t = now * 0.0014;
        effectiveTargetX = Math.sin(t) * 0.72 + Math.cos(t * 0.5) * 0.26;
        effectiveTargetY = Math.cos(t * 0.85) * 0.55;
        if (frameCount % 20 === 0) {
          updateSource('auto-sway');
        }
      }

      const current = currentParallaxRef.current;
      const nextX = current.x + (effectiveTargetX - current.x) * 0.11;
      const nextY = current.y + (effectiveTargetY - current.y) * 0.11;

      currentParallaxRef.current = { x: nextX, y: nextY };
      const mult = depthScaleRef.current;

      // Apply hardware-accelerated 3D transforms directly to each atmospheric depth layer
      if (starfieldLayerRef.current) {
        starfieldLayerRef.current.style.transform = `translate3d(${(nextX * -32 * mult).toFixed(2)}px, ${(nextY * -22 * mult).toFixed(2)}px, 0px)`;
      }
      if (celestialLayerRef.current) {
        celestialLayerRef.current.style.transform = `translate3d(${(nextX * -64 * mult).toFixed(2)}px, ${(nextY * -46 * mult).toFixed(2)}px, 0px)`;
      }
      if (coronaLayerRef.current) {
        coronaLayerRef.current.style.transform = `translate3d(${(nextX * -28 * mult).toFixed(2)}px, ${(nextY * -20 * mult).toFixed(2)}px, 0px) scale(${(1 + Math.abs(nextX) * 0.08).toFixed(3)})`;
      }
      if (flareLayerRef.current) {
        flareLayerRef.current.style.transform = `translate3d(${(nextX * 52 * mult).toFixed(2)}px, ${(nextY * 34 * mult).toFixed(2)}px, 0px) rotate(${(nextX * 18).toFixed(2)}deg)`;
      }
      if (cloudLayer1Ref.current) {
        cloudLayer1Ref.current.style.transform = `translate3d(${(nextX * 54 * mult).toFixed(2)}px, ${(nextY * 28 * mult).toFixed(2)}px, 0px)`;
      }
      if (cloudLayer2Ref.current) {
        cloudLayer2Ref.current.style.transform = `translate3d(${(nextX * 102 * mult).toFixed(2)}px, ${(nextY * 52 * mult).toFixed(2)}px, 0px)`;
      }
      if (cloudLayer3Ref.current) {
        cloudLayer3Ref.current.style.transform = `translate3d(${(nextX * 158 * mult).toFixed(2)}px, ${(nextY * 76 * mult).toFixed(2)}px, 0px) scale(1.04)`;
      }
      if (fogLayerRef.current) {
        fogLayerRef.current.style.transform = `translate3d(${(nextX * 72 * mult).toFixed(2)}px, ${(nextY * 26 * mult).toFixed(2)}px, 0px)`;
      }
      if (horizonLayerRef.current) {
        horizonLayerRef.current.style.transform = `translate3d(${(nextX * -26 * mult).toFixed(2)}px, ${(nextY * 12 * mult).toFixed(2)}px, 0px) scale(1.08)`;
      }

      // Broadcast custom event every frame so CurrentWeather hero card mirrors live 3D depth
      window.dispatchEvent(
        new CustomEvent('sky-parallax-tick', {
          detail: {
            x: nextX,
            y: nextY,
            source: sensorSourceRef.current,
            depthScale: mult,
          },
        })
      );

      // Throttled state update for HUD telemetry display
      frameCount++;
      if (frameCount % 4 === 0) {
        setParallax((prev) => {
          if (
            Math.abs(prev.x - nextX) > 0.008 ||
            Math.abs(prev.y - nextY) > 0.008
          ) {
            return { x: Number(nextX.toFixed(3)), y: Number(nextY.toFixed(3)) };
          }
          return prev;
        });
      }

      rafId = requestAnimationFrame(smoothLoop);
    };

    window.addEventListener('devicemotion', handleDeviceMotion, { passive: true });
    window.addEventListener('deviceorientation', handleDeviceOrientation, { passive: true });
    window.addEventListener('deviceorientationabsolute' as any, handleDeviceOrientation, {
      passive: true,
    });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('sky-parallax-set', handleExternalSet);

    rafId = requestAnimationFrame(smoothLoop);

    return () => {
      window.removeEventListener('devicemotion', handleDeviceMotion);
      window.removeEventListener('deviceorientation', handleDeviceOrientation);
      window.removeEventListener('deviceorientationabsolute' as any, handleDeviceOrientation);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('sky-parallax-set', handleExternalSet);
      if (genericSensor && typeof genericSensor.stop === 'function') {
        try {
          genericSensor.stop();
        } catch {}
      }
      cancelAnimationFrame(rafId);
    };
  }, [motionEnabled]);

  // Request iOS 13+ Accelerometer / Orientation Permissions if required
  const requestHardwareSensorPermissions = async () => {
    try {
      const dm = (window as any).DeviceMotionEvent;
      if (dm && typeof dm.requestPermission === 'function') {
        const res = await dm.requestPermission();
        if (res === 'granted') {
          setNeedsMotionPermission(false);
        }
      }
      const doEvt = (window as any).DeviceOrientationEvent;
      if (doEvt && typeof doEvt.requestPermission === 'function') {
        await doEvt.requestPermission();
      }
    } catch (err) {
      console.warn('Accelerometer permission request error:', err);
    }
  };

  const handleToggleMotion = async () => {
    if (!motionEnabled) {
      await requestHardwareSensorPermissions();
      setMotionEnabled(true);
      return;
    }
    if (needsMotionPermission) {
      await requestHardwareSensorPermissions();
      return;
    }
    setMotionEnabled(false);
  };

  const handleRecenterAccelerometer = () => {
    calibrationOffsetRef.current = {
      x: lastRawAccelRef.current.x,
      y: lastRawAccelRef.current.y,
    };
    targetParallaxRef.current = { x: 0, y: 0 };
  };

  // Interactive 3D Tilt Joypad handler for manual accelerometer testing
  const handleTiltPadPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
    const y = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));
    lastInputTimestampRef.current = performance.now();
    targetParallaxRef.current = { x, y };
    setSensorSource('accelerometer');
  };

  // Time-of-day calculations based on sunrise / sunset if provided
  const timeOfDay = useMemo(() => {
    try {
      const today = daily?.[0];
      if (!today?.sunrise || !today?.sunset) {
        return isDay ? 'day' : 'night';
      }
      const now = new Date();
      const sunrise = new Date(today.sunrise);
      const sunset = new Date(today.sunset);

      const diffSunriseMin = (now.getTime() - sunrise.getTime()) / (1000 * 60);
      const diffSunsetMin = (now.getTime() - sunset.getTime()) / (1000 * 60);

      if (Math.abs(diffSunriseMin) < 45) return 'sunrise';
      if (Math.abs(diffSunsetMin) < 50) return 'sunset';

      return isDay ? 'day' : 'night';
    } catch {
      return isDay ? 'day' : 'night';
    }
  }, [daily, isDay]);

  // Compute realistic background sky gradient
  const skyGradientStyle = useMemo(() => {
    if (isThunderstorm) {
      return 'linear-gradient(180deg, #05070f 0%, #0d1322 40%, #171d31 75%, #1f2438 100%)';
    }
    if (isRain) {
      if (!isDay) {
        return 'linear-gradient(180deg, #030712 0%, #0b1120 40%, #111827 75%, #1f2937 100%)';
      }
      return 'linear-gradient(180deg, #1e293b 0%, #334155 35%, #475569 70%, #64748b 100%)';
    }
    if (isFog) {
      if (!isDay) {
        return 'linear-gradient(180deg, #090d16 0%, #111827 50%, #1f2937 100%)';
      }
      return 'linear-gradient(180deg, #334155 0%, #475569 35%, #64748b 70%, #94a3b8 100%)';
    }
    if (isSnow) {
      if (!isDay) {
        return 'linear-gradient(180deg, #040914 0%, #0c1829 50%, #152238 100%)';
      }
      return 'linear-gradient(180deg, #1e293b 0%, #334155 40%, #64748b 75%, #94a3b8 100%)';
    }
    if (timeOfDay === 'sunrise') {
      return 'linear-gradient(180deg, #1e1b4b 0%, #312e81 25%, #6366f1 45%, #ec4899 65%, #f97316 85%, #fef08a 100%)';
    }
    if (timeOfDay === 'sunset') {
      return 'linear-gradient(180deg, #0f172a 0%, #1e1b4b 20%, #4c1d95 45%, #9333ea 60%, #e11d48 78%, #f97316 90%, #fef08a 100%)';
    }
    if (!isDay) {
      return 'linear-gradient(180deg, #020617 0%, #070d1e 35%, #0f172a 70%, #1e293b 100%)';
    }
    if (cloudCover > 70) {
      return 'linear-gradient(180deg, #253346 0%, #3b4d61 35%, #596e85 70%, #8297b0 100%)';
    }
    if (cloudCover > 30) {
      return 'linear-gradient(180deg, #0284c7 0%, #0ea5e9 35%, #38bdf8 70%, #bae6fd 100%)';
    }
    return 'linear-gradient(180deg, #0369a1 0%, #0284c7 30%, #38bdf8 65%, #7dd3fc 90%, #e0f2fe 100%)';
  }, [isThunderstorm, isRain, isFog, isSnow, timeOfDay, isDay, cloudCover]);

  // Generate fixed starfield coordinates
  const stars = useMemo(() => {
    const list = [];
    for (let i = 0; i < 110; i++) {
      list.push({
        x: (i * 37) % 100,
        y: (i * 23) % 65,
        size: i % 3 === 0 ? 2.8 : i % 2 === 0 ? 2.0 : 1.3,
        opacity: 0.4 + (i % 5) * 0.12,
        duration: 2 + (i % 4) * 1.2,
        delay: (i % 7) * 0.6,
      });
    }
    return list;
  }, []);

  // Web Audio Synthesizer for Atmospheric Sounds (Rain & Wind)
  const toggleSound = () => {
    if (soundEnabled) {
      if (audioContextRef.current) {
        audioContextRef.current.suspend();
      }
      setSoundEnabled(false);
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!audioContextRef.current) {
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;

        const bufferSize = ctx.sampleRate * 2;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        let b0 = 0,
          b1 = 0,
          b2 = 0,
          b3 = 0,
          b4 = 0,
          b5 = 0,
          b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.969 * b2 + white * 0.153852;
          b3 = 0.8665 * b3 + white * 0.3104856;
          b4 = 0.55 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.016898;
          output[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
          output[i] *= 0.11;
          b6 = white * 0.115926;
        }

        const whiteNoise = ctx.createBufferSource();
        whiteNoise.buffer = noiseBuffer;
        whiteNoise.loop = true;

        const rainFilter = ctx.createBiquadFilter();
        rainFilter.type = 'lowpass';
        rainFilter.frequency.setValueAtTime(isRain ? 1200 : 350, ctx.currentTime);

        const rainGain = ctx.createGain();
        rainGain.gain.setValueAtTime(isRain ? 0.25 : 0.04, ctx.currentTime);

        whiteNoise.connect(rainFilter);
        rainFilter.connect(rainGain);
        rainGain.connect(ctx.destination);
        whiteNoise.start(0);

        rainNodeRef.current = { gain: rainGain, filter: rainFilter };
      } else {
        audioContextRef.current.resume();
      }
      setSoundEnabled(true);
    } catch (err) {
      console.warn('Web Audio initialization error:', err);
    }
  };

  // Canvas Physics Engine: Rain, Snow, Splash, and Lightning
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const windRad = (windDir * Math.PI) / 180;
    const windVx = Math.sin(windRad) * (windSpeed / 12);

    const dropCount = isRain
      ? Math.min(280, Math.max(70, Math.round(rainRate * 45 + 90)))
      : 0;
    const drops = Array.from({ length: dropCount }, () => ({
      x: Math.random() * (width + 200) - 100,
      y: Math.random() * height,
      length: 12 + Math.random() * 18,
      vy: 14 + Math.random() * 10,
      vx: windVx + (Math.random() - 0.5) * 0.8,
      alpha: 0.25 + Math.random() * 0.45,
      thickness: Math.random() > 0.8 ? 1.6 : 1.1,
    }));

    const splashes: { x: number; y: number; r: number; maxR: number; alpha: number }[] = [];

    const snowCount = isSnow ? 140 : 0;
    const snowflakes = Array.from({ length: snowCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.2 + Math.random() * 2.8,
      vy: 0.8 + Math.random() * 1.8,
      vx: windVx * 0.4 + (Math.random() - 0.5) * 0.5,
      sway: Math.random() * Math.PI * 2,
      swaySpeed: 0.02 + Math.random() * 0.03,
      alpha: 0.4 + Math.random() * 0.5,
    }));

    let lightningBolts: { x1: number; y1: number; x2: number; y2: number; a: number }[] = [];
    let nextLightningTime = Date.now() + 3000 + Math.random() * 4000;

    const createLightningBolt = (startX: number, startY: number, endY: number) => {
      const segments: { x1: number; y1: number; x2: number; y2: number; a: number }[] = [];
      let curX = startX;
      let curY = startY;
      while (curY < endY) {
        const nextX = curX + (Math.random() - 0.5) * 45;
        const nextY = curY + 15 + Math.random() * 25;
        segments.push({ x1: curX, y1: curY, x2: nextX, y2: nextY, a: 1 });
        curX = nextX;
        curY = nextY;
      }
      return segments;
    };

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      const tiltDriftX = currentParallaxRef.current.x * 2.2;

      if (isRain && drops.length > 0) {
        ctx.strokeStyle = isDay
          ? 'rgba(215, 235, 255, 0.55)'
          : 'rgba(180, 215, 255, 0.4)';
        ctx.lineCap = 'round';

        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          const effectiveVx = d.vx + tiltDriftX;
          d.y += d.vy;
          d.x += effectiveVx;

          if (d.y > height - 10) {
            if (splashes.length < 40 && Math.random() > 0.4) {
              splashes.push({
                x: d.x,
                y: height - Math.random() * 15,
                r: 1,
                maxR: 4 + Math.random() * 5,
                alpha: 0.6,
              });
            }
            d.y = -d.length;
            d.x = Math.random() * (width + 200) - 100;
          }

          if (d.x > width + 100) d.x = -50;
          else if (d.x < -100) d.x = width + 50;

          ctx.lineWidth = d.thickness;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x + effectiveVx * 1.5, d.y + d.length);
          ctx.stroke();
        }

        for (let j = splashes.length - 1; j >= 0; j--) {
          const s = splashes[j];
          s.r += 0.4;
          s.alpha -= 0.04;
          if (s.alpha <= 0) {
            splashes.splice(j, 1);
            continue;
          }
          ctx.strokeStyle = `rgba(200, 230, 255, ${s.alpha * 0.4})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(s.x, s.y, s.r * 1.5, s.r * 0.5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      if (isSnow && snowflakes.length > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        for (let i = 0; i < snowflakes.length; i++) {
          const s = snowflakes[i];
          s.sway += s.swaySpeed;
          s.y += s.vy;
          s.x += s.vx + tiltDriftX * 0.75 + Math.sin(s.sway) * 0.8;

          if (s.y > height) {
            s.y = -5;
            s.x = Math.random() * width;
          }
          if (s.x > width) s.x = 0;
          else if (s.x < 0) s.x = width;

          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (isThunderstorm) {
        const nowMs = Date.now();
        if (nowMs > nextLightningTime) {
          setLightningFlash(0.95);
          setTimeout(() => setLightningFlash(0.2), 60);
          setTimeout(() => setLightningFlash(0.7), 110);
          setTimeout(() => setLightningFlash(0), 220);

          const startX = width * (0.2 + Math.random() * 0.6);
          lightningBolts = createLightningBolt(startX, 0, height * 0.8);
          nextLightningTime = nowMs + 4000 + Math.random() * 6000;
        }

        if (lightningBolts.length > 0) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.shadowColor = 'rgba(186, 230, 253, 0.9)';
          ctx.shadowBlur = 15;
          ctx.lineWidth = 2.5;

          ctx.beginPath();
          for (let k = 0; k < lightningBolts.length; k++) {
            const b = lightningBolts[k];
            ctx.moveTo(b.x1, b.y1);
            ctx.lineTo(b.x2, b.y2);
            b.a -= 0.08;
          }
          ctx.stroke();
          ctx.shadowBlur = 0;

          if (lightningBolts[0].a <= 0) {
            lightningBolts = [];
          }
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, [isRain, isSnow, isThunderstorm, rainRate, windSpeed, windDir, isDay, lowBandwidthMode]);

  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-colors duration-1000 select-none"
      style={{ background: skyGradientStyle }}
    >
      {/* Dynamic Lightning Flash Screen Overlay */}
      {lightningFlash > 0 && (
        <div
          className="absolute inset-0 bg-white pointer-events-none transition-opacity duration-75 z-20"
          style={{ opacity: lightningFlash }}
        />
      )}

      {/* DEPTH 0: Night Sky Starfield & Deep-Space Nebula Parallax Layer */}
      <div
        ref={starfieldLayerRef}
        className={`absolute -inset-12 pointer-events-none z-0 will-change-transform transition-opacity duration-1000 ${
          !isDay && cloudCover < 92 ? 'opacity-100' : 'opacity-25'
        }`}
      >
        {stars.map((star, i) => (
          <div
            key={i}
            className="absolute rounded-full bg-white"
            style={{
              left: `${star.x}%`,
              top: `${star.y}%`,
              width: `${star.size}px`,
              height: `${star.size}px`,
              opacity: isDay
                ? (i % 7 === 0 ? 0.25 : 0)
                : star.opacity * Math.max(0.25, 1 - cloudCover / 110),
              boxShadow:
                star.size > 2 ? '0 0 8px rgba(255,255,255,0.9)' : undefined,
              animation: `pulse ${star.duration}s ease-in-out infinite alternate ${star.delay}s`,
            }}
          />
        ))}

        {!isDay && (
          <div className="absolute top-[16%] left-[22%] w-44 h-[1.5px] bg-gradient-to-r from-transparent via-white to-transparent rotate-[25deg] opacity-80 animate-pulse" />
        )}
      </div>

      {/* DEPTH 1: Celestial Bodies (Sun or Moon) with Multi-Layer Corona & Flare Parallax */}
      <div
        ref={celestialLayerRef}
        className={`absolute pointer-events-none z-1 will-change-transform ${
          isDay
            ? timeOfDay === 'sunset'
              ? 'top-[22%] right-[10%]'
              : timeOfDay === 'sunrise'
              ? 'top-[22%] left-[10%]'
              : 'top-[11%] right-[12%]'
            : 'top-[12%] right-[12%]'
        }`}
      >
        {isDay ? (
          <div className="relative flex items-center justify-center">
            {/* Sub-layer 1A: Outer Sun Corona Glow */}
            <div
              ref={coronaLayerRef}
              className={`rounded-full blur-3xl will-change-transform ${
                timeOfDay === 'sunset' || timeOfDay === 'sunrise'
                  ? 'w-80 h-80 bg-gradient-to-tr from-amber-500 via-orange-400 to-rose-500 opacity-75'
                  : 'w-96 h-96 bg-gradient-to-tr from-yellow-300 via-amber-200 to-sky-200 opacity-65'
              }`}
            />

            {/* Sub-layer 1B: Inner Radiant Sun Disk & Chromosphere Ring */}
            <div
              className={`absolute rounded-full shadow-[0_0_90px_rgba(253,224,71,0.95)] ${
                timeOfDay === 'sunset' || timeOfDay === 'sunrise'
                  ? 'w-28 h-28 bg-gradient-to-tr from-amber-300 via-amber-100 to-orange-400 ring-12 ring-amber-300/40'
                  : 'w-24 h-24 bg-gradient-to-tr from-white via-yellow-100 to-amber-300 ring-12 ring-white/55'
              }`}
            />

            {/* Sub-layer 1C: Counter-Parallax Optical Sun Rays & Hexagonal Lens Flares */}
            <div
              ref={flareLayerRef}
              className="absolute w-[28rem] h-[28rem] pointer-events-none will-change-transform flex items-center justify-center"
            >
              <div className="w-full h-full bg-gradient-to-b from-white/30 via-transparent to-white/15 rotate-45 transform origin-center blur-[2px]" />
              <div className="w-full h-full bg-gradient-to-b from-amber-200/30 via-transparent to-amber-100/15 -rotate-45 transform origin-center absolute inset-0 blur-[2px]" />
              <div className="absolute -bottom-12 -left-16 w-12 h-12 rounded-full bg-sky-300/25 border border-white/30 blur-[1px]" />
              <div className="absolute -bottom-24 -left-32 w-6 h-6 rounded-full bg-amber-300/35 blur-[0.5px]" />
            </div>
          </div>
        ) : (
          <div className="relative flex items-center justify-center">
            {/* Sub-layer 1A: Soft Lunar Halo */}
            <div
              ref={coronaLayerRef}
              className="w-72 h-72 rounded-full bg-sky-200/20 blur-2xl will-change-transform"
            />
            {/* Sub-layer 1B: Crisp Moon Disc with Lunar Maria Craters */}
            <div className="absolute w-24 h-24 rounded-full bg-gradient-to-tr from-slate-200 via-white to-slate-300 shadow-[0_0_55px_rgba(224,242,254,0.75)] ring-4 ring-white/40 overflow-hidden">
              <div className="absolute top-4 left-5 w-5 h-5 rounded-full bg-slate-400/35 blur-[0.5px]" />
              <div className="absolute top-11 left-10 w-7 h-7 rounded-full bg-slate-400/30 blur-[0.5px]" />
              <div className="absolute bottom-3 left-4 w-4 h-4 rounded-full bg-slate-400/25 blur-[0.5px]" />
              <div className="absolute top-5 right-4 w-4 h-4 rounded-full bg-slate-400/25 blur-[0.5px]" />
            </div>
            {/* Sub-layer 1C: Counter-Parallax Lunar Diffraction Ring */}
            <div
              ref={flareLayerRef}
              className="absolute w-52 h-52 rounded-full border border-sky-200/25 pointer-events-none will-change-transform"
            />
          </div>
        )}
      </div>

      {/* DEPTH 2: Volumetric Realistic 3-Layer Cloud System (Always Rendered for Multi-Plane Parallax) */}
      <div className="absolute inset-0 pointer-events-none z-2 overflow-hidden">
        {/* Cloud Layer 1 (Far Altitude Cirrus & Sculpted Upper-Sky Cloud Puffs — +48px X / +26px Y) */}
        <div
          ref={cloudLayer1Ref}
          className="absolute -inset-24 will-change-transform"
        >
          <div
            className={`w-full h-full ${
              isThunderstorm
                ? 'text-slate-800/85'
                : !isDay
                ? 'text-slate-300/30'
                : timeOfDay === 'sunset' || timeOfDay === 'sunrise'
                ? 'text-amber-200/70'
                : 'text-white/70'
            }`}
            style={{
              animation: `driftCloud ${(1100 / Math.max(8, windSpeed)).toFixed(0)}s ease-in-out infinite`,
            }}
          >
            {/* Sculpted High-Altitude Cloud Cluster Top-Left */}
            <svg
              viewBox="0 0 600 220"
              className="absolute top-[6%] left-[4%] w-[42vw] max-w-[520px] fill-current drop-shadow-[0_12px_24px_rgba(255,255,255,0.15)] filter blur-[1.5px]"
            >
              <path d="M90,170 Q60,170 50,145 Q35,115 70,100 Q80,55 135,65 Q175,25 240,55 Q295,20 355,60 Q415,45 445,90 Q505,95 505,140 Q505,170 460,170 Z" />
            </svg>

            {/* Sculpted High-Altitude Cloud Cluster Top-Right */}
            <svg
              viewBox="0 0 600 220"
              className="absolute top-[14%] right-[6%] w-[38vw] max-w-[480px] fill-current drop-shadow-[0_12px_24px_rgba(255,255,255,0.15)] filter blur-[2px]"
            >
              <path d="M80,165 Q45,165 45,135 Q45,100 85,95 Q110,50 170,65 Q220,30 285,65 Q340,40 390,80 Q450,80 465,125 Q480,165 430,165 Z" />
            </svg>

            {/* Distant Horizon Cloud Deck */}
            <svg
              viewBox="0 0 1200 400"
              className="absolute -top-6 -left-12 w-[135vw] h-[55vh] fill-current filter blur-[8px] opacity-75"
            >
              <path d="M50,220 Q180,110 320,180 Q450,100 620,170 Q820,90 980,180 Q1120,130 1200,220 L1200,400 L0,400 Z" />
            </svg>
          </div>
        </div>

        {/* Cloud Layer 2 (Mid-Level Volumetric Cumulus Billows — +92px X / +46px Y) */}
        <div
          ref={cloudLayer2Ref}
          className="absolute -inset-28 will-change-transform"
        >
          <div
            className={`w-full h-full ${
              isThunderstorm
                ? 'text-slate-900/90'
                : isRain
                ? 'text-slate-700/80'
                : !isDay
                ? 'text-slate-200/35'
                : timeOfDay === 'sunset' || timeOfDay === 'sunrise'
                ? 'text-rose-200/80'
                : 'text-white/85'
            }`}
            style={{
              opacity: Math.max(0.55, Math.min(0.95, cloudCover / 100 + 0.45)),
              animation: `driftCloud ${(780 / Math.max(8, windSpeed)).toFixed(0)}s ease-in-out infinite reverse`,
            }}
          >
            {/* Sculpted Mid-Plane Cumulus Left-Center */}
            <svg
              viewBox="0 0 650 240"
              className="absolute top-[22%] left-[14%] w-[46vw] max-w-[580px] fill-current drop-shadow-[0_18px_32px_rgba(15,23,42,0.28)] filter blur-[1px]"
            >
              <path d="M75,190 Q35,190 35,155 Q35,120 75,112 Q95,60 160,72 Q215,22 295,60 Q365,18 430,72 Q495,55 525,108 Q575,115 575,158 Q575,190 525,190 Z" />
            </svg>

            {/* Sculpted Mid-Plane Cumulus Right-Center */}
            <svg
              viewBox="0 0 650 240"
              className="absolute top-[28%] right-[12%] w-[44vw] max-w-[560px] fill-current drop-shadow-[0_18px_32px_rgba(15,23,42,0.28)] filter blur-[1.5px]"
            >
              <path d="M90,185 Q50,185 45,150 Q40,115 80,105 Q115,55 180,70 Q245,25 320,68 Q385,35 445,82 Q510,75 535,125 Q565,185 505,185 Z" />
            </svg>

            {/* Mid-Altitude Volumetric Wave */}
            <svg
              viewBox="0 0 1400 500"
              className="absolute top-[12%] -left-24 w-[150vw] h-[65vh] fill-current filter blur-[12px] opacity-70"
            >
              <path d="M0,320 Q120,180 280,240 Q420,140 600,230 Q780,130 960,220 Q1140,150 1300,250 Q1380,210 1400,320 L1400,500 L0,500 Z" />
            </svg>
          </div>
        </div>

        {/* Cloud Layer 3 (Foreground Low-Altitude Cumulus & Stratus — +145px X / +68px Y) */}
        <div
          ref={cloudLayer3Ref}
          className="absolute -inset-32 will-change-transform"
        >
          <div
            className={`w-full h-full ${
              isThunderstorm
                ? 'text-slate-950/95'
                : isRain
                ? 'text-slate-800/85'
                : !isDay
                ? 'text-sky-100/25'
                : 'text-white/90'
            }`}
            style={{
              opacity: Math.max(0.45, Math.min(0.95, cloudCover / 100 + 0.35)),
              animation: `driftCloud ${(520 / Math.max(8, windSpeed)).toFixed(0)}s ease-in-out infinite`,
            }}
          >
            {/* Foreground Hero Cloud Puff Left */}
            <svg
              viewBox="0 0 700 260"
              className="absolute top-[38%] -left-[4%] w-[52vw] max-w-[660px] fill-current drop-shadow-[0_24px_45px_rgba(2,6,23,0.35)] filter blur-[2px]"
            >
              <path d="M85,210 Q40,210 40,170 Q40,130 88,120 Q115,62 190,78 Q255,20 345,68 Q425,22 495,82 Q565,65 595,122 Q645,132 645,175 Q645,210 590,210 Z" />
            </svg>

            {/* Foreground Hero Cloud Puff Right */}
            <svg
              viewBox="0 0 700 260"
              className="absolute top-[42%] -right-[4%] w-[50vw] max-w-[640px] fill-current drop-shadow-[0_24px_45px_rgba(2,6,23,0.35)] filter blur-[2px]"
            >
              <path d="M95,205 Q45,205 45,165 Q45,125 92,115 Q125,60 200,75 Q270,25 355,72 Q430,30 495,88 Q565,75 595,130 Q635,205 575,205 Z" />
            </svg>

            {/* Foreground Low Stratus Blanket */}
            <svg
              viewBox="0 0 1200 450"
              className="absolute top-[24%] -left-16 w-[145vw] h-[72vh] fill-current filter blur-[16px] opacity-65"
            >
              <path d="M0,280 Q200,160 400,240 Q620,170 820,250 Q1050,180 1200,280 L1200,450 L0,450 Z" />
            </svg>
          </div>
        </div>
      </div>

      {/* DEPTH 3: Dense Fog / Mist Rolling Layer */}
      {isFog && (
        <div
          ref={fogLayerRef}
          className="absolute inset-x-0 bottom-0 h-[60vh] bg-gradient-to-t from-slate-300/40 via-slate-400/25 to-transparent backdrop-blur-[6px] z-3 pointer-events-none animate-pulse will-change-transform"
        />
      )}

      {/* DEPTH 4: HTML5 Canvas for Rain, Snow, and Lightning Particles */}
      <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none z-4" />

      {/* DEPTH 5: Ground Horizon Silhouette (Distant Mountains & City Skyline) */}
      <div className="absolute inset-x-0 bottom-0 h-44 pointer-events-none z-5 overflow-hidden">
        <svg
          ref={horizonLayerRef}
          viewBox="0 0 1440 220"
          preserveAspectRatio="none"
          className={`w-full h-full fill-current transition-colors duration-1000 will-change-transform ${
            isThunderstorm
              ? 'text-slate-950/90'
              : !isDay
              ? 'text-slate-950/80'
              : timeOfDay === 'sunset' || timeOfDay === 'sunrise'
              ? 'text-indigo-950/60'
              : 'text-sky-950/40'
          }`}
          style={{ transform: 'translate3d(0px, 0px, 0px) scale(1.06)' }}
        >
          <path d="M0,140 Q160,80 320,130 Q540,60 760,120 Q980,50 1180,110 Q1320,70 1440,120 L1440,220 L0,220 Z" />
        </svg>

        <div
          className={`absolute inset-x-0 bottom-0 h-24 backdrop-blur-sm transition-colors duration-1000 ${
            isThunderstorm
              ? 'bg-gradient-to-t from-black via-slate-950/80 to-transparent'
              : !isDay
              ? 'bg-gradient-to-t from-slate-950 via-slate-950/70 to-transparent'
              : 'bg-gradient-to-t from-slate-950/60 via-slate-950/30 to-transparent'
          }`}
        />
      </div>

      {/* Interactive 3D Accelerometer Tilt Simulator Pad (Pop-up HUD above bottom-right controls) */}
      {showTiltPad && motionEnabled && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed bottom-16 right-4 z-50 pointer-events-auto w-64 rounded-2xl bg-slate-950/90 border border-sky-500/40 p-3.5 backdrop-blur-2xl shadow-2xl text-white space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-sky-400" />
              <span className="text-xs font-bold tracking-wide text-sky-300">
                3D Accelerometer Tilt Pad
              </span>
            </div>
            <button
              type="button"
              onClick={handleRecenterAccelerometer}
              className="text-[11px] px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-slate-200 flex items-center gap-1 cursor-pointer"
              title="Recenter accelerometer neutral angle"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Center</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-300 leading-tight">
            Tilt your phone or drag the 3D sensor puck below to test celestial & cloud parallax depth:
          </p>

          <div
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              isDraggingPadRef.current = true;
              handleTiltPadPointer(e);
            }}
            onPointerMove={(e) => {
              if (!isDraggingPadRef.current) return;
              handleTiltPadPointer(e);
            }}
            onPointerUp={() => {
              isDraggingPadRef.current = false;
            }}
            onPointerCancel={() => {
              isDraggingPadRef.current = false;
            }}
            className="relative h-32 w-full rounded-xl bg-slate-900/90 border border-white/15 overflow-hidden cursor-grab active:cursor-grabbing select-none touch-none flex items-center justify-center"
          >
            {/* Crosshair grid */}
            <div className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
            <div className="absolute inset-y-0 left-1/2 w-px bg-white/10" />
            <div className="w-16 h-16 rounded-full border border-sky-400/25" />

            {/* Live Puck Position */}
            <div
              className="w-7 h-7 rounded-full bg-gradient-to-tr from-sky-500 to-amber-300 shadow-[0_0_18px_rgba(56,189,248,0.8)] border-2 border-white flex items-center justify-center pointer-events-none"
              style={{
                transform: `translate3d(${(parallax.x * 85).toFixed(1)}px, ${(parallax.y * 45).toFixed(1)}px, 0px)`,
              }}
            >
              <Move className="w-3.5 h-3.5 text-slate-950" />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-300">
            <span>Source: {sensorSource.toUpperCase()}</span>
            <span>
              X: {(parallax.x * 100).toFixed(0)}% · Y: {(parallax.y * 100).toFixed(0)}%
            </span>
          </div>
        </div>
      )}

      {/* Unified Architectural Sky Control Bar (Always Visible on Mobile & Desktop) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-4 right-4 z-50 pointer-events-auto flex items-center bg-slate-950/90 border border-slate-800 rounded-lg divide-x divide-slate-800 text-xs"
      >
        <button
          type="button"
          onClick={() => {
            if (!motionEnabled) setMotionEnabled(true);
            setShowTiltPad((prev) => !prev);
          }}
          className={`flex items-center gap-1.5 px-3 py-2 font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            showTiltPad
              ? 'text-cyan-300 font-semibold bg-white/5'
              : 'text-slate-300 hover:text-white'
          }`}
          title="Open Interactive 3D Accelerometer Tilt Pad"
        >
          <Move className="w-3.5 h-3.5 text-cyan-400" />
          <span>
            3D Tilt ({(parallax.x * 100).toFixed(0)}%, {(parallax.y * 100).toFixed(0)}%)
          </span>
        </button>

        <button
          type="button"
          onClick={handleToggleMotion}
          className={`flex items-center gap-1.5 px-3 py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            motionEnabled
              ? 'text-emerald-300 font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
          title={
            needsMotionPermission
              ? 'Tap to grant iOS accelerometer permission'
              : motionEnabled
              ? `Accelerometer Parallax Active (${sensorSource})`
              : 'Enable Accelerometer Sky Parallax'
          }
        >
          <Compass
            className="w-3.5 h-3.5"
            style={{
              transform: motionEnabled
                ? `rotate(${(parallax.x * 45).toFixed(1)}deg)`
                : undefined,
            }}
          />
          <span>
            {needsMotionPermission
              ? 'Calibrate'
              : motionEnabled
              ? 'Parallax On'
              : 'Parallax Off'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleSound}
          className={`hidden sm:flex items-center gap-1.5 px-3 py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            soundEnabled ? 'text-cyan-300 font-semibold' : 'text-slate-300 hover:text-white'
          }`}
          title={soundEnabled ? 'Mute Weather Soundscape' : 'Enable Live Weather Soundscape'}
        >
          {soundEnabled ? (
            <>
              <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>Audio On</span>
            </>
          ) : (
            <>
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              <span>Audio</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleImmersion}
          className={`flex items-center gap-1.5 px-3.5 py-2 font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            isImmersionMode
              ? 'text-cyan-300 bg-white/5'
              : 'text-slate-200 hover:text-white'
          }`}
          title="Toggle Fullscreen Real-Life Weather Sky View"
        >
          {isImmersionMode ? (
            <>
              <EyeOff className="w-3.5 h-3.5" />
              <span>Exit Sky View</span>
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5 text-cyan-400" />
              <span>Sky View</span>
            </>
          )}
        </button>
      </div>

      {/* Floating Real-Life Weather Status Overlay (Top Left overlay during Immersion) */}
      {isImmersionMode && (
        <div className="fixed top-6 left-6 z-50 pointer-events-auto bg-slate-950/80 backdrop-blur-2xl border border-white/15 p-4 rounded-3xl shadow-2xl animate-fadeIn max-w-sm text-white space-y-1">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
              Real-Life Atmospheric Sky
            </span>
          </div>
          <h2 className="text-xl font-extrabold">{location.name}</h2>
          <p className="text-xs text-slate-300 font-mono tabular-nums">
            {current.temperature}°C · {timeOfDay.toUpperCase()} · Wind: {current.windSpeed} km/h · Clouds: {cloudCover}%
            {rainRate > 0 ? ` · Rain: ${rainRate} mm` : ''}
          </p>
          {motionEnabled && (
            <p className="text-[11px] text-sky-300 font-mono tabular-nums">
              3D Parallax ({sensorSource}): ΔX {(parallax.x * 100).toFixed(0)}% · ΔY {(parallax.y * 100).toFixed(0)}%
            </p>
          )}
          <p className="text-[11px] text-amber-300 pt-1">
            Tilt device, move pointer, or use the Tilt Pad at bottom-right. Tap anywhere to restore dashboard.
          </p>
        </div>
      )}

      {/* Keyframe animation for horizontal wind cloud drift */}
      <style>{`
        @keyframes driftCloud {
          0% { transform: translateX(0); }
          50% { transform: translateX(6vw); }
          100% { transform: translateX(0); }
        }
      `}</style>
    </div>
  );
};

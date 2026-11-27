import React, { useState } from 'react';
import {
  Smartphone,
  Share,
  PlusSquare,
  CheckCircle2,
  X,
  Download,
  Mic,
  Volume2,
  Camera,
  WifiOff,
  ShieldCheck,
} from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // If already running as an installed standalone iOS / PWA app, show a subtle badge
  if (isInstalled) {
    return (
      <span
        title="Running in native iOS / PWA Standalone Mode"
        className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300 text-xs font-semibold"
      >
        <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
        <span>iOS App Active</span>
      </span>
    );
  }

  const handleInstallClick = async () => {
    if (isInstallable && !isIOS) {
      const accepted = await install();
      if (!accepted) {
        setShowIOSGuide(true);
      }
    } else {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        title="Install WeatherGPT on iPhone, iPad, or Home Screen"
        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-cyan-300 text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
      >
        {isInstallable && !isIOS ? (
          <Download className="w-3.5 h-3.5 text-cyan-400" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 text-cyan-400" />
        )}
        <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-slate-950 border border-slate-800 p-6 space-y-5 text-left animate-fadeIn"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <img
                  src="/apple-touch-icon.png"
                  alt="WeatherGPT iOS Icon"
                  className="w-11 h-11 rounded-lg border border-slate-800"
                />
                <div>
                  <h3 className="text-base font-display font-semibold text-white">
                    Standalone PWA & iOS Installation
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Full-screen standalone application with offline 20 kbps field cache
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Step-by-step iOS Safari Add to Home Screen instructions */}
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-sky-400">
                How to Install on iPhone or iPad (Safari)
              </p>

              <div className="space-y-2.5">
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-950/70 border border-white/10">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
                    <Share className="w-4 h-4" />
                  </div>
                  <div className="text-xs text-slate-200">
                    <span className="font-bold text-white">1. Tap the Share button</span> in the bottom Safari toolbar (or top right on iPad).
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-950/70 border border-white/10">
                  <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
                    <PlusSquare className="w-4 h-4" />
                  </div>
                  <div className="text-xs text-slate-200">
                    <span className="font-bold text-white">2. Tap &ldquo;Add to Home Screen&rdquo;</span> from the iOS share sheet menu.
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-950/70 border border-white/10">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div className="text-xs text-slate-200">
                    <span className="font-bold text-white">3. Launch WeatherGPT</span> from your iOS Home Screen for full-screen Dynamic Island & offline support.
                  </div>
                </div>
              </div>
            </div>

            {/* Active iOS Hardware & WebKit Optimizations */}
            <div className="rounded-2xl bg-slate-950/60 border border-white/10 p-3.5 space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Active iOS Safari & WebKit Optimizations
              </span>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300">
                <div className="flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>AAC/MP4 Neural Voice STT</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span>iOS WebKit Audio Unlock</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                  <span>iOS Camera & Photos Picker</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Safe-Area & Dynamic Island</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    await install();
                    setShowIOSGuide(false);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold transition-colors"
                >
                  Install Now
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500/95 backdrop-blur-md px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-xl border border-amber-300/50">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Using 20 kbps Cached Field Telemetry</span>
    </div>
  );
};

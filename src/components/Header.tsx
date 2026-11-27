import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Compass,
  Loader2,
  ChevronDown,
} from 'lucide-react';
import { LocationInfo, UserProfile } from '../types/weather';
import { searchLocations } from '../services/weatherApi';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  currentLocation: LocationInfo | null;
  onSelectLocation: (loc: LocationInfo) => void;
  onUseCurrentLocation: () => void;
  isLocating: boolean;
  tempUnit: 'C' | 'F';
  onToggleTempUnit: () => void;
  userProfile: UserProfile;
  onOpenProfile: () => void;
  activeTab: string;
  onSelectTab: (tab: string) => void;
  hasActiveAlerts?: boolean;
  bandwidthKbps?: number;
  onToggleBandwidth?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  tempUnit,
  onToggleTempUnit,
  onOpenProfile,
  activeTab,
  onSelectTab,
}) => {
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setIsMoreOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const primaryLinks = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'radar', label: 'Live Radar' },
    { id: 'heatmap', label: 'Heat Map' },
    { id: 'cyclone-flood', label: 'Cyclone Monitor' },
    { id: 'aqi', label: 'Air Quality' },
  ];

  const secondaryLinks = [
    { id: 'database', label: 'Cloud Vault' },
    { id: 'chat', label: 'Voice & Chat' },
    { id: 'should-i-go', label: 'Activity Check' },
    { id: 'map', label: 'Weather Map' },
    { id: 'trends', label: 'Climate Trends' },
    { id: 'travel', label: 'Route Planner' },
    { id: 'vision', label: 'Sky Vision' },
    { id: 'farm', label: 'Farm Advisory' },
  ];

  const activeSecondary = secondaryLinks.find((item) => item.id === activeTab);

  return (
    <header className="sticky top-0 z-40 h-14 bg-slate-950/90 border-b border-slate-800 px-4 lg:px-8 flex items-center">
      <div className="max-w-7xl w-full mx-auto flex items-center justify-between gap-6">
        {/* Zone 1: Single text element wordmark in display face */}
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className="text-lg font-display font-bold tracking-tight text-white hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded"
        >
          WeatherGPT
        </button>

        {/* Zone 2: 5 clean single-line text navigation links + More menu */}
        <nav
          aria-label="Primary Navigation"
          className="flex items-center gap-5 overflow-x-auto no-scrollbar text-sm font-medium"
        >
          {primaryLinks.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'border-cyan-400 text-white font-semibold'
                    : 'border-transparent text-slate-400 hover:text-slate-100 hover:border-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}

          <div ref={moreRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsMoreOpen((v) => !v)}
              className={`py-1 flex items-center gap-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                activeSecondary
                  ? 'border-cyan-400 text-white font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-100 hover:border-slate-600'
              }`}
            >
              <span>{activeSecondary ? activeSecondary.label : 'More'}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {isMoreOpen && (
              <div className="fixed sm:absolute right-4 sm:right-0 top-14 sm:top-full mt-1 w-48 bg-slate-950 border border-slate-800 rounded-lg py-1.5 z-50 divide-y divide-slate-800/60">
                {secondaryLinks.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(sub.id);
                      setIsMoreOpen(false);
                    }}
                    className={`w-full px-3.5 py-2 text-left text-xs whitespace-nowrap transition-colors block cursor-pointer ${
                      activeTab === sub.id
                        ? 'text-cyan-300 font-semibold bg-slate-900'
                        : 'text-slate-300 hover:text-white hover:bg-slate-900/60'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: 2 Primary Actions (Unit Toggle & Preferences) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTempUnit}
            title="Switch temperature scale"
            className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-xs font-mono font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            °{tempUnit}
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            className="px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Preferences
          </button>
        </div>
      </div>
    </header>
  );
};

interface WorkspaceToolbarProps {
  currentLocation: LocationInfo | null;
  onSelectLocation: (loc: LocationInfo) => void;
  onUseCurrentLocation: () => void;
  isLocating: boolean;
  bandwidthKbps?: number;
  onToggleBandwidth?: () => void;
}

export const WorkspaceToolbar: React.FC<WorkspaceToolbarProps> = ({
  currentLocation,
  onSelectLocation,
  onUseCurrentLocation,
  isLocating,
  bandwidthKbps = 1000,
  onToggleBandwidth,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationInfo[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!searchQuery.trim() || searchQuery.length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      const results = await searchLocations(searchQuery);
      setSearchResults(results);
      setIsSearching(false);
      setIsDropdownOpen(true);
    }, 280);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (loc: LocationInfo) => {
    onSelectLocation(loc);
    setSearchQuery('');
    setIsDropdownOpen(false);
  };

  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
      {/* Unboxed Station Metadata */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
        <span className="font-semibold text-white">
          {currentLocation
            ? `${currentLocation.name}${currentLocation.admin1 ? `, ${currentLocation.admin1}` : ''}`
            : 'Detecting Station'}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums text-slate-400">
          {currentLocation
            ? `${currentLocation.latitude.toFixed(3)}°N, ${currentLocation.longitude.toFixed(3)}°E`
            : '—'}
        </span>
        <span aria-hidden="true">·</span>
        <span className="text-slate-400">ECMWF IFS + IMD Doppler Network</span>
      </div>

      {/* Location Search & Telemetry Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div ref={searchRef} className="relative w-full sm:w-72">
          <div className="relative flex items-center">
            <Search className="absolute left-3 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => searchQuery.length >= 2 && setIsDropdownOpen(true)}
              placeholder="Search city, district, or coordinate..."
              className="w-full pl-9 pr-16 py-1.5 bg-slate-950/90 border border-slate-800 rounded-lg text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400 transition-colors"
            />
            <div className="absolute right-1.5 flex items-center gap-1">
              {isSearching && <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin" />}
              <button
                type="button"
                onClick={onUseCurrentLocation}
                disabled={isLocating}
                title="Use current GPS coordinates"
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isLocating ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Compass className="w-3 h-3" />
                )}
                <span>GPS</span>
              </button>
            </div>
          </div>

          {isDropdownOpen && searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden z-50 divide-y divide-slate-800 max-h-64 overflow-y-auto">
              {searchResults.map((loc, idx) => (
                <button
                  key={`${loc.name}-${loc.latitude}-${idx}`}
                  type="button"
                  onClick={() => handleSelect(loc)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-900 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{loc.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {[loc.admin1, loc.country].filter(Boolean).join(', ')}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono tabular-nums shrink-0">
                    {loc.latitude.toFixed(2)}°, {loc.longitude.toFixed(2)}°
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {onToggleBandwidth && (
          <button
            type="button"
            onClick={onToggleBandwidth}
            className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-xs font-mono text-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            {bandwidthKbps <= 20 ? 'Mode: 20 kbps Low-Data' : 'Mode: Standard Telemetry'}
          </button>
        )}

        <PWAInstallButton />
      </div>
    </div>
  );
};

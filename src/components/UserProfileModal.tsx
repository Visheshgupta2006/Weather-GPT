import React, { useState } from 'react';
import {
  User,
  X,
  Briefcase,
  Home,
  Bike,
  Clock,
  Heart,
  Save,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import { UserProfile } from '../types/weather';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onSaveProfile: (profile: UserProfile) => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  profile,
  onSaveProfile,
}) => {
  const [formData, setFormData] = useState<UserProfile>(profile);
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!isOpen) return null;

  const activities = [
    'Cycling',
    'Outdoor Running',
    'Football / Soccer',
    'College Commute',
    'Open-air Photography',
    'Picnics & Walking',
    'Motorbike Riding',
    'Gardening / Agriculture',
  ];

  const handleToggleActivity = (act: string) => {
    setFormData((prev) => {
      const exists = prev.preferredActivities.includes(act);
      const updated = exists
        ? prev.preferredActivities.filter((a) => a !== act)
        : [...prev.preferredActivities, act];
      return { ...prev, preferredActivities: updated };
    });
  };

  const handleSave = () => {
    onSaveProfile(formData);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-fadeIn">
      <div className="w-full max-w-xl rounded-xl bg-slate-950 border border-slate-800 p-6 md:p-8 space-y-6 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <User className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-lg font-display font-semibold text-white">
                Station Operator Schedule & Sensitivity Profile
              </h2>
              <p className="text-xs text-slate-400">
                Configure routine windows and respiratory sensitivity thresholds for automated advisories
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-900 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Sections */}
        <div className="space-y-4">
          {/* Work / College Schedule */}
          <div className="p-4 rounded-lg bg-slate-900/50 border border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
              <Briefcase className="w-3.5 h-3.5" />
              <span>Primary Transit / Work Window</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Departure Time</label>
                <input
                  type="time"
                  value={formData.workHoursStart || '08:00'}
                  onChange={(e) => setFormData({ ...formData, workHoursStart: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Return Time</label>
                <input
                  type="time"
                  value={formData.workHoursEnd || '17:00'}
                  onChange={(e) => setFormData({ ...formData, workHoursEnd: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              Hourly precipitation probabilities are automatically cross-referenced against your transit windows.
            </p>
          </div>

          {/* Fitness & Outdoor Times */}
          <div className="p-4 rounded-lg bg-slate-900/50 border border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
              <Bike className="w-3.5 h-3.5" />
              <span>Outdoor Training & Cycling Windows</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Primary Workout Window</label>
                <input
                  type="time"
                  value={formData.exerciseTime || '18:30'}
                  onChange={(e) => setFormData({ ...formData, exerciseTime: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Cycling Window</label>
                <input
                  type="time"
                  value={formData.cyclingTime || '07:00'}
                  onChange={(e) => setFormData({ ...formData, cyclingTime: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          </div>

          {/* Temperature Sensitivity */}
          <div className="p-4 rounded-lg bg-slate-900/50 border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              <Sliders className="w-3.5 h-3.5" />
              <span>Thermal Stress Calibration</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'prefer_cool', label: 'Heat Sensitive', desc: 'Alert earlier on WBGT' },
                { id: 'balanced', label: 'Standard', desc: 'Baseline thresholds' },
                { id: 'prefer_warm', label: 'Cold Sensitive', desc: 'Alert earlier on chill' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormData({ ...formData, temperaturePreference: opt.id as any })}
                  className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    formData.temperaturePreference === opt.id
                      ? 'bg-cyan-950/60 border-cyan-500/40 text-cyan-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <p className="text-xs font-semibold">{opt.label}</p>
                  <p className="text-[10px] text-slate-400 leading-tight mt-0.5">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Respiratory & Health Profile for AQI Protection */}
          <div className="p-4 rounded-lg bg-slate-900/50 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-rose-400">
                <Heart className="w-3.5 h-3.5" />
                <span>Respiratory & AQI Sensitivity</span>
              </div>
              <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.healthProfile?.hasAirPurifier)}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      healthProfile: {
                        conditions: formData.healthProfile?.conditions || ['General Wellness'],
                        sensitivityLevel: formData.healthProfile?.sensitivityLevel || 'normal',
                        ageGroup: formData.healthProfile?.ageGroup || 'adult',
                        preferredMaskType: formData.healthProfile?.preferredMaskType || 'N95 / KN95',
                        hasAirPurifier: e.target.checked,
                      },
                    })
                  }
                  className="rounded bg-slate-950 border-slate-700 text-cyan-500"
                />
                <span>Indoor HEPA Filtration Active</span>
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'General Wellness',
                'Asthma / Bronchial Sensitivity',
                'Seasonal Allergies / Sinusitis',
                'Cardiovascular Sensitivity',
                'COPD / Chronic Respiratory',
                'Endurance Runner / Cyclist',
                'Children / Elderly in Household',
              ].map((cond) => {
                const currentConds = formData.healthProfile?.conditions || ['General Wellness'];
                const isSelected = currentConds.includes(cond);
                return (
                  <button
                    key={cond}
                    type="button"
                    onClick={() => {
                      let next = [...currentConds];
                      if (cond === 'General Wellness') {
                        next = ['General Wellness'];
                      } else {
                        next = next.filter((c) => c !== 'General Wellness');
                        if (next.includes(cond)) {
                          next = next.filter((c) => c !== cond);
                          if (next.length === 0) next = ['General Wellness'];
                        } else {
                          next.push(cond);
                        }
                      }
                      setFormData({
                        ...formData,
                        healthProfile: {
                          conditions: next,
                          sensitivityLevel: formData.healthProfile?.sensitivityLevel || 'normal',
                          ageGroup: formData.healthProfile?.ageGroup || 'adult',
                          hasAirPurifier: Boolean(formData.healthProfile?.hasAirPurifier),
                          preferredMaskType: formData.healthProfile?.preferredMaskType || 'N95 / KN95',
                        },
                      });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-rose-950/60 text-rose-200 border-rose-500/40'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {cond}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Preferred Activities */}
          <div className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Monitored Outdoor Activities
            </label>
            <div className="flex flex-wrap gap-1.5">
              {activities.map((act) => {
                const isSelected = formData.preferredActivities.includes(act);
                return (
                  <button
                    key={act}
                    type="button"
                    onClick={() => handleToggleActivity(act)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-semibold'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {act}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
          <p className="text-[11px] text-slate-400">
            Persisted locally & synced to Cloud Vault when signed in.
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {savedSuccess ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-slate-950" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Preferences</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

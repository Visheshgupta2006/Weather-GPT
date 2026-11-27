import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { ActivityScore } from '../types/weather';

interface ActivityScoresCardProps {
  scores: ActivityScore[];
  onOpenShouldIGo: (activityName: string) => void;
}

export const ActivityScoresCard: React.FC<ActivityScoresCardProps> = ({
  scores,
  onOpenShouldIGo,
}) => {
  const [expandedActivity, setExpandedActivity] = useState<string | null>(null);

  const toggleExpand = (activity: string) => {
    setExpandedActivity(expandedActivity === activity ? null : activity);
  };

  return (
    <section
      aria-label="Outdoor Activity Suitability Matrix"
      className="rounded-xl bg-slate-950/85 border border-slate-800 p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-slate-800">
        <div>
          <h3 className="text-lg font-display font-semibold text-white">
            Outdoor Activity Suitability Matrix
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Empirical suitability index computed from boundary-layer humidity, wind drag, thermal stress, and precipitation risk
          </p>
        </div>
        <span className="text-xs text-slate-400">
          Observational guidance · Select any activity for hourly window analysis
        </span>
      </div>

      <div className="divide-y divide-slate-800">
        {scores.map((item) => {
          const isExpanded = expandedActivity === item.activity;
          const barColor =
            item.score >= 75
              ? 'bg-emerald-400'
              : item.score >= 50
              ? 'bg-amber-400'
              : 'bg-rose-500';
          const ratingTone =
            item.score >= 75
              ? 'text-emerald-300'
              : item.score >= 50
              ? 'text-amber-300'
              : 'text-rose-300';

          return (
            <div key={item.activity} className="py-4 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-[200px]">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-white">{item.activity}</h4>
                    <span aria-hidden="true" className="text-slate-500">
                      ·
                    </span>
                    <span className={`text-xs font-mono font-semibold ${ratingTone}`}>
                      {item.rating}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
                    {item.briefAdvice}
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="w-32 hidden sm:block">
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${item.score}%` }}
                      />
                    </div>
                  </div>

                  <div className="w-20 text-right font-mono tabular-nums">
                    <span className="text-lg font-semibold text-white">{item.score}</span>
                    <span className="text-xs text-slate-400 ml-1">%</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.activity)}
                      className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs text-slate-300 hover:text-white flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{isExpanded ? 'Hide Factors' : 'Factors'}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenShouldIGo(item.activity)}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-cyan-500/40 text-xs font-semibold text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Inspect Window
                    </button>
                  </div>
                </div>
              </div>

              {isExpanded && (
                <div className="pt-3 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  {item.factors.map((factor, idx) => (
                    <div key={idx} className="flex items-baseline gap-1.5">
                      <span className="font-semibold text-slate-200">{factor.name}:</span>
                      <span className="text-slate-400 font-mono tabular-nums">{factor.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

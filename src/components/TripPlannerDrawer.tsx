import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  CalendarDays,
  Check,
  Download,
  GripVertical,
  ImageDown,
  Loader2,
  MapPin,
  Plane,
  Play,
  Plus,
  Route,
  Share2,
  Square,
  StickyNote,
  TrainFront,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { fetchTransportHubs } from '../services/openApis';
import type {
  ExpenseCategory,
  MultiStopRouteOverlay,
  StopTimeSlot,
  TransportHub,
  TripCollection,
  TripExpense,
  TripStop,
} from '../types/travel';
import { formatDistance, formatDuration } from '../utils/geo';
import { downloadTripPostcardPng } from '../utils/postcardCanvas';
import { ElevationSparkline } from './ElevationSparkline';

interface TripPlannerDrawerProps {
  open: boolean;
  trips: TripCollection[];
  activeTripId: string;
  stops: TripStop[];
  expenses: TripExpense[];
  activeTripRoute: MultiStopRouteOverlay | null;
  loadingTripRoute: boolean;
  isTourPlaying: boolean;
  tourStopIndex: number;
  onClose: () => void;
  onSelectTrip: (tripId: string) => void;
  onCreateTrip: (name: string) => void;
  onDeleteTrip: (tripId: string) => void;
  onReorderStops: (orderedIds: string[]) => void;
  onUpdateNotes: (stopId: string, notes: string) => void;
  onUpdateStopSchedule: (
    stopId: string,
    patch: { dayNumber?: number; timeSlot?: StopTimeSlot }
  ) => void;
  onUpdateTripBudget: (patch: {
    budgetLimit?: number;
    currency?: string;
  }) => void;
  onAddExpense: (data: {
    title: string;
    amount: number;
    category: ExpenseCategory;
  }) => void;
  onDeleteExpense: (expenseId: string) => void;
  onFlyToStop: (stop: TripStop) => void;
  onFlyToHub: (hub: TransportHub) => void;
  onRemoveStop: (stop: TripStop) => void;
  onVisualizeTripRoute: () => void;
  onClearTripRoute: () => void;
  onToggleVirtualTour: () => void;
  onShareTripLink: () => void;
  onExportAllTrips: () => void;
  onImportTripsJson: (rawJson: string) => Promise<void>;
}

const CURRENCIES: Array<{ code: string; symbol: string }> = [
  { code: 'INR', symbol: '₹' },
  { code: 'USD', symbol: '$' },
  { code: 'EUR', symbol: '€' },
  { code: 'GBP', symbol: '£' },
  { code: 'JPY', symbol: '¥' },
];

const EXPENSE_CATEGORIES: Array<{
  id: ExpenseCategory;
  label: string;
  barColor: string;
  badgeColor: string;
}> = [
  {
    id: 'stay',
    label: 'Stay',
    barColor: 'bg-sky-400',
    badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
  },
  {
    id: 'transport',
    label: 'Transport',
    barColor: 'bg-emerald-400',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
  },
  {
    id: 'food',
    label: 'Food',
    barColor: 'bg-amber-400',
    badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
  },
  {
    id: 'activity',
    label: 'Activity',
    barColor: 'bg-violet-400',
    badgeColor: 'bg-violet-500/20 text-violet-300 border-violet-400/30',
  },
  {
    id: 'other',
    label: 'Other',
    barColor: 'bg-slate-400',
    badgeColor: 'bg-slate-500/20 text-slate-300 border-slate-400/30',
  },
];

const TIME_SLOTS: Array<{ id: StopTimeSlot; label: string }> = [
  { id: 'anytime', label: 'Anytime' },
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
];

export const TripPlannerDrawer: React.FC<TripPlannerDrawerProps> = ({
  open,
  trips,
  activeTripId,
  stops,
  expenses,
  activeTripRoute,
  loadingTripRoute,
  isTourPlaying,
  tourStopIndex,
  onClose,
  onSelectTrip,
  onCreateTrip,
  onDeleteTrip,
  onReorderStops,
  onUpdateNotes,
  onUpdateStopSchedule,
  onUpdateTripBudget,
  onAddExpense,
  onDeleteExpense,
  onFlyToStop,
  onFlyToHub,
  onRemoveStop,
  onVisualizeTripRoute,
  onClearTripRoute,
  onToggleVirtualTour,
  onShareTripLink,
  onExportAllTrips,
  onImportTripsJson,
}) => {
  const [plannerTab, setPlannerTab] = useState<'itinerary' | 'budget' | 'reach'>(
    'itinerary'
  );
  const [creatingTrip, setCreatingTrip] = useState(false);
  const [newTripName, setNewTripName] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedTripLink, setCopiedTripLink] = useState(false);
  const [extraDays, setExtraDays] = useState(0);

  // Budget form state
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('food');
  const [budgetInput, setBudgetInput] = useState('');

  // How to Reach state
  const [reachStopIdx, setReachStopIdx] = useState(0);
  const [hubs, setHubs] = useState<TransportHub[]>([]);
  const [loadingHubs, setLoadingHubs] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTrip = trips.find((t) => t.id === activeTripId) ?? trips[0];
  const isRouteActiveForThisTrip = activeTripRoute?.tripId === activeTripId;

  useEffect(() => {
    setExtraDays(0);
    setReachStopIdx(0);
    setBudgetInput(
      activeTrip?.budgetLimit ? String(activeTrip.budgetLimit) : ''
    );
  }, [activeTripId, activeTrip?.budgetLimit]);

  // Fetch nearest airports & railway stations when "How to Reach" tab is opened
  const targetReachStop = stops[reachStopIdx] ?? stops[0];
  useEffect(() => {
    if (!open || plannerTab !== 'reach' || !targetReachStop) return;
    let cancelled = false;
    setLoadingHubs(true);
    fetchTransportHubs(targetReachStop.lat, targetReachStop.lng).then((res) => {
      if (!cancelled) {
        setHubs(res);
        setLoadingHubs(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, plannerTab, targetReachStop]);

  const maxDayNumber = useMemo(() => {
    const highestAssigned = stops.reduce(
      (max, s) => Math.max(max, s.dayNumber ?? 1),
      1
    );
    return Math.max(1, highestAssigned + extraDays);
  }, [stops, extraDays]);

  const dayGroups = useMemo(() => {
    const groups: Array<{ day: number; items: Array<{ stop: TripStop; globalIndex: number }> }> = [];
    for (let d = 1; d <= maxDayNumber; d++) {
      groups.push({ day: d, items: [] });
    }
    stops.forEach((stop, globalIndex) => {
      const day = Math.min(maxDayNumber, Math.max(1, stop.dayNumber ?? 1));
      groups[day - 1].items.push({ stop, globalIndex });
    });
    return groups;
  }, [stops, maxDayNumber]);

  const currencyCode = activeTrip?.currency || 'INR';
  const currencySymbol =
    CURRENCIES.find((c) => c.code === currencyCode)?.symbol || '₹';

  const totalSpent = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount, 0),
    [expenses]
  );

  const categoryTotals = useMemo(() => {
    const map: Record<ExpenseCategory, number> = {
      stay: 0,
      transport: 0,
      food: 0,
      activity: 0,
      other: 0,
    };
    for (const e of expenses) {
      map[e.category] = (map[e.category] || 0) + e.amount;
    }
    return map;
  }, [expenses]);

  if (!open) return null;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTripName.trim()) return;
    onCreateTrip(newTripName.trim());
    setNewTripName('');
    setCreatingTrip(false);
  };

  const handleAddExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(num) || num <= 0) return;
    onAddExpense({
      title: expTitle.trim(),
      amount: num,
      category: expCategory,
    });
    setExpTitle('');
    setExpAmount('');
  };

  const moveStop = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= stops.length) return;
    const ids = stops.map((s) => s.id);
    const [item] = ids.splice(index, 1);
    ids.splice(target, 0, item);
    onReorderStops(ids);
  };

  const handleDropOn = (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const ids = stops.map((s) => s.id);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, draggedId);
    onReorderStops(ids);
    setDraggedId(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await onImportTripsJson(text);
      setStatusMessage('Trips imported into IndexedDB!');
      window.setTimeout(() => setStatusMessage(null), 3500);
    } catch {
      setStatusMessage('Invalid JSON file. Please export a TerraVista JSON first.');
      window.setTimeout(() => setStatusMessage(null), 4000);
    } finally {
      e.target.value = '';
    }
  };

  const budgetLimit = activeTrip?.budgetLimit ?? 0;
  const budgetPct =
    budgetLimit > 0 ? Math.min(100, Math.round((totalSpent / budgetLimit) * 100)) : 0;
  const isOverBudget = budgetLimit > 0 && totalSpent > budgetLimit;

  const airports = hubs.filter((h) => h.kind === 'airport');
  const trains = hubs.filter((h) => h.kind === 'train');

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm flex justify-end animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md h-full bg-slate-950/[0.98] border-l border-white/15 backdrop-blur-2xl shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center">
              <Bookmark className="w-4 h-4 text-sky-400" />
            </div>
            <div>
              <h2 className="font-display font-bold text-sm text-white">
                Smart Trip Planner
              </h2>
              <p className="text-[11px] text-slate-400">
                Days · Budget · Transit · Stored in IndexedDB
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-300 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Multi-Trip Selector Strip */}
        <div className="px-4 py-3 border-b border-white/10 space-y-2.5 bg-white/[0.02]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto custom-scroll pb-0.5 flex-1">
              {trips.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTrip(t.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition border ${
                    t.id === activeTripId
                      ? 'bg-sky-500 text-slate-950 border-sky-300'
                      : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setCreatingTrip((v) => !v)}
              title="Create new trip"
              className="p-1.5 rounded-xl bg-white/10 hover:bg-sky-500/25 text-sky-300 transition shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {creatingTrip && (
            <form onSubmit={handleCreateSubmit} className="flex items-center gap-2">
              <input
                type="text"
                autoFocus
                value={newTripName}
                onChange={(e) => setNewTripName(e.target.value)}
                placeholder="e.g. Himachal Road Trip 2026"
                className="flex-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-white/15 focus:border-sky-400 text-xs text-white placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition"
              >
                Create
              </button>
            </form>
          )}

          {/* 3-Tab Planner Switcher: Itinerary / Budget / How to Reach */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900 border border-white/10">
            <button
              type="button"
              onClick={() => setPlannerTab('itinerary')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition ${
                plannerTab === 'itinerary'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Days ({stops.length})
            </button>
            <button
              type="button"
              onClick={() => setPlannerTab('budget')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition ${
                plannerTab === 'budget'
                  ? 'bg-emerald-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              Budget
            </button>
            <button
              type="button"
              onClick={() => setPlannerTab('reach')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition ${
                plannerTab === 'reach'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Plane className="w-3.5 h-3.5" />
              Transit
            </button>
          </div>
        </div>

        {/* TAB 1: DAY-BY-DAY ITINERARY */}
        {plannerTab === 'itinerary' && (
          <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-3">
            {/* Route & Virtual Tour Actions */}
            {stops.length >= 2 && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={loadingTripRoute}
                    onClick={
                      isRouteActiveForThisTrip
                        ? onClearTripRoute
                        : onVisualizeTripRoute
                    }
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition border ${
                      isRouteActiveForThisTrip
                        ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                        : 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-300'
                    }`}
                  >
                    {loadingTripRoute ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Route className="w-3.5 h-3.5" />
                    )}
                    {isRouteActiveForThisTrip
                      ? 'Hide Map Route'
                      : 'Show Trip Route'}
                  </button>

                  <button
                    type="button"
                    onClick={onToggleVirtualTour}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition border ${
                      isTourPlaying
                        ? 'bg-rose-500/25 text-rose-200 border-rose-400/40'
                        : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
                    }`}
                  >
                    {isTourPlaying ? (
                      <>
                        <Square className="w-3 h-3 fill-current" />
                        Stop Tour
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3 fill-current" />
                        Virtual Tour
                      </>
                    )}
                  </button>
                </div>

                {isRouteActiveForThisTrip && activeTripRoute && (
                  <div className="space-y-2">
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/25 flex items-center justify-between text-xs">
                      <div>
                        <span className="text-amber-300 font-semibold">
                          {activeTripRoute.stops.length} Stops Connected
                        </span>
                        <div className="text-[11px] text-slate-300 mt-0.5">
                          {formatDistance(activeTripRoute.totalDistanceKm)} total
                          · ~{formatDuration(activeTripRoute.totalDurationHours)}{' '}
                          {activeTripRoute.isRoadRoute
                            ? 'driving'
                            : 'flight est.'}
                        </div>
                      </div>
                      {isTourPlaying && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold">
                          Stop {tourStopIndex + 1}/{stops.length}
                        </span>
                      )}
                    </div>

                    {activeTripRoute.elevationsM &&
                      activeTripRoute.elevationsM.length >= 2 && (
                        <ElevationSparkline
                          points={activeTripRoute.elevationsM}
                        />
                      )}
                  </div>
                )}
              </div>
            )}

            {stops.length === 0 ? (
              <div className="text-center py-12 px-4">
                <Bookmark className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <div className="text-sm font-medium text-slate-300">
                  No stops in &ldquo;{activeTrip?.name}&rdquo;
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Search any region or city (like Himachal Pradesh, Shimla,
                  Manali) and tap the bookmark icon to plan your days.
                </p>
              </div>
            ) : (
              <>
                {dayGroups.map(({ day, items }) => (
                  <div key={day} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-sky-400" />
                        Day {day}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {items.length} {items.length === 1 ? 'stop' : 'stops'}
                      </span>
                    </div>

                    {items.length === 0 ? (
                      <div className="p-3 rounded-xl border border-dashed border-white/15 text-[11px] text-slate-500 text-center">
                        No stops assigned to Day {day} yet — use the Day
                        dropdown on any stop below.
                      </div>
                    ) : (
                      items.map(({ stop, globalIndex }) => {
                        const leg =
                          isRouteActiveForThisTrip &&
                          activeTripRoute?.legs[globalIndex];
                        const isNoteOpen = editingNoteId === stop.id;
                        return (
                          <div key={stop.id} className="space-y-1.5">
                            <div
                              draggable
                              onDragStart={() => setDraggedId(stop.id)}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={() => handleDropOn(stop.id)}
                              className={`rounded-2xl bg-slate-900/90 border transition p-2.5 ${
                                draggedId === stop.id
                                  ? 'opacity-50 border-sky-400'
                                  : isTourPlaying &&
                                      tourStopIndex === globalIndex
                                    ? 'border-amber-400 bg-amber-500/10'
                                    : 'border-white/10 hover:border-sky-400/40'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <div
                                  title="Drag to reorder"
                                  className="text-slate-500 hover:text-slate-300 cursor-grab active:cursor-grabbing shrink-0"
                                >
                                  <GripVertical className="w-3.5 h-3.5" />
                                </div>

                                <div className="w-6 h-6 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 text-xs font-bold flex items-center justify-center shrink-0">
                                  {globalIndex + 1}
                                </div>

                                {stop.thumbnailUrl ? (
                                  <img
                                    src={stop.thumbnailUrl}
                                    alt={stop.name}
                                    className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/10"
                                  />
                                ) : (
                                  <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center shrink-0">
                                    <MapPin className="w-4 h-4 text-sky-400" />
                                  </div>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    onFlyToStop(stop);
                                    onClose();
                                  }}
                                  className="flex-1 min-w-0 text-left"
                                >
                                  <div className="text-sm font-semibold text-white hover:text-sky-300 truncate transition">
                                    {stop.name}
                                  </div>
                                  {stop.region && (
                                    <div className="text-[11px] text-slate-400 truncate">
                                      {stop.region}
                                    </div>
                                  )}
                                </button>

                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={globalIndex === 0}
                                    onClick={() => moveStop(globalIndex, -1)}
                                    title="Move up"
                                    className="p-1 rounded-lg text-slate-400 hover:text-white disabled:opacity-25 transition"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={globalIndex === stops.length - 1}
                                    onClick={() => moveStop(globalIndex, 1)}
                                    title="Move down"
                                    className="p-1 rounded-lg text-slate-400 hover:text-white disabled:opacity-25 transition"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingNoteId(
                                        isNoteOpen ? null : stop.id
                                      )
                                    }
                                    title="Add local note"
                                    className={`p-1 rounded-lg transition ${
                                      stop.notes
                                        ? 'text-sky-400 hover:bg-sky-500/15'
                                        : 'text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    <StickyNote className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onRemoveStop(stop)}
                                    title="Remove stop"
                                    className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Day & Time-of-Day Scheduler Row */}
                              <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                                <select
                                  aria-label={`Day for ${stop.name}`}
                                  value={stop.dayNumber ?? 1}
                                  onChange={(e) =>
                                    onUpdateStopSchedule(stop.id, {
                                      dayNumber: Number(e.target.value),
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg bg-slate-950 border border-white/15 text-[11px] font-medium text-sky-300 focus:outline-none focus:border-sky-400"
                                >
                                  {Array.from(
                                    { length: Math.max(maxDayNumber + 1, 3) },
                                    (_, i) => i + 1
                                  ).map((d) => (
                                    <option key={d} value={d}>
                                      Day {d}
                                    </option>
                                  ))}
                                </select>

                                <div className="flex items-center gap-1">
                                  {TIME_SLOTS.map((slot) => (
                                    <button
                                      key={slot.id}
                                      type="button"
                                      onClick={() =>
                                        onUpdateStopSchedule(stop.id, {
                                          timeSlot: slot.id,
                                        })
                                      }
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition ${
                                        (stop.timeSlot ?? 'anytime') === slot.id
                                          ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                                          : 'text-slate-400 hover:text-slate-200'
                                      }`}
                                    >
                                      {slot.label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {/* Personal Local Note Editor */}
                              {(isNoteOpen || stop.notes) && (
                                <div className="mt-2 pt-2 border-t border-white/10">
                                  {isNoteOpen ? (
                                    <textarea
                                      rows={2}
                                      defaultValue={stop.notes ?? ''}
                                      placeholder="Personal travel note (stored locally in IndexedDB)..."
                                      onBlur={(e) =>
                                        onUpdateNotes(stop.id, e.target.value)
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-white/15 focus:border-sky-400 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none resize-none"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setEditingNoteId(stop.id)}
                                      className="text-[11px] text-sky-200/85 hover:text-sky-200 text-left w-full"
                                    >
                                      Note: {stop.notes}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {leg && (
                              <div className="pl-9 flex items-center gap-2 text-[10px] text-amber-300/85">
                                <span className="w-0.5 h-3 bg-amber-400/40 rounded-full" />
                                <span>
                                  {formatDistance(leg.distanceKm)} · ~
                                  {formatDuration(leg.durationHours)} to next
                                  stop
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => setExtraDays((d) => d + 1)}
                  className="w-full py-2 rounded-xl border border-dashed border-white/20 hover:border-sky-400/60 text-xs font-semibold text-slate-300 hover:text-sky-300 flex items-center justify-center gap-1.5 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Day {maxDayNumber + 1}
                </button>
              </>
            )}
          </div>
        )}

        {/* TAB 2: PRIVATE TRIP BUDGET & EXPENSE TRACKER */}
        {plannerTab === 'budget' && (
          <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4">
            {/* Budget Target & Currency Controls */}
            <div className="p-3.5 rounded-2xl bg-slate-900/95 border border-white/15 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">
                  Trip Budget Limit
                </span>
                <select
                  aria-label="Trip currency"
                  value={currencyCode}
                  onChange={(e) =>
                    onUpdateTripBudget({ currency: e.target.value })
                  }
                  className="px-2 py-1 rounded-lg bg-slate-950 border border-white/15 text-xs font-semibold text-emerald-300 focus:outline-none"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-white/15 focus-within:border-emerald-400">
                  <span className="text-xs font-bold text-slate-400">
                    {currencySymbol}
                  </span>
                  <input
                    type="number"
                    min="0"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    onBlur={() => {
                      const val = Number(budgetInput);
                      onUpdateTripBudget({
                        budgetLimit: Number.isFinite(val) && val > 0 ? val : 0,
                      });
                    }}
                    placeholder="e.g. 25000"
                    className="w-full bg-transparent text-xs text-white focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const val = Number(budgetInput);
                    onUpdateTripBudget({
                      budgetLimit: Number.isFinite(val) && val > 0 ? val : 0,
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-semibold transition"
                >
                  Set
                </button>
              </div>

              {/* Spent vs Budget Bar */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">
                    Spent:{' '}
                    <strong className="text-white">
                      {currencySymbol}
                      {totalSpent.toLocaleString()}
                    </strong>
                  </span>
                  {budgetLimit > 0 && (
                    <span
                      className={
                        isOverBudget
                          ? 'text-rose-400 font-semibold'
                          : 'text-emerald-300 font-semibold'
                      }
                    >
                      {isOverBudget
                        ? `Over by ${currencySymbol}${(totalSpent - budgetLimit).toLocaleString()}`
                        : `${currencySymbol}${(budgetLimit - totalSpent).toLocaleString()} left`}
                    </span>
                  )}
                </div>

                {budgetLimit > 0 && (
                  <div className="w-full h-2.5 rounded-full bg-slate-950 overflow-hidden border border-white/10">
                    <div
                      style={{ width: `${budgetPct}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${
                        isOverBudget
                          ? 'bg-rose-500'
                          : budgetPct >= 80
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                      }`}
                    />
                  </div>
                )}
              </div>

              {/* Category Breakdown Mini Bars */}
              {totalSpent > 0 && (
                <div className="pt-1 space-y-1.5">
                  <div className="flex h-2 w-full rounded-full overflow-hidden gap-0.5">
                    {EXPENSE_CATEGORIES.map((cat) => {
                      const amt = categoryTotals[cat.id];
                      if (amt <= 0) return null;
                      const pct = (amt / totalSpent) * 100;
                      return (
                        <div
                          key={cat.id}
                          style={{ width: `${pct}%` }}
                          title={`${cat.label}: ${currencySymbol}${amt.toLocaleString()}`}
                          className={`${cat.barColor} h-full`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {EXPENSE_CATEGORIES.filter(
                      (c) => categoryTotals[c.id] > 0
                    ).map((cat) => (
                      <span
                        key={cat.id}
                        className={`text-[10px] px-2 py-0.5 rounded-full border ${cat.badgeColor}`}
                      >
                        {cat.label}: {currencySymbol}
                        {categoryTotals[cat.id].toLocaleString()}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Add Expense Form */}
            <form
              onSubmit={handleAddExpenseSubmit}
              className="p-3.5 rounded-2xl bg-slate-900/90 border border-white/10 space-y-2.5"
            >
              <div className="text-xs font-semibold text-white">
                Log Expense (Private in IndexedDB)
              </div>
              <input
                type="text"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="e.g. Volvo bus to Manali, Café lunch..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 focus:border-sky-400 text-xs text-white placeholder:text-slate-500 focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder={`Amount (${currencySymbol})`}
                  className="w-28 px-3 py-2 rounded-xl bg-slate-950 border border-white/15 focus:border-sky-400 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                />
                <select
                  aria-label="Expense category"
                  value={expCategory}
                  onChange={(e) =>
                    setExpCategory(e.target.value as ExpenseCategory)
                  }
                  className="flex-1 px-2.5 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-slate-200 focus:outline-none"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition"
                >
                  Add
                </button>
              </div>
            </form>

            {/* Logged Expenses List */}
            <div className="space-y-2">
              {expenses.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-500">
                  No expenses logged yet for this trip.
                </div>
              ) : (
                expenses.map((exp) => {
                  const cat =
                    EXPENSE_CATEGORIES.find((c) => c.id === exp.category) ??
                    EXPENSE_CATEGORIES[4];
                  return (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-900/90 border border-white/10"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {exp.title}
                        </div>
                        <span
                          className={`inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full border ${cat.badgeColor}`}
                        >
                          {cat.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold text-white">
                          {currencySymbol}
                          {exp.amount.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(exp.id)}
                          title="Delete expense"
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-400 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: "HOW TO REACH" NEAREST AIRPORTS & TRAIN STATIONS */}
        {plannerTab === 'reach' && (
          <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4">
            {stops.length === 0 ? (
              <div className="text-center py-12 px-4">
                <Plane className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <div className="text-sm font-medium text-slate-300">
                  Add a stop to see transit hubs
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Save any destination to automatically discover its nearest
                  airports and railway stations.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Nearest Transit Hubs For:
                  </label>
                  <select
                    value={reachStopIdx}
                    onChange={(e) => setReachStopIdx(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs font-semibold text-white focus:outline-none focus:border-amber-400"
                  >
                    {stops.map((s, idx) => (
                      <option key={s.id} value={idx}>
                        Stop {idx + 1}: {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                {loadingHubs ? (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                    <Loader2 className="w-5 h-5 text-amber-400 animate-spin" />
                    Scanning OpenStreetMap for nearest airports &amp; train
                    stations...
                  </div>
                ) : hubs.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 text-xs text-slate-400 text-center">
                    No nearby IATA airports or major train stations returned by
                    Overpass right now. Try again in a moment.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Airports */}
                    {airports.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                          <Plane className="w-3.5 h-3.5" />
                          Nearest Airports
                        </div>
                        {airports.map((hub) => (
                          <button
                            key={hub.id}
                            type="button"
                            onClick={() => {
                              onFlyToHub(hub);
                              onClose();
                            }}
                            className="w-full p-3 rounded-2xl bg-slate-900/95 hover:bg-slate-800 border border-white/10 hover:border-sky-400/50 text-left flex items-center justify-between gap-3 transition"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-white truncate">
                                  {hub.name}
                                </span>
                                {hub.code && (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-[10px] font-bold shrink-0">
                                    {hub.code}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-1">
                                {formatDistance(hub.distanceKm)} away · ~
                                {formatDuration(hub.estDriveHours)} road
                                transfer
                              </div>
                            </div>
                            <span className="text-[10px] font-semibold text-sky-300 shrink-0">
                              View →
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Train Stations */}
                    {trains.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                          <TrainFront className="w-3.5 h-3.5" />
                          Nearest Railway Stations
                        </div>
                        {trains.map((hub) => (
                          <button
                            key={hub.id}
                            type="button"
                            onClick={() => {
                              onFlyToHub(hub);
                              onClose();
                            }}
                            className="w-full p-3 rounded-2xl bg-slate-900/95 hover:bg-slate-800 border border-white/10 hover:border-emerald-400/50 text-left flex items-center justify-between gap-3 transition"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {hub.name}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-1">
                                {formatDistance(hub.distanceKm)} away · ~
                                {formatDuration(hub.estDriveHours)} transfer
                              </div>
                            </div>
                            <span className="text-[10px] font-semibold text-emerald-300 shrink-0">
                              View →
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Footer: Postcard PNG + Share Link + Export/Import JSON + Delete Trip */}
        <div className="p-4 border-t border-white/10 space-y-2">
          {statusMessage && (
            <div className="text-xs text-center py-1.5 px-3 rounded-xl bg-sky-500/20 text-sky-200 border border-sky-400/30">
              {statusMessage}
            </div>
          )}

          {stops.length > 0 && activeTrip && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadTripPostcardPng(
                    activeTrip.name,
                    stops,
                    isRouteActiveForThisTrip ? activeTripRoute : null
                  );
                  setStatusMessage('Trip Postcard PNG downloaded!');
                  window.setTimeout(() => setStatusMessage(null), 3000);
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:brightness-110 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition"
              >
                <ImageDown className="w-3.5 h-3.5" />
                Postcard PNG
              </button>
              <button
                type="button"
                onClick={() => {
                  onShareTripLink();
                  setCopiedTripLink(true);
                  window.setTimeout(() => setCopiedTripLink(false), 2500);
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs flex items-center justify-center gap-1.5 border border-white/15 transition"
              >
                {copiedTripLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5 text-sky-400" />
                    Share Link
                  </>
                )}
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportAllTrips}
              className="flex-1 py-2 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs flex items-center justify-center gap-1.5 border border-white/15 transition"
            >
              <Upload className="w-3.5 h-3.5" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {trips.length > 1 && activeTrip && (
            <button
              type="button"
              onClick={() => onDeleteTrip(activeTrip.id)}
              className="w-full py-1.5 text-[11px] text-rose-400/80 hover:text-rose-300 transition"
            >
              Delete &ldquo;{activeTrip.name}&rdquo;
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

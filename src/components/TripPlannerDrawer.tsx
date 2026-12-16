import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  Download,
  GripVertical,
  ImageDown,
  Loader2,
  MapPin,
  Play,
  Plus,
  Route,
  Share2,
  Square,
  StickyNote,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  MultiStopRouteOverlay,
  TripCollection,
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
  onFlyToStop: (stop: TripStop) => void;
  onRemoveStop: (stop: TripStop) => void;
  onVisualizeTripRoute: () => void;
  onClearTripRoute: () => void;
  onToggleVirtualTour: () => void;
  onShareTripLink: () => void;
  onExportAllTrips: () => void;
  onImportTripsJson: (rawJson: string) => Promise<void>;
}

export const TripPlannerDrawer: React.FC<TripPlannerDrawerProps> = ({
  open,
  trips,
  activeTripId,
  stops,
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
  onFlyToStop,
  onRemoveStop,
  onVisualizeTripRoute,
  onClearTripRoute,
  onToggleVirtualTour,
  onShareTripLink,
  onExportAllTrips,
  onImportTripsJson,
}) => {
  const [creatingTrip, setCreatingTrip] = useState(false);
  const [newTripName, setNewTripName] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedTripLink, setCopiedTripLink] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const activeTrip = trips.find((t) => t.id === activeTripId) ?? trips[0];
  const isRouteActiveForThisTrip = activeTripRoute?.tripId === activeTripId;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTripName.trim()) return;
    onCreateTrip(newTripName.trim());
    setNewTripName('');
    setCreatingTrip(false);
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

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-sm flex justify-end animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-slate-950/95 border-l border-white/15 backdrop-blur-2xl shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center">
              <Bookmark className="w-4 h-4 text-sky-400" />
            </div>
            <div>
              <h2 className="font-display font-bold text-sm text-white">
                Local Trip Planner
              </h2>
              <p className="text-[11px] text-slate-400">
                100% private · Saved in browser IndexedDB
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

          {/* Active Trip Action Bar */}
          {stops.length >= 2 && (
            <div className="flex items-center gap-2 pt-0.5">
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
                {isRouteActiveForThisTrip ? 'Hide Map Route' : 'Show Trip Route'}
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
          )}

          {/* Computed Multi-Stop Summary Banner & Elevation Profile */}
          {isRouteActiveForThisTrip && activeTripRoute && (
            <div className="space-y-2">
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/25 flex items-center justify-between text-xs">
                <div>
                  <span className="text-amber-300 font-semibold">
                    {activeTripRoute.stops.length} Stops Connected
                  </span>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    {formatDistance(activeTripRoute.totalDistanceKm)} total · ~
                    {formatDuration(activeTripRoute.totalDurationHours)}{' '}
                    {activeTripRoute.isRoadRoute ? 'driving' : 'flight est.'}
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
                  <ElevationSparkline points={activeTripRoute.elevationsM} />
                )}
            </div>
          )}
        </div>

        {/* Ordered Itinerary List (Drag-and-Drop + Notes) */}
        <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-2.5">
          {stops.length === 0 ? (
            <div className="text-center py-12 px-4">
              <Bookmark className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <div className="text-sm font-medium text-slate-300">
                No stops in &ldquo;{activeTrip?.name}&rdquo;
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Search any region or city (like Himachal Pradesh, Shimla,
                Manali) and tap the bookmark icon to build your route.
              </p>
            </div>
          ) : (
            stops.map((stop, index) => {
              const leg =
                isRouteActiveForThisTrip && activeTripRoute?.legs[index];
              const isNoteOpen = editingNoteId === stop.id;
              return (
                <div key={stop.id} className="space-y-1.5">
                  <div
                    draggable
                    onDragStart={() => setDraggedId(stop.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropOn(stop.id)}
                    className={`rounded-2xl bg-white/5 border transition p-2.5 ${
                      draggedId === stop.id
                        ? 'opacity-50 border-sky-400'
                        : isTourPlaying && tourStopIndex === index
                          ? 'border-amber-400 bg-amber-500/10'
                          : 'border-white/10 hover:border-sky-400/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        title="Drag to reorder"
                        className="text-slate-500 hover:text-slate-300 cursor-grab active:cursor-grabbing shrink-0"
                      >
                        <GripVertical className="w-4 h-4" />
                      </div>

                      <div className="w-6 h-6 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 text-xs font-bold flex items-center justify-center shrink-0">
                        {index + 1}
                      </div>

                      {stop.thumbnailUrl ? (
                        <img
                          src={stop.thumbnailUrl}
                          alt={stop.name}
                          className="w-11 h-11 rounded-xl object-cover shrink-0 border border-white/10"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-slate-800 flex items-center justify-center shrink-0">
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

                      {/* Reorder / Note / Delete Actions */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => moveStop(index, -1)}
                          title="Move up"
                          className="p-1 rounded-lg text-slate-400 hover:text-white disabled:opacity-25 transition"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === stops.length - 1}
                          onClick={() => moveStop(index, 1)}
                          title="Move down"
                          className="p-1 rounded-lg text-slate-400 hover:text-white disabled:opacity-25 transition"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingNoteId(isNoteOpen ? null : stop.id)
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

                    {/* Personal Local Note Editor */}
                    {(isNoteOpen || stop.notes) && (
                      <div className="mt-2 pt-2 border-t border-white/10">
                        {isNoteOpen ? (
                          <textarea
                            rows={2}
                            defaultValue={stop.notes ?? ''}
                            placeholder="Personal travel note (stored locally in IndexedDB)..."
                            onBlur={(e) => onUpdateNotes(stop.id, e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-white/15 focus:border-sky-400 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none resize-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(stop.id)}
                            className="text-[11px] text-sky-200/80 hover:text-sky-200 text-left w-full"
                          >
                            Note: {stop.notes}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Leg Distance Connector */}
                  {leg && (
                    <div className="pl-9 flex items-center gap-2 text-[10px] text-amber-300/80">
                      <span className="w-0.5 h-3 bg-amber-400/40 rounded-full" />
                      <span>
                        {formatDistance(leg.distanceKm)} · ~
                        {formatDuration(leg.durationHours)} to next stop
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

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

import React, { useEffect } from 'react';
import { TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './leaflet.css';

export const ROUTE_COLOR = '#15803d';
export const RIYADH: [number, number] = [24.7136, 46.6753];

// Leaflet needs HTML strings; the paths are Lucide's bus, house and school icons.
const pin = (paths: string, classes: string, size: number, wrapper = '') =>
  L.divIcon({
    className: wrapper,
    iconSize: [size, size],
    html: `<div class="w-full h-full rounded-full flex items-center justify-center border-2 border-white shadow-md ${classes}"><svg class="w-1/2 h-1/2" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg></div>`,
  });

const BUS = '<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>';
const HOUSE = '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>';
const SCHOOL = '<path d="M14 21v-3a2 2 0 0 0-4 0v3"/><path d="M18 5v16"/><path d="m4 6 7.106-3.79a2 2 0 0 1 1.788 0L20 6"/><path d="m6 11-3.52 2.147a1 1 0 0 0-.48.854V19a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a1 1 0 0 0-.48-.853L18 11"/><path d="M6 5v16"/><circle cx="12" cy="9" r="2"/>';

export const busIcon = pin(BUS, 'bg-amber-400 text-slate-900', 48);
/** Same bus, sliding between live updates instead of jumping. */
export const liveBusIcon = pin(BUS, 'bg-amber-400 text-slate-900', 48, 'bus-glide');
export const homeIcon = pin(HOUSE, 'bg-primary-700 text-white', 36);
export const smallHomeIcon = pin(HOUSE, 'bg-primary-700 text-white', 28);
export const schoolIcon = pin(SCHOOL, 'bg-slate-800 text-white', 36);

/**
 * Dragging for maps inside a scrolling page. On touch, one finger scrolls the page
 * and two fingers move the map; otherwise the page gets stuck on the map.
 */
export const PAGE_DRAGGING = !window.matchMedia('(pointer: coarse)').matches;

/** Base map shared by every screen: muted tiles, and a size that follows its container. */
export const QuietTiles: React.FC = () => {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    el.classList.add('quiet-map');
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el);
    const start = () => el.classList.add('map-zooming');
    const end = () => requestAnimationFrame(() => el.classList.remove('map-zooming'));
    map.on('zoomstart', start).on('zoomend', end);
    return () => {
      observer.disconnect();
      map.off('zoomstart', start).off('zoomend', end);
    };
  }, [map]);
  return <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" />;
};

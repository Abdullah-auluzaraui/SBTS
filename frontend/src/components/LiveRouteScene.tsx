import React, { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, CircleMarker, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Check, Pause, Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DISTANCE, HOME, ROUTE, SCHOOL, STOPS, TOTAL, positionAt } from '../utils/demoRoute';

const LOOP_MS = 45_000;
const HOLD_MS = 5_000;          // pause at the school before the loop restarts
const APPROACH_METRES = 350;
const METRES_PER_MINUTE = 430;  // average speed OSRM gave for this route

// Leaflet needs HTML strings; the paths are Lucide's bus, house and school icons.
const pin = (paths: string, classes: string, size: number) =>
  L.divIcon({
    className: '',
    iconSize: [size, size],
    html: `<div class="w-full h-full rounded-full flex items-center justify-center border-2 border-white shadow-md ${classes}"><svg class="w-1/2 h-1/2" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg></div>`,
  });

const busIcon = pin('<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>', 'bg-amber-400 text-slate-900', 48);
const homeIcon = pin('<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', 'bg-primary-700 text-white', 36);
const schoolIcon = pin('<path d="M14 21v-3a2 2 0 0 0-4 0v3"/><path d="M18 5v16"/><path d="m4 6 7.106-3.79a2 2 0 0 1 1.788 0L20 6"/><path d="m6 11-3.52 2.147a1 1 0 0 0-.48.854V19a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a1 1 0 0 0-.48-.853L18 11"/><path d="M6 5v16"/><circle cx="12" cy="9" r="2"/>', 'bg-slate-800 text-white', 36);

const STEPS = ['onTheWay', 'approaching', 'boarded', 'arrived'] as const;

const stepAt = (metres: number): number => {
  if (metres >= TOTAL) return 3;
  if (metres >= DISTANCE[HOME]) return 2;
  return metres >= DISTANCE[HOME] - APPROACH_METRES ? 1 : 0;
};

// Keeps the whole route clear of the status panel at every screen size.
const FitRoute: React.FC<{ isRtl: boolean }> = ({ isRtl }) => {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize();
      const wide = window.innerWidth >= 1280; // matches the xl: panel below
      const left = wide && isRtl ? 330 : 40;
      const right = wide && !isRtl ? 330 : 40;
      map.fitBounds(L.latLngBounds(ROUTE), {
        paddingTopLeft: [left, 40],
        paddingBottomRight: [right, wide ? 40 : 110],
        animate: false,
      });
    };
    const observer = new ResizeObserver(fit);
    observer.observe(map.getContainer());
    fit();
    return () => observer.disconnect();
  }, [map, isRtl]);
  return null;
};

const LiveRouteScene: React.FC = () => {
  const { t, i18n } = useTranslation();
  const isRtl = !i18n.language?.startsWith('en');
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // Start shortly before the child's home so the story is visible within seconds.
  const elapsed = useRef(LOOP_MS * ((DISTANCE[HOME] - 700) / TOTAL));
  const [metres, setMetres] = useState(DISTANCE[HOME] - 700);
  const busRef = useRef<L.Marker>(null);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // Clamp the gap so a background tab resumes where it left off.
      elapsed.current = (elapsed.current + Math.min(now - last, 100)) % (LOOP_MS + HOLD_MS);
      last = now;
      const travelled = Math.min(elapsed.current / LOOP_MS, 1) * TOTAL;
      busRef.current?.setLatLng(positionAt(travelled));
      setMetres(Math.round(travelled / 20) * 20 >= TOTAL ? TOTAL : Math.floor(travelled / 20) * 20);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const step = stepAt(metres);
  const target = step < 2 ? DISTANCE[HOME] : TOTAL;
  const minutes = Math.max(1, Math.ceil((target - metres) / METRES_PER_MINUTE));

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div className="absolute inset-0 z-0" role="img" aria-label={t('landing.mapLabel')}>
        <MapContainer
          center={ROUTE[HOME]}
          zoom={15}
          zoomSnap={0.25}
          zoomControl={false}
          dragging={false}
          scrollWheelZoom={false}
          doubleClickZoom={false}
          touchZoom={false}
          boxZoom={false}
          keyboard={false}
          className="quiet-map w-full h-full"
        >
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" />
          <FitRoute isRtl={isRtl} />
          <Polyline positions={ROUTE} pathOptions={{ color: '#15803d', weight: 5, opacity: 0.85 }} interactive={false} />
          {STOPS.filter((s) => s !== HOME).map((s) => (
            <CircleMarker
              key={s}
              center={ROUTE[s]}
              radius={7}
              interactive={false}
              pathOptions={{ color: '#15803d', weight: 3, fillOpacity: 1, fillColor: metres >= DISTANCE[s] ? '#15803d' : '#ffffff' }}
            />
          ))}
          <Marker position={ROUTE[HOME]} icon={homeIcon} interactive={false} keyboard={false} />
          <Marker position={ROUTE[SCHOOL]} icon={schoolIcon} interactive={false} keyboard={false} />
          <BusMarker busRef={busRef} start={positionAt(metres)} />
        </MapContainer>
      </div>

      {/* What the parent sees */}
      <div className="absolute z-10 bottom-4 inset-x-4 max-w-md mx-auto xl:mx-0 xl:inset-x-auto xl:end-8 xl:bottom-auto xl:top-1/2 xl:-translate-y-1/2 xl:w-64 bg-white rounded-2xl xl:rounded-[2rem] xl:border-[6px] xl:border-slate-800 shadow-xl px-5 py-4 xl:pt-7 xl:pb-8">
        <div className="flex items-baseline justify-between xl:block">
          <p className="hidden xl:block h-5 text-sm text-slate-500">{step < 3 && t(step < 2 ? 'landing.toHome' : 'landing.toSchool')}</p>
          <p className="order-last text-2xl xl:text-4xl font-semibold text-slate-900 xl:mt-1 xl:h-11 tabular-nums">
            {step === 3 ? <Check className="text-primary-700 inline" size={32} /> : t('landing.minutes', { count: minutes })}
          </p>
          <p className="xl:hidden font-medium text-slate-900">{t(`landing.${STEPS[step]}`)}</p>
        </div>
        <ol className="hidden xl:block mt-6 space-y-4">
          {STEPS.map((key, i) => (
            <li key={key} className={`flex items-center gap-3 text-sm ${i === step ? 'font-semibold text-slate-900' : i < step ? 'text-slate-600' : 'text-slate-400'}`}>
              <span className={`w-3 h-3 rounded-full shrink-0 ${i < step || step === 3 ? 'bg-primary-700' : i === step ? (i === 1 ? 'bg-amber-400' : 'bg-primary-700') : 'bg-slate-200'}`} />
              {t(`landing.${key}`)}
            </li>
          ))}
        </ol>
      </div>

      <button
        type="button"
        onClick={() => setPlaying(!playing)}
        aria-label={t(playing ? 'landing.pause' : 'landing.play')}
        className="absolute z-10 top-4 end-4 sm:top-6 sm:end-8 w-11 h-11 rounded-full bg-white shadow-md text-slate-700 hover:text-slate-900 flex items-center justify-center"
      >
        {playing ? <Pause size={18} /> : <Play size={18} />}
      </button>
    </div>
  );
};

// Memoised: the animation frame moves the marker directly, so re-renders must not reset it.
const BusMarker = React.memo(
  ({ busRef, start }: { busRef: React.RefObject<L.Marker>; start: [number, number] }) => (
    <Marker ref={busRef} position={start} icon={busIcon} zIndexOffset={1000} interactive={false} keyboard={false} />
  ),
  () => true
);

export default LiveRouteScene;

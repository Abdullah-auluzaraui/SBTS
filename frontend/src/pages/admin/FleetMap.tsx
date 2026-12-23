import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { io } from 'socket.io-client';
import { Bus } from 'lucide-react';
import api from '../../services/apiService';
import { getSocketUrl } from '../../hooks/useNotifications';
import SharedBusMap from '../../components/maps/SharedBusMap';
import { Alert, EmptyState, PageHeader, Skeleton, Surface } from '../../components/ui';
import { IApiBus, IApiStudent } from '../../types/api';
import { haversineMeters } from '../../utils/haversine';

type LatLng = { lat: number; lng: number };
type LngLat = [number, number];

interface Selection {
    stops: IApiStudent[];
    route: LatLng[];
    meta: { duration: number; distance: string } | null;
}

const NOTHING: Selection = { stops: [], route: [], meta: null };

// Any of these means the student is no longer waiting at the home stop
const LEFT_STOP = new Set(['boarding', 'exit', 'absent', 'no_board', 'arrived_home', 'no_receiver']);

/** Homes to school, in OSRM's best order; straight lines between stops when it is unreachable. */
const routeFor = async (coords: LngLat[]) => {
    const path = coords.map((c) => c.join(',')).join(';');
    try {
        const { data } = await axios.get(`https://router.project-osrm.org/trip/v1/driving/${path}?roundtrip=false&source=any&destination=last&geometries=geojson`, { timeout: 6000 });
        const trip = data.code === 'Ok' && data.trips?.[0];
        if (trip) {
            return {
                route: trip.geometry.coordinates.map(([lng, lat]: LngLat): LatLng => ({ lat, lng })),
                meta: { duration: Math.ceil(trip.duration / 60), distance: (trip.distance / 1000).toFixed(1) },
            };
        }
    } catch (err) {
        console.warn('OSRM unavailable, using straight lines:', err);
    }
    let meters = 0;
    for (let i = 1; i < coords.length; i++) meters += haversineMeters(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0]);
    return {
        route: coords.map(([lng, lat]): LatLng => ({ lat, lng })),
        meta: { duration: Math.max(5, Math.ceil((meters / 1000 / 25) * 60)), distance: (meters / 1000).toFixed(1) },
    };
};

const FleetMap: React.FC = () => {
    const { t } = useTranslation();
    const [buses, setBuses] = useState<IApiBus[]>([]);
    const [school, setSchool] = useState<{ name?: string; location?: { coordinates: LngLat } } | null>(null);
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState<IApiBus | null>(null);
    const [selection, setSelection] = useState<Selection>(NOTHING);
    const [routeLoading, setRouteLoading] = useState(false);
    const [error, setError] = useState('');
    const [busLocation, setBusLocation] = useState<LatLng | null>(null);
    const [events, setEvents] = useState<Map<string, string>>(new Map());
    const selectedId = useRef('');

    const selectBus = useCallback(async (bus: IApiBus, schoolCoords?: LngLat) => {
        selectedId.current = String(bus._id);
        const isCurrent = () => selectedId.current === String(bus._id);
        setSelected(bus);
        setSelection(NOTHING);
        setBusLocation(null);
        setEvents(new Map());
        setError('');

        if (!schoolCoords || schoolCoords[0] === 0) {
            setError(t('fleetMap.errors.noSchoolLocation'));
            return;
        }

        setRouteLoading(true);
        try {
            const [studentsRes, liveRes] = await Promise.all([
                api.get(`/students?busId=${bus._id}`),
                api.get(`/buses/${bus._id}/active-location`).catch(() => ({ data: { lastLocation: null, studentEvents: [] } })),
            ]);
            if (!isCurrent()) return;

            const stops: IApiStudent[] = (studentsRes.data.students || []).filter(
                (s: IApiStudent) => s.location && s.location.coordinates[0] !== 0 && s.location.coordinates[1] !== 0
            );
            // A socket update that arrived while loading is newer than this answer
            if (liveRes.data.lastLocation) setBusLocation((now) => now ?? liveRes.data.lastLocation);
            setEvents((now) => new Map([
                ...(liveRes.data.studentEvents || []).map((e: { studentId: string; event: string }): [string, string] => [String(e.studentId), e.event]),
                ...now,
            ]));

            if (!stops.length) {
                setError(t('fleetMap.errors.noStudentLocations'));
                return;
            }
            const result = await routeFor([...stops.map((s) => s.location!.coordinates), schoolCoords]);
            if (isCurrent()) setSelection({ stops, ...result });
        } catch (err: unknown) {
            console.error(err);
            if (isCurrent()) setError(t('fleetMap.errors.fetchError'));
        } finally {
            if (isCurrent()) setRouteLoading(false);
        }
    }, [t]);

    useEffect(() => {
        Promise.all([api.get('/buses'), api.get('/admin/school')])
            .then(([busRes, schoolRes]) => {
                setBuses(busRes.data.buses);
                setSchool(schoolRes.data.school);
                // Open on a real route instead of an empty map
                if (busRes.data.buses[0]) selectBus(busRes.data.buses[0], schoolRes.data.school?.location?.coordinates);
            })
            .catch((err) => { console.error(err); setError(t('common.loadFailed')); })
            .finally(() => setLoading(false));
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const token = localStorage.getItem('token');
        if (!token) return;
        const socket = io(getSocketUrl(), { auth: { token } });
        socket.on('bus:location', (p: LatLng & { busId: string }) => {
            if (String(p.busId) === selectedId.current) setBusLocation({ lat: p.lat, lng: p.lng });
        });
        socket.on('student:status', (p: { busId: string; studentId: string; event: string }) => {
            if (String(p.busId) === selectedId.current) setEvents((prev) => new Map(prev).set(String(p.studentId), p.event));
        });
        return () => { socket.disconnect(); };
    }, []);

    return (
        <>
            <PageHeader title={t('fleetMap.title')} />
            {error && <Alert tone="warning" className="mb-4">{error}</Alert>}

            {loading ? <Surface><Skeleton /></Surface> : buses.length === 0 ? (
                <Surface><EmptyState icon={Bus} title={t('fleetMap.noBuses')} /></Surface>
            ) : (
                <div className="flex-1 grid gap-4 lg:gap-6 content-start lg:content-stretch grid-cols-[minmax(0,1fr)] lg:grid-cols-[18rem_minmax(0,1fr)]">
                    {/* A side list on large screens, a swipeable row above the map on small ones */}
                    <ul aria-label={t('fleetMap.busList')} className="flex gap-2 max-lg:overflow-x-auto max-lg:-mx-4 max-lg:px-4 max-lg:py-1 lg:flex-col">
                        {buses.map((bus) => {
                            const isSelected = selected?._id === bus._id;
                            return (
                                <li key={bus._id} className="shrink-0">
                                    <button
                                        type="button"
                                        aria-pressed={isSelected}
                                        onClick={() => selectBus(bus, school?.location?.coordinates)}
                                        className={`w-full flex items-center gap-3 ps-3 pe-4 py-3 rounded-control text-start transition-[transform,background-color] duration-150 active:scale-[0.98] ${isSelected ? 'bg-white shadow-raised ring-2 ring-primary-700' : 'bg-white shadow-raised hover:bg-slate-100'}`}
                                    >
                                        <span className={`w-10 h-10 shrink-0 rounded-full inline-flex items-center justify-center text-slate-900 ${isSelected ? 'bg-amber-400' : 'bg-slate-100'}`}><Bus size={20} aria-hidden /></span>
                                        <span className="min-w-0">
                                            <span className="block font-medium">{bus.busId}</span>
                                            <span className="block text-sm text-slate-600 truncate">{bus.driver?.name || t('fleetMap.noDriver')}</span>
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>

                    <div className="relative h-[60dvh] min-h-80 lg:h-auto lg:min-h-96 lg:max-h-[calc(100dvh-7rem)] lg:sticky lg:top-20 rounded-surface overflow-hidden shadow-raised">
                        <SharedBusMap
                            key={selected?._id}
                            school={school}
                            students={selection.stops.filter((s) => !LEFT_STOP.has(events.get(String(s.id)) || '')).map((s) => ({ _id: s.id, name: s.name, location: s.location ?? undefined }))}
                            routePath={selection.route}
                            busLocation={busLocation}
                            busLabel={selected?.busId}
                            routeLoading={routeLoading}
                            glideMs={1500}
                        />
                        {selection.meta && (
                            <dl className="absolute z-10 top-3 end-3 px-3.5 py-2.5 rounded-control bg-white shadow-floating text-sm space-y-0.5">
                                <dt className="sr-only">{t('fleetMap.title')}</dt>
                                <dd className="font-medium">{t('fleetMap.durationMin', { duration: selection.meta.duration })}</dd>
                                <dd className="text-slate-600">{t('fleetMap.distanceKm', { distance: selection.meta.distance })}</dd>
                                <dd className="text-slate-600">{t('busManagement.studentCount', { count: selection.stops.length })}</dd>
                            </dl>
                        )}
                    </div>
                </div>
            )}
        </>
    );
};

export default FleetMap;

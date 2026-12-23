import React, { useState, useEffect, useMemo } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import MainLayout from '../components/MainLayout';
import { useTranslation } from 'react-i18next';
import { AlertOctagon, Check, ChevronDown, Home, Navigation2, Phone, PhoneCall, School, Undo2, Users, UserX, WifiOff } from 'lucide-react';
import api from '../services/apiService';
import axios from 'axios';
import SharedBusMap from '../components/maps/SharedBusMap';
import TripSimulator from '../components/TripSimulator';
import DriverContactsModal from '../components/DriverContactsModal';
import NoReceiverModal from '../components/NoReceiverModal';
import { Alert, Button, buttonClass, ConfirmDialog, EmptyState, IconButton, PageHeader, Skeleton, Status, Surface, Toast, Tone, useReorderMotion } from '../components/ui';
import { getSocketUrl } from '../hooks/useNotifications';
import { haversineMeters } from '../utils/haversine';

interface Student {
  _id: string;
  name: string;
  studentId: string;
  grade?: string;
  location?: {
    coordinates: [number, number]; // [lng, lat]
  };
  parentId?: {
    name?: string | null;
    phone?: string | null;
  };
}

interface TodayEvent {
  student: string;
  event: string;
  tripType?: TripType | null;
  timestamp: string;
}

interface DashboardData {
  bus: { _id: string; busId: string } | null;
  students: Student[];
  school: {
    name: string;
    location: { coordinates: LngLat };
    emergencyContacts?: Array<{ name: string; phone: string }>;
  } | null;
  todayEvents: TodayEvent[];
}

interface TodayTrip {
  status: 'active' | 'completed';
  routePath?: Array<{ lat: number; lng: number }>;
  simIndex?: number;
  simSpeed?: number | null;
}

type LngLat = [number, number];
type LatLng = [number, number];
type TripType = 'to_school' | 'to_home';
type TodayTrips = Record<TripType, TodayTrip | null>;

const IS_DEMO = import.meta.env.VITE_DEMO_MODE === 'true';
const APPROACH_M = 180;
const STOP_M = 45; // the server counts a home as reached within this distance
const BUS_KMH = 25;

const toPoints = (path: LatLng[]) => path.map(([lat, lng]) => ({ lat, lng }));
const hasLocation = (s: Student) => !!s.location?.coordinates?.[0] && !!s.location.coordinates[1];
const metresTo = (s: Student, lat: number, lng: number) => haversineMeters(lat, lng, s.location!.coordinates[1], s.location!.coordinates[0]);

/** Where on the route the bus reaches this home: the first point beside it, or else the closest one. */
const stopIndex = (path: LatLng[], s: Student): number => {
    if (!hasLocation(s)) return Infinity;
    let best = Infinity;
    let at = Infinity;
    for (let i = 0; i < path.length; i++) {
        const d = metresTo(s, ...path[i]);
        if (d <= STOP_M) return i;
        if (d < best) { best = d; at = i; }
    }
    return at;
};

/** Asks OSRM for the best road. When it is unreachable, joins the stops with straight lines so the trip can still start. */
const calculateTripPath = async (coords: LngLat[]): Promise<LatLng[]> => {
    const coordsString = coords.map(([lng, lat]) => `${lng},${lat}`).join(';');
    const osrmUrl = `https://router.project-osrm.org/trip/v1/driving/${coordsString}?roundtrip=false&source=first&destination=last&geometries=geojson&overview=full`;

    try {
        const { data } = await axios.get(osrmUrl, { timeout: 6000 });
        if (data.code === 'Ok' && data.trips?.length > 0) {
            return data.trips[0].geometry.coordinates.map((c: LngLat): LatLng => [c[1], c[0]]);
        }
    } catch (err: any) {
        console.warn('OSRM unavailable, using the straight-line route:', err?.message || err);
    }

    const waypoints = coords.map(([lng, lat]): LatLng => [lat, lng]);
    const steps = 15;
    return [
        ...waypoints.slice(1).flatMap(([lat2, lng2], i) => {
            const [lat1, lng1] = waypoints[i];
            return Array.from({ length: steps }, (_, s): LatLng => [lat1 + (lat2 - lat1) * (s / steps), lng1 + (lng2 - lng1) * (s / steps)]);
        }),
        waypoints[waypoints.length - 1],
    ];
};

/** [lng, lat] of this device, or the fallback when the browser cannot or may not tell. */
const deviceCoordinate = (fallback: LngLat): Promise<LngLat> => new Promise((resolve) => {
    // A demo visitor can be anywhere in the world; the demo bus is in Riyadh
    if (IS_DEMO || !navigator.geolocation) return resolve(fallback);
    navigator.geolocation.getCurrentPosition(
        (pos) => resolve([pos.coords.longitude, pos.coords.latitude]),
        () => resolve(fallback),
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 60_000 }
    );
});

/** What the cards show for each recorded event. 'exit' is written when the trip ends, so no card needs it. */
const statusOf = (event: string) => (event === 'boarding' ? 'boarded' : event);

const statusesFrom = (events: TodayEvent[], type: TripType): Map<string, string> => new Map(
    events
        // Rows saved before trips had a direction belong to the morning
        .filter((e) => e.event !== 'exit' && (e.tripType ?? 'to_school') === type)
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
        .map((e) => [String(e.student), statusOf(e.event)])
);

const DriverDashboard: React.FC = () => {
    const { user } = useAuth();
    const { t } = useTranslation();
    const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
    const [today, setToday] = useState<TodayTrips>({ to_school: null, to_home: null });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const listRef = useReorderMotion<HTMLUListElement>();

    // The trip on screen. A return trip has two phases: check-in at the school gate, then the route.
    const [tripType, setTripType] = useState<TripType | null>(null);
    const [returnPhase, setReturnPhase] = useState<'checkin' | 'route' | null>(null);
    const [routePath, setRoutePath] = useState<LatLng[]>([]);
    const [routeLoading, setRouteLoading] = useState(false);
    const [endingTrip, setEndingTrip] = useState(false);
    // Student id -> 'boarded' | 'no_board' | 'arrived_home' | 'no_receiver' | 'absent'
    const [statuses, setStatuses] = useState<Map<string, string>>(new Map());
    const [marking, setMarking] = useState<string | null>(null); // a student id, or 'all'

    // The simulated drive runs on the server; this mirrors it
    const [sim, setSim] = useState<{ index: number; speed: number | null }>({ index: 0, speed: null });
    const [scannedId, setScannedId] = useState<string | null>(null);

    const [showCompleted, setShowCompleted] = useState(false);
    const [showContacts, setShowContacts] = useState(false);
    const [noReceiverTarget, setNoReceiverTarget] = useState<Student | null>(null);
    const [boardingConfirmStudent, setBoardingConfirmStudent] = useState<Student | null>(null);

    useEffect(() => {
        if (!successMsg) return;
        const timer = setTimeout(() => setSuccessMsg(''), 3000);
        return () => clearTimeout(timer);
    }, [successMsg]);

    useEffect(() => {
        if (!scannedId) return;
        const timer = setTimeout(() => setScannedId(null), 1500);
        return () => clearTimeout(timer);
    }, [scannedId]);

    const fail = (err: any, fallback: string) => {
        console.error(err);
        const known: Record<string, string> = {
            TRIP_ALREADY_COMPLETED: t('driver.errors.tripAlreadyCompleted'),
            STUDENTS_UNRESOLVED: t('driver.errors.studentsUnresolved'),
        };
        setError(known[err?.response?.data?.errorCode] ?? fallback);
    };

    const fetchDay = async (type: TripType | null): Promise<DashboardData> => {
        // 'checkin' keeps morning absentees in the list: one of them may have boarded for the return
        const { data } = await api.get('/driver/me', { params: type === 'to_home' ? { tripType: type, phase: 'checkin' } : {} });
        setDashboardData(data.data);
        setStatuses(type ? statusesFrom(data.data.todayEvents, type) : new Map());
        return data.data;
    };

    /** Puts the screen where the server says today stands: on a running trip, or on the choice between the two. */
    const load = async () => {
        setLoading(true);
        try {
            const { data } = await api.get('/driver/trip/today-status');
            const active = (['to_school', 'to_home'] as const).find((type) => data[type]?.status === 'active') ?? null;
            await fetchDay(active);
            const trip: TodayTrip | null = active && data[active];
            setToday({ to_school: data.to_school, to_home: data.to_home });
            setTripType(active);
            setReturnPhase(active === 'to_home' ? 'route' : null);
            setRoutePath((trip?.routePath ?? []).map((p): LatLng => [p.lat, p.lng]));
            setSim({ index: trip?.simIndex ?? 0, speed: trip?.simSpeed ?? null });
        } catch (err) {
            fail(err, t('common.loadFailed'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const isDriving = routePath.length > 0;
    useEffect(() => {
        if (!isDriving) return;
        const socket = io(getSocketUrl(), { auth: { token: localStorage.getItem('token') } });
        socket.on('trip:sim', ({ index, speed }: { index: number; speed: number | null }) => setSim({ index, speed }));
        socket.on('student:status', (p: { studentId: string; event: string; tripType: TripType; recordedBy: string }) => {
            if (p.tripType !== tripType) return;
            setStatuses((prev) => new Map(prev).set(p.studentId, statusOf(p.event)));
            if (p.recordedBy === 'NFC') setScannedId(p.studentId);
        });
        // The trip went on while the connection was down
        socket.io.on('reconnect', load);
        return () => { socket.disconnect(); };
    }, [isDriving, tripType]); // eslint-disable-line react-hooks/exhaustive-deps

    const missedMorning = (studentId: string): boolean =>
        (dashboardData?.todayEvents || []).some((e) => e.event === 'no_board' && e.tripType === 'to_school' && String(e.student) === studentId);

    const record = (studentId: string, event: string) =>
        api.post('/driver/attendance/manual', { studentId, busId: dashboardData!.bus!._id, event, tripType });

    /** Records one event for several students and returns how many failed. */
    const recordAll = async (list: Student[], event: string): Promise<number> => {
        const results = await Promise.allSettled(list.map((s) => record(s._id, event)));
        const saved = list.filter((_, i) => results[i].status === 'fulfilled');
        setStatuses((prev) => new Map([...prev, ...saved.map((s): [string, string] => [s._id, statusOf(event)])]));
        return list.length - saved.length;
    };

    const mark = async (student: Student, event: string) => {
        const before = statuses.get(student._id);
        setError('');
        setMarking(student._id);
        setStatuses((prev) => new Map(prev).set(student._id, statusOf(event)));
        try {
            await record(student._id, event);
        } catch (err) {
            fail(err, t('driver.errors.statusUpdateFailed'));
            // An unsaved status must never look finished
            setStatuses((prev) => { const next = new Map(prev); if (before) next.set(student._id, before); else next.delete(student._id); return next; });
        } finally {
            setMarking(null);
        }
    };

    const boardRest = async (list: Student[]) => {
        setError('');
        setMarking('all');
        if (await recordAll(list, 'boarding')) setError(t('driver.errors.statusUpdateFailed'));
        setMarking(null);
    };

    const undo = async (student: Student) => {
        const status = statuses.get(student._id)!;
        const event = status === 'boarded' ? 'boarding' : status;
        setError('');
        setMarking(student._id);
        try {
            await api.delete('/driver/attendance/manual', { data: { studentId: student._id, busId: dashboardData!.bus!._id, tripType, event } });
            setStatuses((prev) => {
                const next = new Map(prev);
                // Taking back a drop-off puts the student on the bus again
                if (returnPhase === 'route') next.set(student._id, 'boarded'); else next.delete(student._id);
                return next;
            });
        } catch (err) {
            fail(err, t('driver.errors.undoFailed'));
        } finally {
            setMarking(null);
        }
    };

    /** Draws the road and opens the trip on the server. Throws when the trip cannot start. */
    const drive = async (type: TripType, data: DashboardData, riders: Student[]) => {
        const gate = data.school!.location.coordinates;
        const homes = riders.filter(hasLocation).map((s) => s.location!.coordinates);
        const path = await calculateTripPath(type === 'to_home' ? [gate, ...homes] : [await deviceCoordinate(gate), ...homes, gate]);
        const { data: started } = await api.post('/driver/trip/start', { routePath: toPoints(path), tripType: type });
        if (started.resumed) return load(); // already on the road in another tab
        setSim({ index: 0, speed: null });
        setRoutePath(path);
    };

    const chooseTrip = async (type: TripType) => {
        if (!dashboardData?.bus || !dashboardData.students.length || !dashboardData.school?.location) {
            return setError(t('driver.errors.missingData'));
        }
        if (type === 'to_school' && !dashboardData.students.some(hasLocation)) return setError(t('driver.errors.noStudentsLocation'));
        setError('');
        if (today[type]?.status === 'active') return load();

        setTripType(type);
        setReturnPhase(type === 'to_home' ? 'checkin' : null);
        setShowCompleted(false);
        setRouteLoading(true);
        try {
            if (today[type]?.status === 'completed') {
                await api.post('/driver/trip/restart', { tripType: type });
                setToday((prev) => (type === 'to_school' ? { to_school: null, to_home: null } : { ...prev, to_home: null }));
            }
            const data = await fetchDay(type);
            if (type === 'to_school') await drive(type, data, data.students);
        } catch (err) {
            await load();
            fail(err, t('driver.errors.startFailed'));
        } finally {
            setRouteLoading(false);
        }
    };

    const startReturnRoute = async () => {
        const data = dashboardData!;
        const riders = data.students.filter((s) => statuses.get(s._id) === 'boarded');
        setError('');
        if (!riders.length) return setError(t('driver.errors.noBoardedStudents'));
        if (!riders.some(hasLocation)) return setError(t('driver.errors.noStudentsLocation'));

        setRouteLoading(true);
        try {
            const missing = await recordAll(data.students.filter((s) => !statuses.has(s._id)), 'no_board');
            if (missing) throw new Error('Could not record the morning absentees');
            await drive('to_home', data, riders);
            setReturnPhase('route');
        } catch (err) {
            fail(err, t('driver.errors.startFailed'));
        } finally {
            setRouteLoading(false);
        }
    };

    const endTrip = async () => {
        setError('');
        setEndingTrip(true);
        try {
            await api.post('/driver/trip/end', { tripType });
            await load();
            setSuccessMsg(t('driver.tripEndedSuccess'));
        } catch (err: any) {
            fail(err, t('driver.errors.endTripFailed'));
            // The server knows about someone this screen missed
            if (err?.response?.status === 409) await load();
        } finally {
            setEndingTrip(false);
        }
    };

    const controlSim = async (running: boolean, speed: number) => {
        const before = sim.speed;
        setError('');
        setSim((prev) => ({ ...prev, speed: running ? speed : null }));
        try {
            await api.post('/driver/trip/simulate', { running, speed });
        } catch (err) {
            setSim((prev) => ({ ...prev, speed: before }));
            fail(err, t('driver.errors.simulationFailed'));
        }
    };

    const stopOrder = useMemo(
        () => new Map((dashboardData?.students || []).map((s) => [s._id, stopIndex(routePath, s)])),
        [dashboardData, routePath]
    );

    /** Metres left to the end from each point of the route. */
    const metresLeft = useMemo(() => {
        const left = new Array<number>(routePath.length).fill(0);
        for (let i = routePath.length - 2; i >= 0; i--) left[i] = left[i + 1] + haversineMeters(...routePath[i], ...routePath[i + 1]);
        return left;
    }, [routePath]);

    const { pendingList, completedList } = useMemo(() => {
        const all = dashboardData?.students || [];
        const onRoute = returnPhase === 'route';
        // On the way home only those who boarded matter, and boarding is not the end for them
        const list = onRoute ? all.filter((s) => !['no_board', undefined].includes(statuses.get(s._id))) : all;
        const isPending = (s: Student) => (onRoute ? statuses.get(s._id) === 'boarded' : !statuses.has(s._id));
        return {
            pendingList: list.filter(isPending).sort((a, b) => stopOrder.get(a._id)! - stopOrder.get(b._id)! || 0),
            completedList: list.filter((s) => !isPending(s)),
        };
    }, [dashboardData, statuses, returnPhase, stopOrder]);

    if (!dashboardData) {
        return (
            <MainLayout>
                <Surface>
                    {loading ? <Skeleton /> : (
                        <EmptyState icon={WifiOff} title={t('common.loadFailed')}><Button onClick={load}>{t('busTracking.retry')}</Button></EmptyState>
                    )}
                </Surface>
            </MainLayout>
        );
    }

    const { bus, students } = dashboardData;
    const contacts = dashboardData.school?.emergencyContacts || [];

    const STATUS: Record<string, { label: string; tone: Tone }> = {
        boarded:      { label: t('driver.boarded'),           tone: 'good' },
        absent:       { label: t('driver.statusAbsent'),      tone: 'idle' },
        arrived_home: { label: t('driver.statusArrivedHome'), tone: 'good' },
        no_board:     { label: t('driver.statusNoBoard'),     tone: 'warn' },
        no_receiver:  { label: t('driver.statusNoReceiver'),  tone: 'bad' },
    };

    const isCheckin = returnPhase === 'checkin';
    const isRoute = returnPhase === 'route';

    const at = routePath[Math.min(sim.index, routePath.length - 1)];
    const busLocation = at ? { lat: at[0], lng: at[1] } : null;
    const progress = routePath.length > 1 ? Math.round((sim.index / (routePath.length - 1)) * 100) : 0;
    const remaining = metresLeft[sim.index] ?? 0;

    // The next stop: whoever the bus is closest to, otherwise the first one on the route
    const nearest = !at || sim.index === 0 ? undefined : pendingList
        .filter(hasLocation)
        .map((s) => ({ s, d: metresTo(s, ...at) }))
        .sort((a, b) => a.d - b.d)[0];
    const isApproaching = !!nearest && nearest.d < APPROACH_M;
    const nextStudent = isCheckin ? null : isApproaching ? nearest.s : pendingList[0] ?? null;

    const count = (...wanted: string[]) => [...statuses.values()].filter((v) => wanted.includes(v)).length;
    const boardedCount = count('boarded');
    const dropped = count('arrived_home', 'no_receiver');

    // Morning absentees do not block the return: starting the route records them as not boarding
    const awaited = isCheckin ? pendingList.filter((s) => !missedMorning(s._id)) : pendingList;
    const unresolved = awaited.length;

    const progressText = isRoute
        ? t('driver.dropOffCount', { dropped, total: pendingList.length + dropped })
        : t('driver.studentCount', { boarded: boardedCount, total: students.length });

    const board = (student: Student) => {
        // A student who missed the morning trip needs an explicit yes
        if (isCheckin && missedMorning(student._id)) setBoardingConfirmStudent(student);
        else mark(student, 'boarding');
    };

    const actionsFor = (student: Student) => (isRoute
        ? {
            main: { label: t('driver.markDroppedOff'), run: () => mark(student, 'arrived_home') },
            other: { label: t('driver.markNoReceiver'), icon: AlertOctagon, run: () => setNoReceiverTarget(student) },
        }
        : {
            main: { label: t('driver.markBoarding'), run: () => board(student) },
            // Morning absentees are resolved automatically when the route starts
            other: isCheckin && missedMorning(student._id) ? null
                : { label: t('driver.markNoBoard'), icon: UserX, run: () => mark(student, 'no_board') },
        });

    const metaOf = (s: Student) => [s.grade && t('driver.grade', { grade: s.grade }), s.studentId].filter(Boolean).join('، ');

    const tripChoice = (type: TripType) => {
        const status = today[type]?.status;
        const isCompleted = status === 'completed';
        const isActive = status === 'active';
        const Icon = isCompleted ? Check : type === 'to_school' ? School : Home;
        const key = type === 'to_school' ? 'ToSchool' : 'ToHome';
        return (
            <button
                type="button"
                onClick={() => chooseTrip(type)}
                disabled={!bus || !students.length || (isCompleted && !IS_DEMO) || loading}
                className={`group flex sm:flex-col items-center sm:items-start gap-4 sm:gap-10 p-5 sm:p-6 rounded-surface text-start transition-[transform,background-color,box-shadow] duration-200 ease-out active:scale-[0.98] disabled:active:scale-100 disabled:cursor-not-allowed ${isCompleted
                    ? 'bg-slate-100 text-slate-600 enabled:hover:bg-slate-200'
                    : 'bg-white shadow-raised hover:shadow-floating disabled:opacity-60 disabled:shadow-raised'}`}
            >
                <span className={`w-12 h-12 shrink-0 rounded-full inline-flex items-center justify-center ${isCompleted ? 'bg-slate-200' : isActive ? 'bg-amber-400 text-slate-900' : 'bg-primary-700 text-white'}`}>
                    <Icon size={24} aria-hidden />
                </span>
                <span className="flex-1 min-w-0">
                    <span className="block text-lg font-semibold">{t(isActive ? `driver.resumeTrip${key}` : `driver.trip${key}`)}</span>
                    {isCompleted && <span className="block mt-0.5 text-sm">{t(IS_DEMO ? 'driver.completedRunAgain' : 'driver.completedStatus')}</span>}
                </span>
            </button>
        );
    };

    const undoButton = (student: Student) => (
        <IconButton icon={Undo2} label={t('driver.undoFor', { name: student.name })} disabled={marking === student._id} onClick={() => undo(student)} />
    );

    const row = (student: Student, i: number) => {
        const { main, other } = actionsFor(student);
        const isMarking = marking === student._id;
        const status = isCheckin ? STATUS[statuses.get(student._id) ?? ''] : undefined;
        return (
            <li key={student._id} data-key={student._id} className={`flex items-center gap-3 ps-4 pe-2 py-2 bg-white ${isCheckin ? 'min-h-16 max-sm:min-h-[5.25rem]' : 'min-h-16'}`}>
                <span className="w-6 shrink-0 text-sm text-slate-600 tabular-nums">{i + 1}</span>
                <span className="flex-1 min-w-0">
                    <span className="block font-medium leading-snug">{student.name}</span>
                    {isCheckin && !status && missedMorning(student._id)
                        ? <Status tone="warn">{t('driver.morningAbsentBadge')}</Status>
                        : <span className="block text-sm text-slate-600 truncate">{metaOf(student)}</span>}
                </span>
                {status ? (
                    <>
                        <Status tone={status.tone}>{status.label}</Status>
                        {undoButton(student)}
                    </>
                ) : (
                    <>
                        <Button variant={isCheckin ? 'secondary' : 'ghost'} loading={isMarking} disabled={marking === 'all'} onClick={main.run}>{main.label}</Button>
                        {other && <IconButton icon={other.icon} label={other.label} disabled={isMarking || marking === 'all'} onClick={other.run} />}
                    </>
                )}
            </li>
        );
    };

    const studentList = students.length === 0
        ? <EmptyState icon={Users} title={t('driver.noStudents')} />
        : (
            <>
                <div className="flex items-baseline justify-between gap-3 px-4 pt-4 pb-2">
                    <h2 className="font-medium">{t('driver.studentList')}</h2>
                    <span className="text-sm text-slate-600 tabular-nums">{progressText}</span>
                </div>
                {isCheckin && unresolved > 1 && (
                    <div className="px-4 pb-3">
                        <Button className="w-full" variant="secondary" icon={Check} loading={marking === 'all'} onClick={() => boardRest(awaited)}>{t('driver.boardRest', { count: unresolved })}</Button>
                    </div>
                )}
                <ul ref={listRef} className="relative divide-y divide-slate-100">
                    {/* At check-in every student keeps their place, so the next name is where the thumb already is */}
                    {isCheckin
                        ? students.map(row)
                        : pendingList.filter((s) => s !== nextStudent).map((s, i) => row(s, i + 1))}
                </ul>
                {!isCheckin && completedList.length > 0 && (
                    <div className="border-t border-slate-200">
                        <button
                            type="button"
                            aria-expanded={showCompleted}
                            onClick={() => setShowCompleted(!showCompleted)}
                            className="w-full flex items-center justify-between min-h-12 px-4 text-sm text-slate-700 transition-colors duration-150 hover:bg-slate-50 focus-visible:-outline-offset-2"
                        >
                            {t('driver.completedCount', { count: completedList.length })}
                            <ChevronDown size={18} aria-hidden className={`transition-transform duration-200 ease-out ${showCompleted ? 'rotate-180' : ''}`} />
                        </button>
                        {showCompleted && (
                            <ul className="divide-y divide-slate-100 border-t border-slate-100">
                                {completedList.map((s) => {
                                    const status = STATUS[statuses.get(s._id)!];
                                    return (
                                        <li key={s._id} className="flex items-center gap-3 ps-4 pe-2 min-h-14">
                                            <span className="flex-1 min-w-0 truncate">{s.name}</span>
                                            {status && <Status tone={status.tone}>{status.label}</Status>}
                                            {undoButton(s)}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                )}
            </>
        );

    const nextActions = nextStudent && actionsFor(nextStudent);
    const hint = unresolved > 0 && <span id="unresolved-hint" className={`text-sm text-slate-600 ${isCheckin ? '' : 'max-lg:hidden'}`}>{t('driver.unresolved', { count: unresolved })}</span>;
    const hintId = unresolved > 0 ? 'unresolved-hint' : undefined;

    return (
        <MainLayout>
            {!tripType ? (
                <div className="w-full max-w-2xl mx-auto flex-1 flex flex-col justify-center pb-24">
                    <h1 className="text-2xl font-semibold">{t('driver.welcomeTitle', { name: user?.name || '' })}</h1>
                    <p className="mt-1 text-slate-600">{bus ? t('driver.busNumber', { id: bus.busId }) : t('driver.noBus')}</p>
                    {error && <Alert className="mt-5">{error}</Alert>}
                    {bus && !students.length && <Alert tone="info" className="mt-5">{t('driver.noStudents')}</Alert>}
                    <div className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-4">
                        {tripChoice('to_school')}
                        {tripChoice('to_home')}
                    </div>
                </div>
            ) : (
                <div className="flex-1 flex flex-col pb-20">
                    <PageHeader
                        title={isCheckin ? t('driver.phaseCheckin') : t(tripType === 'to_school' ? 'driver.tripToSchool' : 'driver.tripToHome')}
                        subtitle={[
                            bus && t('driver.busNumber', { id: bus.busId }),
                            !isCheckin && remaining > 0 && t('driver.remainingTime', { duration: Math.ceil(remaining / 1000 / BUS_KMH * 60), distance: (remaining / 1000).toFixed(1) }),
                        ].filter(Boolean).join('، ')}
                    >
                        {hint}
                        {isCheckin ? (
                            <Button icon={Navigation2} loading={routeLoading} onClick={startReturnRoute} disabled={unresolved > 0} aria-describedby={hintId}>
                                {t('driver.startRoute')}
                            </Button>
                        ) : (
                            <Button variant="danger" className={unresolved > 0 ? 'max-lg:hidden' : ''} onClick={endTrip} loading={endingTrip} disabled={unresolved > 0 || !isDriving} aria-describedby={hintId}>
                                {t('driver.endTrip')}
                            </Button>
                        )}
                    </PageHeader>

                    {error && <Alert className="mb-4">{error}</Alert>}

                    {isCheckin ? (
                        <Surface className="w-full max-w-2xl overflow-hidden">
                            {studentList}
                        </Surface>
                    ) : (
                        <div className="flex-1 grid gap-4 lg:gap-6 content-start lg:content-stretch lg:grid-cols-[24rem_minmax(0,1fr)]">
                            {/* Phones: the next stop comes first, then the map, then the full list */}
                            <div className="contents lg:block lg:space-y-4 min-w-0">
                                {nextStudent && nextActions?.other && (
                                    <Surface className={`p-5 transition-colors duration-300 ${isApproaching ? 'bg-amber-50' : ''}`}>
                                        <Status tone={isApproaching ? 'warn' : 'good'}>{t(isApproaching ? 'parent.busApproaching' : 'driver.nextStop')}</Status>
                                        <h2 key={nextStudent._id} className="mt-1 text-xl font-semibold leading-snug animate-pop">{nextStudent.name}</h2>
                                        <p className="mt-0.5 text-sm text-slate-600">{metaOf(nextStudent)}</p>
                                        <div className="mt-4 grid grid-cols-2 gap-2">
                                            <Button className="min-h-14 px-2" loading={marking === nextStudent._id} onClick={nextActions.main.run}>{nextActions.main.label}</Button>
                                            <Button className="min-h-14 px-2" variant="secondary" disabled={marking === nextStudent._id} onClick={nextActions.other.run}>{nextActions.other.label}</Button>
                                        </div>
                                    </Surface>
                                )}

                                {isDriving && (
                                    <TripSimulator
                                        progress={progress}
                                        speed={sim.speed}
                                        scannedName={students.find((s) => s._id === scannedId)?.name ?? null}
                                        onControl={controlSim}
                                    />
                                )}

                                <Surface className="overflow-hidden max-lg:order-last">{studentList}</Surface>
                            </div>

                            <div className="relative h-[38dvh] min-h-64 lg:h-auto lg:min-h-96 lg:max-h-[calc(100dvh-10rem)] lg:sticky lg:top-20 rounded-surface overflow-hidden shadow-raised">
                                <SharedBusMap
                                    routePath={toPoints(routePath)}
                                    school={dashboardData.school}
                                    students={pendingList}
                                    busLocation={busLocation}
                                    routeLoading={routeLoading}
                                    glideMs={1500}
                                />
                            </div>
                        </div>
                    )}
                </div>
            )}

            {successMsg && <Toast onClose={() => setSuccessMsg('')}>{successMsg}</Toast>}

            {showContacts && <DriverContactsModal contacts={contacts} onClose={() => setShowContacts(false)} />}

            {noReceiverTarget && (
                <NoReceiverModal
                    student={noReceiverTarget}
                    parentPhone={noReceiverTarget.parentId?.phone || undefined}
                    parentName={noReceiverTarget.parentId?.name || undefined}
                    schoolContacts={contacts}
                    onConfirm={() => {
                        mark(noReceiverTarget, 'no_receiver');
                        setNoReceiverTarget(null);
                    }}
                    onClose={() => setNoReceiverTarget(null)}
                />
            )}

            {boardingConfirmStudent && (
                <ConfirmDialog
                    title={boardingConfirmStudent.name}
                    message={t('driver.confirmBoardingMorningAbsent')}
                    confirmLabel={t('common.confirm')}
                    onConfirm={() => {
                        mark(boardingConfirmStudent, 'boarding');
                        setBoardingConfirmStudent(null);
                    }}
                    onClose={() => setBoardingConfirmStudent(null)}
                />
            )}

            {/* Always in reach of a thumb */}
            <div className="fixed inset-x-0 bottom-0 z-[1000] bg-white border-t border-slate-200 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
                <div className="max-w-md mx-auto grid grid-cols-2 gap-2">
                    <Button variant="secondary" icon={Phone} onClick={() => setShowContacts(true)}>{t('driver.contactSchool')}</Button>
                    <a href="tel:911" className={buttonClass('danger')}><PhoneCall size={18} aria-hidden />{t('driver.callEmergency')}</a>
                </div>
            </div>
        </MainLayout>
    );
};

export default DriverDashboard;

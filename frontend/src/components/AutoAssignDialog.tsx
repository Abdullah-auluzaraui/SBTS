import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleMarker, MapContainer, Marker, Polyline, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Loader2 } from 'lucide-react';
import api from '../services/apiService';
import { IApiBus } from '../types/api';
import { PAGE_DRAGGING, QuietTiles, RIYADH, ROUTE_COLOR, schoolIcon } from './maps/pins';
import { Alert, Button, Dialog } from './ui';

interface Preview {
    totalEligible: number;
    assignedCount: number;
    unassigned: Array<{ _id: string; name: string }>;
    assignments: Array<{
        bus: IApiBus;
        students: Array<{ _id: string; name: string; location: { coordinates: [number, number] } }>;
        route?: { duration: number; distance: number; polyline: [number, number][] };
    }>;
    school: { lat: number; lng: number; name?: string } | null;
}

const FitTo: React.FC<{ points: [number, number][] }> = ({ points }) => {
    const map = useMap();
    useEffect(() => {
        if (points.length > 1) map.fitBounds(L.latLngBounds(points), { animate: false, padding: [40, 40] });
    }, [map, points]);
    return null;
};

/** Shows the proposed split first; nothing is saved until it is confirmed. */
const AutoAssignDialog: React.FC<{ onClose: () => void; onApplied: () => void }> = ({ onClose, onApplied }) => {
    const { t } = useTranslation();
    const [preview, setPreview] = useState<Preview | null>(null);
    const [error, setError] = useState('');
    const [applying, setApplying] = useState(false);
    const [focus, setFocus] = useState(0);

    useEffect(() => {
        api.post('/buses/auto-assign', { confirm: false })
            .then(({ data }) => setPreview(data))
            .catch((err) => setError(err.response?.data?.message || t('busManagement.errors.preview')));
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const handleApply = async () => {
        setApplying(true);
        setError('');
        try {
            await api.post('/buses/auto-assign', { confirm: true });
            onApplied();
        } catch (err: any) {
            setError(err.response?.data?.message || t('busManagement.errors.apply'));
            setApplying(false);
        }
    };

    const points = React.useMemo(() => (preview?.assignments ?? []).flatMap((a) => a.students.map((s): [number, number] => [s.location.coordinates[1], s.location.coordinates[0]]))
        .concat(preview?.school ? [[preview.school.lat, preview.school.lng]] : []), [preview]);

    // The chosen bus is drawn last so its line sits on top
    const drawn = (preview?.assignments ?? []).map((a, i) => ({ ...a, i })).sort((a, b) => Number(a.i === focus) - Number(b.i === focus));

    return (
        <Dialog
            size={preview ? 'xl' : 'md'}
            flush
            title={t('busManagement.autoAssignTitle')}
            description={preview ? t('busManagement.autoAssignNote') : undefined}
            onClose={onClose}
            busy={applying}
            footer={preview && (
                <>
                    <Button variant="secondary" onClick={onClose} disabled={applying}>{t('common.cancel')}</Button>
                    <Button onClick={handleApply} loading={applying}>{t('busManagement.confirmAssign')}</Button>
                </>
            )}
        >
            {error && <Alert className="mx-5 mb-5">{error}</Alert>}

            {!preview && !error && (
                <div role="status" className="flex flex-col items-center gap-3 py-16 text-slate-700">
                    <Loader2 size={28} className="text-primary-700 animate-spin" aria-hidden />
                    {t('busManagement.calculating')}
                </div>
            )}

            {preview && (
                <div className="grid lg:grid-cols-[20rem_minmax(0,1fr)] border-t border-slate-100">
                    <div className="relative z-0 h-64 lg:h-[30rem] lg:order-last">
                        <MapContainer center={preview.school ? [preview.school.lat, preview.school.lng] : RIYADH} zoom={12} dragging={PAGE_DRAGGING} className="w-full h-full">
                            <QuietTiles />
                            <FitTo points={points} />
                            {drawn.map(({ bus, students, route, i }) => {
                                const on = i === focus;
                                return (
                                    <React.Fragment key={`${bus._id}-${on}`}>
                                        {route?.polyline && <Polyline positions={route.polyline} pathOptions={{ color: on ? ROUTE_COLOR : '#94a3b8', weight: on ? 5 : 3, opacity: on ? 0.9 : 0.6 }} interactive={false} />}
                                        {students.map((s) => (
                                            <CircleMarker key={s._id} center={[s.location.coordinates[1], s.location.coordinates[0]]} radius={on ? 7 : 5} pathOptions={{ color: '#fff', weight: 2, fillColor: on ? ROUTE_COLOR : '#94a3b8', fillOpacity: 1 }}>
                                                <Tooltip direction="top">{s.name}، {bus.busId}</Tooltip>
                                            </CircleMarker>
                                        ))}
                                    </React.Fragment>
                                );
                            })}
                            {preview.school && <Marker position={[preview.school.lat, preview.school.lng]} icon={schoolIcon} alt={preview.school.name || t('fleetMap.school')} />}
                        </MapContainer>
                    </div>

                    <div className="lg:max-h-[30rem] overflow-y-auto">
                        <p className="px-5 py-3 text-sm text-slate-600">
                            {t('busManagement.assignSummary', { assigned: preview.assignedCount, total: preview.totalEligible })}
                        </p>
                        <ul className="divide-y divide-slate-100 border-t border-slate-100">
                            {preview.assignments.map((a, i) => (
                                <li key={a.bus._id}>
                                    <button
                                        type="button"
                                        aria-expanded={i === focus}
                                        onClick={() => setFocus(i)}
                                        className={`w-full px-5 py-3 text-start transition-colors duration-150 focus-visible:-outline-offset-2 ${i === focus ? 'bg-primary-50' : 'hover:bg-slate-50'}`}
                                    >
                                        <span className="flex items-baseline justify-between gap-3">
                                            <span className="font-medium">{a.bus.busId}</span>
                                            <bdi dir="ltr" className="text-sm text-slate-600 tabular-nums">{a.students.length} / {a.bus.capacity}</bdi>
                                        </span>
                                        {a.route && (
                                            <span className="block text-sm text-slate-600">
                                                {t('busManagement.durationMin', { duration: a.route.duration })}، {t('fleetMap.distanceKm', { distance: a.route.distance })}
                                            </span>
                                        )}
                                        {i === focus && a.students.length > 0 && <span className="block mt-1.5 text-sm leading-relaxed text-slate-700">{a.students.map((s) => s.name).join('، ')}</span>}
                                    </button>
                                </li>
                            ))}
                        </ul>
                        {preview.unassigned.length > 0 && (
                            <Alert tone="warning" className="m-4">
                                <p className="font-medium">{t('busManagement.unassignedStudents')} ({preview.unassigned.length})</p>
                                <p>{preview.unassigned.map((s) => s.name).join('، ')}</p>
                            </Alert>
                        )}
                    </div>
                </div>
            )}
        </Dialog>
    );
};

export default AutoAssignDialog;

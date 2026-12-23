import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, Phone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/apiService';
import PickOnMap from '../components/maps/PickOnMap';
import { schoolIcon } from '../components/maps/pins';
import SchoolContactsManager from '../components/SchoolContactsManager';
import { Alert, Button, EmptyState, PageHeader, Skeleton, StatStrip, Surface } from '../components/ui';
import { IApiBus, IApiStudent } from '../types/api';

interface SchoolInfo {
    name: string;
    location?: { coordinates?: [number, number] } | null; // [lng, lat]
    emergencyContacts?: Array<{ name: string; phone: string }>;
}

const AdminDashboard: React.FC = () => {
    const { user } = useAuth();
    const { t } = useTranslation();
    const [buses, setBuses] = useState<IApiBus[]>([]);
    const [students, setStudents] = useState<IApiStudent[]>([]);
    const [counts, setCounts] = useState({ drivers: 0, attendance: 0 });
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [school, setSchool] = useState<SchoolInfo | null>(null);
    const [dialog, setDialog] = useState<'location' | 'contacts' | null>(null);

    const fetchSchool = async () => {
        try {
            const { data } = await api.get('/admin/school');
            setSchool(data.school);
        } catch (err: unknown) { console.error(err); }
    };

    useEffect(() => {
        fetchSchool();
        Promise.all([api.get('/buses'), api.get('/students'), api.get('/attendance?limit=1'), api.get('/users/drivers')])
            .then(([busRes, studentRes, attendanceRes, driverRes]) => {
                setBuses(busRes.data.buses || []);
                setStudents(studentRes.data.students || []);
                setCounts({ drivers: driverRes.data.drivers?.length || 0, attendance: attendanceRes.data.pagination?.total || 0 });
            })
            .catch((err) => { console.error(err); setFailed(true); })
            .finally(() => setLoading(false));
    }, []);

    const located = !!school?.location?.coordinates && school.location.coordinates[0] !== 0;
    const contactsCount = school?.emergencyContacts?.length || 0;

    return (
        <>
            <PageHeader title={school?.name || user?.name} />

            {failed && <Alert className="mb-4">{t('common.loadFailed')}</Alert>}

            {school && !located && (
                <Alert tone="warning" className="mb-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <span>
                            <span className="block font-medium">{t('admin.schoolLocationNotSet')}</span>
                            {t('admin.schoolLocationSetHint')}
                        </span>
                        <Button onClick={() => setDialog('location')}>{t('admin.setLocation')}</Button>
                    </div>
                </Alert>
            )}

            <StatStrip
                loading={loading}
                items={[
                    { label: t('admin.statStudents'), value: students.length, to: '/admin/students' },
                    { label: t('admin.statBuses'), value: buses.length, to: '/admin/buses' },
                    { label: t('admin.statDrivers'), value: counts.drivers, to: '/admin/drivers' },
                    { label: t('admin.statAttendance'), value: counts.attendance, to: '/admin/attendance' },
                ]}
            />

            <div className="mt-4 lg:mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <Surface>
                    <h2 className="px-5 pt-5 pb-2 font-medium">{t('admin.occupancy')}</h2>
                    {loading ? <Skeleton rows={4} /> : buses.length === 0 ? <EmptyState icon={MapPin} title={t('busManagement.noBuses')} /> : (
                        <ul className="pb-3">
                            {buses.map((bus) => {
                                const riders = students.filter((s) => s.assignedBus === bus.busId).length;
                                const full = riders >= bus.capacity;
                                return (
                                    <li key={bus._id} className="px-5 py-3">
                                        <div className="flex items-baseline justify-between gap-4 text-sm">
                                            <span className="min-w-0 truncate">
                                                <span className="font-medium" dir="ltr">{bus.busId}</span>
                                                <span className="ms-3 text-slate-600">{bus.driver?.name || t('fleetMap.noDriver')}</span>
                                            </span>
                                            <span className="shrink-0 tabular-nums text-slate-600">
                                                {full && <span className="me-2 text-amber-900">{t('admin.busFull')}</span>}
                                                <bdi dir="ltr">{riders} / {bus.capacity}</bdi>
                                            </span>
                                        </div>
                                        <div className="mt-2 h-1.5 rounded-full bg-slate-200 overflow-hidden" aria-hidden>
                                            <div className={`h-full rounded-full ${full ? 'bg-amber-400' : 'bg-primary-700'}`} style={{ width: `${Math.min(100, (riders / bus.capacity) * 100)}%` }} />
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </Surface>

                <Surface className="divide-y divide-slate-100">
                    {[
                        { icon: MapPin, title: t('schoolLocationPicker.school'), value: t(located ? 'parent.homeSet' : 'parent.homeNotSet'), open: 'location' as const },
                        { icon: Phone, title: t('admin.emergencyTitle'), value: contactsCount ? t('admin.contactCount', { count: contactsCount }) : t('admin.noEmergency'), open: 'contacts' as const },
                    ].map(({ icon: Icon, title, value, open }) => (
                        <div key={open} className="flex items-center gap-3 ps-5 pe-2 py-3 min-h-[4.5rem]">
                            <Icon size={20} className="shrink-0 text-slate-600" aria-hidden />
                            <div className="flex-1 min-w-0">
                                <p className="font-medium">{title}</p>
                                <p className="text-sm text-slate-600">{value}</p>
                            </div>
                            <Button variant="ghost" className="text-primary-800" aria-label={`${t('common.edit')}، ${title}`} disabled={!school} onClick={() => setDialog(open)}>{t('common.edit')}</Button>
                        </div>
                    ))}
                </Surface>
            </div>

            {dialog === 'location' && (
                <PickOnMap
                    title={t('schoolLocationPicker.title')}
                    icon={schoolIcon}
                    initial={school?.location?.coordinates}
                    saveLabel={t('schoolLocationPicker.saveLocation')}
                    save={(pos) => api.put('/admin/school/location', pos)}
                    onSaved={() => { setDialog(null); fetchSchool(); }}
                    onClose={() => setDialog(null)}
                />
            )}

            {dialog === 'contacts' && (
                <SchoolContactsManager
                    onClose={() => setDialog(null)}
                    onSaved={(contacts) => setSchool((prev) => (prev ? { ...prev, emergencyContacts: contacts } : null))}
                />
            )}
        </>
    );
};

export default AdminDashboard;

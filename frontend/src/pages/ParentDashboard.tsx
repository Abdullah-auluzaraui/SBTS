import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bus, LucideIcon, MapPin, Phone, UserPlus, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/apiService';
import MainLayout from '../components/MainLayout';
import AddChildDialog from '../components/AddChildDialog';
import DriverContactsModal from '../components/DriverContactsModal';
import LiveBus from '../components/maps/LiveBus';
import PickOnMap from '../components/maps/PickOnMap';
import { homeIcon } from '../components/maps/pins';
import { Alert, Button, buttonClass, EmptyState, PageHeader, Segmented, Skeleton, Status, Surface, Toast, Tone } from '../components/ui';

interface Student {
    _id: string;
    name: string;
    linkStatus?: 'UNLINKED' | 'LINKED';
    studentId?: string | null;
    location?: { coordinates: [number, number] } | null;
    assignedBus?: {
        _id: string;
        busId: string;
        driver?: { name: string; phone?: string | null } | null;
    } | null;
    latestEvent?: string;
    school?: { emergencyContacts?: Array<{ name: string; phone: string }> } | null;
}

const STATUS: Record<string, { key: string; tone: Tone }> = {
    boarding:     { key: 'on_bus',         tone: 'good' },
    exit:         { key: 'arrived_school', tone: 'good' },
    arrived_home: { key: 'at_home',        tone: 'good' },
    no_board:     { key: 'did_not_board',  tone: 'warn' },
    no_receiver:  { key: 'no_receiver',    tone: 'bad' },
};

const DAY_MS = 24 * 60 * 60 * 1000;

const InfoRow: React.FC<{ icon: LucideIcon; label: string; value: React.ReactNode; children?: React.ReactNode }> = ({ icon: Icon, label, value, children }) => (
    <div className="flex items-center gap-3 ps-5 pe-2 min-h-16 py-2">
        <Icon size={20} className="shrink-0 text-slate-600" aria-hidden />
        <div className="flex-1 min-w-0">
            <p className="text-sm text-slate-600">{label}</p>
            <p className="font-medium leading-snug">{value}</p>
        </div>
        {children}
    </div>
);

const ParentDashboard: React.FC = () => {
    const { user } = useAuth();
    const { t, i18n } = useTranslation();
    const [students, setStudents] = useState<Student[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const [selectedId, setSelectedId] = useState('');
    const [deletionAt, setDeletionAt] = useState<string | null>(null);
    const [adding, setAdding] = useState(false);
    const [pickingHome, setPickingHome] = useState(false);
    const [showContacts, setShowContacts] = useState(false);
    const [toast, setToast] = useState('');

    const fetchStudents = async () => {
        try {
            const { data } = await api.get('/parents/students');
            setStudents(data.students);
            setDeletionAt(data.account?.deletionScheduledAt || null);
            setLoadError(false);
        } catch (err: unknown) {
            console.error('Failed to fetch students:', err);
            setLoadError(true);
        } finally {
            setLoading(false);
            setRefreshKey((k) => k + 1);
        }
    };

    useEffect(() => { fetchStudents(); }, []);

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(''), 4000);
        return () => clearTimeout(timer);
    }, [toast]);

    const student = students.find((s) => s._id === selectedId) ?? students[0];
    const unlinked = student?.linkStatus === 'UNLINKED';
    const bus = student?.assignedBus;
    const status = STATUS[student?.latestEvent ?? ''] ?? { key: bus ? 'waiting_bus' : 'not_assigned', tone: 'idle' as Tone };
    const homeSet = !!student?.location?.coordinates && student.location.coordinates[0] !== 0;

    const daysLeft = deletionAt ? Math.ceil((new Date(deletionAt).getTime() - Date.now()) / DAY_MS) : 0;
    const deletionDate = deletionAt
        ? new Date(deletionAt).toLocaleDateString(i18n.language?.startsWith('ar') ? 'ar-u-nu-latn' : 'en', { year: 'numeric', month: 'long', day: 'numeric' })
        : '';

    const addButton = <Button variant="secondary" icon={UserPlus} onClick={() => setAdding(true)}>{t('parent.addStudent')}</Button>;
    // Rarely needed once a child is linked: an icon on phones leaves the first screen to the bus
    const addAnother = <Button variant="secondary" icon={UserPlus} onClick={() => setAdding(true)}><span className="max-sm:sr-only">{t('parent.addStudent')}</span></Button>;

    return (
        <MainLayout onRefreshRequired={fetchStudents}>
            <PageHeader title={t('parent.welcome', { name: user?.name })}>{students.length > 0 && addAnother}</PageHeader>

            {deletionAt && (
                <Alert className="mb-4">
                    <p className="font-medium">{t('parent.deletionScheduledTitle')}</p>
                    <p>
                        {daysLeft <= 0
                            ? t('parent.deletionScheduledToday', { date: deletionDate })
                            : t('parent.deletionScheduledMessage', { count: daysLeft, days: daysLeft, date: deletionDate })}
                        {' '}{t('parent.deletionCancelHint')}
                    </p>
                </Alert>
            )}

            {loadError && (
                <Alert className="mb-4">
                    <div className="flex items-center justify-between gap-3">
                        {t('common.loadFailed')}
                        <Button variant="secondary" onClick={fetchStudents}>{t('busTracking.retry')}</Button>
                    </div>
                </Alert>
            )}

            {students.length > 1 && (
                <Segmented
                    className="mb-4 lg:max-w-2xl"
                    label={t('parent.registeredStudents')}
                    value={student._id}
                    onChange={setSelectedId}
                    options={students.map((s) => ({ value: s._id, label: s.name }))}
                />
            )}

            {loading ? (
                <Surface><Skeleton /></Surface>
            ) : !student ? (
                !loadError && <Surface><EmptyState icon={Users} title={t('parent.noStudentsLinked')}>{addButton}</EmptyState></Surface>
            ) : unlinked ? (
                <Surface className="w-full max-w-2xl p-5">
                    <Status tone="bad">{t('parent.ghostBadge')}</Status>
                    <h2 className="mt-1 text-xl font-semibold">{student.name}</h2>
                    <p className="mt-2 mb-4 text-sm text-slate-600 leading-relaxed">{t('parent.unlinkContactAdmin')}</p>
                    <Button icon={Phone} onClick={() => setShowContacts(true)}>{t('parent.contactAdmin')}</Button>
                </Surface>
            ) : (
                <div className={`flex-1 grid content-start gap-4 lg:gap-6 ${bus ? 'lg:content-stretch lg:grid-cols-[22rem_minmax(0,1fr)]' : 'max-w-2xl'}`}>
                    {/* Phones: status, live map, then details. Large screens: status and details beside the map. */}
                    <div className="contents lg:block lg:space-y-4">
                        <Surface className="p-5">
                            <h2 className="text-slate-600">{student.name}</h2>
                            <p role="status" key={status.key} className="mt-1 flex items-center gap-2.5 text-2xl font-semibold leading-snug animate-pop">
                                <Status tone={status.tone} className="!gap-3 !text-2xl !text-slate-900">{t(`status.${status.key}`)}</Status>
                            </p>
                        </Surface>
                        <Surface className="max-lg:order-last divide-y divide-slate-100">
                            {bus && (
                                <InfoRow icon={Bus} label={t('parent.driver')} value={<>{bus.driver?.name} <bdi className="whitespace-nowrap font-normal text-slate-600">{bus.busId}</bdi></>}>
                                    {bus.driver && (bus.driver.phone
                                        ? <a href={`tel:${bus.driver.phone}`} className={buttonClass('ghost', 'text-primary-800')}><Phone size={18} aria-hidden />{t('parent.call')}</a>
                                        : <span className="pe-3 text-sm text-slate-600">{t('parent.noPhone')}</span>)}
                                </InfoRow>
                            )}
                            <InfoRow icon={MapPin} label={t('parent.homeLocation')} value={t(homeSet ? 'parent.homeSet' : 'parent.homeNotSet')}>
                                <Button variant="ghost" className="text-primary-800" aria-label={`${t(homeSet ? 'common.edit' : 'admin.setLocation')}، ${t('parent.homeLocation')}`} onClick={() => setPickingHome(true)}>
                                    {t(homeSet ? 'common.edit' : 'admin.setLocation')}
                                </Button>
                            </InfoRow>
                        </Surface>
                    </div>

                    {bus && (
                        <section aria-label={t('busTracking.title')} className="relative h-[55dvh] min-h-80 lg:h-auto lg:min-h-[32rem] rounded-surface overflow-hidden shadow-raised">
                            <LiveBus key={bus._id} busId={bus._id} busName={bus.busId} refreshKey={refreshKey} />
                        </section>
                    )}
                </div>
            )}

            {adding && (
                <AddChildDialog
                    onClose={() => setAdding(false)}
                    onLinked={(name) => {
                        setAdding(false);
                        setToast(t('parent.linkedSuccess', { name }));
                        fetchStudents();
                    }}
                />
            )}

            {pickingHome && student && (
                <PickOnMap
                    title={t('locationPicker.title', { name: student.name })}
                    icon={homeIcon}
                    initial={student.location?.coordinates}
                    autoLocate
                    saveLabel={t('locationPicker.saveLocation')}
                    save={(pos) => api.put(`/parents/students/${student._id}/location`, pos)}
                    onSaved={() => { setPickingHome(false); fetchStudents(); }}
                    onClose={() => setPickingHome(false)}
                />
            )}

            {showContacts && <DriverContactsModal contacts={student?.school?.emergencyContacts || []} onClose={() => setShowContacts(false)} />}
            {toast && <Toast onClose={() => setToast('')}>{toast}</Toast>}
        </MainLayout>
    );
};

export default ParentDashboard;

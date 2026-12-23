import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bus, Pencil, Plus, Sparkles, Users } from 'lucide-react';
import api from '../../services/apiService';
import AssignStudentsDialog from '../../components/AssignStudentsDialog';
import AutoAssignDialog from '../../components/AutoAssignDialog';
import { IApiBus, IApiDriver, IApiStudent } from '../../types/api';
import { getErrorMessage } from '../../utils/errorUtils';
import { Alert, Button, Column, ConfirmDialog, DataTable, Dialog, EmptyState, Field, IconButton, PageHeader, SelectField, Skeleton, Status, Surface, Switch, Toast } from '../../components/ui';

const EMPTY = { busId: '', capacity: '', driver: '' };

const BusManagement: React.FC = () => {
    const { t } = useTranslation();
    const [buses, setBuses] = useState<IApiBus[]>([]);
    const [drivers, setDrivers] = useState<IApiDriver[]>([]);
    const [students, setStudents] = useState<IApiStudent[]>([]);
    const [loading, setLoading] = useState(true);
    const [showAll, setShowAll] = useState(false);
    const [toast, setToast] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

    const [dialog, setDialog] = useState<'add' | IApiBus | null>(null);
    const [form, setForm] = useState(EMPTY);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const editing = dialog !== 'add' ? dialog : null;

    const [assigning, setAssigning] = useState<IApiBus | null>(null);
    const [autoAssign, setAutoAssign] = useState(false);
    const [toggling, setToggling] = useState<IApiBus | null>(null);
    const [toggleBusy, setToggleBusy] = useState(false);

    const fetchAll = useCallback(async () => {
        try {
            const [busRes, driverRes, studentsRes] = await Promise.all([
                api.get(showAll ? '/buses?all=true' : '/buses'),
                api.get('/buses/drivers'),
                api.get('/students'),
            ]);
            setBuses(busRes.data.buses);
            setDrivers(driverRes.data.drivers);
            setStudents(studentsRes.data.students);
        } catch (err: unknown) {
            setToast({ tone: 'error', text: getErrorMessage(err) });
        } finally { setLoading(false); }
    }, [showAll]);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(null), 4000);
        return () => clearTimeout(timer);
    }, [toast]);

    const open = (target: 'add' | IApiBus) => {
        setForm(target === 'add' ? EMPTY : { busId: target.busId, capacity: String(target.capacity), driver: target.driver?._id || '' });
        setError('');
        setDialog(target);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSaving(true);
        try {
            const payload = { capacity: parseInt(form.capacity), driver: form.driver || null };
            if (editing) await api.put(`/buses/${editing._id}`, payload);
            else await api.post('/buses', { busId: form.busId, ...payload });
            setDialog(null);
            fetchAll();
        } catch (err: any) {
            setError(err.response?.data?.message || t('busManagement.errors.save'));
        } finally { setSaving(false); }
    };

    const handleToggle = async () => {
        if (!toggling) return;
        setToggleBusy(true);
        try {
            await api.patch(`/buses/${toggling._id}/status`);
            await fetchAll();
        } catch (err: unknown) {
            setToast({ tone: 'error', text: getErrorMessage(err) });
        } finally {
            setToggleBusy(false);
            setToggling(null);
        }
    };

    const columns: Column<IApiBus>[] = [
        { key: 'busId', header: t('busManagement.busId'), main: true, cell: (b) => <bdi dir="ltr">{b.busId}</bdi> },
        { key: 'driver', header: t('busManagement.driverCol'), cell: (b) => b.driver?.name || <Status tone="warn">{t('common.notAssigned')}</Status> },
        {
            key: 'students', header: t('busManagement.linkedStudents'),
            cell: (b) => (
                <Button variant="ghost" icon={Users} className="-ms-4 max-md:me-[-1rem] text-primary-800" title={t('busManagement.assignStudents', { busId: b.busId })} onClick={() => setAssigning(b)}>
                    <span className="sr-only">{t('busManagement.assignStudents', { busId: b.busId })}</span>
                    <bdi dir="ltr" className="tabular-nums">{students.filter((s) => s.assignedBus === b.busId).length} / {b.capacity}</bdi>
                </Button>
            ),
        },
        {
            key: 'status', header: t('common.status'),
            cell: (b) => (
                <Switch
                    checked={b.isActive}
                    onChange={() => setToggling(b)}
                    label={`${t(b.isActive ? 'busManagement.disableBus' : 'busManagement.enableBus')} ${b.busId}`}
                    text={t(b.isActive ? 'superadmin.schoolActive' : 'busManagement.disabled')}
                />
            ),
        },
        { key: 'actions', header: t('common.actions'), actions: true, cell: (b) => b.isActive && <IconButton icon={Pencil} label={`${t('common.edit')} ${b.busId}`} onClick={() => open(b)} /> },
    ];

    return (
        <>
            <PageHeader title={t('busManagement.title')}>
                <Switch checked={showAll} onChange={() => setShowAll(!showAll)} label={t('busManagement.showDisabled')} text={t('busManagement.showDisabled')} />
                <Button variant="secondary" icon={Sparkles} onClick={() => setAutoAssign(true)}>{t('busManagement.autoAssign')}</Button>
                <Button icon={Plus} onClick={() => open('add')}>{t('busManagement.addBus')}</Button>
            </PageHeader>

            <Surface className="overflow-hidden">
                {loading ? <Skeleton /> : buses.length === 0
                    ? <EmptyState icon={Bus} title={t('busManagement.noBuses')} />
                    : <DataTable rows={buses} columns={columns} rowKey={(b) => b._id} label={t('busManagement.title')} dimmed={(b) => !b.isActive} />}
            </Surface>

            {dialog && (
                <Dialog
                    title={t(editing ? 'busManagement.editBus' : 'busManagement.addNewBus')}
                    description={editing && <bdi dir="ltr">{editing.busId}</bdi>}
                    onClose={() => setDialog(null)}
                    busy={saving}
                    footer={<Button type="submit" form="bus-form" loading={saving}>{t(editing ? 'common.save' : 'busManagement.save')}</Button>}
                >
                    <form id="bus-form" onSubmit={handleSubmit} className="space-y-4">
                        {!editing && <Field label={t('busManagement.busId')} required dir="ltr" placeholder="BUS-001" value={form.busId} onChange={(e) => setForm({ ...form, busId: e.target.value })} />}
                        <Field label={t('busManagement.capacity')} type="number" required min="1" max="100" dir="ltr" placeholder="40" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} />
                        <SelectField label={t('busManagement.driver')} hint={drivers.length === 0 ? t('busManagement.noActiveDrivers') : undefined} value={form.driver} onChange={(e) => setForm({ ...form, driver: e.target.value })}>
                            <option value="">{t('busManagement.noDriver')}</option>
                            {drivers.map((d) => <option key={d._id} value={d._id}>{d.name} ({d.username})</option>)}
                        </SelectField>
                        {error && <Alert>{error}</Alert>}
                    </form>
                </Dialog>
            )}

            {assigning && (
                <AssignStudentsDialog
                    bus={assigning}
                    students={students}
                    onClose={() => setAssigning(null)}
                    onSaved={(message, done) => {
                        fetchAll();
                        if (!done) return;
                        setAssigning(null);
                        setToast({ tone: 'success', text: message });
                    }}
                />
            )}

            {autoAssign && (
                <AutoAssignDialog
                    onClose={() => setAutoAssign(false)}
                    onApplied={() => {
                        setAutoAssign(false);
                        setToast({ tone: 'success', text: t('busManagement.autoAssigned') });
                        fetchAll();
                    }}
                />
            )}

            {toggling && (
                <ConfirmDialog
                    title={t(toggling.isActive ? 'busManagement.disableConfirm' : 'busManagement.enableConfirm', { busId: toggling.busId })}
                    confirmLabel={t(toggling.isActive ? 'common.disable' : 'common.enable')}
                    danger={toggling.isActive}
                    busy={toggleBusy}
                    onConfirm={handleToggle}
                    onClose={() => setToggling(null)}
                />
            )}

            {toast && <Toast tone={toast.tone} onClose={() => setToast(null)}>{toast.text}</Toast>}
        </>
    );
};

export default BusManagement;

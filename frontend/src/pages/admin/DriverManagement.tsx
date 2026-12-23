import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, UserCog } from 'lucide-react';
import api from '../../services/apiService';
import { IApiDriver } from '../../types/api';
import { getErrorMessage } from '../../utils/errorUtils';
import { Alert, Button, Column, DataTable, Dialog, EmptyState, Field, IconButton, PageHeader, Skeleton, Surface, Switch, Toast } from '../../components/ui';

const EMPTY = { name: '', username: '', password: '', phone: '' };

const DriverManagement: React.FC = () => {
    const { t } = useTranslation();
    const [showAll, setShowAll] = useState(false);
    const [drivers, setDrivers] = useState<IApiDriver[]>([]);
    const [loading, setLoading] = useState(true);
    const [togglingId, setTogglingId] = useState('');
    const [toast, setToast] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

    const [dialog, setDialog] = useState<'add' | IApiDriver | null>(null);
    const [form, setForm] = useState(EMPTY);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const editing = dialog !== 'add' ? dialog : null;

    const fetchDrivers = useCallback(async () => {
        try {
            const { data } = await api.get(showAll ? '/users/drivers?all=true' : '/users/drivers');
            setDrivers(data.drivers);
        } catch (err: unknown) {
            setToast({ tone: 'error', text: getErrorMessage(err) });
        } finally { setLoading(false); }
    }, [showAll]);

    useEffect(() => { fetchDrivers(); }, [fetchDrivers]);

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(null), 4000);
        return () => clearTimeout(timer);
    }, [toast]);

    const open = (target: 'add' | IApiDriver) => {
        setForm(target === 'add' ? EMPTY : { ...EMPTY, name: target.name });
        setError('');
        setDialog(target);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSaving(true);
        try {
            if (editing) await api.patch(`/users/drivers/${editing._id}`, { name: form.name });
            else await api.post('/users/driver', form);
            setDialog(null);
            setToast({ tone: 'success', text: t(editing ? 'driverManagement.updated' : 'driverManagement.created', { name: form.name }) });
            fetchDrivers();
        } catch (err: any) {
            setError(err.response?.data?.message || t(`driverManagement.errors.${editing ? 'updateError' : 'createError'}`));
        } finally { setSaving(false); }
    };

    const handleToggle = async (driver: IApiDriver) => {
        setTogglingId(driver._id);
        try {
            await api.patch(`/users/drivers/${driver._id}/status`);
            await fetchDrivers();
        } catch (err: unknown) {
            setToast({ tone: 'error', text: getErrorMessage(err) });
        } finally { setTogglingId(''); }
    };

    const columns: Column<IApiDriver>[] = [
        { key: 'name', header: t('roles.driver'), main: true, cell: (d) => d.name },
        { key: 'username', header: t('driverManagement.usernameCol'), cell: (d) => <bdi dir="ltr">{d.username}</bdi> },
        {
            key: 'phone', header: t('driverManagement.phoneCol'),
            cell: (d) => (d.phone ? <a href={`tel:${d.phone}`} dir="ltr" className="inline-flex items-center min-h-11 text-primary-800 tabular-nums hover:underline">{d.phone}</a> : '—'),
        },
        {
            key: 'status', header: t('driverManagement.statusCol'),
            cell: (d) => (
                <Switch
                    checked={d.isActive}
                    busy={togglingId === d._id}
                    onChange={() => handleToggle(d)}
                    label={`${t(d.isActive ? 'common.suspend' : 'common.enable')} ${d.name}`}
                    text={t(d.isActive ? 'driverManagement.active' : 'driverManagement.suspended')}
                />
            ),
        },
        { key: 'actions', header: t('common.actions'), actions: true, cell: (d) => <IconButton icon={Pencil} label={`${t('common.edit')} ${d.name}`} onClick={() => open(d)} /> },
    ];

    return (
        <>
            <PageHeader title={t('driverManagement.title')}>
                <Switch checked={showAll} onChange={() => setShowAll(!showAll)} label={t('driverManagement.showSuspended')} text={t('driverManagement.showSuspended')} />
                <Button icon={Plus} onClick={() => open('add')}>{t('driverManagement.addDriver')}</Button>
            </PageHeader>

            <Surface className="overflow-hidden">
                {loading ? <Skeleton /> : drivers.length === 0 ? (
                    <EmptyState icon={UserCog} title={t('driverManagement.noDrivers')} hint={t('driverManagement.noDriversHint')} />
                ) : (
                    <DataTable rows={drivers} columns={columns} rowKey={(d) => d._id} label={t('driverManagement.title')} dimmed={(d) => !d.isActive} />
                )}
            </Surface>

            {dialog && (
                <Dialog
                    title={t(editing ? 'driverManagement.editNameTitle' : 'driverManagement.addDriverTitle')}
                    description={editing ? <bdi dir="ltr">{editing.username}</bdi> : t('driverManagement.addDriverSubtitle')}
                    onClose={() => setDialog(null)}
                    busy={saving}
                    footer={<Button type="submit" form="driver-form" loading={saving}>{t(editing ? 'common.save' : 'driverManagement.createAccount')}</Button>}
                >
                    <form id="driver-form" onSubmit={handleSubmit} className="space-y-4">
                        <Field label={t('driverManagement.fullName')} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                        {!editing && (
                            <>
                                <Field label={t('driverManagement.username')} required dir="ltr" autoComplete="off" placeholder="driver_ahmed" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })} />
                                <Field label={t('driverManagement.password')} type="password" required minLength={6} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                                <Field label={t('driverManagement.phone')} type="tel" required dir="ltr" placeholder="0512345678" minLength={10} maxLength={10} pattern="[0-9]*" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })} />
                            </>
                        )}
                        {error && <Alert>{error}</Alert>}
                    </form>
                </Dialog>
            )}

            {toast && <Toast tone={toast.tone} onClose={() => setToast(null)}>{toast.text}</Toast>}
        </>
    );
};

export default DriverManagement;

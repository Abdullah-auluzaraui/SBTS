import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, ExternalLink, Plus, School as SchoolIcon, Search } from 'lucide-react';
import api from '../services/apiService';
import MainLayout from '../components/MainLayout';
import { getErrorMessage } from '../utils/errorUtils';
import { Alert, Button, ConfirmDialog, buttonClass, Column, DataTable, Dialog, EmptyState, Field, PageHeader, Pagination, SearchField, Segmented, Skeleton, StatStrip, Status, Surface, Switch, Toast } from '../components/ui';

interface School {
    _id: string;
    name: string;
    schoolId: string;
    studentCount: number;
    busCount: number;
    invitationStatus: 'accepted' | 'pending' | 'expired' | 'none';
    isActive: boolean;
    admin?: { name: string } | null;
}

type Filter = 'all' | 'active' | 'pending' | 'expired' | 'disabled';

const PAGE_SIZE = 8;
const EMPTY = { schoolName: '', contactEmail: '', contactPhone: '' };

const groupOf = (s: School): Exclude<Filter, 'all'> | 'none' => {
    if (s.invitationStatus === 'accepted') return s.isActive ? 'active' : 'disabled';
    return s.invitationStatus;
};

// Running schools first, then the ones that need a follow-up
const ORDER = { active: 0, pending: 1, disabled: 2, expired: 3, none: 4 };

const InviteLink: React.FC<{ label: string; link: string; hint: string }> = ({ label, link, hint }) => {
    const { t } = useTranslation();
    const [copied, setCopied] = useState(false);

    const copy = async () => {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="space-y-3">
            <Field label={label} readOnly dir="ltr" value={link} hint={hint} onFocus={(e) => e.target.select()} />
            <div className="grid grid-cols-2 gap-2">
                <Button icon={copied ? Check : Copy} onClick={copy}>{t(copied ? 'superadmin.copied' : 'superadmin.copyLink')}</Button>
                <a href={link} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary')}><ExternalLink size={18} aria-hidden />{t('superadmin.openLink')}</a>
            </div>
        </div>
    );
};

const SuperAdminDashboard: React.FC = () => {
    const { t } = useTranslation();
    const [schools, setSchools] = useState<School[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<Filter>('all');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [togglingId, setTogglingId] = useState('');
    const [toast, setToast] = useState('');

    // The dialog is either a new invitation or a resend for one school
    const [dialog, setDialog] = useState<'invite' | School | null>(null);
    const [form, setForm] = useState(EMPTY);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [created, setCreated] = useState<{ link: string; email: string } | null>(null);
    const resending = dialog !== 'invite' ? dialog : null;

    const fetchSchools = async () => {
        try {
            const { data } = await api.get('/super/schools?all=true');
            setSchools(data.schools);
        } catch (err: unknown) {
            setToast(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchSchools(); }, []);

    const open = (target: 'invite' | School) => {
        setForm(EMPTY);
        setError('');
        setCreated(null);
        setDialog(target);
    };

    const submit = async (e?: React.FormEvent) => {
        e?.preventDefault();
        setError('');
        setBusy(true);
        try {
            const { data } = resending
                ? await api.post(`/super/invitations/${resending._id}/resend`)
                : await api.post('/super/invitations', form);
            setCreated({ link: `${window.location.origin}${data.invitation.link}`, email: data.invitation.email });
            fetchSchools();
        } catch (err: any) {
            setError(err.response?.data?.message || t(resending ? 'superadmin.errors.resendError' : 'superadmin.errors.createError'));
        } finally {
            setBusy(false);
        }
    };

    const [suspending, setSuspending] = useState<School | null>(null);
    const handleToggle = async (school: School) => {
        setTogglingId(school._id);
        try {
            await api.patch(`/super/schools/${school._id}/status`);
            await fetchSchools();
        } catch (err: unknown) {
            setToast(getErrorMessage(err));
        } finally {
            setTogglingId('');
            setSuspending(null);
        }
    };

    const count = (group: Filter) => (group === 'all' ? schools.length : schools.filter((s) => groupOf(s) === group).length);
    const total = (key: 'studentCount' | 'busCount') => schools.reduce((sum, s) => sum + (s[key] || 0), 0);

    const query = search.trim().toLowerCase();
    const filtered = schools
        .filter((s) => (filter === 'all' || groupOf(s) === filter) && (s.name.toLowerCase().includes(query) || s.schoolId.toLowerCase().includes(query)))
        .sort((a, b) => ORDER[groupOf(a)] - ORDER[groupOf(b)] || (b.studentCount || 0) - (a.studentCount || 0) || a.schoolId.localeCompare(b.schoolId));
    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const current = Math.min(page, pages);

    const tabs: Array<[Filter, string]> = [['all', 'tabAll'], ['active', 'tabActive'], ['pending', 'tabPending'], ['expired', 'tabExpired'], ['disabled', 'tabDisabled']];

    const columns: Column<School>[] = [
        {
            key: 'name', header: t('superadmin.schoolName'), main: true,
            cell: (s) => (
                <>
                    <span className="block">{s.name}</span>
                    {s.admin && <span className="block text-sm font-normal text-slate-600">{s.admin.name}</span>}
                </>
            ),
        },
        { key: 'id', header: t('superadmin.schoolId'), cell: (s) => <bdi dir="ltr" className="whitespace-nowrap">{s.schoolId}</bdi> },
        { key: 'students', header: t('superadmin.studentsCol'), className: 'tabular-nums', cell: (s) => s.studentCount },
        { key: 'buses', header: t('superadmin.busesCol'), className: 'tabular-nums', cell: (s) => s.busCount },
        {
            key: 'status', header: t('superadmin.schoolStatus'),
            cell: (s) => (s.invitationStatus === 'accepted' ? (
                <Switch
                    checked={s.isActive}
                    busy={togglingId === s._id}
                    onChange={() => (s.isActive ? setSuspending(s) : handleToggle(s))}
                    label={`${t(s.isActive ? 'common.disable' : 'common.enable')} ${s.name}`}
                    text={t(s.isActive ? 'superadmin.schoolActive' : 'superadmin.schoolInactive')}
                />
            ) : (
                <span className="inline-flex flex-wrap items-center gap-x-1">
                    <Status tone={s.invitationStatus === 'pending' ? 'warn' : s.invitationStatus === 'expired' ? 'bad' : 'idle'}>
                        {t(`superadmin.${{ pending: 'invitePending', expired: 'inviteExpired', none: 'statusNone' }[s.invitationStatus]}`)}
                    </Status>
                    <Button variant="ghost" className="text-primary-800" aria-label={`${t('superadmin.resendInvite')} ${s.name}`} onClick={() => open(s)}>{t('superadmin.resend')}</Button>
                </span>
            )),
        },
    ];

    return (
        <MainLayout>
            <PageHeader title={t('superadmin.schoolsTable')}>
                <Button icon={Plus} onClick={() => open('invite')}>{t('superadmin.inviteNewSchool')}</Button>
            </PageHeader>

            <StatStrip
                loading={loading}
                items={[
                    { label: t('superadmin.registeredSchools'), value: schools.length },
                    { label: t('superadmin.totalStudents'), value: total('studentCount') },
                    { label: t('superadmin.totalBuses'), value: total('busCount') },
                ]}
            />

            <div className="mt-4 lg:mt-6 mb-4 flex flex-col lg:flex-row lg:items-center gap-3">
                <Segmented
                    label={t('superadmin.schoolStatus')}
                    value={filter}
                    onChange={(v) => { setFilter(v); setPage(1); }}
                    options={tabs.map(([value, key]) => ({ value, label: <>{t(`superadmin.${key}`)} <span className="text-slate-600 tabular-nums">{count(value)}</span></> }))}
                />
                <SearchField className="lg:flex-1 lg:max-w-xs lg:ms-auto" label={t('superadmin.searchSchoolPlaceholder')} value={search} onChange={(v) => { setSearch(v); setPage(1); }} />
            </div>

            <Surface className="overflow-hidden">
                {loading ? <Skeleton rows={8} /> : schools.length === 0 ? (
                    <EmptyState icon={SchoolIcon} title={t('superadmin.noSchools')} hint={t('superadmin.noSchoolsHint')} />
                ) : filtered.length === 0 ? (
                    <EmptyState icon={Search} title={t('studentManagement.noResults')} hint={t('studentManagement.tryOtherWords')} />
                ) : (
                    <>
                        <DataTable rows={filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)} columns={columns} rowKey={(s) => s._id} label={t('superadmin.schoolsTable')} dimmed={(s) => !s.isActive} />
                        <Pagination page={current} pages={pages} onChange={setPage} />
                    </>
                )}
            </Surface>

            {dialog && (
                <Dialog
                    title={created ? t('superadmin.inviteSuccess') : resending ? t('superadmin.resendModalTitle') : t('superadmin.inviteModalTitle')}
                    description={created ? t('superadmin.sendLinkHint', { email: created.email }) : resending ? resending.name : t('superadmin.inviteModalSubtitle')}
                    onClose={() => setDialog(null)}
                    busy={busy}
                    footer={!created && (
                        <>
                            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>{t('common.cancel')}</Button>
                            {resending
                                ? <Button onClick={() => submit()} loading={busy}>{t('superadmin.resend')}</Button>
                                : <Button type="submit" form="invite-form" loading={busy}>{t('superadmin.createInviteLink')}</Button>}
                        </>
                    )}
                >
                    {created ? (
                        <InviteLink link={created.link} label={t('superadmin.inviteLinkLabel')} hint={t(resending ? 'superadmin.oldLinkRevoked' : 'superadmin.validFor24h')} />
                    ) : resending ? (
                        <>
                            <p className="text-sm leading-relaxed text-slate-700">{t('superadmin.resendConfirmMsg')}</p>
                            {error && <Alert className="mt-4">{error}</Alert>}
                        </>
                    ) : (
                        <form id="invite-form" onSubmit={submit} className="space-y-4">
                            <Field label={t('superadmin.schoolName')} required placeholder={t('superadmin.schoolNamePlaceholder')} value={form.schoolName} onChange={(e) => setForm({ ...form, schoolName: e.target.value })} />
                            <Field label={t('superadmin.adminEmail')} type="email" required dir="ltr" placeholder="admin@school.edu.sa" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
                            {error && <Alert>{error}</Alert>}
                        </form>
                    )}
                </Dialog>
            )}

            {suspending && (
                <ConfirmDialog
                    danger
                    title={`${t('common.disable')} ${suspending.name}`}
                    message={t('superadmin.disableWarning')}
                    confirmLabel={t('common.disable')}
                    busy={!!togglingId}
                    onConfirm={() => handleToggle(suspending)}
                    onClose={() => setSuspending(null)}
                />
            )}

            {toast && <Toast tone="error" onClose={() => setToast('')}>{toast}</Toast>}
        </MainLayout>
    );
};

export default SuperAdminDashboard;

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GraduationCap, Pencil, Plus, Search, Upload } from 'lucide-react';
import api from '../../services/apiService';
import ParentLinkModal from '../../components/ParentLinkModal';
import { IApiStudent } from '../../types/api';
import { getErrorMessage } from '../../utils/errorUtils';
import { isValidSaudiId, sanitizeSaudiId } from '../../utils/validation';
import { Alert, Button, Column, DataTable, Dialog, EmptyState, Field, IconButton, PageHeader, Pagination, SearchField, Skeleton, Status, Surface, Switch, Toast } from '../../components/ui';

interface CsvResult {
    success: boolean;
    message?: string;
    imported?: number;
    skipped?: number;
    errors?: Array<string | { key: string; name?: string; message?: string }>;
}

const EMPTY = { name: '', nationalId: '', dob: '' };
const PAGE_SIZE = 20;

const StudentManagement: React.FC = () => {
    const { t } = useTranslation();
    const [students, setStudents] = useState<IApiStudent[]>([]);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [showAll, setShowAll] = useState(false);
    const [loading, setLoading] = useState(true);
    const [togglingId, setTogglingId] = useState('');
    const [toast, setToast] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

    const [dialog, setDialog] = useState<'add' | IApiStudent | null>(null);
    const [form, setForm] = useState(EMPTY);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [linkAction, setLinkAction] = useState<'unlink' | 'relink' | null>(null);
    const editing = dialog !== 'add' ? dialog : null;

    const [csvLoading, setCsvLoading] = useState(false);
    const [csvResult, setCsvResult] = useState<CsvResult | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);

    const fetchStudents = useCallback(async () => {
        try {
            const { data } = await api.get(showAll ? '/students?all=true' : '/students');
            setStudents(data.students);
        } catch (err: unknown) {
            setToast({ tone: 'error', text: getErrorMessage(err) });
        } finally { setLoading(false); }
    }, [showAll]);

    useEffect(() => { fetchStudents(); }, [fetchStudents]);

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(null), 4000);
        return () => clearTimeout(timer);
    }, [toast]);

    const open = (target: 'add' | IApiStudent) => {
        // The saved ID is never shown for editing: an empty field keeps it
        setForm(target === 'add' ? EMPTY : { ...EMPTY, name: target.name });
        setError('');
        setDialog(target);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if ((!editing || form.nationalId) && !isValidSaudiId(form.nationalId)) return setError(t('common.invalidNationalId'));
        setSaving(true);
        try {
            if (editing) await api.patch(`/students/${editing.id}`, { name: form.name, nationalId: form.nationalId });
            else await api.post('/students', form);
            setDialog(null);
            setToast({ tone: 'success', text: t(editing ? 'studentManagement.updated' : 'studentManagement.added', { name: form.name }) });
            fetchStudents();
        } catch (err: any) {
            const data = err.response?.data;
            const known: Record<string, string> = {
                INVALID_NATIONAL_ID: 'common.invalidNationalId',
                VALIDATION_ERROR: 'studentManagement.errors.validation',
                DUPLICATE_NAME: 'studentManagement.errors.duplicateName',
            };
            setError(data?.message || t(known[data?.code] ?? `studentManagement.errors.${editing ? 'updateError' : 'addError'}`));
        } finally { setSaving(false); }
    };

    const handleToggle = async (student: IApiStudent) => {
        setTogglingId(student.id);
        try {
            await api.patch(`/students/${student.id}/status`);
            await fetchStudents();
        } catch (err: unknown) {
            setToast({ tone: 'error', text: getErrorMessage(err) });
        } finally { setTogglingId(''); }
    };

    const handleCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setCsvLoading(true);
        setCsvResult(null);
        const formData = new FormData();
        formData.append('file', file);
        try {
            const { data } = await api.post('/students/bulk', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
            setCsvResult(data);
            fetchStudents();
        } catch (err: any) {
            setCsvResult({ success: false, message: err.response?.data?.message || t('studentManagement.csvFailed') });
        } finally {
            setCsvLoading(false);
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    const query = search.trim().toLowerCase();
    const filtered = students.filter((s) => s.name.toLowerCase().includes(query) || s.studentId.toLowerCase().includes(query));
    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const current = Math.min(page, pages);

    const columns: Column<IApiStudent>[] = [
        { key: 'name', header: t('studentManagement.studentCol'), main: true, cell: (s) => s.name },
        { key: 'studentId', header: t('studentManagement.studentIdCol'), cell: (s) => <bdi dir="ltr" className="tabular-nums">{s.studentId}</bdi> },
        { key: 'nationalId', header: t('studentManagement.nationalIdCol'), cell: (s) => <bdi dir="ltr" className="tabular-nums">{s.nationalId}</bdi> },
        {
            key: 'parent', header: t('studentManagement.parentCol'),
            cell: (s) => <Status tone={s.parentLinked ? 'good' : 'warn'}>{s.parentLinked ? s.parentName || t('studentManagement.linked') : t('studentManagement.notLinked')}</Status>,
        },
        {
            key: 'status', header: t('common.status'),
            cell: (s) => (
                <Switch
                    checked={s.isActive}
                    busy={togglingId === s.id}
                    onChange={() => handleToggle(s)}
                    label={`${t(s.isActive ? 'studentManagement.disable' : 'studentManagement.enable')} ${s.name}`}
                    text={t(s.isActive ? 'common.active' : 'common.inactive')}
                />
            ),
        },
        { key: 'actions', header: t('common.actions'), actions: true, cell: (s) => <IconButton icon={Pencil} label={`${t('common.edit')} ${s.name}`} onClick={() => open(s)} /> },
    ];

    const linkRow = editing && (editing.parentLinked
        ? { label: t('studentManagement.linkedParentLabel'), name: editing.parentName, action: 'unlink' as const }
        : editing.previousParentId
            ? { label: t('studentManagement.unlinkedParentLabel'), name: editing.previousParentName, action: 'relink' as const }
            : null);

    return (
        <>
            <PageHeader title={t('studentManagement.title')} subtitle={loading ? undefined : t('studentManagement.total', { count: filtered.length })}>
                <input ref={fileRef} type="file" accept=".csv" onChange={handleCSV} className="hidden" tabIndex={-1} aria-hidden />
                <Button variant="secondary" icon={Upload} loading={csvLoading} onClick={() => fileRef.current?.click()}>{t('studentManagement.uploadCsv')}</Button>
                <Button icon={Plus} onClick={() => open('add')}>{t('studentManagement.addStudent')}</Button>
            </PageHeader>

            {csvResult && (
                <Alert tone={csvResult.success ? 'success' : 'error'} className="mb-4">
                    <p className="font-medium">{csvResult.success ? t('studentManagement.uploadSuccess', { count: csvResult.imported }) : csvResult.message}</p>
                    {csvResult.imported !== undefined && <p>{t('studentManagement.imported', { imported: csvResult.imported, skipped: csvResult.skipped })}</p>}
                    {!!csvResult.errors?.length && (
                        <ul className="mt-2 max-h-40 overflow-y-auto list-disc ps-5">
                            {csvResult.errors.map((e, i) => <li key={i}>{typeof e === 'string' ? e : t(`studentManagement.csvErrors.${e.key}`, { name: e.name, message: e.message })}</li>)}
                        </ul>
                    )}
                    <button type="button" onClick={() => setCsvResult(null)} className="min-h-11 font-medium underline underline-offset-4">{t('common.close')}</button>
                </Alert>
            )}

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mb-4">
                <SearchField className="flex-1 min-w-64 max-w-md" label={t('studentManagement.searchPlaceholder')} value={search} onChange={(v) => { setSearch(v); setPage(1); }} />
                <Switch checked={showAll} onChange={() => setShowAll(!showAll)} label={t('studentManagement.showInactive')} text={t('studentManagement.showInactive')} />
            </div>

            <Surface className="overflow-hidden">
                {loading ? <Skeleton rows={8} /> : students.length === 0 ? (
                    <EmptyState icon={GraduationCap} title={t('studentManagement.noStudents')} />
                ) : filtered.length === 0 ? (
                    <EmptyState icon={Search} title={t('studentManagement.noResults')} hint={t('studentManagement.tryOtherWords')} />
                ) : (
                    <>
                        <DataTable rows={filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)} columns={columns} rowKey={(s) => s.id} label={t('studentManagement.title')} dimmed={(s) => !s.isActive} />
                        <Pagination page={current} pages={pages} onChange={setPage} />
                    </>
                )}
            </Surface>

            {dialog && (
                <Dialog
                    title={t(editing ? 'studentManagement.editStudentTitle' : 'studentManagement.addStudentTitle')}
                    description={editing && <bdi dir="ltr">{editing.studentId}</bdi>}
                    onClose={() => setDialog(null)}
                    busy={saving}
                    footer={<Button type="submit" form="student-form" loading={saving}>{t(editing ? 'common.save' : 'studentManagement.add')}</Button>}
                >
                    <form id="student-form" onSubmit={handleSubmit} className="space-y-4">
                        <Field label={t('studentManagement.studentNameLabel')} hint={editing ? undefined : t('studentManagement.addStudentHint')} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                        <Field
                            label={t('studentManagement.nationalId')}
                            hint={!editing ? t('common.tenDigits') : t(editing.parentLinked ? 'studentManagement.nationalIdLockedHint' : 'studentManagement.editNationalIdHint')}
                            inputMode="numeric"
                            maxLength={10}
                            dir="ltr"
                            required={!editing}
                            disabled={editing?.parentLinked}
                            placeholder={editing ? editing.nationalId : undefined}
                            value={form.nationalId}
                            onChange={(e) => setForm({ ...form, nationalId: sanitizeSaudiId(e.target.value) })}
                        />
                        {!editing && <Field label={t('studentManagement.dob')} type="date" required value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />}
                        {error && <Alert>{error}</Alert>}
                        {linkRow && (
                            <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-200">
                                <div className="min-w-0">
                                    <p className="text-sm text-slate-600">{linkRow.label}</p>
                                    <p className="font-medium truncate">{linkRow.name || '—'}</p>
                                </div>
                                <Button variant="secondary" className={linkRow.action === 'unlink' ? 'text-red-700' : ''} onClick={() => setLinkAction(linkRow.action)}>
                                    {t(`studentManagement.${linkRow.action}CtaShort`)}
                                </Button>
                            </div>
                        )}
                    </form>
                </Dialog>
            )}

            {editing && linkAction && (
                <ParentLinkModal
                    action={linkAction}
                    student={editing}
                    onClose={() => setLinkAction(null)}
                    onSuccess={() => {
                        setLinkAction(null);
                        setDialog(null);
                        setToast({ tone: 'success', text: t(linkAction === 'unlink' ? 'studentManagement.unlinkSuccess' : 'parent.relinkSuccess') });
                        fetchStudents();
                    }}
                />
            )}

            {toast && <Toast tone={toast.tone} onClose={() => setToast(null)}>{toast.text}</Toast>}
        </>
    );
};

export default StudentManagement;

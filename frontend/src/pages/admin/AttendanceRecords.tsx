import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipboardList, FileDown } from 'lucide-react';
import api from '../../services/apiService';
import { IApiBus, IAttendanceRecord, IPagination } from '../../types/api';
import { Alert, Button, Column, DataTable, EmptyState, Field, PageHeader, Pagination, SelectField, Skeleton, Status, Surface, Tone } from '../../components/ui';

const TONES: Record<string, Tone> = {
    boarding: 'good',
    exit: 'good',
    arrived_home: 'good',
    absent: 'idle',
    no_board: 'warn',
    no_receiver: 'bad',
};

const AttendanceRecords: React.FC = () => {
    const { t, i18n } = useTranslation();
    const [records, setRecords] = useState<IAttendanceRecord[]>([]);
    const [pagination, setPagination] = useState<IPagination>({ total: 0, page: 1, pages: 1 });
    const [loading, setLoading] = useState(true);
    const [filters, setFilters] = useState({ dateFrom: '', dateTo: '', busId: '', tripType: '' });
    const [buses, setBuses] = useState<IApiBus[]>([]);
    const [downloading, setDownloading] = useState(false);
    const [error, setError] = useState('');
    const latest = useRef(0);

    const activeFilters = () => Object.entries(filters).filter(([, value]) => value);

    const fetchPage = async (page: number) => {
        const request = ++latest.current; // a slow answer to an older filter must not win
        try {
            const params = new URLSearchParams([['page', String(page)], ['limit', '25'], ...activeFilters()]);
            const { data } = await api.get(`/attendance?${params}`);
            if (request !== latest.current) return;
            setRecords(data.attendance);
            setPagination(data.pagination);
            setError('');
        } catch (err: any) {
            if (request === latest.current) setError(err.response?.data?.message || t('common.loadFailed'));
        } finally {
            if (request === latest.current) setLoading(false);
        }
    };

    useEffect(() => { fetchPage(1); }, [filters]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        api.get('/buses').then(({ data }) => setBuses(data.buses)).catch((err) => console.error(err));
    }, []);

    const handleDownload = async () => {
        setDownloading(true);
        setError('');
        try {
            const params = new URLSearchParams([...activeFilters(), ['lang', i18n.language]]);
            const response = await api.get(`/attendance/report?${params}`, { responseType: 'blob' });
            const url = URL.createObjectURL(response.data);
            const a = document.createElement('a');
            a.href = url;
            a.download = `attendance-report-${new Date().toISOString().slice(0, 10)}.pdf`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        } catch (err: any) {
            // With a blob response the server's JSON error arrives as a blob too
            let message = '';
            try { message = JSON.parse(await err.response.data.text()).message; } catch { /* not JSON */ }
            setError(message || t('attendance.reportError'));
        } finally {
            setDownloading(false);
        }
    };

    const set = (key: keyof typeof filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        setFilters({ ...filters, [key]: e.target.value });

    const columns: Column<IAttendanceRecord>[] = [
        { key: 'student', header: t('attendance.studentCol'), main: true, cell: (r) => r.student?.name || '—' },
        { key: 'event', header: t('attendance.eventCol'), cell: (r) => <Status tone={TONES[r.event] ?? 'idle'}>{t(`attendance.${r.event}`, r.event)}</Status> },
        { key: 'trip', header: t('attendance.tripTypeCol'), cell: (r) => (r.tripType ? t(r.tripType === 'to_school' ? 'attendance.tripToSchool' : 'attendance.tripToHome') : '—') },
        { key: 'bus', header: t('attendance.busCol'), cell: (r) => <bdi dir="ltr" className="whitespace-nowrap">{r.bus?.busId || '—'}</bdi> },
        { key: 'driver', header: t('attendance.driverCol'), cell: (r) => r.driver?.name || '—' },
        { key: 'method', header: t('attendance.methodCol'), cell: (r) => (r.recordedBy === 'NFC' ? t('attendance.methodNfc') : t('attendance.methodManual')) },
        {
            key: 'time', header: t('attendance.timestampCol'), className: 'whitespace-nowrap',
            cell: (r) => <time dateTime={r.timestamp}>{new Date(r.timestamp).toLocaleString(i18n.language.startsWith('ar') ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' })}</time>,
        },
    ];

    return (
        <>
            <PageHeader title={t('attendance.title')} subtitle={loading ? undefined : t('attendance.total', { total: pagination.total })}>
                <Button variant="secondary" icon={FileDown} loading={downloading} onClick={handleDownload}>{t('attendance.downloadPdf')}</Button>
            </PageHeader>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                <Field label={t('attendance.dateFrom')} type="date" max={filters.dateTo || undefined} value={filters.dateFrom} onChange={set('dateFrom')} />
                <Field label={t('attendance.dateTo')} type="date" min={filters.dateFrom || undefined} value={filters.dateTo} onChange={set('dateTo')} />
                <SelectField label={t('attendance.busFilter')} value={filters.busId} onChange={set('busId')}>
                    <option value="">{t('attendance.allBuses')}</option>
                    {buses.map((b) => <option key={b._id} value={b._id}>{b.busId}</option>)}
                </SelectField>
                <SelectField label={t('attendance.tripTypeFilter')} value={filters.tripType} onChange={set('tripType')}>
                    <option value="">{t('attendance.allTrips')}</option>
                    <option value="to_school">{t('attendance.tripToSchool')}</option>
                    <option value="to_home">{t('attendance.tripToHome')}</option>
                </SelectField>
            </div>

            {error && <Alert className="mb-4">{error}</Alert>}

            <Surface className="overflow-hidden">
                {loading ? <Skeleton rows={8} /> : records.length === 0 ? (
                    <EmptyState icon={ClipboardList} title={t('attendance.noRecords')} hint={t('attendance.noRecordsHint')} />
                ) : (
                    <>
                        <DataTable rows={records} columns={columns} rowKey={(r) => r._id} label={t('attendance.title')} />
                        <Pagination page={pagination.page} pages={pagination.pages} onChange={fetchPage} />
                    </>
                )}
            </Surface>
        </>
    );
};

export default AttendanceRecords;

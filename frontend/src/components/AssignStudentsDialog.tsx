import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../services/apiService';
import { IApiBus, IApiStudent } from '../types/api';
import { Alert, Button, Dialog, SearchField } from './ui';

interface AssignStudentsDialogProps {
    bus: IApiBus;
    students: IApiStudent[];
    onClose: () => void;
    /** `done` is false when some students were refused, so the reasons stay on screen. */
    onSaved: (message: string, done: boolean) => void;
}

const AssignStudentsDialog: React.FC<AssignStudentsDialogProps> = ({ bus, students, onClose, onSaved }) => {
    const { t } = useTranslation();
    const [selected, setSelected] = useState(() => new Set(students.filter((s) => s.assignedBus === bus.busId).map((s) => s.id)));
    const [search, setSearch] = useState('');
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ tone: 'warning' | 'error'; text: string; blocked?: string[] } | null>(null);

    const query = search.trim().toLowerCase();
    const visible = students.filter((s) => s.name.toLowerCase().includes(query) || s.studentId?.toLowerCase().includes(query));

    const toggle = (id: string) => setSelected((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
    });

    const handleSave = async () => {
        setSaving(true);
        setMessage(null);
        try {
            const { data } = await api.put(`/buses/${bus._id}/assign-students`, { studentIds: Array.from(selected) });
            const refused = data.blocked?.length > 0;
            if (refused) setMessage({ tone: 'warning', text: data.message, blocked: data.blocked });
            onSaved(data.message, !refused);
        } catch (err: any) {
            const data = err.response?.data;
            setMessage({ tone: 'error', text: data?.message || t('busManagement.errors.assign'), blocked: data?.blocked });
        } finally { setSaving(false); }
    };

    const over = selected.size > bus.capacity;

    return (
        <Dialog
            flush
            title={t('busManagement.assignStudents', { busId: bus.busId })}
            description={<span className={over ? 'text-red-700' : ''}>{t('busManagement.seatsUsed', { used: selected.size, capacity: bus.capacity })}</span>}
            onClose={onClose}
            busy={saving}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose} disabled={saving}>{t('common.cancel')}</Button>
                    <Button onClick={handleSave} loading={saving}>{t('busManagement.saveAssign', { count: selected.size })}</Button>
                </>
            }
        >
            <div className="sticky top-0 z-10 bg-white px-5 pt-1 pb-3">
                <SearchField label={t('busManagement.searchStudents')} value={search} onChange={setSearch} />
                {message && (
                    <Alert tone={message.tone} className="mt-3">
                        <p className="font-medium">{message.text}</p>
                        {message.blocked && <ul className="mt-1 list-disc ps-5">{message.blocked.map((b, i) => <li key={i}>{b}</li>)}</ul>}
                    </Alert>
                )}
            </div>
            {visible.length === 0 ? <p className="px-5 py-12 text-center text-sm text-slate-600">{t('busManagement.noMatchingStudents')}</p> : (
                <ul className="divide-y divide-slate-100 border-t border-slate-100 min-h-64">
                    {visible.map((s) => {
                        const reason = !s.parentLinked ? t('busManagement.noParent')
                            : !s.location || s.location.coordinates?.[0] === 0 ? t('busManagement.noLocation') : '';
                        const elsewhere = s.assignedBus && s.assignedBus !== bus.busId && !selected.has(s.id);
                        return (
                            <li key={s.id}>
                                <label className={`flex items-center gap-3 px-5 min-h-14 py-2 transition-colors duration-150 ${reason ? 'cursor-not-allowed text-slate-600' : 'cursor-pointer hover:bg-slate-50'}`}>
                                    <input type="checkbox" disabled={!!reason} checked={selected.has(s.id) && !reason} onChange={() => toggle(s.id)} className="w-5 h-5 shrink-0 accent-primary-700" />
                                    <span className="flex-1 min-w-0">
                                        <span className="block font-medium truncate">{s.name}</span>
                                        {(reason || elsewhere) && <span className="block text-sm text-amber-900">{reason || t('busManagement.assignedOtherBus', { busId: s.assignedBus })}</span>}
                                    </span>
                                    <bdi dir="ltr" className="text-sm text-slate-600 tabular-nums">{s.studentId}</bdi>
                                </label>
                            </li>
                        );
                    })}
                </ul>
            )}
        </Dialog>
    );
};

export default AssignStudentsDialog;

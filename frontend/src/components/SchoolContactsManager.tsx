import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import api from '../services/apiService';
import { Alert, Button, Dialog, Field, IconButton, Skeleton } from './ui';

interface Contact {
  role: string;
  phone: string;
}

interface SchoolContactsManagerProps {
  onClose: () => void;
  onSaved?: (contacts: Array<{ name: string; phone: string }>) => void;
}

const SchoolContactsManager: React.FC<SchoolContactsManagerProps> = ({ onClose, onSaved }) => {
    const { t } = useTranslation();

    const [contacts, setContacts] = useState<Contact[]>([]); // [{ role, phone }]
    const [loading, setLoading] = useState<boolean>(true);
    const [saving, setSaving] = useState<boolean>(false);
    const [success, setSuccess] = useState<string>('');
    const [error, setError] = useState<string>('');

    // ── Load current contacts ────────────────────────────────────────────────────────
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const { data } = await api.get('/admin/school');
                if (cancelled) return;
                const list = (data.school?.emergencyContacts || []).map((c: { name?: string; phone?: string }) => ({
                    role: c.name || '',
                    phone: c.phone || ''
                }));
                setContacts(list.length ? list : [{ role: '', phone: '' }]);
            } catch (err: unknown) {
                const axiosErr = err as { response?: { data?: { message?: string } } };
                if (!cancelled) setError(axiosErr.response?.data?.message || t('common.error'));
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [t]);

    // ── Row helpers ─────────────────────────────────────────────────────────────────
    const updateRow = (idx: number, field: keyof Contact, value: string) => {
        setContacts(prev => prev.map((c, i) => (i === idx ? { ...c, [field]: value } : c)));
        setSuccess('');
        setError('');
    };

    const addRow = () => {
        setContacts(prev => [...prev, { role: '', phone: '' }]);
        setSuccess('');
        setError('');
    };

    const removeRow = (idx: number) => {
        setContacts(prev => prev.filter((_, i) => i !== idx));
        setSuccess('');
        setError('');
    };

    // ── Save ────────────────────────────────────────────────────────────────────────
    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccess('');

        // Drop completely empty rows; validate the rest.
        const cleaned = contacts
            .map(c => ({ role: c.role.trim(), phone: c.phone.trim() }))
            .filter(c => c.role || c.phone);

        const invalid = cleaned.find(c => !c.role || !c.phone);
        if (invalid) {
            setError(t('admin.contactValidationError'));
            return;
        }

        setSaving(true);
        try {
            const payload = { contacts: cleaned.map(c => ({ name: c.role, phone: c.phone })) };
            const { data } = await api.put('/admin/school/emergency-contacts', payload);
            const saved = (data.emergencyContacts || []).map((c: { name?: string; phone?: string }) => ({ role: c.name || '', phone: c.phone || '' }));
            setContacts(saved.length ? saved : [{ role: '', phone: '' }]);
            setSuccess(t('admin.contactsSaved'));
            onSaved?.(data.emergencyContacts || []);
        } catch (err: unknown) {
            const axiosErr = err as { response?: { data?: { message?: string } } };
            setError(axiosErr.response?.data?.message || t('admin.contactsSaveFailed'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog
            title={t('admin.manageContacts')}
            description={t('admin.manageContactsHint')}
            size="lg"
            onClose={onClose}
            busy={saving}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose} disabled={saving}>{t('common.cancel')}</Button>
                    <Button type="submit" form="school-contacts" loading={saving} disabled={loading}>{t('common.save')}</Button>
                </>
            }
        >
            {loading ? <Skeleton rows={3} className="-mx-5" /> : (
                <form id="school-contacts" onSubmit={handleSave} className="space-y-4">
                    {contacts.map((c, idx) => (
                        <div key={idx} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_1fr_auto] gap-x-3 gap-y-2 items-end">
                            <Field label={t('admin.roleLabel')} placeholder={t('admin.rolePlaceholder')} value={c.role} onChange={e => updateRow(idx, 'role', e.target.value)} />
                            <Field
                                className="max-sm:row-start-2"
                                label={t('admin.phoneLabel')}
                                type="tel"
                                dir="ltr"
                                placeholder={t('admin.phonePlaceholder')}
                                value={c.phone}
                                onChange={e => updateRow(idx, 'phone', e.target.value.replace(/[^\d+]/g, ''))}
                            />
                            <IconButton icon={Trash2} label={t('admin.removeContact')} onClick={() => removeRow(idx)} />
                        </div>
                    ))}
                    <Button variant="ghost" icon={Plus} onClick={addRow} className="-ms-4">{t('admin.addContact')}</Button>
                    {success && <Alert tone="success">{success}</Alert>}
                    {error && <Alert>{error}</Alert>}
                </form>
            )}
        </Dialog>
    );
};

export default SchoolContactsManager;

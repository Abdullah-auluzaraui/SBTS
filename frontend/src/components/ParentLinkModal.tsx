import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../services/apiService';
import { Alert, Button, Dialog, Field } from './ui';

interface ParentLinkModalProps {
  action: 'unlink' | 'relink';
  student: { id: string; name?: string; parentName?: string; previousParentName?: string | null };
  onClose: () => void;
  onSuccess: () => void;
}

/** Password-confirmed change to a student's parent link, in either direction. */
const ParentLinkModal: React.FC<ParentLinkModalProps> = ({ action, student, onClose, onSuccess }) => {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const formId = `${action}-parent`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setError('');
    setSubmitting(true);
    try {
      await api.post(`/students/${student.id}/${action}-parent`, { password });
      onSuccess();
    } catch (err: any) {
      const data = err.response?.data;
      setError(data?.errorCode === 'WRONG_PASSWORD' ? t('studentManagement.wrongPassword') : data?.message || t('common.error'));
    } finally {
      setSubmitting(false);
    }
  };

  const parentName = action === 'unlink' ? student.parentName : student.previousParentName;

  return (
    <Dialog
      title={t(`studentManagement.${action}ConfirmTitle`)}
      description={[student.name, parentName].filter(Boolean).join(' ← ')}
      onClose={onClose}
      busy={submitting}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant={action === 'unlink' ? 'danger' : 'primary'} loading={submitting} disabled={!password.trim()}>
            {t(`studentManagement.${action}CtaButton`)}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-5">
        {action === 'unlink' ? (
          <div className="text-sm leading-relaxed">
            <p className="font-medium">{t('studentManagement.unlinkWarningHeading')}</p>
            <ul className="mt-2 space-y-1.5 ps-5 list-disc marker:text-slate-400 text-slate-700">
              {[1, 2, 3, 4].map((n) => <li key={n}>{t(`studentManagement.unlinkWarningPoint${n}`)}</li>)}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-slate-700">{t('studentManagement.relinkInfo')}</p>
        )}
        <Field
          label={t('studentManagement.confirmPasswordLabel')}
          type="password"
          autoComplete="current-password"
          value={password}
          disabled={submitting}
          onChange={(e) => { setPassword(e.target.value); setError(''); }}
        />
        {error && <Alert>{error}</Alert>}
      </form>
    </Dialog>
  );
};

export default ParentLinkModal;

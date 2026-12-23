import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import api from '../services/apiService';
import { isValidSaudiId, sanitizeSaudiId } from '../utils/validation';
import { Alert, Button, CodeField, Dialog, Field } from './ui';

interface AddChildDialogProps {
  onClose: () => void;
  onLinked: (name: string) => void;
}

/** Match the child's record first, then confirm with a code sent to the parent's phone. */
const AddChildDialog: React.FC<AddChildDialogProps> = ({ onClose, onLinked }) => {
  const { user, updateUser } = useAuth();
  const { t } = useTranslation();
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState({ nationalId: '', dob: '', phone: user?.phone || '' });
  const [studentId, setStudentId] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [mockOtp, setMockOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidSaudiId(form.nationalId)) return setError(t('common.invalidNationalId'));
    setLoading(true);
    try {
      const { data } = await api.post('/parents/link-request', form);
      setStudentId(data.studentId);
      setMockOtp(data.mockOtp || '');
      setStep(2);
    } catch (err: any) {
      setError(err.response?.data?.message || t('parent.errors.generic'));
    } finally {
      setLoading(false);
    }
  };

  const fillSample = async () => {
    setError('');
    try {
      const { data } = await api.post('/demo/unlinked-student');
      setForm((prev) => ({ ...prev, nationalId: data.nationalId, dob: data.dob }));
    } catch {
      setError(t('parent.errors.generic'));
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/parents/link-verify', { phone: form.phone, otp, studentId });
      if (data.phone && !user?.phone) updateUser({ phone: data.phone });
      onLinked(data.student.name);
    } catch (err: any) {
      setError(err.response?.data?.message || t('parent.errors.wrongOtp'));
      setLoading(false);
    }
  };

  return step === 1 ? (
    <Dialog
      key="match"
      title={t('parent.addStudentTitle')}
      description={t('parent.addStudentSubtitle')}
      onClose={onClose}
      busy={loading}
      footer={<Button type="submit" form="add-child" loading={loading}>{t('parent.matchData')}</Button>}
    >
      <form id="add-child" onSubmit={handleMatch} className="space-y-4">
        {import.meta.env.VITE_DEMO_MODE === 'true' && <Button variant="secondary" onClick={fillSample}>{t('demo.fillSample')}</Button>}
        <Field label={t('parent.nationalId')} hint={t('common.tenDigits')} inputMode="numeric" maxLength={10} dir="ltr" required value={form.nationalId} onChange={(e) => setForm({ ...form, nationalId: sanitizeSaudiId(e.target.value) })} />
        <Field label={t('parent.dob')} type="date" required value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
        {user?.phone
          ? <p className="text-sm text-slate-600">{t('parent.sendCodeTo')} <bdi dir="ltr" className="font-medium text-slate-900 tabular-nums">{user.phone}</bdi></p>
          : <Field label={t('parent.phoneForCode')} type="tel" dir="ltr" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />}
        {error && <Alert>{error}</Alert>}
      </form>
    </Dialog>
  ) : (
    <Dialog
      key="verify"
      title={t('parent.linkConfirmTitle')}
      description={<>{t('parent.otpSentTo')} <bdi dir="ltr" className="tabular-nums">{form.phone}</bdi></>}
      onClose={onClose}
      busy={loading}
      footer={
        <>
          <Button variant="ghost" disabled={loading} onClick={() => { setStep(1); setError(''); }}>{t('parent.editData')}</Button>
          <Button type="submit" form="add-child" loading={loading} disabled={otp.length !== 6}>{t('parent.confirmLink')}</Button>
        </>
      }
    >
      <form id="add-child" onSubmit={handleVerify} className="space-y-4">
        <CodeField label={t('common.verificationCode')} value={otp} onChange={setOtp} demoCode={mockOtp} />
        {error && <Alert>{error}</Alert>}
      </form>
    </Dialog>
  );
};

export default AddChildDialog;

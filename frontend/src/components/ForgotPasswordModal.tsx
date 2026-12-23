import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../services/apiService';
import { Alert, Button, CodeField, Dialog, Field } from './ui';

const STEPS = {
  PHONE: 1,
  OTP: 2,
  NEW_PASSWORD: 3,
  SUCCESS: 4
};

interface ForgotPasswordModalProps {
  onClose: () => void;
}

const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({ onClose }) => {
  const { t } = useTranslation();
  const [step, setStep] = useState(STEPS.PHONE);
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [mockOtp, setMockOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim()) {
      setError(t('forgotPassword.errors.usernameRequired'));
      return;
    }
    if (!/^\d{10}$/.test(phone)) {
      setError(t('forgotPassword.errors.invalidPhone'));
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { username, phone });
      if (data.mockOtp) {
        setMockOtp(data.mockOtp);
        console.log(`\n========================================`);
        console.log(`[MOCK OTP forgot-password]: ${data.mockOtp}`);
        console.log(`========================================\n`);
      }
      setStep(STEPS.OTP);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      setError(axiosErr.response?.data?.message || t('forgotPassword.errors.genericError'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (otpCode.length !== 6) {
      setError(t('forgotPassword.errors.invalidOtp'));
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post('/auth/verify-otp', { phone, otpCode });
      setResetToken(data.resetToken);
      setStep(STEPS.NEW_PASSWORD);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      setError(axiosErr.response?.data?.message || t('forgotPassword.errors.wrongOtp'));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError(t('forgotPassword.errors.shortPassword'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('forgotPassword.errors.passwordMismatch'));
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { resetToken, newPassword });
      setStep(STEPS.SUCCESS);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      setError(axiosErr.response?.data?.message || t('forgotPassword.errors.saveFailed'));
    } finally {
      setLoading(false);
    }
  };

  if (step === STEPS.SUCCESS) {
    return (
      <Dialog
        size="sm"
        title={t('forgotPassword.successTitle')}
        description={t('forgotPassword.successSubtitle')}
        onClose={onClose}
        footer={<Button onClick={onClose}>{t('forgotPassword.backToLogin')}</Button>}
      />
    );
  }

  if (step === STEPS.OTP) {
    return (
      <Dialog
        key="otp"
        size="sm"
        title={t('forgotPassword.otpTitle')}
        description={<>{t('forgotPassword.otpSentTo')} <bdi dir="ltr" className="font-medium text-slate-900">{phone}</bdi></>}
        onClose={onClose}
      >
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <CodeField label={t('common.verificationCode')} value={otpCode} onChange={setOtpCode} demoCode={mockOtp} />
          {error && <Alert>{error}</Alert>}
          <Button type="submit" className="w-full" loading={loading} disabled={otpCode.length !== 6}>{loading ? t('forgotPassword.verifying') : t('forgotPassword.verify')}</Button>
          <Button variant="ghost" className="w-full" onClick={() => { setStep(STEPS.PHONE); setOtpCode(''); setError(''); }}>{t('forgotPassword.changePhone')}</Button>
        </form>
      </Dialog>
    );
  }

  if (step === STEPS.NEW_PASSWORD) {
    return (
      <Dialog key="password" size="sm" title={t('forgotPassword.newPasswordTitle')} description={t('forgotPassword.newPasswordSubtitle')} onClose={onClose}>
        <form onSubmit={handleResetPassword} className="space-y-4">
          <Field label={t('forgotPassword.newPassword')} type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required />
          <Field label={t('forgotPassword.confirmPassword')} type="password" autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required />
          {error && <Alert>{error}</Alert>}
          <Button type="submit" className="w-full" loading={loading}>{loading ? t('forgotPassword.savingPassword') : t('forgotPassword.savePassword')}</Button>
        </form>
      </Dialog>
    );
  }

  return (
    <Dialog key="phone" size="sm" title={t('forgotPassword.title')} description={t('forgotPassword.subtitle')} onClose={onClose}>
      <form onSubmit={handleRequestOtp} className="space-y-4">
        <Field label={t('common.username')} autoComplete="username" autoCapitalize="none" dir="ltr" value={username} onChange={e => setUsername(e.target.value.trim())} required />
        <Field label={t('common.phone')} type="tel" autoComplete="tel" dir="ltr" placeholder="05xxxxxxxx" maxLength={10} value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, ''))} required />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" className="w-full" loading={loading}>{loading ? t('forgotPassword.sending') : t('forgotPassword.sendOtp')}</Button>
      </form>
    </Dialog>
  );
};

export default ForgotPasswordModal;

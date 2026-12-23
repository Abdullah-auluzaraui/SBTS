import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import MainLayout from '../components/MainLayout';
import api from '../services/apiService';
import { Alert, Button, buttonClass, CodeField, Dialog, Field, PageHeader, Segmented, Skeleton, Status, Surface } from '../components/ui';

interface PhoneChangeModalProps {
  onClose: () => void;
  onSuccess: (newPhone: string) => void;
}

const PhoneChangeModal: React.FC<PhoneChangeModalProps> = ({ onClose, onSuccess }) => {
  const { t } = useTranslation();
  const [step, setStep] = useState<number>(1); // 1: enter new phone, 2: enter OTP
  const [newPhone, setNewPhone] = useState<string>('');
  const [otpCode, setOtpCode] = useState<string>('');
  const [mockOtp, setMockOtp] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{10}$/.test(newPhone)) { setError(t('profile.errors.invalidPhone')); return; }
    setLoading(true);
    try {
      const { data } = await api.post('/profile/phone/request', { newPhone });
      if (data.mockOtp) {
        setMockOtp(data.mockOtp);
      }
      setStep(2);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      setError(axiosErr.response?.data?.message || t('profile.errors.genericError'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (otpCode.length !== 6) { setError(t('profile.errors.invalidOtp')); return; }
    setLoading(true);
    try {
      const { data } = await api.put('/profile/phone/verify', { newPhone, otpCode });
      onSuccess(data.phone);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      setError(axiosErr.response?.data?.message || t('profile.errors.wrongOtp'));
    } finally {
      setLoading(false);
    }
  };

  return step === 1 ? (
    <Dialog
      key="phone"
      title={t('profile.changePhoneTitle')}
      description={t('profile.changePhoneSubtitle')}
      onClose={onClose}
      busy={loading}
      footer={<Button type="submit" form="phone-form" loading={loading}>{t('profile.sendCode')}</Button>}
    >
      <form id="phone-form" onSubmit={handleRequestOtp} className="space-y-4">
        <Field label={t('profile.newPhoneLabel')} type="tel" dir="ltr" required maxLength={10} placeholder="05xxxxxxxx" value={newPhone} onChange={(e) => setNewPhone(e.target.value.replace(/\D/g, ''))} />
        {error && <Alert>{error}</Alert>}
      </form>
    </Dialog>
  ) : (
    <Dialog
      key="code"
      title={t('profile.verifyPhoneTitle')}
      description={<>{t('profile.sentTo')} <bdi dir="ltr" className="tabular-nums">{newPhone}</bdi></>}
      onClose={onClose}
      busy={loading}
      footer={
        <>
          <Button variant="ghost" disabled={loading} onClick={() => { setStep(1); setOtpCode(''); setError(''); }}>{t('profile.changePhoneBack')}</Button>
          <Button type="submit" form="phone-form" loading={loading} disabled={otpCode.length !== 6}>{t('profile.verifyPhone')}</Button>
        </>
      }
    >
      <form id="phone-form" onSubmit={handleVerifyOtp} className="space-y-4">
        <CodeField label={t('common.verificationCode')} value={otpCode} onChange={setOtpCode} demoCode={mockOtp} />
        {error && <Alert>{error}</Alert>}
      </form>
    </Dialog>
  );
};

// ─── Main Profile Page ────────────────────────────────────────────────────────
interface UserProfile {
  name?: string;
  email?: string;
  username?: string;
  phone?: string;
  isPhoneVerified?: boolean;
  role?: string;
}

const ProfilePage: React.FC = () => {
  const { t } = useTranslation();
  const { user, updateUser } = useAuth();
  
  const role = user?.role as 'schooladmin' | 'parent' | 'driver' | undefined;
  const dashboardPath = role ? ({ schooladmin: '/admin', parent: '/parent', driver: '/driver' }[role] || '/') : '/';
  
  const [tab, setTab] = useState<'general' | 'security'>('general');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(true);

  // General Info state
  const [name, setName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [username, setUsername] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [genSuccess, setGenSuccess] = useState<string>('');
  const [genError, setGenError] = useState<string>('');

  // Phone change modal
  const [showPhoneModal, setShowPhoneModal] = useState<boolean>(false);

  // Security tab state
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [pwdSaving, setPwdSaving] = useState<boolean>(false);
  const [pwdSuccess, setPwdSuccess] = useState<string>('');
  const [pwdError, setPwdError] = useState<string>('');

  const fetchProfile = useCallback(async () => {
    try {
      const { data } = await api.get('/profile/me');
      setProfile(data.user);
      setName(data.user.name || '');
      setEmail(data.user.email || '');
      setUsername(data.user.username || '');
    } catch {
      setGenError(t('common.loadFailed'));
    } finally {
      setLoadingProfile(false);
    }
  }, [t]);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);

  // Save General Info
  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenError(''); setGenSuccess('');
    setSaving(true);
    try {
      const payload: Record<string, string> = {};
      if (user && user.role !== 'driver') payload.name = name;
      if (user && user.role === 'schooladmin') payload.email = email;
      if (user && ['parent', 'schooladmin'].includes(user.role)) payload.username = username;

      const { data } = await api.put('/profile/me', payload);
      setGenSuccess(t('profile.saveSuccess'));
      updateUser({ name: data.user.name, email: data.user.email, username: data.user.username });
      setProfile(prev => ({ ...prev, ...data.user }));
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      setGenError(axiosErr.response?.data?.message || t('profile.errors.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  // Phone change success
  const handlePhoneChangeSuccess = (newPhone: string) => {
    setShowPhoneModal(false);
    setProfile(prev => ({ ...prev, phone: newPhone, isPhoneVerified: true }));
    updateUser({ phone: newPhone });
    setGenSuccess(t('profile.phoneUpdateSuccess'));
  };

  // ── Change Password ────────────────────────────────────────────────────────
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(''); setPwdSuccess('');
    if (newPassword.length < 6) { setPwdError(t('profile.errors.shortPassword')); return; }
    if (newPassword !== confirmPassword) { setPwdError(t('profile.errors.passwordMismatch')); return; }
    setPwdSaving(true);
    try {
      await api.put('/profile/password', { currentPassword, newPassword });
      setPwdSuccess(t('profile.passwordChangeSuccess'));
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      setPwdError(axiosErr.response?.data?.message || t('profile.errors.changeFailed'));
    } finally {
      setPwdSaving(false);
    }
  };

  const isDriver = role === 'driver';
  const isAdmin = role === 'schooladmin';

  return (
    <MainLayout>
      <div className="w-full max-w-xl mx-auto">
        <Link to={dashboardPath} className={buttonClass('ghost', '-ms-4 mb-2')}><ArrowLeft size={18} className="rtl:rotate-180" aria-hidden />{t('common.back')}</Link>
        <PageHeader title={t('admin.profile')} />

        <Segmented
          className="mb-4"
          label={t('admin.profile')}
          value={tab}
          onChange={setTab}
          options={[{ value: 'general', label: t('profile.generalInfo') }, { value: 'security', label: t('profile.security') }]}
        />

        <Surface className={loadingProfile ? '' : 'p-5 sm:p-6'}>
          {loadingProfile ? <Skeleton rows={4} /> : tab === 'general' ? (
            <form onSubmit={handleSaveGeneral} className="space-y-5">
              <Field label={t('profile.nameLabel')} value={name} disabled={isDriver} hint={isDriver ? t('profile.driverNote') : undefined} onChange={(e) => setName(e.target.value)} />

              {!isDriver && <Field label={t('profile.usernameLabel')} dir="ltr" autoComplete="username" hint={t('profile.usernameHint')} value={username} onChange={(e) => setUsername(e.target.value.trim())} />}
              {isAdmin && <Field label={t('profile.emailLabel')} type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />}

              <div className="flex items-center justify-between gap-3 py-3 border-y border-slate-100">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{t('profile.phoneLabel')}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-4">
                    {profile?.phone ? <bdi dir="ltr" className="tabular-nums">{profile.phone}</bdi> : <span className="text-slate-600">{t('profile.noPhone')}</span>}
                    {profile?.isPhoneVerified && <Status tone="good">{t('profile.verified')}</Status>}
                  </p>
                </div>
                <Button variant="secondary" aria-label={t('profile.changePhoneTitle')} onClick={() => setShowPhoneModal(true)}>{t('profile.changePhone')}</Button>
              </div>

              {genSuccess && <Alert tone="success">{genSuccess}</Alert>}
              {genError && <Alert>{genError}</Alert>}
              {!isDriver && <Button type="submit" className="w-full" loading={saving}>{t('profile.saveChanges')}</Button>}
            </form>
          ) : (
            <form onSubmit={handleChangePassword} className="space-y-5">
              <Field label={t('profile.currentPassword')} type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              <Field label={t('profile.newPassword')} type="password" autoComplete="new-password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              <Field label={t('profile.confirmNewPassword')} type="password" autoComplete="new-password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              {pwdSuccess && <Alert tone="success">{pwdSuccess}</Alert>}
              {pwdError && <Alert>{pwdError}</Alert>}
              <Button type="submit" className="w-full" loading={pwdSaving}>{t('profile.changePassword')}</Button>
            </form>
          )}
        </Surface>
      </div>

      {showPhoneModal && <PhoneChangeModal onClose={() => setShowPhoneModal(false)} onSuccess={handlePhoneChangeSuccess} />}
    </MainLayout>
  );
};

export default ProfilePage;

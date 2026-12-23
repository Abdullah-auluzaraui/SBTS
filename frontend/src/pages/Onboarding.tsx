import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../services/apiService';
import { Loader2 } from 'lucide-react';
import AuthShell from '../components/AuthShell';
import { Alert, Button, Field, buttonClass } from '../components/ui';

interface IInvitation {
    schoolName: string;
    schoolId: string;
    email: string;
}

const Onboarding = () => {
    const [searchParams] = useSearchParams();
    const { t } = useTranslation();
    const token = searchParams.get('token');

    const [verifying, setVerifying] = useState(true);
    const [invitation, setInvitation] = useState<IInvitation | null>(null);
    const [verifyError, setVerifyError] = useState('');

    const [form, setForm] = useState({ username: '', phone: '', password: '', confirmPassword: '' });
    const [formLoading, setFormLoading] = useState(false);
    const [formError, setFormError] = useState('');

    useEffect(() => {
        if (!token) {
            setVerifyError(t('onboarding.errors.invalidToken'));
            setVerifying(false);
            return;
        }

        const verify = async () => {
            try {
                const { data } = await api.get(`/auth/verify-invitation?token=${token}`);
                setInvitation(data.invitation);
            } catch (err: unknown) {
                const axiosErr = err as { response?: { data?: { errorCode?: string; message?: string } } };
                const code = axiosErr.response?.data?.errorCode;
                const messages: Record<string, string> = {
                    INVALID_TOKEN: t('onboarding.errors.invalidToken'),
                    TOKEN_USED: t('onboarding.errors.tokenUsed'),
                    TOKEN_EXPIRED: t('onboarding.errors.tokenExpired')
                };
                setVerifyError(messages[code || ''] || axiosErr.response?.data?.message || t('onboarding.errors.verifyError'));
            } finally {
                setVerifying(false);
            }
        };
        verify();
    }, [token, t]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError('');

        if (!form.phone || !/^\d{10}$/.test(form.phone)) {
            setFormError(t('onboarding.errors.invalidPhone'));
            return;
        }
        if (form.password !== form.confirmPassword) {
            setFormError(t('onboarding.errors.passwordMismatch'));
            return;
        }
        if (form.password.length < 6) {
            setFormError(t('onboarding.errors.shortPassword'));
            return;
        }

        setFormLoading(true);
        try {
            const { data } = await api.post('/auth/accept-invitation', {
                token,
                username: form.username,
                phone: form.phone,
                password: form.password
            });

            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            window.location.href = '/admin';
        } catch (err: unknown) {
            const axiosErr = err as { response?: { data?: { errorCode?: string; message?: string } } };
            const code = axiosErr.response?.data?.errorCode;
            const messages: Record<string, string> = {
                INVALID_TOKEN: t('onboarding.errors.invalidToken'),
                TOKEN_USED: t('onboarding.errors.tokenUsedShort'),
                TOKEN_EXPIRED: t('onboarding.errors.tokenExpiredShort'),
                USER_EXISTS: t('onboarding.errors.usernameTaken')
            };
            setFormError(messages[code || ''] || axiosErr.response?.data?.message || t('onboarding.errors.createError'));
        } finally {
            setFormLoading(false);
        }
    };

    if (verifying) {
        return (
            <AuthShell title={t('onboarding.title')}>
                <p role="status" className="flex items-center gap-3 text-slate-600">
                    <Loader2 size={20} className="animate-spin text-primary-700" aria-hidden />{t('onboarding.verifying')}
                </p>
            </AuthShell>
        );
    }

    if (!invitation) {
        return (
            <AuthShell title={t('onboarding.invitationError')} subtitle={verifyError}>
                <Link to="/login" className={buttonClass('secondary')}>{t('onboarding.goToLogin')}</Link>
            </AuthShell>
        );
    }

    return (
        <AuthShell title={t('onboarding.setupTitle')} subtitle={t('onboarding.setupSubtitle')}>
            <dl className="mb-8 border-s-2 border-primary-700 ps-4">
                <dt className="font-medium">{invitation.schoolName}</dt>
                <dd className="text-sm text-slate-600"><bdi>{invitation.schoolId}</bdi></dd>
                <dd className="text-sm text-slate-600"><bdi>{invitation.email}</bdi></dd>
            </dl>
            <form onSubmit={handleSubmit} className="space-y-5">
                <Field label={t('common.username')} autoComplete="username" autoCapitalize="none" dir="ltr" placeholder="admin_alnour" required value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} />
                <Field label={t('common.phone')} type="tel" autoComplete="tel" dir="ltr" placeholder="05xxxxxxxx" maxLength={10} required value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })} />
                <Field label={t('common.password')} type="password" autoComplete="new-password" required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
                <Field label={t('onboarding.confirmPassword')} type="password" autoComplete="new-password" required value={form.confirmPassword} onChange={e => setForm({ ...form, confirmPassword: e.target.value })} />
                {formError && <Alert>{formError}</Alert>}
                <Button type="submit" loading={formLoading} className="w-full min-h-12">{formLoading ? t('onboarding.creating') : t('onboarding.createAccount')}</Button>
            </form>
        </AuthShell>
    );
};

export default Onboarding;

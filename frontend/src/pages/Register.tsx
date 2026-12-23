import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import api from '../services/apiService';
import AuthShell from '../components/AuthShell';
import { Alert, Button, CodeField, Field, buttonClass } from '../components/ui';
import { isValidSaudiId, sanitizeSaudiId } from '../utils/validation';

const Register: React.FC = () => {
    const [formData, setFormData] = useState({
        name: '',
        username: '',
        email: '',
        password: '',
        phone: '',
        nationalId: '',
        dob: ''
    });

    const [step, setStep] = useState<number>(1);
    const [otp, setOtp] = useState<string>('');
    const [studentId, setStudentId] = useState<string | null>(null);
    const [mockOtp, setMockOtp] = useState<string>('');

    const [error, setError] = useState<string>('');
    const { registerRequest, registerVerify, loading } = useAuth();
    const { t } = useTranslation();

    const handleRequestOTP = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(formData.email)) {
            setError(t('register.errors.invalidEmail'));
            return;
        }

        const usernameRegex = /^[a-zA-Z0-9_]+$/;
        if (!usernameRegex.test(formData.username)) {
            setError(t('register.errors.invalidUsername'));
            return;
        }

        if (formData.password.length < 6) {
            setError(t('register.errors.shortPassword'));
            return;
        }

        if (!isValidSaudiId(formData.nationalId)) {
            setError(t('common.invalidNationalId'));
            return;
        }

        try {
            const data = await registerRequest(
                formData.name,
                formData.username,
                formData.email,
                formData.phone,
                formData.nationalId,
                formData.dob
            ) as { studentId: string; mockOtp?: string };

            setStudentId(data.studentId);
            setStep(2);
            
            if (data.mockOtp) {
                setMockOtp(data.mockOtp);
                console.log(`[Dev/Demo] OTP Code: ${data.mockOtp}`);
            }
        } catch (err: unknown) {
            const apiErr = err as { errorCode?: string; message?: string };
            const errorMessages: Record<string, string> = {
                USER_EXISTS: t('register.errors.userExists'),
                STUDENT_ALREADY_LINKED: t('register.errors.studentLinked'),
                VALIDATION_ERROR: apiErr.message || t('register.errors.validationError'),
                NETWORK_ERROR: t('register.errors.networkError'),
            };
            setError(errorMessages[apiErr.errorCode || ''] || apiErr.message || t('register.errors.verifyFailed'));
        }
    };

    const handleVerifyOTP = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (otp.length !== 6) {
            setError(t('register.errors.invalidOtp'));
            return;
        }

        try {
            await registerVerify(
                formData.name,
                formData.username,
                formData.email,
                formData.password,
                formData.phone,
                otp,
                studentId || ''
            );
        } catch (err: unknown) {
            const apiErr = err as { message?: string };
            setError(apiErr.message || t('register.errors.wrongOtp'));
        }
    };

    const fillSample = async () => {
        setError('');
        try {
            const { data } = await api.post('/demo/unlinked-student');
            const id = Date.now().toString().slice(-8);
            setFormData({
                name: t('demo.sampleParent'), username: `visitor_${id}`, email: `visitor_${id}@example.com`,
                password: 'Aa1234', phone: `05${id}`, nationalId: data.nationalId, dob: data.dob,
            });
        } catch {
            setError(t('register.errors.networkError'));
        }
    };

    const field = (key: keyof typeof formData) => ({
        value: formData[key],
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, [key]: e.target.value }),
        required: true,
    });

    if (step === 2) {
        return (
            <AuthShell
                title={t('register.otpTitle')}
                subtitle={<>{t('register.otpSubtitle')} {t('register.otpSent')} <bdi dir="ltr" className="font-medium text-slate-900">{formData.phone}</bdi></>}
            >
                <form onSubmit={handleVerifyOTP} className="space-y-5">
                    <CodeField label={t('common.verificationCode')} value={otp} onChange={setOtp} demoCode={mockOtp} />
                    {error && <Alert>{error}</Alert>}
                    <Button type="submit" loading={loading} disabled={otp.length !== 6} className="w-full min-h-12">{loading ? t('register.activating') : t('register.confirmAccount')}</Button>
                    <Button variant="ghost" className="w-full" onClick={() => { setStep(1); setError(''); }}>{t('register.editData')}</Button>
                </form>
            </AuthShell>
        );
    }

    return (
        <AuthShell title={t('register.title')} subtitle={t('register.subtitle')}>
            <form onSubmit={handleRequestOTP} className="space-y-8">
                {import.meta.env.VITE_DEMO_MODE === 'true' && <Button variant="secondary" className="w-full" onClick={fillSample}>{t('demo.fillSample')}</Button>}
                <fieldset className="grid sm:grid-cols-2 gap-4">
                    <legend className="mb-4 font-medium">{t('register.parentSection')}</legend>
                    <Field label={t('register.fullName')} autoComplete="name" {...field('name')} />
                    <Field label={t('common.username')} autoComplete="username" autoCapitalize="none" dir="ltr" placeholder="user_name" {...field('username')} />
                    <Field label={t('common.email')} type="email" autoComplete="email" dir="ltr" {...field('email')} />
                    <Field label={t('common.phone')} type="tel" autoComplete="tel" dir="ltr" placeholder="05xxxxxxxx" {...field('phone')} />
                    <Field label={t('common.password')} type="password" autoComplete="new-password" className="sm:col-span-2" {...field('password')} />
                </fieldset>
                <fieldset className="grid sm:grid-cols-2 gap-4">
                    <legend className="mb-4 font-medium">{t('register.studentSection')}</legend>
                    <Field
                        label={t('register.nationalId')}
                        hint={t('common.tenDigits')}
                        inputMode="numeric"
                        maxLength={10}
                        dir="ltr"
                        {...field('nationalId')}
                        onChange={(e) => setFormData({ ...formData, nationalId: sanitizeSaudiId(e.target.value) })}
                    />
                    <Field label={t('register.dob')} type="date" {...field('dob')} />
                </fieldset>
                {error && <Alert>{error}</Alert>}
                <div className="space-y-2">
                    <Button type="submit" loading={loading} className="w-full min-h-12">{loading ? t('register.matching') : t('register.matchingData')}</Button>
                    <Link to="/login" className={buttonClass('ghost', 'w-full')}>{t('register.backToLogin')}</Link>
                </div>
            </form>
        </AuthShell>
    );
};

export default Register;

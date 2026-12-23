import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/AuthService';
import { AppError } from '../utils/AppError';

export const registerRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await AuthService.registerRequest(req.body);
    res.json({
      success: true,
      message: 'تم إرسال رمز التحقق إلى جوالك',
      ...result
    });
  } catch (err) {
    next(err);
  }
};

export const registerVerify = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await AuthService.registerVerify(req.body);
    res.status(201).json({
      success: true,
      ...result
    });
  } catch (err) {
    next(err);
  }
};

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGINS = 10;
// shortcut: failures are counted in this process, move them to the database when the backend runs on more than one instance
const failedLogins = new Map<string, { count: number; until: number }>();

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const now = Date.now();
    for (const [k, v] of failedLogins) if (v.until < now) failedLogins.delete(k);
    const key = `${req.ip}|${String(req.body?.username).toLowerCase()}`;
    const failed = failedLogins.get(key) ?? { count: 0, until: now + LOGIN_WINDOW_MS };
    if (failed.count >= MAX_FAILED_LOGINS) {
      throw new AppError(429, 'RATE_LIMIT_EXCEEDED', 'محاولات كثيرة. انتظر 15 دقيقة ثم حاول مجدداً.');
    }

    // Counted before the check, so parallel guesses cannot slip past the limit
    failedLogins.set(key, { ...failed, count: failed.count + 1 });
    const result = await AuthService.login(req.body);
    failedLogins.delete(key);
    res.json({
      success: true,
      ...result
    });
  } catch (err) {
    next(err);
  }
};

export const verifyInvitation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const token = req.query.token as string;
    if (!token) {
      throw new AppError(400, 'NO_TOKEN');
    }
    const result = await AuthService.verifyInvitation(token);
    res.json({
      success: true,
      invitation: result
    });
  } catch (err) {
    next(err);
  }
};

export const acceptInvitation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const result = await AuthService.acceptInvitation(req.body);
    res.status(201).json({
      success: true,
      ...result
    });
  } catch (err) {
    next(err);
  }
};

export const forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { username, phone } = req.body;
    if (!username || !phone) {
      throw new AppError(400, 'VALIDATION_ERROR');
    }
    const result = await AuthService.forgotPassword(username, phone);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

export const verifyOtp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { phone, otpCode } = req.body;
    if (!phone || !otpCode) {
      throw new AppError(400, 'VALIDATION_ERROR');
    }
    const result = await AuthService.verifyOtp(phone, otpCode);
    res.json({ success: true, message: 'تم التحقق بنجاح', ...result });
  } catch (err) {
    next(err);
  }
};

export const resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { resetToken, newPassword } = req.body;
    if (!resetToken || !newPassword) {
      throw new AppError(400, 'VALIDATION_ERROR');
    }
    await AuthService.resetPassword(resetToken, newPassword);
    res.json({ success: true, message: 'تم تغيير كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.' });
  } catch (err) {
    next(err);
  }
};

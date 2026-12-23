import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Asks for a quick position first (Wi-Fi or cell) and falls back to GPS. */
export const useDeviceLocation = (onFound: (pos: { lat: number; lng: number }) => void) => {
  const { t } = useTranslation();
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  const locate = () => {
    setError('');
    if (!navigator.geolocation) {
      setError(t('locationPicker.errors.noSupport'));
      return;
    }
    setLocating(true);
    const found = (pos: GeolocationPosition) => {
      setLocating(false);
      onFound({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    };
    navigator.geolocation.getCurrentPosition(
      found,
      () => navigator.geolocation.getCurrentPosition(
        found,
        (err) => {
          setLocating(false);
          const key = err.code === err.PERMISSION_DENIED ? 'permissionDenied' : err.code === err.TIMEOUT ? 'timeout' : 'genericGeoError';
          setError(t(`locationPicker.errors.${key}`));
        },
        { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 }
      ),
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 0 }
    );
  };

  return { locate, locating, error, setError };
};

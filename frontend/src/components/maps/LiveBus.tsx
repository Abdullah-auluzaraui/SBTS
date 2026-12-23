import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { io } from 'socket.io-client';
import api from '../../services/apiService';
import { getSocketUrl } from '../../hooks/useNotifications';
import { Alert, Button, Status } from '../ui';
import SharedBusMap from './SharedBusMap';

type LatLng = { lat: number; lng: number };
type Place = { _id?: string; name: string; location?: { coordinates: [number, number] } };

interface LiveData {
    tripActive: boolean;
    routePath: LatLng[];
    school: Place | null;
    myStudents: Place[];
    lastLocation: LatLng | null;
}

interface LiveBusProps {
    busId: string;
    busName: string;
    /** Changes whenever the server reports news about the child, so a started or finished trip shows up at once. */
    refreshKey: number;
}

/** The parent's live map: home and school at rest, the moving bus during a trip. */
const LiveBus: React.FC<LiveBusProps> = ({ busId, busName, refreshKey }) => {
    const { t } = useTranslation();
    const [liveData, setLiveData] = useState<LiveData | null>(null);
    const [error, setError] = useState('');
    const [bus, setBus] = useState<LatLng | null>(null);
    const activeRef = useRef(false);

    const fetchLive = useCallback(async () => {
        try {
            const { data } = await api.get(`/parents/bus/${busId}/live`);
            activeRef.current = data.tripActive;
            setLiveData(data);
            if (!data.tripActive) setBus(null);
            setError('');
        } catch (err: any) {
            setError(err.response?.data?.message || t('common.loadFailed'));
        }
    }, [busId, t]);

    useEffect(() => { fetchLive(); }, [fetchLive, refreshKey]);

    useEffect(() => {
        const token = localStorage.getItem('token');
        if (!token) return;
        const socket = io(getSocketUrl(), { auth: { token } });
        socket.on('bus:location', (payload: LatLng & { busId: string }) => {
            if (String(payload.busId) !== String(busId)) return;
            if (!activeRef.current) {
                activeRef.current = true; // one refetch per started trip
                fetchLive();
            }
            setBus({ lat: payload.lat, lng: payload.lng });
        });
        return () => { socket.disconnect(); };
    }, [busId, fetchLive]);

    // The server sends `lastLocation` without coordinates until the bus reports its first position.
    const last = liveData?.lastLocation?.lat ? liveData.lastLocation : null;
    const busLocation = liveData?.tripActive ? bus ?? last : null;

    return (
        <div className="relative h-full">
            <SharedBusMap
                school={liveData?.school}
                students={liveData?.myStudents}
                busLocation={busLocation}
                busLabel={busName}
                showRouteLine={false}
                glideMs={1500}
            />
            <div className="absolute z-10 top-3 right-3 max-w-[calc(100%-5rem)]">
                {error ? (
                    <div className="flex items-center gap-2 p-1 rounded-control bg-white shadow-floating">
                        <Alert className="flex-1">{error}</Alert>
                        <Button variant="ghost" onClick={fetchLive}>{t('busTracking.retry')}</Button>
                    </div>
                ) : liveData && (
                    <div role="status" className="px-3.5 py-2.5 rounded-control bg-white shadow-floating">
                        <Status tone={liveData.tripActive ? 'warn' : 'idle'}>{t(liveData.tripActive ? 'busTracking.tripActive' : 'busTracking.noActiveTrip')}</Status>
                    </div>
                )}
            </div>
        </div>
    );
};

export default LiveBus;

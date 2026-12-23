import React, { useEffect, useRef } from 'react';
import { MapContainer, Marker, Polyline, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { homeIcon, liveBusIcon, PAGE_DRAGGING, QuietTiles, RIYADH, ROUTE_COLOR, schoolIcon, smallHomeIcon } from './pins';

type LatLng = { lat: number; lng: number };

/**
 * Before the trip: show everything. During it: centre on the bus once, then follow
 * it only when it nears the edge, and stop for good once the person drags the map.
 */
const Camera: React.FC<{ busLocation: LatLng | null; points: [number, number][] }> = ({ busLocation, points }) => {
    const map = useMap();
    const centered = useRef(false);
    const handedOver = useRef(false);
    const pointsKey = points.length ? `${points.length}:${points[0]}:${points[points.length - 1]}` : '';

    useEffect(() => {
        const release = () => { handedOver.current = true; };
        map.on('dragstart', release);
        return () => { map.off('dragstart', release); };
    }, [map]);

    useEffect(() => {
        if (busLocation || centered.current || !points.length) return;
        map.fitBounds(L.latLngBounds(points), { animate: false, padding: [56, 56], maxZoom: 16 });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [map, pointsKey, !busLocation]);

    useEffect(() => {
        if (!busLocation?.lat || !busLocation?.lng || handedOver.current) return;
        const bus: [number, number] = [busLocation.lat, busLocation.lng];
        if (!centered.current) {
            centered.current = true;
            map.setView(bus, 16);
        } else if (!map.getBounds().pad(-0.2).contains(bus)) {
            map.panTo(bus, { animate: true, duration: 0.6 });
        }
    }, [busLocation, map]);
    return null;
};

interface MapStudent {
  _id?: string;
  name: string;
  location?: {
    coordinates: [number, number]; // [lng, lat]
  };
}

interface MapSchool {
  name?: string;
  location?: {
    coordinates: [number, number]; // [lng, lat]
  };
}

interface SharedBusMapProps {
  routePath?: LatLng[];
  school?: MapSchool | null;
  students?: MapStudent[];
  busLocation?: LatLng | null;
  busLabel?: string;
  routeLoading?: boolean;
  showRouteLine?: boolean;
  /** How long the bus takes to reach each new position; match the update interval. */
  glideMs?: number;
}

const toLatLng = (place?: { location?: { coordinates: [number, number] } } | null): [number, number] | null => {
    const c = place?.location?.coordinates;
    return c && c[0] !== 0 ? [c[1], c[0]] : null;
};

const SharedBusMap: React.FC<SharedBusMapProps> = ({ routePath = [], school, students = [], busLocation = null, busLabel, routeLoading = false, showRouteLine = true, glideMs = 300 }) => {
    const { t } = useTranslation();
    const line: [number, number][] = routePath.map(p => [p.lat, p.lng]);
    const schoolPos = toLatLng(school);
    const homes = students.flatMap((s) => { const at = toLatLng(s); return at ? [{ ...s, at }] : []; });
    const points = showRouteLine && line.length ? line : [...homes.map((h) => h.at), ...(schoolPos ? [schoolPos] : [])];

    return (
        <div className="absolute inset-0 z-0" style={{ '--glide': `${glideMs}ms` } as React.CSSProperties}>
            {routeLoading && (
                <div role="status" className="absolute inset-0 z-[1000] bg-white/80 flex flex-col items-center justify-center gap-3">
                    <Loader2 size={28} className="text-primary-700 animate-spin" aria-hidden />
                    <p className="text-sm text-slate-700">{t('fleetMap.calculating')}</p>
                </div>
            )}

            <MapContainer center={schoolPos ?? RIYADH} zoom={13} dragging={PAGE_DRAGGING} className="w-full h-full">
                <QuietTiles />
                <Camera busLocation={busLocation} points={points} />

                {showRouteLine && line.length > 0 && (
                    <Polyline positions={line} pathOptions={{ color: ROUTE_COLOR, weight: 5, opacity: 0.85 }} interactive={false} />
                )}

                {homes.map((s, i) => (
                    <Marker key={s._id || i} position={s.at} icon={homes.length > 3 ? smallHomeIcon : homeIcon} alt={s.name}>
                        <Tooltip direction="top" offset={[0, -18]}>{s.name}</Tooltip>
                    </Marker>
                ))}

                {schoolPos && (
                    <Marker position={schoolPos} icon={schoolIcon} alt={school?.name || t('fleetMap.school')}>
                        <Tooltip direction="top" offset={[0, -20]} permanent>{school?.name || t('fleetMap.school')}</Tooltip>
                    </Marker>
                )}

                {busLocation?.lat && busLocation?.lng && (
                    <Marker position={[busLocation.lat, busLocation.lng]} icon={liveBusIcon} zIndexOffset={1000} alt={busLabel || t('parent.bus')}>
                        {busLabel && <Tooltip direction="top" offset={[0, -26]} permanent>{busLabel}</Tooltip>}
                    </Marker>
                )}
            </MapContainer>
        </div>
    );
};

export default SharedBusMap;

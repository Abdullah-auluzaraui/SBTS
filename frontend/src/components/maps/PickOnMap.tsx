import React, { ReactNode, useEffect, useState } from 'react';
import { MapContainer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { LocateFixed } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Dialog } from '../ui';
import { QuietTiles, RIYADH } from './pins';
import { useDeviceLocation } from './useDeviceLocation';

type LatLng = { lat: number; lng: number };

const PickMarker: React.FC<{ position: LatLng | null; icon: L.DivIcon; label: string; onPick: (p: LatLng) => void }> = ({ position, icon, label, onPick }) => {
  useMapEvents({ click: (e) => onPick(e.latlng) });
  return position && (
    <Marker position={position} icon={icon} draggable alt={label} eventHandlers={{ dragend: (e) => onPick(e.target.getLatLng()) }} />
  );
};

const FlyTo: React.FC<{ target: LatLng | null }> = ({ target }) => {
  const map = useMap();
  useEffect(() => { if (target) map.setView(target, 16); }, [target, map]);
  return null;
};

interface PickOnMapProps {
  title: string;
  description?: ReactNode;
  icon: L.DivIcon;
  /** [lng, lat]; [0, 0] means not set yet. */
  initial?: [number, number] | null;
  /** Ask for the device position when nothing is saved yet. */
  autoLocate?: boolean;
  saveLabel: string;
  save: (pos: LatLng) => Promise<unknown>;
  onSaved: (pos: LatLng) => void;
  onClose: () => void;
}

/** One location dialog for a child's home and for the school. */
const PickOnMap: React.FC<PickOnMapProps> = ({ title, description, icon, initial, autoLocate, saveLabel, save, onSaved, onClose }) => {
  const { t } = useTranslation();
  const saved = initial && initial[0] !== 0 ? { lat: initial[1], lng: initial[0] } : null;
  const [position, setPosition] = useState<LatLng | null>(saved);
  const [target, setTarget] = useState<LatLng | null>(saved);
  const [saving, setSaving] = useState(false);
  const { locate, locating, error, setError } = useDeviceLocation((pos) => { setPosition(pos); setTarget(pos); });

  useEffect(() => { if (!saved && autoLocate) locate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async () => {
    if (!position) return;
    setSaving(true);
    setError('');
    try {
      await save({ lat: position.lat, lng: position.lng });
      onSaved(position);
    } catch (err: any) {
      setError(err.response?.data?.message || t('locationPicker.errors.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      size="lg"
      flush
      title={title}
      description={description ?? t('locationPicker.hint')}
      onClose={onClose}
      busy={saving}
      footer={
        <>
          <Button variant="secondary" icon={LocateFixed} loading={locating} onClick={locate} className="me-auto">{t('locationPicker.useMyLocation')}</Button>
          <Button onClick={handleSave} loading={saving} disabled={!position}>{saveLabel}</Button>
        </>
      }
    >
      {error && <Alert className="mx-5 mb-3">{error}</Alert>}
      <div className="relative z-0 h-[min(28rem,55dvh)]">
        <MapContainer center={saved ?? RIYADH} zoom={13} className="w-full h-full">
          <QuietTiles />
          <PickMarker position={position} icon={icon} label={title} onPick={setPosition} />
          <FlyTo target={target} />
        </MapContainer>
      </div>
    </Dialog>
  );
};

export default PickOnMap;

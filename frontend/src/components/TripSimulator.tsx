import React, { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, Segmented, Status, Surface } from './ui';

interface TripSimulatorProps {
    /** 0 to 100 */
    progress: number;
    /** Speed the server is driving at, null while it stands still */
    speed: number | null;
    /** Student whose card was just read */
    scannedName: string | null;
    onControl: (running: boolean, speed: number) => void;
}

/** Remote control only: the server moves the bus, so the trip goes on when the driver leaves this page. */
const TripSimulator: React.FC<TripSimulatorProps> = ({ progress, speed, scannedName, onControl }) => {
    const { t } = useTranslation();
    const [chosenSpeed, setChosenSpeed] = useState<number>(speed ?? 1);
    const isRunning = speed !== null;
    const isComplete = progress >= 100;

    return (
        <Surface className="p-4" aria-label={t('simulator.mode')}>
            <div className="flex items-center justify-between gap-3 mb-3 text-sm">
                <span role="status" className="min-w-0 truncate">
                    {scannedName
                        ? <Status tone="good" className="text-slate-900">{t('simulator.card_scanned')} {scannedName}</Status>
                        : <span className="text-slate-600">{t('simulator.mode')}</span>}
                </span>
                <span className="text-slate-600 tabular-nums">{progress}%</span>
            </div>
            <div className="h-1 mb-4 rounded-full bg-slate-200 overflow-hidden" aria-hidden>
                <div
                    className="h-full rounded-full bg-amber-400 origin-left rtl:origin-right transition-transform duration-[1500ms] ease-linear"
                    style={{ transform: `scaleX(${progress / 100})` }}
                />
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <Button
                    className="flex-1"
                    variant={isRunning ? 'secondary' : 'primary'}
                    icon={isRunning ? Pause : Play}
                    disabled={isComplete}
                    onClick={() => onControl(!isRunning, chosenSpeed)}
                >
                    {isComplete ? t('simulator.trip_completed') : isRunning ? t('simulator.pause') : t('simulator.start')}
                </Button>
                <Segmented
                    label={t('simulator.speed')}
                    value={chosenSpeed}
                    onChange={(next) => { setChosenSpeed(next); if (isRunning) onControl(true, next); }}
                    options={[1, 5, 10].map((s) => ({ value: s, label: `${s}x` }))}
                />
            </div>
        </Surface>
    );
};

export default TripSimulator;

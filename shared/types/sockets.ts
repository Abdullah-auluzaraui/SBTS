import { GPSCoordinate } from "./gps";
import { AttendanceEvent, TripType, TripStatus } from "./attendance";

export interface ServerToClientEvents {
  "bus:location": (data: {
    busId: string;
    lat: number;
    lng: number;
  }) => void;

  "student:status": (data: {
    busId: string;
    studentId: string;
    /** null: the driver took the last status back */
    event: AttendanceEvent | null;
    tripType: TripType;
    recordedBy?: "NFC" | "manual";
  }) => void;

  /** Progress of the simulated drive; speed is null when it stands still. */
  "trip:sim": (data: { tripId: string; index: number; speed: number | null }) => void;

  "attendance:undone": () => void;

  "trip:status": (data: {
    tripId: string;
    status: TripStatus;
    tripType: TripType;
  }) => void;
}

export interface ClientToServerEvents {
  "driver:location_update": (data: GPSCoordinate & { tripId: string }) => void;
  "driver:set_target": (data: { studentId: string; tripId: string }) => void;
}

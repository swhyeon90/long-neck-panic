export type AltitudeZone = {
  name: string;
  minHeight: number;
  color: number;
};

export const ALTITUDE_ZONES: AltitudeZone[] = [
  { name: 'Savanna', minHeight: 0, color: 0x87ceeb },
  { name: 'Low Troposphere', minHeight: 300, color: 0x78bdf1 },
  { name: 'Cloud Deck', minHeight: 1200, color: 0x68aef0 },
  { name: 'Cruising Altitude', minHeight: 9000, color: 0x2f72c9 },
  { name: 'Stratosphere', minHeight: 12000, color: 0x1b55a5 },
  { name: 'Mesosphere', minHeight: 50000, color: 0x071126 },
  { name: 'Karman Line', minHeight: 100000, color: 0x02030a },
];

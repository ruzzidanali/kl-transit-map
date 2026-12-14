/**
 * Where each station's name goes. By default: to the right on vertical runs, angled up-right on
 * horizontal runs, and beside the line on diagonals. These overrides keep the crowded city centre
 * readable. Offsets are in pixels; `angle` in degrees; `anchor` is the text anchor.
 */
export type LabelSpot = { dx: number; dy: number; angle?: number; anchor?: "start" | "end" | "middle" };

export const LABELS: Record<string, LabelSpot> = {
  "Masjid Jamek": { dx: -12, dy: -6, anchor: "end" },
  "Pasar Seni": { dx: -6, dy: -12, anchor: "end" },
  "KL Sentral": { dx: -12, dy: 6, anchor: "end" },
  "Muzium Negara": { dx: -10, dy: 18, anchor: "end" },
  Merdeka: { dx: -2, dy: 18, anchor: "middle" },
  "Plaza Rakyat": { dx: 2, dy: -13, anchor: "middle" },
  "Hang Tuah": { dx: 12, dy: 14 },
  Pudu: { dx: 12, dy: 4 },
  "Chan Sow Lin": { dx: -12, dy: 4, anchor: "end" },
  Maluri: { dx: 12, dy: -6 },
  "Bukit Bintang": { dx: 12, dy: -6 },
  "Bukit Nanas": { dx: 12, dy: 4 },
  "Raja Chulan": { dx: 10, dy: 4 },
  Imbi: { dx: 10, dy: 4 },
  "Tun Razak Exchange": { dx: 12, dy: 4 },
  Bandaraya: { dx: -12, dy: 4, anchor: "end" },
  "Dang Wangi": { dx: 0, dy: -14, anchor: "middle" },
  "Kampung Baru": { dx: 4, dy: -12, anchor: "end" },
  KLCC: { dx: 0, dy: -14, anchor: "middle" },
  "Ampang Park": { dx: 8, dy: 18 },
  "Persiaran KLCC": { dx: 12, dy: 4 },
  Conlay: { dx: 12, dy: 4 },
  Titiwangsa: { dx: 10, dy: -12 },
  PWTC: { dx: -12, dy: 4, anchor: "end" },
  "Sultan Ismail": { dx: -12, dy: 4, anchor: "end" },
  "Sentul Barat": { dx: -6, dy: 14, angle: -40, anchor: "end" },
  "Bukit Jalil": { dx: -10, dy: -4, anchor: "end" },
  "Medan Tuanku": { dx: 10, dy: 4 },
  "Chow Kit": { dx: 10, dy: 4 },
  "Tun Sambanthan": { dx: 4, dy: 14, angle: 55 },
  Maharajalela: { dx: 4, dy: 14, angle: 55 },
  Cochrane: { dx: 12, dy: 0 },
  Miharja: { dx: 0, dy: 18, anchor: "middle" },
  "Sungai Besi": { dx: 12, dy: -6 },
  "Putra Heights": { dx: -12, dy: 16, anchor: "end" },
  "USJ 7": { dx: -12, dy: 4, anchor: "end" },
  "Bandar Utama": { dx: 6, dy: -12, angle: -40 },
  "Kwasa Damansara": { dx: -12, dy: 4, anchor: "end" },
};

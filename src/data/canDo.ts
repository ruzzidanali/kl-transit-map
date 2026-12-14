/** "What this app can and can't do", in plain words. Keep in step with src/server/securityHeaders.ts. */
export const CAN = [
  {
    en: "Location: once, only when you press Send on a report. It is rounded to about 100 m on your phone first; we check you're at the station, then throw it away.",
    ms: "Lokasi: sekali, hanya apabila anda menekan Hantar pada laporan. Telefon anda membundarkannya kepada kira-kira 100 m dahulu; kami semak anda berada di stesen, kemudian membuangnya.",
  },
  {
    en: "Notifications: only if you turn them on. Turn them off and this phone's alert record is deleted from our server.",
    ms: "Pemberitahuan: hanya jika anda menghidupkannya. Matikan dan rekod amaran telefon ini dipadam dari pelayan kami.",
  },
  {
    en: "Your saved trips and followed stations: on this phone only.",
    ms: "Perjalanan disimpan dan stesen yang diikuti: di telefon ini sahaja.",
  },
];

export const CANNOT = [
  {
    en: "No access to your photos, camera, microphone, contacts, passwords or other apps. Your browser doesn't allow it, and this site also switches those features off for itself.",
    ms: "Tiada akses kepada foto, kamera, mikrofon, kenalan, kata laluan atau aplikasi lain anda. Pelayar anda tidak membenarkannya, dan laman ini juga mematikan ciri-ciri itu untuk dirinya.",
  },
  {
    en: "No sign-in, no ads, no tracking cookies, no analytics. Nothing about your phone (model, browser, exact location) is collected.",
    ms: "Tiada log masuk, tiada iklan, tiada kuki penjejakan, tiada analitik. Tiada apa tentang telefon anda (model, pelayar, lokasi tepat) dikumpul.",
  },
];

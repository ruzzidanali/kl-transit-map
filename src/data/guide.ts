/**
 * First-timer guide. Every section lists where its facts come from and when they were checked.
 * Prices and rules change: re-check the sources and update `lastChecked` before relying on them.
 */
export type GuideSection = {
  id: string;
  path: "malaysian" | "visitor" | "both";
  title: { ms: string; en: string };
  body: { ms: string; en: string }[];
  sources: string[];
  lastChecked: string;
};

const CHECKED = "2026-12-09";

export const GUIDE: GuideSection[] = [
  {
    id: "pay-gates",
    path: "both",
    title: { en: "How to pay at the gates", ms: "Cara membayar di pintu masuk" },
    body: [
      {
        en: "Fare gates take a Touch 'n Go card (Malaysians can also use a MyKad with the Touch 'n Go chip) or a single-journey token. Bank cards, phone wallets and QR codes don't work at the gates yet. Prasarana has said tap-in with cards and QR is coming, but it isn't live.",
        ms: "Pintu tambang menerima kad Touch 'n Go (rakyat Malaysia juga boleh guna MyKad dengan cip Touch 'n Go) atau token perjalanan tunggal. Kad bank, dompet telefon dan kod QR belum boleh digunakan di pintu. Prasarana menyatakan bayaran dengan kad dan QR akan datang, tetapi ia belum dilaksanakan.",
      },
      {
        en: "Tokens are sold at the vending machines in every station. Some MRT machines (starting with TRX and Bukit Bintang) also take credit and debit cards and phone wallets, and every Rapid KL customer service counter takes cards.",
        ms: "Token dijual di mesin layan diri di setiap stesen. Sesetengah mesin MRT (bermula di TRX dan Bukit Bintang) juga menerima kad kredit dan debit serta dompet telefon, dan semua kaunter khidmat pelanggan Rapid KL menerima kad.",
      },
      {
        en: "Keep at least RM5 on a Touch 'n Go card to travel by train. Enter only at gates showing a green tick. Children under 7 travel free.",
        ms: "Pastikan baki sekurang-kurangnya RM5 dalam kad Touch 'n Go untuk naik tren. Masuk hanya di pintu yang menunjukkan tanda hijau. Kanak-kanak bawah 7 tahun percuma.",
      },
    ],
    sources: [
      "https://myrapid.com.my/resources/faqs/",
      "https://www.malaymail.com/news/malaysia/2026/05/22/coming-soon-kls-trains-buses-to-allow-credit-cards-for-tap-in-tap-out-prasarana-says-project-in-award-stage/220862",
      "https://thestar.com.my/tech/tech-news/2025/01/15/trx-and-bukit-bintang-mrt-stations-now-accept-card-payments-at-token-machines",
      "https://www.freemalaysiatoday.com/category/nation/2024/05/01/credit-debit-cards-can-now-be-used-at-all-rapid-kl-counters",
    ],
    lastChecked: CHECKED,
  },
  {
    id: "passes-malaysian",
    path: "malaysian",
    title: { en: "Passes for Malaysians", ms: "Pas untuk rakyat Malaysia" },
    body: [
      {
        en: "My50: RM50 for 30 days of unlimited rides on Rapid KL trains, BRT and buses. For Malaysian citizens, loaded onto a MyKad or MyTentera with the Touch 'n Go chip. It can't be shared or cancelled early. Since 1 June 2026 it can no longer be bought in advance.",
        ms: "My50: RM50 untuk 30 hari perjalanan tanpa had dengan tren, BRT dan bas Rapid KL. Untuk warganegara Malaysia, dimuatkan ke MyKad atau MyTentera dengan cip Touch 'n Go. Ia tidak boleh dikongsi atau dibatalkan awal. Sejak 1 Jun 2026 ia tidak lagi boleh dibeli lebih awal.",
      },
      {
        en: "Rapid Kota (Malaysians only): RM10 for 1 day or RM25 for 3 days of unlimited rides. Rapid Keluarga (Malaysians only): RM30 for one day of family travel. Rapid Bulanan: RM150 for 30 days, open to everyone.",
        ms: "Rapid Kota (rakyat Malaysia sahaja): RM10 untuk 1 hari atau RM25 untuk 3 hari tanpa had. Rapid Keluarga (rakyat Malaysia sahaja): RM30 untuk satu hari perjalanan keluarga. Rapid Bulanan: RM150 untuk 30 hari, terbuka kepada semua.",
      },
    ],
    sources: [
      "https://myrapid.com.my/resources/faqs/",
      "https://paultan.org/2025/12/17/prices-of-some-rapid-kl-passes-to-be-adjusted-from-jan-1-2026-my50-emas-mesra-remains-unchanged/",
      "https://paultan.org/2026/05/29/my50-pass-advanced-purchase-discontinued-fr-june-1/",
      "https://www.lowyat.net/2025/376380/rapid-kl-to-revise-travel-pass-prices-from-january-2026-my50-unaffected/",
    ],
    lastChecked: CHECKED,
  },
  {
    id: "passes-concession",
    path: "malaysian",
    title: { en: "Discounts: students, seniors, OKU", ms: "Diskaun: pelajar, warga emas, OKU" },
    body: [
      {
        en: "Rapid Pelajar gives Malaysian students 50% off cash fares, and Rapid Emas gives Malaysian senior citizens 50% off. Rapid Mesra gives registered Malaysian persons with disabilities (OKU) free unlimited travel.",
        ms: "Rapid Pelajar memberi pelajar Malaysia diskaun 50% daripada tambang tunai, dan Rapid Emas memberi warga emas Malaysia diskaun 50%. Rapid Mesra memberi orang kurang upaya (OKU) berdaftar perjalanan percuma tanpa had.",
      },
      {
        en: "Apply online at myrapid.com.my, or at the concession counters at Pasar Seni bus hub or MRT Conlay station.",
        ms: "Mohon dalam talian di myrapid.com.my, atau di kaunter konsesi di hab bas Pasar Seni atau stesen MRT Conlay.",
      },
    ],
    sources: [
      "https://www.businesstoday.com.my/2025/12/29/rapid-kl-rolls-out-new-fare-products-effective-jan-1-2026/",
      "https://myrapid.com.my/our-products/concession-cards",
      "https://myrapid.com.my/our-products/oku-smile",
    ],
    lastChecked: CHECKED,
  },
  {
    id: "passes-visitor",
    path: "visitor",
    title: { en: "Passes for visitors", ms: "Pas untuk pelancong" },
    body: [
      {
        en: "Rapid Kembara: unlimited rides on Rapid KL trains, BRT and buses. RM25 for 1 day, RM55 for 3 days, and RM110 for 7 days (the 7-day pass was added in November 2026). It goes on a Touch 'n Go NFC card and is sold at Rapid KL customer service counters and in the Touch 'n Go eWallet app.",
        ms: "Rapid Kembara: perjalanan tanpa had dengan tren, BRT dan bas Rapid KL. RM25 untuk 1 hari, RM55 untuk 3 hari, dan RM110 untuk 7 hari (pas 7 hari diperkenalkan pada November 2026). Ia dimuatkan ke kad Touch 'n Go NFC dan dijual di kaunter khidmat pelanggan Rapid KL dan dalam aplikasi Touch 'n Go eWallet.",
      },
      {
        en: "Staying a month? Rapid Bulanan is RM150 for 30 days. Only riding once or twice? A token or a Touch 'n Go card for each trip is usually cheaper than a pass. Rapid Kota and My50 are for Malaysian citizens only.",
        ms: "Tinggal sebulan? Rapid Bulanan berharga RM150 untuk 30 hari. Hanya naik sekali dua? Token atau kad Touch 'n Go untuk setiap perjalanan biasanya lebih murah daripada pas. Rapid Kota dan My50 untuk warganegara Malaysia sahaja.",
      },
    ],
    sources: [
      "https://mrt.com.my/fare/rapid_kembara_pass.htm",
      "https://says.com/my/news/seven-day-rapid-kembara-travel-pass",
      "https://support.tngdigital.com.my/hc/en-my/articles/55041002514713-Can-foreign-tourists-buy-the-Rapid-Kota-Pass",
      "https://www.lowyat.net/2025/376380/rapid-kl-to-revise-travel-pass-prices-from-january-2026-my50-unaffected/",
    ],
    lastChecked: CHECKED,
  },
  {
    id: "first-ride",
    path: "both",
    title: { en: "Your first ride, step by step", ms: "Perjalanan pertama anda, langkah demi langkah" },
    body: [
      {
        en: "1. Plan the trip in this app. Note the line colour and the direction: \"towards Gombak\" means the platform for trains ending at Gombak.",
        ms: "1. Rancang perjalanan dalam aplikasi ini. Ingat warna laluan dan arahnya: \"arah ke Gombak\" bermaksud platform untuk tren yang berakhir di Gombak.",
      },
      {
        en: "2. Buy a token from the machine, or check your Touch 'n Go card has at least RM5.",
        ms: "2. Beli token dari mesin, atau pastikan kad Touch 'n Go anda ada baki sekurang-kurangnya RM5.",
      },
      {
        en: "3. Tap your card or token at a gate with a green tick, then follow the signs for your line and direction.",
        ms: "3. Ketik kad atau token anda di pintu yang bertanda hijau, kemudian ikut papan tanda untuk laluan dan arah anda.",
      },
      {
        en: "4. At an interchange, follow the signs for the next line. The app shows how long the change takes.",
        ms: "4. Di stesen pertukaran, ikut papan tanda ke laluan seterusnya. Aplikasi menunjukkan berapa lama masa untuk bertukar.",
      },
      {
        en: "5. At your stop, tap out at the exit gate. Fares depend on where you entered and left, so keep your card or token until you're out.",
        ms: "5. Di stesen anda, ketik keluar di pintu keluar. Tambang bergantung pada stesen masuk dan keluar, jadi simpan kad atau token anda sehingga anda keluar.",
      },
    ],
    sources: ["https://myrapid.com.my/resources/faqs/"],
    lastChecked: CHECKED,
  },
  {
    id: "rules",
    path: "both",
    title: { en: "Rules on board", ms: "Peraturan dalam tren" },
    body: [
      {
        en: "No eating or drinking past the fare gates, on platforms or on trains. Don't bring very large or excessive luggage, and never leave bags unattended.",
        ms: "Dilarang makan atau minum selepas pintu tambang, di platform atau dalam tren. Jangan bawa bagasi yang terlalu besar atau banyak, dan jangan tinggalkan beg tanpa pengawasan.",
      },
      {
        en: "MRT Kajang and Putrajaya Line trains have women-only coaches in the middle of the train, marked in pink on the platform and doors. Men travelling with women still use the other coaches.",
        ms: "Tren MRT Laluan Kajang dan Putrajaya mempunyai gerabak khas wanita di bahagian tengah tren, bertanda merah jambu di platform dan pintu. Lelaki yang menemani wanita tetap menggunakan gerabak lain.",
      },
    ],
    sources: [
      "https://myrapid.com.my/conditions-of-carriage",
      "https://www.businesstoday.com.my/2023/10/07/rapid-rail-to-draw-up-measures-for-women-only-coaches/",
      "https://says.com/my/news/mrt-women-only-coach-men-malaysia-enforcement",
    ],
    lastChecked: CHECKED,
  },
  {
    id: "tips",
    path: "both",
    title: { en: "Good to know", ms: "Perlu tahu" },
    body: [
      {
        en: "Some stations with different names are a short walk apart, shown as dotted lines on the map: KL Sentral and Muzium Negara, Bukit Nanas and Dang Wangi, Merdeka and Plaza Rakyat, Persiaran KLCC and KLCC. The planner uses these walks when they're faster.",
        ms: "Sesetengah stesen yang berlainan nama hanya dekat berjalan kaki, ditunjukkan dengan garis putus-putus di peta: KL Sentral dan Muzium Negara, Bukit Nanas dan Dang Wangi, Merdeka dan Plaza Rakyat, Persiaran KLCC dan KLCC. Perancang menggunakan laluan jalan kaki ini jika lebih cepat.",
      },
      {
        en: "Each station card in the app says whether every platform has step-free access, and shows the next trains in each direction. The first and last trains for each line are below.",
        ms: "Setiap kad stesen dalam aplikasi menyatakan sama ada setiap platform ada akses tanpa tangga, dan menunjukkan tren seterusnya bagi setiap arah. Tren pertama dan terakhir setiap laluan ada di bawah.",
      },
    ],
    sources: ["https://developer.data.gov.my/realtime-api/gtfs-static"],
    lastChecked: CHECKED,
  },
];

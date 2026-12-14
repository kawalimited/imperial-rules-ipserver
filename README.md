# Imperial Hardcore | Java Edition — Website Publik

Website publik **Imperial Hardcore | Java Edition** untuk pemain dan pengunjung umum dengan tampilan identitas asli, atmosfer hitam–merah gelap, panduan bergabung langsung ke server, serta pemantauan **Player Online** secara real-time melalui backend Vercel Serverless Function.

## Struktur Folder

```text
imperial-hardcore-public/
├── public/                              # Output directory untuk Vercel (static frontend)
│   ├── index.html                       # Halaman utama publik (tanpa pendaftaran/admin)
│   ├── css/
│   │   ├── variables.css                # CSS variables (palet hitam, merah gelap, crimson)
│   │   ├── style.css                    # Gaya dasar halaman, background gradasi, tipografi
│   │   ├── components.css               # Navbar, tombol, card, join-box, rules, FAQ
│   │   ├── animations.css               # Scroll reveal, ripple tombol, transisi details
│   │   └── responsive.css               # Breakpoint mobile/tablet & reduced-motion
│   ├── js/
│   │   ├── main.js                      # Entry point & auto-refresh status setiap 30 detik
│   │   ├── config.js                    # Konfigurasi default tampilan & teks rules
│   │   ├── utils.js                     # Helper bersama ($, esc, clone, copyText)
│   │   ├── services/
│   │   │   └── api.js                   # Komunikasi ke endpoint /api/server-status
│   │   └── modules/
│   │       ├── navigation.js            # Render Info Server, Player Online, & Copy IP
│   │       ├── animations.js            # IntersectionObserver scroll reveal & ripple tombol
│   │       ├── rules.js                 # Parser & pencarian rules server
│   │       └── faq.js                   # Interaksi accordion FAQ
│   └── assets/
│       └── logos/
│           └── imperial-hardcore-logo.jpg
├── api/
│   ├── _lib/
│   │   └── minecraft.js                 # Ping Minecraft Java SLP (TCP) + cache + fallback
│   └── server-status.js                 # GET /api/server-status
├── scripts/
│   ├── build.mjs                        # Validasi build production & sintaks modul
│   └── test-e2e.mjs                     # Pengujian E2E aset publik & status server MC
├── server.mjs                           # Server pengembangan lokal
├── package.json
├── vercel.json
├── .env.example
├── .gitignore
└── README.md
```

## Menjalankan Secara Lokal

```bash
cp .env.example .env
npm run build
npm test
npm run dev
```

Buka `http://127.0.0.1:3000` di browser.

## Environment Variables (Vercel)

Atur di **Vercel Dashboard → Project → Settings → Environment Variables**:

- `MINECRAFT_SERVER_IP` — Alamat IP/domain server Minecraft (contoh: `basic.raehost.com`)
- `MINECRAFT_SERVER_PORT` — Port server Minecraft Java (contoh: `19209`)
- `MINECRAFT_SERVER_VERSION` *(opsional)* — Label versi default saat server sedang offline (contoh: `Java Edition`)

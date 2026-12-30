import { PrismaClient, Category, Difficulty } from "@prisma/client";
import { hashFlag } from "../src/lib/flag";

const prisma = new PrismaClient();

const CHALLENGES = [
  {
    slug: "01-idor-receipt",
    title: "Receipt Access Control",
    description:
      "Latihan audit kontrol akses objek pada layanan struk belanja terisolasi. Evaluasi apakah server memverifikasi kepemilikan data sebelum menampilkan dokumen.",
    category: Category.WEB,
    difficulty: Difficulty.EASY,
    points: 100,
    targetUrl: process.env.CHALLENGE_IDOR_URL ?? "http://localhost:8001",
    rawFlag:
      process.env.SEED_FLAG_IDOR ?? "CTF{idor_receipt_broken_object_level_auth}",
    hints: [
      {
        order: 1,
        cost: 15,
        content:
          "Periksa parameter pengenal dokumen yang dikirim pada permintaan HTTP ketika membuka halaman struk.",
      },
      {
        order: 2,
        cost: 25,
        content:
          "Bandingkan apakah endpoint melakukan pengecekan kepemilikan pengguna terhadap ID dokumen yang diminta.",
      },
    ],
  },
  {
    slug: "02-jwt-panel",
    title: "Token Verification Panel",
    description:
      "Latihan verifikasi integritas token autentikasi pada panel terisolasi. Tinjau bagaimana klaim peran dan tanda tangan token divalidasi di sisi server.",
    category: Category.WEB,
    difficulty: Difficulty.MEDIUM,
    points: 200,
    targetUrl: process.env.CHALLENGE_JWT_URL ?? "http://localhost:8002",
    rawFlag:
      process.env.SEED_FLAG_JWT ?? "CTF{jwt_weak_secret_admin_escalation}",
    hints: [
      {
        order: 1,
        cost: 25,
        content:
          "Inspeksi struktur header dan payload token sesi yang tersimpan di browser untuk memahami klaim yang dipakai server.",
      },
      {
        order: 2,
        cost: 40,
        content:
          "Perhatikan kekuatan kunci penandatanganan serta apakah konfigurasi verifikasi algoritma sudah diterapkan secara ketat.",
      },
    ],
  },
  {
    slug: "03-sqli-catalog",
    title: "Catalog Query Safety",
    description:
      "Latihan audit keamanan kueri pencarian katalog produk pada container sandbox. Analisis bagaimana input filter diproses ke lapisan basis data.",
    category: Category.WEB,
    difficulty: Difficulty.MEDIUM,
    points: 250,
    targetUrl: process.env.CHALLENGE_SQLI_URL ?? "http://localhost:8003",
    rawFlag:
      process.env.SEED_FLAG_SQLI ?? "CTF{sqli_union_catalog_extraction}",
    hints: [
      {
        order: 1,
        cost: 30,
        content:
          "Amati respons pencarian katalog ketika parameter filter menerima karakter tanda baca khusus.",
      },
      {
        order: 2,
        cost: 50,
        content:
          "Pelajari pentingnya kueri berparameter (prepared statements) untuk mencegah perubahan struktur kueri.",
      },
    ],
  },
  {
    slug: "04-ssrf-preview",
    title: "URL Preview Boundary",
    description:
      "Latihan validasi batas jaringan pada fitur pratinjau tautan server-side. Evaluasi pembatasan host tujuan yang boleh diakses oleh server.",
    category: Category.WEB,
    difficulty: Difficulty.HARD,
    points: 350,
    targetUrl: process.env.CHALLENGE_SSRF_URL ?? "http://localhost:8004",
    rawFlag:
      process.env.SEED_FLAG_SSRF ?? "CTF{ssrf_internal_metadata_leak}",
    hints: [
      {
        order: 1,
        cost: 40,
        content:
          "Periksa apakah fitur pratinjau URL membatasi skema protokol dan alamat jaringan lokal di dalam container.",
      },
      {
        order: 2,
        cost: 60,
        content:
          "Tinjau layanan internal yang hanya berjalan pada loopback container sandbox serta cara menerapkan allowlist domain.",
      },
    ],
  },
];

async function main() {
  for (const item of CHALLENGES) {
    const flagHash = hashFlag(item.rawFlag);

    const challenge = await prisma.challenge.upsert({
      where: { slug: item.slug },
      update: {
        title: item.title,
        description: item.description,
        category: item.category,
        difficulty: item.difficulty,
        points: item.points,
        targetUrl: item.targetUrl,
        flagHash,
        isActive: true,
      },
      create: {
        slug: item.slug,
        title: item.title,
        description: item.description,
        category: item.category,
        difficulty: item.difficulty,
        points: item.points,
        targetUrl: item.targetUrl,
        flagHash,
        isActive: true,
      },
    });

    for (const hint of item.hints) {
      await prisma.hint.upsert({
        where: {
          challengeId_order: {
            challengeId: challenge.id,
            order: hint.order,
          },
        },
        update: {
          content: hint.content,
          cost: hint.cost,
        },
        create: {
          challengeId: challenge.id,
          order: hint.order,
          content: hint.content,
          cost: hint.cost,
        },
      });
    }
  }

  console.log(`Seeded ${CHALLENGES.length} challenges and their hints.`);
}

main()
  .catch((error) => {
    console.error("Failed to seed database:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

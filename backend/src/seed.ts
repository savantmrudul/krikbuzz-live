import "dotenv/config";
import { prisma } from "./lib/prisma";
import bcrypt from "bcryptjs";

async function main() {
  console.log("🌱 Seeding database...");

  // Always re-hash on seed so passwords are guaranteed correct
  const adminPassword = process.env.ADMIN_SEED_PASSWORD || (process.env.NODE_ENV === "production" ? undefined : "Admin@123456");
  const adminHash = adminPassword ? await bcrypt.hash(adminPassword, 12) : undefined;
  const fanHash = await bcrypt.hash("Fan@123456", 12);

  if (adminHash) await prisma.user.upsert({
    where: { email: "admin@krikbuzz.live" },
    update: { password: adminHash, role: "ADMIN" },
    create: { email: "admin@krikbuzz.live", name: "Admin", password: adminHash, role: "ADMIN" },
  });

  await prisma.user.upsert({
    where: { email: "fan@krikbuzz.live" },
    update: { password: fanHash, role: "FAN" },
    create: { email: "fan@krikbuzz.live", name: "Cricket Fan", password: fanHash, role: "FAN" },
  });

  await prisma.match.upsert({
    where: { id: "demo" },
    update: { status: "LIVE" },
    create: {
      id: "demo",
      title: "India vs Australia — T20 Showdown",
      team1: "India",
      team2: "Australia",
      status: "LIVE",
    },
  });

  console.log("✅ Seed complete");
  if (adminHash) console.log("   Admin: admin@krikbuzz.live (configured seed password)");
  console.log("   Fan   : fan@krikbuzz.live   / Fan@123456");
}

main().catch(console.error).finally(() => prisma.$disconnect());

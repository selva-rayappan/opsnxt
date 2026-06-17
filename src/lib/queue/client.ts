import PgBoss from "pg-boss";

const globalForBoss = globalThis as unknown as { boss: PgBoss };

let boss: PgBoss;

export async function getQueue(): Promise<PgBoss> {
  if (globalForBoss.boss) return globalForBoss.boss;

  boss = new PgBoss({
    connectionString: process.env["DATABASE_URL"],
    onComplete: true,
  });

  boss.on("error", (error) => {
    console.error("[pg-boss] error:", error);
  });

  await boss.start();

  if (process.env.NODE_ENV !== "production") {
    globalForBoss.boss = boss;
  }

  return boss;
}

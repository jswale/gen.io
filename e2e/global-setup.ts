import { execSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(__dirname, "..");

// Avant la session E2E, purge la base dev pour éviter l'accumulation de
// données entre les runs (ce qui ralentit les tests et peut saturer SQLite).
export default function globalSetup() {
  execSync(
    `"${path.join(root, "node_modules", ".bin", "prisma")}" db execute --stdin --schema prisma/schema.prisma`,
    {
      cwd: root,
      input: [
        "DELETE FROM Media;",
        "DELETE FROM Session;",
        "DELETE FROM TreeMember;",
        "DELETE FROM Change;",
        "DELETE FROM Membership;",
        "DELETE FROM Person;",
        "DELETE FROM Tree;",
        "DELETE FROM User;",
      ].join("\n"),
      stdio: "pipe",
      env: { ...process.env },
    },
  );
}
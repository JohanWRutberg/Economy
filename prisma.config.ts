import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    // Migreringar går mot Neons direkta adress när den finns.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
  },
});

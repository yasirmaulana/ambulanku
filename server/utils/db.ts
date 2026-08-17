import { PrismaClient } from "@prisma/client"

let prisma: PrismaClient | null = null

export function getDb(): PrismaClient {
  if (prisma) {
    return prisma
  }

  prisma = new PrismaClient()
  return prisma
}

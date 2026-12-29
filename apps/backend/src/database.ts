import { Prisma } from '@prisma/client';

export function databaseUrlWithPoolLimit(value: string | undefined): string | undefined {
  if (!value) return value;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
  if (!url.searchParams.has('connection_limit')) url.searchParams.set('connection_limit', '1');
  return url.toString();
}

export function isDatabaseCapacityError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === 'P2037' || error.code === 'P2024';
  }
  return error instanceof Prisma.PrismaClientInitializationError &&
    /too many connections|too many clients|remaining connection slots/i.test(error.message);
}

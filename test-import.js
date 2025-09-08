// Simple test to verify workspace imports work
try {
  // Test if we can import from shared package
  const shared = await import('./packages/shared/dist/index.js');
  console.log('✅ Shared package import successful');
  console.log('Available exports:', Object.keys(shared));
} catch (error) {
  console.log('❌ Shared package import failed:', error.message);
}

try {
  // Test if we can import Prisma client from the generated location
  const prismaClient = await import('./packages/backend/src/generated/prisma-client/index.js');
  console.log('✅ Prisma client import successful');
} catch (error) {
  console.log('❌ Prisma client import failed (expected if not generated yet):', error.message);
}
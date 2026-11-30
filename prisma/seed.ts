import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const count = await prisma.attendanceSheet.count();
  if (count === 0) {
    const today = new Date().toLocaleDateString('en-GB');
    await prisma.attendanceSheet.create({
      data: {
        title: `Attendance — ${today}`,
        status: 'open',
      },
    });
    console.log('✅ Default attendance sheet created.');
  } else {
    console.log(`✅ Attendance database ready (${count} sheet(s)).`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

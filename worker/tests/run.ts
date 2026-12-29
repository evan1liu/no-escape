import { runAndroidTests } from './android.test.ts';
import { runApiQuickstartTests } from './api-quickstart.test.ts';
import { runCoreTests } from './core.test.ts';
import { runMdmProfilesTests } from './mdm-profiles.test.ts';

async function main() {
  const lockedEff = await runCoreTests();
  await runApiQuickstartTests();
  await runMdmProfilesTests(lockedEff);
  await runAndroidTests();
  console.log('ALL WORKER UNIT TESTS PASSED');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

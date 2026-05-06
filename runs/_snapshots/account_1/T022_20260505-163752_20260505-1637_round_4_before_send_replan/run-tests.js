import { createVitest } from 'vitest/node';

async function runTests() {
  console.log('Starting tests...');
  
  try {
    const vitest = await createVitest('test', {
      configFile: './vitest.config.ts',
    });
    
    console.log('Vitest created, starting run...');
    const result = await vitest.run();
    
    console.log('Tests completed!');
    console.log('Result:', result);
    
    process.exit(result ? 0 : 1);
  } catch (error) {
    console.error('Error running tests:', error);
    process.exit(1);
  }
}

runTests();

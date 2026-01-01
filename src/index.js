#!/usr/bin/env node

import readline from 'readline';
import { exec } from 'child_process';

async function main() {
  console.log('🍎 Apple App Store Review Scraper');
  console.log('=================================\n');

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const question = (prompt) => {
    return new Promise((resolve) => {
      rl.question(prompt, resolve);
    });
  };

  console.log('Choose interface mode:');
  console.log('1. 🌐 Web Interface (opens in Chrome)');
  console.log('2. 💻 Command Line Interface');
  console.log('3. ❌ Exit\n');

  const choice = await question('Select option (1-3): ');

  rl.close();

  switch (choice) {
    case '1':
      console.log('\n🌐 Starting web server...');
      exec('node src/webServer.js', (error, stdout, stderr) => {
        if (error) {
          console.error('❌ Error starting web server:', error);
          return;
        }
        console.log(stdout);
        if (stderr) console.error(stderr);
      });
      break;

    case '2':
      console.log('\n💻 Starting CLI mode...');
      const { default: ReviewScraperCLI } = await import('./cli.js');
      const cli = new ReviewScraperCLI();
      await cli.start();
      break;

    case '3':
      console.log('👋 Goodbye!');
      process.exit(0);
      break;

    default:
      console.log('❌ Invalid option. Please restart and choose 1, 2, or 3.');
      process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down gracefully...');
  process.exit(0);
});

main().catch(error => {
  console.error('❌ Application error:', error.message);
  process.exit(1);
});
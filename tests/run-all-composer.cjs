// VENGIANCE Composer Test Runner
// Runs composer-test.mjs and reports results

const { spawn } = require('child_process');
const path = require('path');

const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
};

function section(msg) {
  console.log(`\n${colors.bold}${colors.cyan}${msg}${colors.reset}\n`);
}

function main() {
  section('VENGIANCE Composer Engine — Test Runner');
  console.log(`${colors.dim}Date: ${new Date().toISOString()}${colors.reset}\n`);

  const testFile = path.join(__dirname, 'composer-test.mjs');

  return new Promise((resolve) => {
    const proc = spawn(process.execPath, [testFile], {
      cwd: path.resolve(__dirname, '..'),
      stdio: 'pipe',
      shell: false,
    });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (d) => {
      const str = d.toString();
      stdout += str;
      // Colorize output in real-time
      const colored = str
        .replace(/PASS/g, `${colors.green}PASS${colors.reset}`)
        .replace(/FAIL/g, `${colors.red}FAIL${colors.reset}`)
        .replace(/WARN/g, `${colors.yellow}WARN${colors.reset}`);
      process.stdout.write(colored);
    });

    proc.stderr.on('data', (d) => {
      const str = d.toString();
      stderr += str;
      process.stderr.write(`${colors.red}${str}${colors.reset}`);
    });

    proc.on('close', (code) => {
      const passMatch = stdout.match(/PASS=(\d+)/);
      const failMatch = stdout.match(/FAIL=(\d+)/);
      const warnMatch = stdout.match(/WARN=(\d+)/);
      const totalMatch = stdout.match(/TOTAL=(\d+)/);

      const pass = passMatch ? parseInt(passMatch[1], 10) : 0;
      const fail = failMatch ? parseInt(failMatch[1], 10) : 0;
      const warn = warnMatch ? parseInt(warnMatch[1], 10) : 0;
      const total = totalMatch ? parseInt(totalMatch[1], 10) : 0;

      const score = total > 0 ? Math.round((pass / total) * 100) : 0;

      console.log(`\n${colors.bold}${colors.white}════════════════════════════════════════════${colors.reset}`);
      console.log(`${colors.bold}  COMPOSER TEST SUITE — FINAL RESULTS${colors.reset}`);
      console.log(`${colors.bold}${colors.white}════════════════════════════════════════════${colors.reset}`);
      console.log(`  ${colors.green}PASS${colors.reset}:  ${pass}`);
      console.log(`  ${colors.red}FAIL${colors.reset}:  ${fail}`);
      console.log(`  ${colors.yellow}WARN${colors.reset}:  ${warn}`);
      console.log(`  TOTAL: ${total}`);

      let statusColor = colors.green;
      let statusIcon = '✓';
      if (fail > 0) { statusColor = colors.red; statusIcon = '✗'; }
      else if (warn > 0) { statusColor = colors.yellow; statusIcon = '⚠'; }

      console.log(`\n  ${statusColor}${colors.bold}HEALTH SCORE: ${score}%${colors.reset}`);
      if (fail === 0) {
        console.log(`  ${statusColor}${colors.bold}${statusIcon} ALL COMPOSER TESTS PASSED${colors.reset}`);
      } else {
        console.log(`  ${statusColor}${colors.bold}${statusIcon} ${fail} TEST(S) FAILED${colors.reset}`);
      }

      if (stderr) {
        console.log(`\n${colors.dim}Stderr output:${colors.reset}`);
        console.log(`${colors.red}${stderr.trim()}${colors.reset}`);
      }

      console.log(`\n${colors.dim}Exit code: ${code}${colors.reset}`);
      resolve(code);
    });
  });
}

main().then((code) => {
  process.exit(code ?? 0);
}).catch((e) => {
  console.error(`${colors.red}Runner crashed: ${e.message}${colors.reset}`);
  process.exit(1);
});

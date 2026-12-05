import {formatGuardRule, parseGuardRule, prepareGuardInstruction} from '../src/settlement-guard.js';

const [command, ...args] = process.argv.slice(2);
const usage = [
  'node scripts/guard.mjs rule UTC_MINUTE THRESHOLD',
  'node --use-env-proxy scripts/guard.mjs check MARKET AUTHORITY YES_OR_NO EXACT_RULE',
].join('\n');

async function run() {
  if (command === 'rule' && args.length === 2) {
    const [minuteUTC, threshold] = args;
    const name = formatGuardRule({minuteUTC,threshold});
    if (!name) throw new Error('Use an ISO UTC minute with seconds 00 and a positive USD threshold with exactly two decimal places.');
    console.log(name);
    return;
  }
  if (command !== 'check' || args.length !== 4) throw new Error(usage);
  const [marketAddress, authority, proposedSide, expectedName] = args;
  if (!['YES','NO'].includes(proposedSide) || !parseGuardRule(expectedName)) throw new Error(usage);
  const decision = await prepareGuardInstruction({marketAddress,authority,proposedSide,expectedName});
  console.log(JSON.stringify(decision));
  if (decision.decision !== 'READY' || !decision.instruction) process.exitCode = 2;
}

try {
  await run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

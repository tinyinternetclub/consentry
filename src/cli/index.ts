import { startProxy } from '../proxy/index.js';
import { startApi } from '../api/index.js';

const argv = process.argv.slice(2); // drop 'node' and script path
const subcommand = argv[0];

if (subcommand === 'wrap') {
  // Everything after '--' is the real server command + args
  // e.g. consentry wrap -- npx @modelcontextprotocol/server-github
  const separatorIndex = argv.indexOf('--');

  if (separatorIndex === -1 || separatorIndex === argv.length - 1) {
    console.error('Usage: consentry wrap -- <command> [args...]');
    process.exit(1);
  }

  const [command, ...args] = argv.slice(separatorIndex + 1);
  startApi();
  startProxy(command, args);
} else {
  console.error(`Unknown command: ${subcommand}`);
  console.error('Usage: consentry wrap -- <command> [args...]');
  process.exit(1);
}

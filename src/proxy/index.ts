import { spawn } from "child_process";

export function startProxy(command: string, args: string[]): void {
  const child = spawn(command, args, {
    stdio: ["pipe", "pipe", "pipe"],
  });

  process.stdin.pipe(child.stdin);
  child.stdout.pipe(process.stdout);
  child.stderr.pipe(process.stderr);
}

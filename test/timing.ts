/**
 * Milliseconds of processor time `fn` takes on this thread. Unlike the clock, it leaves out the time spent waiting
 * while other programs or test files use the processor, so a speed limit holds on a busy machine too.
 */
export function cpuMs(fn: () => void): number {
  const from = process.threadCpuUsage();
  fn();
  const used = process.threadCpuUsage(from);
  return (used.user + used.system) / 1000;
}

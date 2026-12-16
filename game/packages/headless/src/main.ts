import { SIM_TICKS, simulate } from "./simulate.js";

function seedArg(argv: string[]): number {
  const i = argv.indexOf("--seed");
  const v = i >= 0 ? Number(argv[i + 1]) : 1;
  if (!Number.isInteger(v)) throw new Error("--seed needs an integer");
  return v;
}

const seed = seedArg(process.argv);
console.log(`seed=${seed} ticks=${SIM_TICKS} hash=${simulate(seed, SIM_TICKS)}`);

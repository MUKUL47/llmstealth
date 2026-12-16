export interface StepResult {
  steps: number;
  alpha: number;
}

export class FixedStepper {
  private acc = 0;

  constructor(
    readonly stepMs: number,
    // After a stall (background tab) we drop time instead of replaying hundreds of ticks.
    readonly maxSteps = 5,
  ) {}

  advance(elapsedMs: number): StepResult {
    this.acc += Math.max(0, elapsedMs);
    let steps = Math.floor(this.acc / this.stepMs);
    this.acc -= steps * this.stepMs;
    if (steps > this.maxSteps) {
      steps = this.maxSteps;
      this.acc = 0;
    }
    return { steps, alpha: this.acc / this.stepMs };
  }
}

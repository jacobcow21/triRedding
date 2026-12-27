import { Component, computed, input } from '@angular/core';
import { Frame, Movement, Point3 } from '../core/models';

export type View = 'side' | 'front';
type Point2 = [number, number];

/** Limb widths as fractions of body height. */
const LIMBS = [
  ['hip', 'knee', 0.07],
  ['knee', 'ankle', 0.05],
  ['heel', 'toe', 0.03],
  ['shoulder', 'elbow', 0.045],
  ['elbow', 'hand', 0.036],
] as const;

const HEAD = 0.062;
const WHEEL = 0.195;
const PLATE = 0.129;

/** The joint each angle is measured at, with the two points either side of it. */
const ANGLE_AT: Record<string, [string, string, string]> = {
  knee: ['hip_r', 'knee_r', 'ankle_r'],
  elbow: ['shoulder_r', 'elbow_r', 'hand_r'],
  hip: ['shoulder_r', 'hip_r', 'knee_r'],
};

/**
 * Draws one moment of a movement. It only knows joint positions, so frames captured from video
 * would draw the same way as the built-in ones.
 */
@Component({
  selector: 'app-movement-stage',
  host: { '[attr.data-sport]': 'movement().sport' },
  template: `
    <svg
      [attr.viewBox]="viewBox()"
      role="img"
      [attr.aria-label]="movement().name + ', ' + view() + ' view'"
    >
      @let s = movement().scene;
      @let box = bounds();

      @if (s.water_y !== null) {
        <rect
          class="water"
          [attr.x]="box.x"
          [attr.width]="box.w"
          [attr.y]="-s.water_y"
          [attr.height]="box.y + box.h + s.water_y"
        />
        <line
          class="scenery"
          [attr.x1]="box.x"
          [attr.x2]="box.x + box.w"
          [attr.y1]="-s.water_y"
          [attr.y2]="-s.water_y"
        />
      }
      @if (s.ground_y !== null) {
        <line
          class="scenery"
          [attr.x1]="box.x"
          [attr.x2]="box.x + box.w"
          [attr.y1]="-s.ground_y"
          [attr.y2]="-s.ground_y"
        />
      }
      @if (bike(); as b) {
        <g class="scenery bike">
          @for (wheel of b.wheels; track $index) {
            <ellipse
              [attr.cx]="wheel[0]"
              [attr.cy]="wheel[1]"
              [attr.rx]="b.wheelWidth"
              [attr.ry]="wheelRadius"
            />
          }
          <path [attr.d]="b.frame" />
          <ellipse
            [attr.cx]="b.center[0]"
            [attr.cy]="b.center[1]"
            [attr.rx]="b.crankWidth"
            [attr.ry]="s.crank_radius"
          />
        </g>
        <line
          class="crank"
          [attr.x1]="b.center[0]"
          [attr.y1]="b.center[1]"
          [attr.x2]="b.pedal[0]"
          [attr.y2]="b.pedal[1]"
        />
      }

      <path class="trace" [attr.d]="trace()" />

      @for (limb of behind(); track $index) {
        <line
          [class]="limb.side"
          [attr.x1]="limb.a[0]"
          [attr.y1]="limb.a[1]"
          [attr.x2]="limb.b[0]"
          [attr.y2]="limb.b[1]"
          [attr.stroke-width]="limb.width"
        />
      }
      @if (view() === 'front') {
        <path class="barbell" [attr.d]="barbell()" />
      }
      <path class="trunk" [attr.d]="trunk()" />
      <circle class="head" [attr.cx]="head()[0]" [attr.cy]="head()[1]" [attr.r]="headRadius" />
      @for (limb of inFront(); track $index) {
        <line
          [class]="limb.side"
          [attr.x1]="limb.a[0]"
          [attr.y1]="limb.a[1]"
          [attr.x2]="limb.b[0]"
          [attr.y2]="limb.b[1]"
          [attr.stroke-width]="limb.width"
        />
      }
      @if (view() === 'side') {
        <path class="barbell" [attr.d]="barbell()" />
      }
      @if (measured(); as m) {
        <path class="angle" [attr.d]="m.lines" />
        <circle class="joint" [attr.cx]="m.joint[0]" [attr.cy]="m.joint[1]" r="0.013" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      display: block;
      width: 100%;
      max-height: 460px;
    }
    line,
    path {
      stroke-linecap: round;
      stroke-linejoin: round;
      fill: none;
    }
    .water {
      fill: var(--water);
    }
    .scenery {
      stroke: var(--rope);
      stroke-width: 0.007;
      fill: none;
    }
    .near {
      stroke: var(--sport);
    }
    .far {
      stroke: color-mix(in oklab, var(--sport) 48%, var(--page));
    }
    .trunk {
      stroke: var(--ink-soft);
      fill: var(--ink-soft);
      stroke-width: 0.1;
    }
    .head {
      fill: var(--ink-soft);
    }
    .crank,
    .barbell {
      stroke: var(--ink);
      stroke-width: 0.014;
    }
    .trace {
      stroke: var(--sport);
      stroke-width: 0.005;
      opacity: 0.55;
    }
    .angle {
      stroke: var(--page);
      stroke-width: 0.008;
    }
    .joint {
      fill: var(--page);
    }
  `,
})
export class MovementStage {
  readonly movement = input.required<Movement>();
  /** 0 to 1 through the cycle. */
  readonly phase = input.required<number>();
  readonly view = input<View>('side');
  /** Key of the angle to mark on the body. */
  readonly angle = input<string | null>(null);

  protected readonly headRadius = HEAD;
  protected readonly wheelRadius = WHEEL;

  /** Screen position of a joint. From the front, the athlete's right is on your left. */
  private readonly project = computed(() => {
    const side = this.view() === 'side';
    return ([x, y, z]: Point3 | number[]): Point2 => [side ? x : -z, -y];
  });

  /** The pose between the two nearest frames. */
  private readonly pose = computed<Frame>(() => {
    const frames = this.movement().frames;
    const at = (((this.phase() % 1) + 1) % 1) * frames.length;
    const from = frames[Math.floor(at) % frames.length];
    const to = frames[(Math.floor(at) + 1) % frames.length];
    const t = at - Math.floor(at);
    return Object.fromEntries(
      Object.entries(from).map(([joint, a]) => {
        const b = to[joint];
        return [joint, a.map((v, i) => v + (b[i] - v) * t) as Point3];
      }),
    );
  });

  /** Fixed for the whole cycle, so the picture never resizes while it plays. */
  protected readonly bounds = computed(() => {
    const project = this.project();
    const { frames, scene } = this.movement();
    const points = frames.flatMap((frame) => Object.values(frame).map(project));
    if (this.bike()) {
      for (const [x, y] of this.bike()!.wheels) {
        const w = this.bike()!.wheelWidth;
        points.push([x - w, y + WHEEL], [x + w, y + WHEEL]);
      }
    }
    if (scene.barbell && this.view() === 'front') points.push([-0.52, -0.5], [0.52, -0.5]);
    const pad = 0.1;
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    let x = Math.min(...xs) - pad;
    let w = Math.max(...xs) + pad - x;
    const y = Math.min(...ys) - pad;
    const h = Math.max(...ys) + (scene.ground_y !== null ? 0.03 : pad) - y;
    // Never narrower than it is tall, so front views don't become a thin strip.
    if (w < h * 1.15) {
      x -= (h * 1.15 - w) / 2;
      w = h * 1.15;
    }
    return { x, y, w, h };
  });

  protected readonly viewBox = computed(() => {
    const { x, y, w, h } = this.bounds();
    return `${x} ${y} ${w} ${h}`;
  });

  private limbs(side: 'l' | 'r') {
    const pose = this.pose();
    const project = this.project();
    return LIMBS.map(([a, b, width]) => ({
      side: side === 'r' ? 'near' : 'far',
      a: project(pose[`${a}_${side}`]),
      b: project(pose[`${b}_${side}`]),
      width,
    }));
  }

  /** From the side the trunk hides the left limbs. From the front it hides neither. */
  protected readonly behind = computed(() => (this.view() === 'side' ? this.limbs('l') : []));
  protected readonly inFront = computed(() =>
    this.view() === 'side' ? this.limbs('r') : [...this.limbs('l'), ...this.limbs('r')],
  );
  protected readonly head = computed(() => this.project()(this.pose()['head']));

  protected readonly trunk = computed(() => {
    const pose = this.pose();
    // Pulled in from the joints, so the limbs stay visible at its edges.
    const middle = (a: Point3, b: Point3) => a.map((v, i) => (v + b[i]) / 2);
    const inset = (joint: string, other: string) => {
      const centre = middle(pose[joint], pose[other]);
      return this.project()(pose[joint].map((v, i) => centre[i] + (v - centre[i]) * 0.6));
    };
    const corners = [
      inset('shoulder_l', 'shoulder_r'),
      inset('shoulder_r', 'shoulder_l'),
      inset('hip_r', 'hip_l'),
      inset('hip_l', 'hip_r'),
    ];
    return `M${corners.map((c) => c.join(',')).join('L')}Z`;
  });

  protected readonly trace = computed(() => {
    const { frames, trace } = this.movement();
    const project = this.project();
    return `M${frames.map((frame) => project(frame[trace]).join(',')).join('L')}Z`;
  });

  protected readonly measured = computed(() => {
    const joints = ANGLE_AT[this.angle() ?? ''];
    if (!joints) return null;
    const [a, joint, b] = joints.map((j) => this.project()(this.pose()[j]));
    const toward = (end: Point2): string => {
      const long = Math.hypot(end[0] - joint[0], end[1] - joint[1]) || 1;
      const reach = Math.min(0.09, long) / long;
      return `${joint[0] + (end[0] - joint[0]) * reach},${joint[1] + (end[1] - joint[1]) * reach}`;
    };
    return { joint, lines: `M${toward(a)}L${joint.join(',')}L${toward(b)}` };
  });

  protected readonly barbell = computed(() => {
    if (!this.movement().scene.barbell) return '';
    const pose = this.pose();
    const side = this.view() === 'side';
    const at = (hand: Point3, z: number) => this.project()([hand[0], hand[1], z]);
    const plate = ([x, y]: Point2) => {
      const [rx, ry] = [side ? PLATE : 0.012, PLATE];
      return `M${x - rx},${y}a${rx},${ry} 0 1 0 ${2 * rx},0a${rx},${ry} 0 1 0 ${-2 * rx},0`;
    };
    const [right, left] = [pose['hand_r'], pose['hand_l']];
    const bar = `M${at(left, -0.5).join(',')}L${at(right, 0.5).join(',')}`;
    return bar + plate(at(right, 0.42)) + (side ? '' : plate(at(left, -0.42)));
  });

  /** A plain outline of a bike around the solved crank, saddle and handlebar. */
  protected readonly bike = computed(() => {
    const { crank_center: c, crank_radius: r, saddle, handlebar } = this.movement().scene;
    if (!c || !r || !saddle || !handlebar) return null;
    const project = this.project();
    const side = this.view() === 'side';
    const turn = 2 * Math.PI * this.phase();
    const [rear, front]: Point2[] = [
      [c[0] - 0.235, c[1] + 0.04],
      [c[0] + 0.345, c[1] + 0.04],
    ];
    const seat: Point2 = [saddle[0] * 0.93, saddle[1] * 0.93];
    const head: Point2 = [handlebar[0] - 0.075, handlebar[1] - 0.06];
    const path = (...points: Point2[]) =>
      `M${points.map(([x, y]) => project([x, y, 0]).join(',')).join('L')}`;
    return {
      center: project([c[0], c[1], 0]),
      pedal: project([c[0] + r * Math.sin(turn), c[1] + r * Math.cos(turn), side ? 0 : 0.0955]),
      crankWidth: side ? r : 0.004,
      wheelWidth: side ? WHEEL : 0.008,
      wheels: [project([...rear, 0]), project([...front, 0])],
      frame: path(seat, c, rear, seat, head, c) + path(front, head, handlebar),
    };
  });
}

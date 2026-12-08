// Cards in a row reveal one after another as they scroll in.
export const stagger = (i: number) => ({ animationRange: `entry ${i * 8}% entry ${60 + i * 8}%` });

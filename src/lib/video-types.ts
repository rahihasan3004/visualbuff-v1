// Fonts and resources are tagged with these, so people and their AI can filter by the kind of video.
export const VIDEO_TYPES = ["saas", "explainer", "vox", "talking-head"] as const;
export type VideoType = (typeof VIDEO_TYPES)[number];
export const VIDEO_TYPE_LABELS: Record<VideoType, string> = {
  saas: "SaaS",
  explainer: "Explainer",
  vox: "Vox style",
  "talking-head": "Talking head",
};

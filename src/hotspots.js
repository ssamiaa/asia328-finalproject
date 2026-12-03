/**
 * Clickable labels pinned to points on the model.
 *
 * Positions are in meters, in the model's own coordinates (after it is
 * centered on the ground). When the real model arrives, open the site,
 * hold Alt (Option on Mac) and click a spot on the model. The browser
 * console prints its position, which you can paste into `position` below.
 */
export const hotspots = [
  {
    title: "Mihrab",
    text: "The niche in the qibla wall that marks the direction of Mecca.",
    position: [0, 2.5, -14.4],
  },
  {
    title: "Dome",
    text: "Placeholder: describe how your dome lets light into the hall.",
    position: [0, 21, 0],
  },
  {
    title: "Minaret",
    text: "Placeholder: the minaret as landmark and call to prayer.",
    position: [15, 27, 37],
  },
  {
    title: "Courtyard",
    text: "Placeholder: a shared space for ablution and gathering.",
    position: [0, 1.6, 26],
  },
  {
    title: "Entrance",
    text: "Placeholder: the threshold between street and sacred space.",
    position: [0, 5.5, 15.5],
  },
];

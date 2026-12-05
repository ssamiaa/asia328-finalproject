/**
 * The design choices shown in the 3D tour.
 *
 * - parts:  which pieces of the SketchUp model light up (matched against
 *           part names from the model, e.g. "CH_Mihrab_Frame").
 * - view:   where the camera flies to: [camera position], [look-at point],
 *           in meters, in the model's own coordinates.
 * - pin:    where the numbered marker sits on the model.
 * - inspo:  the tradition or precedent it draws on.
 *
 * Edit the text freely. Model layout for reference:
 *   prayer hall z = -24..0, courtyard z = 0..26, entrance gate z = 26,
 *   men's wing x < -11, women's wing x > 11, minaret at (14, -17).
 */
export const features = [
  {
    id: "dome",
    title: "The Glass Dome",
    inspo: "Contemporary mosques of light",
    text:
      "Instead of a solid dome, the prayer hall is crowned with glass, so daylight falls straight onto the worshippers below and shifts through the day. Like many contemporary mosques, it treats light itself as the main ornament.",
    parts: /CH_Glass_Dome|CH_Dome_Drum|Drum_Panel|CH_Dome_Finial/,
    view: [[26, 30, 16], [0, 14, -12]],
    pin: [0, 21.5, -12],
  },
  {
    id: "mihrab",
    title: "Mihrab & Minbar",
    inspo: "Islamic tradition",
    text:
      "The qibla wall faces Mecca, the direction of prayer. Its tiled mihrab niche marks that direction, and to its right stands the stepped minbar, the pulpit from which the Friday sermon is given.",
    parts: /CH_Mihrab|CH_Minbar/,
    view: [[-5, 5.5, -6], [0, 3.2, -23]],
    pin: [0, 7.6, -23],
    inside: true,
  },
  {
    id: "zellige",
    title: "Zellige & Geometry",
    inspo: "Moroccan zellij · Al-Qarawiyyin",
    text:
      "A band of zellige tile runs around the hall and a geometric ceiling covers it, echoing the Moroccan zellij tilework of places like Al-Qarawiyyin in Fez. As is traditional in mosques, pattern and geometry take the place of images of people or animals.",
    parts: /Dado|Zellige|Geometric_Ceiling|Fountain_Star_Inlay|Mihrab_Niche_Tile|Prayer_Carpet|Hall_Carpet/,
    view: [[8, 4, -3], [-6, 2, -16]],
    pin: [-10.2, 1.8, -12],
    inside: true,
  },
  {
    id: "jali",
    title: "Jali Screens",
    inspo: "Jali & mashrabiya screens",
    text:
      "Pierced lattice screens fill the entrance portals and line the women's side of the main hall. Known as jali in South Asia and mashrabiya in the Arab world, they filter light into soft patterns and give privacy without solid walls.",
    parts: /Jali|CH_Womens_Screen|Pishtaq/,
    view: [[6, 7, 20], [0, 8, 0]],
    pin: [0, 12, 1.6],
  },
  {
    id: "courtyard",
    title: "Courtyard & Fountain",
    inspo: "The courtyard (sahn) tradition",
    text:
      "An open courtyard, or sahn, sits in front of the prayer hall with a tiered fountain, reflecting pools and water walls, following the long tradition of fountain courtyards like the one at Al-Qarawiyyin. It also links the men's and women's wings.",
    parts: /Fountain|Reflecting_Pool|Pool_|Water_Wall|Bench_Fountain|Bench_Pool|Italian_Cypress/,
    view: [[16, 14, 34], [0, 1, 12]],
    pin: [0, 4.5, 13],
  },
  {
    id: "wings",
    title: "Equal Prayer Wings",
    inspo: "Equal space for women",
    text:
      "The men's and women's wings are exact mirror images: the same entrance portal, skylight dome, prayer hall and wudu (ablution) rooms. Women's space is designed with equal care, not as an afterthought.",
    parts: /^Womens_|^Mens_/,
    view: [[0, 62, 52], [0, 0, 6]],
    pin: [19, 13, 0],
  },
  {
    id: "minaret",
    title: "The Square Minaret",
    inspo: "Maghrebi minarets",
    text:
      "A square minaret with a balcony and lantern rises beside the prayer hall. Square towers are typical of North African (Maghrebi) minarets, including Al-Qarawiyyin's. It is the mosque's landmark, traditionally where the call to prayer is given.",
    parts: /Minaret/,
    view: [[34, 18, 4], [14, 17, -17]],
    pin: [14, 30.5, -17],
  },
];

/** Parts hidden when "Roof off" is on, to see inside. */
export const ROOF_PARTS = /Roof|Parapet|Geometric_Ceiling|Glass_Dome|Dome_Drum|Drum_Panel|Dome_Finial|Skylight|Chandelier/;

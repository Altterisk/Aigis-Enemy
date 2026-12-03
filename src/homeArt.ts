// Pictures the home page uses: story backgrounds picked by hand and one unit's full art.

/** The hero's scene and the unit standing in it. */
export const HERO_SCENE = "r9712";
export const HERO_UNIT = 2940; // Sybilla (Hero)

/** Hero scene when HERO_SCENE fails to load. */
export const DEFAULT_SCENE = "r9801"; // tower over plains

/** The picture on each section card. */
export const CARD_SCENES: Record<string, string> = {
  "/units": "r9887",
  "/prince": "r9883",
  "/collection": "r9858",
  "/enemies": "r9896",
  "/stages": "r9917",
  "/story": "r9934",
  "/buffs": "r9937",
  "/costgen": "r9928",
  "/dps": "r9939",
  "/team": "r9823",
  "/weather": "r9936",
};

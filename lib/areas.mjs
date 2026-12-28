// Oʻahu ZIP codes: which area guide each belongs to, the local name, and a rough centre for homes with a hidden address.
export const ZIPS = {
  96734: ['kailua', 'Kailua', 21.398, -157.742], 96795: ['kailua', 'Waimānalo', 21.343, -157.715],
  96744: ['kaneohe', 'Kāneʻohe', 21.418, -157.808],
  96816: ['kahala-diamond-head', 'Kaimukī and Kāhala', 21.283, -157.797],
  96821: ['hawaii-kai', 'ʻĀina Haina', 21.285, -157.752], 96825: ['hawaii-kai', 'Hawaiʻi Kai', 21.29, -157.702],
  96815: ['waikiki-kakaako', 'Waikīkī', 21.279, -157.826], 96814: ['waikiki-kakaako', 'Ala Moana', 21.297, -157.843],
  96813: ['waikiki-kakaako', 'Downtown and Kakaʻako', 21.302, -157.855], 96826: ['waikiki-kakaako', 'McCully and Mōʻiliʻili', 21.292, -157.829],
  96822: ['nuuanu-manoa', 'Mānoa and Makiki', 21.31, -157.825], 96817: ['nuuanu-manoa', 'Nuʻuanu', 21.325, -157.857],
  96707: ['kapolei-ewa', 'Kapolei and Ko Olina', 21.34, -158.08], 96706: ['kapolei-ewa', 'ʻEwa Beach', 21.325, -158.02],
  96712: ['north-shore', 'Haleʻiwa', 21.6, -158.1], 96791: ['north-shore', 'Waialua', 21.575, -158.125], 96731: ['north-shore', 'Kahuku', 21.675, -157.96],
  96762: ['north-shore', 'Lāʻie', 21.645, -157.925], 96717: ['north-shore', 'Hauʻula', 21.61, -157.91], 96730: ['north-shore', 'Kaʻaʻawa', 21.555, -157.855],
  96792: ['waianae', 'Waiʻanae', 21.43, -158.18],
  96701: ['central', 'ʻAiea', 21.39, -157.93], 96782: ['central', 'Pearl City', 21.41, -157.965], 96797: ['central', 'Waipahu', 21.4, -158.01],
  96789: ['central', 'Mililani', 21.45, -158.01], 96786: ['central', 'Wahiawā', 21.5, -158.02], 96818: ['central', 'Salt Lake', 21.35, -157.93], 96819: ['central', 'Kalihi and Moanalua', 21.345, -157.88],
};
// Two ZIP codes straddle two guides, so those homes are placed by their position.
export function areaOf(h) {
  const [area, place] = ZIPS[h.zip];
  if (!h.approx && h.zip === '96813' && h.lat > 21.312) return ['nuuanu-manoa', 'Pacific Heights and Nuʻuanu'];
  if (!h.approx && h.zip === '96815' && h.lat < 21.2705 && h.lon > -157.8215) return ['kahala-diamond-head', 'Diamond Head'];
  return [area, place];
}
export const WEST = new Set(['kapolei-ewa', 'waianae']);

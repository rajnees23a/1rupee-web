// Coarse stylised outline of India (lon, lat) used for the canvas map.
// Not survey-accurate — it is a visual silhouette, not a political boundary.
export const INDIA_OUTLINE: [number, number][] = [
  [74.0, 34.5],
  [76.5, 35.5],
  [78.5, 34.6],
  [79.5, 33.0],
  [78.8, 31.5],
  [81.0, 30.3],
  [83.0, 29.2],
  [85.5, 28.2],
  [88.0, 27.5],
  [88.9, 27.3],
  [89.5, 26.8],
  [92.0, 26.9],
  [94.0, 27.5],
  [95.5, 28.5],
  [97.3, 28.2],
  [96.5, 27.2],
  [97.0, 26.0],
  [96.0, 23.9],
  [94.5, 24.0],
  [93.3, 24.0],
  [92.5, 22.2],
  [91.0, 23.0],
  [89.0, 22.0],
  [88.1, 21.6],
  [86.9, 21.5],
  [85.0, 19.5],
  [83.0, 18.0],
  [81.0, 16.3],
  [80.3, 15.8],
  [80.2, 13.5],
  [79.8, 12.0],
  [79.3, 10.3],
  [78.2, 9.0],
  [77.5, 8.1],
  [76.5, 8.9],
  [75.8, 11.5],
  [74.8, 13.5],
  [73.8, 15.5],
  [72.9, 18.5],
  [72.6, 20.0],
  [72.8, 21.7],
  [70.0, 22.0],
  [68.9, 23.5],
  [68.2, 24.2],
  [70.5, 25.8],
  [71.0, 27.8],
  [73.0, 29.5],
  [74.5, 31.5],
  [74.0, 32.8],
];

export type Place = {
  city: string;
  state: string;
  lon: number;
  lat: number;
  weight: number;
};

export const PLACES: Place[] = [
  { city: "Mumbai", state: "Maharashtra", lon: 72.88, lat: 19.08, weight: 10 },
  { city: "Pune", state: "Maharashtra", lon: 73.86, lat: 18.52, weight: 6 },
  { city: "Nagpur", state: "Maharashtra", lon: 79.09, lat: 21.15, weight: 3 },
  { city: "Delhi", state: "Delhi", lon: 77.21, lat: 28.61, weight: 10 },
  { city: "Noida", state: "Uttar Pradesh", lon: 77.39, lat: 28.54, weight: 5 },
  { city: "Gurugram", state: "Haryana", lon: 77.03, lat: 28.46, weight: 4 },
  { city: "Jaipur", state: "Rajasthan", lon: 75.79, lat: 26.91, weight: 4 },
  { city: "Jodhpur", state: "Rajasthan", lon: 73.02, lat: 26.24, weight: 2 },
  { city: "Ahmedabad", state: "Gujarat", lon: 72.57, lat: 23.02, weight: 5 },
  { city: "Surat", state: "Gujarat", lon: 72.83, lat: 21.17, weight: 3 },
  { city: "Indore", state: "Madhya Pradesh", lon: 75.86, lat: 22.72, weight: 3 },
  { city: "Bhopal", state: "Madhya Pradesh", lon: 77.41, lat: 23.26, weight: 2 },
  { city: "Lucknow", state: "Uttar Pradesh", lon: 80.95, lat: 26.85, weight: 4 },
  { city: "Varanasi", state: "Uttar Pradesh", lon: 82.97, lat: 25.32, weight: 2 },
  { city: "Kanpur", state: "Uttar Pradesh", lon: 80.33, lat: 26.45, weight: 3 },
  { city: "Patna", state: "Bihar", lon: 85.14, lat: 25.59, weight: 3 },
  { city: "Ranchi", state: "Jharkhand", lon: 85.31, lat: 23.34, weight: 2 },
  { city: "Kolkata", state: "West Bengal", lon: 88.36, lat: 22.57, weight: 7 },
  { city: "Bhubaneswar", state: "Odisha", lon: 85.82, lat: 20.3, weight: 2 },
  { city: "Guwahati", state: "Assam", lon: 91.74, lat: 26.14, weight: 2 },
  { city: "Imphal", state: "Manipur", lon: 93.94, lat: 24.82, weight: 1 },
  { city: "Shillong", state: "Meghalaya", lon: 91.88, lat: 25.58, weight: 1 },
  { city: "Bengaluru", state: "Karnataka", lon: 77.59, lat: 12.97, weight: 9 },
  { city: "Mysuru", state: "Karnataka", lon: 76.64, lat: 12.3, weight: 2 },
  { city: "Hyderabad", state: "Telangana", lon: 78.49, lat: 17.39, weight: 7 },
  { city: "Chennai", state: "Tamil Nadu", lon: 80.27, lat: 13.08, weight: 7 },
  { city: "Coimbatore", state: "Tamil Nadu", lon: 76.96, lat: 11.02, weight: 3 },
  { city: "Madurai", state: "Tamil Nadu", lon: 78.12, lat: 9.93, weight: 2 },
  { city: "Kochi", state: "Kerala", lon: 76.27, lat: 9.93, weight: 3 },
  { city: "Thiruvananthapuram", state: "Kerala", lon: 76.95, lat: 8.52, weight: 2 },
  { city: "Visakhapatnam", state: "Andhra Pradesh", lon: 83.3, lat: 17.69, weight: 2 },
  { city: "Chandigarh", state: "Chandigarh", lon: 76.78, lat: 30.73, weight: 2 },
  { city: "Amritsar", state: "Punjab", lon: 74.87, lat: 31.63, weight: 2 },
  { city: "Dehradun", state: "Uttarakhand", lon: 78.03, lat: 30.32, weight: 2 },
  { city: "Srinagar", state: "Jammu & Kashmir", lon: 74.8, lat: 34.08, weight: 2 },
  { city: "Leh", state: "Ladakh", lon: 77.58, lat: 34.16, weight: 1 },
  { city: "Raipur", state: "Chhattisgarh", lon: 81.63, lat: 21.25, weight: 2 },
  { city: "Goa", state: "Goa", lon: 73.86, lat: 15.5, weight: 2 },
];

/** All states + union territories, for the leaderboard (names match PLACES[].state). */
export const ALL_STATES: string[] = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat",
  "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh",
  "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan",
  "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman & Nicobar Islands", "Chandigarh", "Dadra & Nagar Haveli and Daman & Diu", "Delhi",
  "Jammu & Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

const TOTAL_WEIGHT = PLACES.reduce((s, p) => s + p.weight, 0);

export function randomPlace(): Place {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const p of PLACES) {
    r -= p.weight;
    if (r <= 0) return p;
  }
  return PLACES[0]!;
}

/** Jitter a coordinate inside a ~5km privacy cell so exact points are never shown. */
export function privacyJitter(lon: number, lat: number, spread = 0.45) {
  return {
    lon: lon + (Math.random() - 0.5) * spread,
    lat: lat + (Math.random() - 0.5) * spread,
  };
}

/**
 * Move a point a random distance (between minM and maxM metres) in a random direction.
 * Used so a dot sits near you but never on your exact spot.
 */
export function offsetMeters(lon: number, lat: number, minM: number, maxM: number) {
  const d = minM + Math.random() * (maxM - minM);
  const a = Math.random() * 2 * Math.PI;
  const dLat = (d * Math.cos(a)) / 111_320;
  const dLon = (d * Math.sin(a)) / (111_320 * Math.cos((lat * Math.PI) / 180));
  return { lon: lon + dLon, lat: lat + dLat };
}

export const INDIA_BOUNDS = { minLon: 68, maxLon: 97.5, minLat: 7.5, maxLat: 35.8 };

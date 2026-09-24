/**
 * Cities people can pick (or be matched to) — every state & UT covered.
 * [city, state, lon, lat]. State names match ALL_STATES exactly.
 * Coordinates are city centres; dots are always shifted inside a privacy zone anyway.
 */
import { ALL_STATES, type Place } from "./india-geo";

const C: [string, string, number, number][] = [
  // Andhra Pradesh
  ["Visakhapatnam", "Andhra Pradesh", 83.3, 17.69], ["Vijayawada", "Andhra Pradesh", 80.65, 16.51],
  ["Guntur", "Andhra Pradesh", 80.44, 16.31], ["Tirupati", "Andhra Pradesh", 79.42, 13.63],
  ["Nellore", "Andhra Pradesh", 79.99, 14.44], ["Kurnool", "Andhra Pradesh", 78.04, 15.83],
  ["Rajahmundry", "Andhra Pradesh", 81.8, 17.0], ["Kakinada", "Andhra Pradesh", 82.25, 16.99],
  ["Anantapur", "Andhra Pradesh", 77.6, 14.68], ["Amaravati", "Andhra Pradesh", 80.52, 16.51],
  // Arunachal Pradesh
  ["Itanagar", "Arunachal Pradesh", 93.62, 27.08], ["Tawang", "Arunachal Pradesh", 91.86, 27.59],
  ["Pasighat", "Arunachal Pradesh", 95.33, 28.07],
  // Assam
  ["Guwahati", "Assam", 91.74, 26.14], ["Dibrugarh", "Assam", 94.91, 27.47], ["Silchar", "Assam", 92.8, 24.83],
  ["Jorhat", "Assam", 94.22, 26.75], ["Tezpur", "Assam", 92.8, 26.63],
  // Bihar
  ["Patna", "Bihar", 85.14, 25.59], ["Gaya", "Bihar", 85.0, 24.79], ["Bhagalpur", "Bihar", 86.98, 25.24],
  ["Muzaffarpur", "Bihar", 85.39, 26.12], ["Darbhanga", "Bihar", 85.9, 26.15], ["Purnia", "Bihar", 87.47, 25.78],
  // Chhattisgarh
  ["Raipur", "Chhattisgarh", 81.63, 21.25], ["Bilaspur", "Chhattisgarh", 82.14, 22.08],
  ["Bhilai", "Chhattisgarh", 81.38, 21.21], ["Durg", "Chhattisgarh", 81.28, 21.19],
  ["Jagdalpur", "Chhattisgarh", 82.03, 19.08],
  // Goa
  ["Panaji", "Goa", 73.83, 15.49], ["Margao", "Goa", 73.96, 15.28], ["Vasco da Gama", "Goa", 73.81, 15.4],
  ["Goa", "Goa", 73.86, 15.5],
  // Gujarat
  ["Ahmedabad", "Gujarat", 72.57, 23.02], ["Surat", "Gujarat", 72.83, 21.17], ["Vadodara", "Gujarat", 73.18, 22.31],
  ["Rajkot", "Gujarat", 70.8, 22.3], ["Bhavnagar", "Gujarat", 72.15, 21.76], ["Jamnagar", "Gujarat", 70.07, 22.47],
  ["Gandhinagar", "Gujarat", 72.64, 23.22], ["Junagadh", "Gujarat", 70.46, 21.52], ["Bhuj", "Gujarat", 69.67, 23.25],
  // Haryana
  ["Gurugram", "Haryana", 77.03, 28.46], ["Faridabad", "Haryana", 77.32, 28.41], ["Panipat", "Haryana", 76.97, 29.39],
  ["Ambala", "Haryana", 76.78, 30.38], ["Hisar", "Haryana", 75.72, 29.15], ["Rohtak", "Haryana", 76.61, 28.89],
  ["Karnal", "Haryana", 76.99, 29.69], ["Sonipat", "Haryana", 77.02, 28.99],
  // Himachal Pradesh
  ["Shimla", "Himachal Pradesh", 77.17, 31.1], ["Manali", "Himachal Pradesh", 77.19, 32.24],
  ["Dharamshala", "Himachal Pradesh", 76.32, 32.22], ["Mandi", "Himachal Pradesh", 76.93, 31.71],
  ["Solan", "Himachal Pradesh", 77.1, 30.9],
  // Jharkhand
  ["Ranchi", "Jharkhand", 85.31, 23.34], ["Jamshedpur", "Jharkhand", 86.2, 22.8], ["Dhanbad", "Jharkhand", 86.43, 23.8],
  ["Bokaro", "Jharkhand", 86.15, 23.67], ["Deoghar", "Jharkhand", 86.7, 24.48], ["Hazaribagh", "Jharkhand", 85.36, 23.99],
  // Karnataka
  ["Bengaluru", "Karnataka", 77.59, 12.97], ["Mysuru", "Karnataka", 76.64, 12.3], ["Mangaluru", "Karnataka", 74.86, 12.91],
  ["Hubballi", "Karnataka", 75.12, 15.36], ["Belagavi", "Karnataka", 74.5, 15.85], ["Kalaburagi", "Karnataka", 76.83, 17.33],
  ["Davanagere", "Karnataka", 75.92, 14.46], ["Ballari", "Karnataka", 76.92, 15.14], ["Udupi", "Karnataka", 74.74, 13.34],
  ["Shivamogga", "Karnataka", 75.57, 13.93],
  // Kerala
  ["Thiruvananthapuram", "Kerala", 76.95, 8.52], ["Kochi", "Kerala", 76.27, 9.93], ["Kozhikode", "Kerala", 75.78, 11.26],
  ["Thrissur", "Kerala", 76.21, 10.53], ["Kollam", "Kerala", 76.6, 8.89], ["Kannur", "Kerala", 75.37, 11.87],
  ["Alappuzha", "Kerala", 76.34, 9.5], ["Kottayam", "Kerala", 76.52, 9.59], ["Palakkad", "Kerala", 76.65, 10.78],
  ["Malappuram", "Kerala", 76.07, 11.07],
  // Madhya Pradesh
  ["Indore", "Madhya Pradesh", 75.86, 22.72], ["Bhopal", "Madhya Pradesh", 77.41, 23.26],
  ["Jabalpur", "Madhya Pradesh", 79.93, 23.18], ["Gwalior", "Madhya Pradesh", 78.18, 26.22],
  ["Ujjain", "Madhya Pradesh", 75.78, 23.18], ["Sagar", "Madhya Pradesh", 78.74, 23.84],
  ["Rewa", "Madhya Pradesh", 81.3, 24.53], ["Satna", "Madhya Pradesh", 80.83, 24.6],
  // Maharashtra
  ["Mumbai", "Maharashtra", 72.88, 19.08], ["Pune", "Maharashtra", 73.86, 18.52], ["Nagpur", "Maharashtra", 79.09, 21.15],
  ["Thane", "Maharashtra", 72.98, 19.22], ["Navi Mumbai", "Maharashtra", 73.02, 19.03], ["Nashik", "Maharashtra", 73.79, 20.0],
  ["Chhatrapati Sambhajinagar (Aurangabad)", "Maharashtra", 75.34, 19.88], ["Solapur", "Maharashtra", 75.91, 17.66],
  ["Kolhapur", "Maharashtra", 74.24, 16.7], ["Amravati", "Maharashtra", 77.75, 20.93], ["Nanded", "Maharashtra", 77.32, 19.14],
  ["Sangli", "Maharashtra", 74.58, 16.85], ["Jalgaon", "Maharashtra", 75.56, 21.01], ["Akola", "Maharashtra", 77.0, 20.7],
  // Manipur
  ["Imphal", "Manipur", 93.94, 24.82], ["Churachandpur", "Manipur", 93.68, 24.33],
  // Meghalaya
  ["Shillong", "Meghalaya", 91.88, 25.58], ["Tura", "Meghalaya", 90.22, 25.51],
  // Mizoram
  ["Aizawl", "Mizoram", 92.72, 23.73], ["Lunglei", "Mizoram", 92.73, 22.88],
  // Nagaland
  ["Kohima", "Nagaland", 94.11, 25.67], ["Dimapur", "Nagaland", 93.73, 25.91],
  // Odisha
  ["Bhubaneswar", "Odisha", 85.82, 20.3], ["Cuttack", "Odisha", 85.88, 20.46], ["Rourkela", "Odisha", 84.85, 22.26],
  ["Puri", "Odisha", 85.83, 19.81], ["Berhampur", "Odisha", 84.79, 19.31], ["Sambalpur", "Odisha", 83.97, 21.47],
  ["Balasore", "Odisha", 86.93, 21.49],
  // Punjab
  ["Ludhiana", "Punjab", 75.86, 30.9], ["Amritsar", "Punjab", 74.87, 31.63], ["Jalandhar", "Punjab", 75.58, 31.33],
  ["Patiala", "Punjab", 76.39, 30.34], ["Bathinda", "Punjab", 74.95, 30.21], ["Mohali", "Punjab", 76.72, 30.7],
  // Rajasthan
  ["Jaipur", "Rajasthan", 75.79, 26.91], ["Jodhpur", "Rajasthan", 73.02, 26.24], ["Udaipur", "Rajasthan", 73.71, 24.59],
  ["Kota", "Rajasthan", 75.86, 25.18], ["Ajmer", "Rajasthan", 74.64, 26.45], ["Bikaner", "Rajasthan", 73.31, 28.02],
  ["Alwar", "Rajasthan", 76.63, 27.55], ["Jaisalmer", "Rajasthan", 70.91, 26.92], ["Bhilwara", "Rajasthan", 74.63, 25.35],
  // Sikkim
  ["Gangtok", "Sikkim", 88.61, 27.33], ["Namchi", "Sikkim", 88.36, 27.17],
  // Tamil Nadu
  ["Chennai", "Tamil Nadu", 80.27, 13.08], ["Coimbatore", "Tamil Nadu", 76.96, 11.02], ["Madurai", "Tamil Nadu", 78.12, 9.93],
  ["Tiruchirappalli", "Tamil Nadu", 78.7, 10.79], ["Salem", "Tamil Nadu", 78.15, 11.66],
  ["Tirunelveli", "Tamil Nadu", 77.7, 8.71], ["Vellore", "Tamil Nadu", 79.13, 12.92], ["Erode", "Tamil Nadu", 77.72, 11.34],
  ["Thoothukudi", "Tamil Nadu", 78.13, 8.76], ["Kanyakumari", "Tamil Nadu", 77.54, 8.08], ["Ooty", "Tamil Nadu", 76.7, 11.41],
  ["Thanjavur", "Tamil Nadu", 79.14, 10.79],
  // Telangana
  ["Hyderabad", "Telangana", 78.49, 17.39], ["Warangal", "Telangana", 79.59, 17.97], ["Nizamabad", "Telangana", 78.09, 18.67],
  ["Karimnagar", "Telangana", 79.13, 18.44], ["Khammam", "Telangana", 80.15, 17.25],
  // Tripura
  ["Agartala", "Tripura", 91.28, 23.83],
  // Uttar Pradesh
  ["Lucknow", "Uttar Pradesh", 80.95, 26.85], ["Kanpur", "Uttar Pradesh", 80.33, 26.45],
  ["Varanasi", "Uttar Pradesh", 82.97, 25.32], ["Noida", "Uttar Pradesh", 77.39, 28.54],
  ["Greater Noida", "Uttar Pradesh", 77.5, 28.47], ["Ghaziabad", "Uttar Pradesh", 77.44, 28.67],
  ["Agra", "Uttar Pradesh", 78.01, 27.18], ["Prayagraj", "Uttar Pradesh", 81.85, 25.44], ["Meerut", "Uttar Pradesh", 77.71, 28.98],
  ["Bareilly", "Uttar Pradesh", 79.43, 28.37], ["Aligarh", "Uttar Pradesh", 78.08, 27.88],
  ["Gorakhpur", "Uttar Pradesh", 83.37, 26.76], ["Moradabad", "Uttar Pradesh", 78.78, 28.84],
  ["Mathura", "Uttar Pradesh", 77.67, 27.49], ["Ayodhya", "Uttar Pradesh", 82.2, 26.8], ["Jhansi", "Uttar Pradesh", 78.57, 25.45],
  // Uttarakhand
  ["Dehradun", "Uttarakhand", 78.03, 30.32], ["Haridwar", "Uttarakhand", 78.16, 29.95], ["Rishikesh", "Uttarakhand", 78.27, 30.09],
  ["Nainital", "Uttarakhand", 79.46, 29.38], ["Haldwani", "Uttarakhand", 79.51, 29.22],
  // West Bengal
  ["Kolkata", "West Bengal", 88.36, 22.57], ["Howrah", "West Bengal", 88.26, 22.59], ["Siliguri", "West Bengal", 88.43, 26.73],
  ["Durgapur", "West Bengal", 87.32, 23.55], ["Asansol", "West Bengal", 86.98, 23.68], ["Darjeeling", "West Bengal", 88.26, 27.04],
  ["Kharagpur", "West Bengal", 87.23, 22.35],
  // Union Territories
  ["Port Blair", "Andaman & Nicobar Islands", 92.73, 11.62],
  ["Chandigarh", "Chandigarh", 76.78, 30.73],
  ["Silvassa", "Dadra & Nagar Haveli and Daman & Diu", 73.02, 20.27],
  ["Daman", "Dadra & Nagar Haveli and Daman & Diu", 72.83, 20.4],
  ["Delhi", "Delhi", 77.21, 28.61],
  ["Srinagar", "Jammu & Kashmir", 74.8, 34.08], ["Jammu", "Jammu & Kashmir", 74.86, 32.73],
  ["Anantnag", "Jammu & Kashmir", 75.15, 33.73],
  ["Leh", "Ladakh", 77.58, 34.16], ["Kargil", "Ladakh", 76.13, 34.56],
  ["Kavaratti", "Lakshadweep", 72.64, 10.57],
  ["Puducherry", "Puducherry", 79.81, 11.94], ["Karaikal", "Puducherry", 79.84, 10.93],
];

export const CITIES: Place[] = C.map(([city, state, lon, lat]) => ({ city, state, lon, lat, weight: 1 }));

// Every district of India (from the map data) is added at runtime, so smaller towns like
// Basti, Hapur or Sambhal can be found too. Big cities above keep their nicer names.
let EXTRA: Place[] = [];
const all = () => (EXTRA.length ? [...CITIES, ...EXTRA] : CITIES);
const stateKey = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");
const STATE_BY_KEY = new Map(ALL_STATES.map((s) => [stateKey(s), s]));

export function addDistricts(list: { name: string; state: string; lon: number; lat: number }[]) {
  if (EXTRA.length) return;
  const seen = new Set(CITIES.map((c) => `${norm(c.city)}|${c.state}`));
  const out: Place[] = [];
  for (const d of list) {
    const state = STATE_BY_KEY.get(stateKey(d.state));
    if (!state) continue;
    const key = `${norm(d.name)}|${state}`;
    const alias = ALIASES[norm(d.name)];
    if (seen.has(key) || (alias && seen.has(`${norm(alias)}|${state}`))) continue;
    seen.add(key);
    out.push({ city: d.name, state, lon: d.lon, lat: d.lat, weight: 1 });
  }
  EXTRA = out;
}

/** Shown before the visitor types anything. */
export const POPULAR_CITIES = ["Delhi", "Mumbai", "Bengaluru", "Hyderabad", "Kolkata", "Chennai", "Pune", "Ahmedabad", "Jaipur", "Lucknow", "Noida", "Patna"]
  .map((n) => CITIES.find((c) => c.city === n)!)
  .filter(Boolean);

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z ]/g, "").trim();

/** Old / everyday names people actually type → official city name. */
const ALIASES: Record<string, string> = {
  bangalore: "Bengaluru", bengalooru: "Bengaluru", bombay: "Mumbai", calcutta: "Kolkata", madras: "Chennai",
  gurgaon: "Gurugram", allahabad: "Prayagraj", trivandrum: "Thiruvananthapuram", cochin: "Kochi",
  ernakulam: "Kochi", calicut: "Kozhikode", mysore: "Mysuru", mangalore: "Mangaluru", hubli: "Hubballi",
  belgaum: "Belagavi", gulbarga: "Kalaburagi", bellary: "Ballari", shimoga: "Shivamogga", vizag: "Visakhapatnam",
  vishakhapatnam: "Visakhapatnam", baroda: "Vadodara", pondicherry: "Puducherry", pondy: "Puducherry",
  aurangabad: "Chhatrapati Sambhajinagar (Aurangabad)", sambhajinagar: "Chhatrapati Sambhajinagar (Aurangabad)",
  poona: "Pune", benares: "Varanasi", banaras: "Varanasi", kashi: "Varanasi", faizabad: "Ayodhya",
  trichy: "Tiruchirappalli", tuticorin: "Thoothukudi", udhagamandalam: "Ooty", tanjore: "Thanjavur",
  simla: "Shimla", cawnpore: "Kanpur", newdelhi: "Delhi", "new delhi": "Delhi", ncr: "Delhi",
  "navi mumbai": "Navi Mumbai", secunderabad: "Hyderabad", cyberabad: "Hyderabad", howrah: "Howrah",
  kalyan: "Thane", "vasai virar": "Mumbai", noida: "Noida", "greater noida": "Greater Noida",
  mohali: "Mohali", panchkula: "Chandigarh", zirakpur: "Mohali", dharamsala: "Dharamshala",
  "port blair": "Port Blair", portblair: "Port Blair", rajamahendravaram: "Rajahmundry",
  nellai: "Tirunelveli",
};

/** Cities whose name (or state) matches the query; city-name matches first. */
export function searchCities(q: string, limit = 8): Place[] {
  const n = norm(q);
  if (!n) return POPULAR_CITIES;
  // everyday/old names ("bangalore", "bombay", "gurgaon"…)
  const aliased = Object.entries(ALIASES)
    .filter(([a]) => a.startsWith(n) || (n.length >= 4 && n.startsWith(a)))
    .map(([, city]) => all().find((c) => c.city === city))
    .filter((c): c is Place => !!c);
  const list = all();
  // exact-name matches first, then old/everyday names (so "samb" → Sambhal before Sambhajinagar)
  const starts = [...new Set([...list.filter((c) => norm(c.city).startsWith(n)), ...aliased])];
  const contains = list.filter((c) => !starts.includes(c) && norm(c.city).includes(n));
  const byState = list.filter((c) => !starts.includes(c) && !contains.includes(c) && norm(c.state).includes(n));
  return [...starts, ...contains, ...byState].slice(0, limit);
}

/** Nearest listed city to a GPS point (the point itself is never stored). */
export function nearestCity(lon: number, lat: number): { place: Place; km: number } {
  let best = CITIES[0]!;
  let bestD = Infinity;
  for (const c of all()) {
    const dx = (c.lon - lon) * Math.cos((lat * Math.PI) / 180);
    const dy = c.lat - lat;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return { place: best, km: Math.sqrt(bestD) * 111 };
}

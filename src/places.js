// Regions a session can play, and the seed places the picker searches around.
// A seed is [name, country, lat, lng]. The picker jitters around a seed and asks Google
// for the nearest official Street View panorama, so seeds only need to be roughly right.
// Countries without Google Street View are left out, so no search is wasted on them.

// ---------- seeds ----------
const SWISS = [
  ["Zurich", "Switzerland", 47.37, 8.54], ["Winterthur", "Switzerland", 47.5, 8.72], ["Basel", "Switzerland", 47.56, 7.59],
  ["Bern", "Switzerland", 46.95, 7.45], ["Thun", "Switzerland", 46.76, 7.63], ["Interlaken", "Switzerland", 46.69, 7.86],
  ["Lucerne", "Switzerland", 47.05, 8.31], ["Zug", "Switzerland", 47.17, 8.52], ["Schwyz", "Switzerland", 47.02, 8.65],
  ["Altdorf", "Switzerland", 46.88, 8.64], ["St. Gallen", "Switzerland", 47.42, 9.37], ["Appenzell", "Switzerland", 47.33, 9.41],
  ["Frauenfeld", "Switzerland", 47.56, 8.9], ["Schaffhausen", "Switzerland", 47.7, 8.63], ["Aarau", "Switzerland", 47.39, 8.05],
  ["Solothurn", "Switzerland", 47.21, 7.54], ["Biel", "Switzerland", 47.14, 7.25], ["Neuchâtel", "Switzerland", 46.99, 6.93],
  ["La Chaux-de-Fonds", "Switzerland", 47.1, 6.83], ["Delémont", "Switzerland", 47.36, 7.34], ["Fribourg", "Switzerland", 46.81, 7.16],
  ["Lausanne", "Switzerland", 46.52, 6.63], ["Geneva", "Switzerland", 46.2, 6.15], ["Montreux", "Switzerland", 46.43, 6.91],
  ["Sion", "Switzerland", 46.23, 7.36], ["Martigny", "Switzerland", 46.1, 7.07], ["Brig", "Switzerland", 46.32, 7.99],
  ["Zermatt", "Switzerland", 46.02, 7.75], ["Chur", "Switzerland", 46.85, 9.53], ["Davos", "Switzerland", 46.8, 9.84],
  ["St. Moritz", "Switzerland", 46.5, 9.84], ["Scuol", "Switzerland", 46.8, 10.3], ["Bellinzona", "Switzerland", 46.19, 9.02],
  ["Locarno", "Switzerland", 46.17, 8.8], ["Lugano", "Switzerland", 46.0, 8.95], ["Glarus", "Switzerland", 47.04, 9.07],
  ["Sarnen", "Switzerland", 46.9, 8.25], ["Langenthal", "Switzerland", 47.21, 7.79], ["Burgdorf", "Switzerland", 47.06, 7.63],
  ["Yverdon-les-Bains", "Switzerland", 46.78, 6.64], ["Nyon", "Switzerland", 46.38, 6.24], ["Wil", "Switzerland", 47.46, 9.05],
];

const GERMANY = [
  ["Hamburg", "Germany", 53.55, 9.99], ["Kiel", "Germany", 54.32, 10.13], ["Rostock", "Germany", 54.09, 12.1],
  ["Bremen", "Germany", 53.08, 8.8], ["Hanover", "Germany", 52.37, 9.73], ["Berlin", "Germany", 52.52, 13.4],
  ["Leipzig", "Germany", 51.34, 12.37], ["Dresden", "Germany", 51.05, 13.74], ["Erfurt", "Germany", 50.98, 11.03],
  ["Kassel", "Germany", 51.31, 9.48], ["Münster", "Germany", 51.96, 7.63], ["Cologne", "Germany", 50.94, 6.96],
  ["Koblenz", "Germany", 50.36, 7.59], ["Frankfurt", "Germany", 50.11, 8.68], ["Würzburg", "Germany", 49.79, 9.95],
  ["Nuremberg", "Germany", 49.45, 11.08], ["Regensburg", "Germany", 49.01, 12.1], ["Passau", "Germany", 48.57, 13.43],
  ["Stuttgart", "Germany", 48.78, 9.18], ["Freiburg", "Germany", 47.99, 7.85], ["Ulm", "Germany", 48.4, 9.99],
  ["Munich", "Germany", 48.14, 11.58], ["Garmisch-Partenkirchen", "Germany", 47.49, 11.1], ["Saarbrücken", "Germany", 49.24, 6.99],
];

const AUSTRIA = [
  ["Vienna", "Austria", 48.21, 16.37], ["St. Pölten", "Austria", 48.2, 15.62], ["Linz", "Austria", 48.31, 14.29],
  ["Salzburg", "Austria", 47.81, 13.05], ["Innsbruck", "Austria", 47.27, 11.39], ["Bregenz", "Austria", 47.5, 9.75],
  ["Graz", "Austria", 47.07, 15.44], ["Klagenfurt", "Austria", 46.62, 14.31], ["Villach", "Austria", 46.61, 13.85],
  ["Lienz", "Austria", 46.83, 12.77], ["Eisenstadt", "Austria", 47.85, 16.52], ["Bad Ischl", "Austria", 47.71, 13.62],
];

const EUROPE_OTHER = [
  ["Reykjavík", "Iceland", 64.146, -21.94], ["Akureyri", "Iceland", 65.68, -18.09],
  ["Bergen", "Norway", 60.39, 5.32], ["Tromsø", "Norway", 69.65, 18.96], ["Trondheim", "Norway", 63.43, 10.39],
  ["Uppsala", "Sweden", 59.86, 17.64], ["Malmö", "Sweden", 55.6, 13.0], ["Umeå", "Sweden", 63.83, 20.26],
  ["Tampere", "Finland", 61.5, 23.76], ["Oulu", "Finland", 65.01, 25.47],
  ["Aarhus", "Denmark", 56.16, 10.2], ["Odense", "Denmark", 55.4, 10.39],
  ["Tartu", "Estonia", 58.38, 26.72], ["Riga", "Latvia", 56.95, 24.11], ["Kaunas", "Lithuania", 54.9, 23.9],
  ["Gdańsk", "Poland", 54.35, 18.65], ["Kraków", "Poland", 50.06, 19.94], ["Wrocław", "Poland", 51.11, 17.03],
  ["Brno", "Czechia", 49.2, 16.61], ["Bratislava", "Slovakia", 48.15, 17.11], ["Debrecen", "Hungary", 47.53, 21.63],
  ["Utrecht", "Netherlands", 52.09, 5.12], ["Groningen", "Netherlands", 53.22, 6.57],
  ["Ghent", "Belgium", 51.05, 3.72], ["Liège", "Belgium", 50.63, 5.57], ["Luxembourg", "Luxembourg", 49.61, 6.13],
  ["Lyon", "France", 45.76, 4.84], ["Rennes", "France", 48.11, -1.68], ["Toulouse", "France", 43.6, 1.44],
  ["Strasbourg", "France", 48.58, 7.75], ["Clermont-Ferrand", "France", 45.78, 3.08],
  ["Cork", "Ireland", 51.9, -8.47], ["Galway", "Ireland", 53.27, -9.05],
  ["York", "United Kingdom", 53.96, -1.08], ["Inverness", "United Kingdom", 57.48, -4.22], ["Cardiff", "United Kingdom", 51.48, -3.18], ["Belfast", "United Kingdom", 54.6, -5.93],
  ["Porto", "Portugal", 41.15, -8.61], ["Faro", "Portugal", 37.02, -7.93],
  ["Valencia", "Spain", 39.47, -0.38], ["Seville", "Spain", 37.39, -5.98], ["Bilbao", "Spain", 43.26, -2.93], ["Zaragoza", "Spain", 41.65, -0.89],
  ["Bologna", "Italy", 44.49, 11.34], ["Bari", "Italy", 41.12, 16.87], ["Turin", "Italy", 45.07, 7.69], ["Palermo", "Italy", 38.12, 13.36],
  ["Ljubljana", "Slovenia", 46.06, 14.51], ["Split", "Croatia", 43.51, 16.44],
  ["Novi Sad", "Serbia", 45.27, 19.83], ["Podgorica", "Montenegro", 42.44, 19.26], ["Tirana", "Albania", 41.33, 19.82],
  ["Skopje", "North Macedonia", 42.0, 21.43], ["Thessaloniki", "Greece", 40.64, 22.94], ["Heraklion", "Greece", 35.34, 25.13],
  ["Plovdiv", "Bulgaria", 42.14, 24.75], ["Cluj-Napoca", "Romania", 46.77, 23.6], ["Iași", "Romania", 47.16, 27.59],
  ["Lviv", "Ukraine", 49.84, 24.03], ["Valletta", "Malta", 35.9, 14.51], ["Limassol", "Cyprus", 34.68, 33.04],
  ["Lucerne", "Switzerland", 47.05, 8.31], ["Lausanne", "Switzerland", 46.52, 6.63],
  ["Graz", "Austria", 47.07, 15.44], ["Innsbruck", "Austria", 47.27, 11.39],
  ["Freiburg", "Germany", 47.99, 7.85], ["Leipzig", "Germany", 51.34, 12.37], ["Kiel", "Germany", 54.32, 10.13], ["Regensburg", "Germany", 49.01, 12.1],
];

const ASIA = [
  ["İzmir", "Turkey", 38.42, 27.14], ["Antalya", "Turkey", 36.9, 30.7], ["Kayseri", "Turkey", 38.72, 35.49],
  ["Haifa", "Israel", 32.79, 34.99], ["Amman", "Jordan", 31.95, 35.93],
  ["Dubai", "United Arab Emirates", 25.2, 55.27], ["Muscat", "Oman", 23.59, 58.41], ["Doha", "Qatar", 25.29, 51.53],
  ["Almaty", "Kazakhstan", 43.24, 76.89], ["Bishkek", "Kyrgyzstan", 42.87, 74.59], ["Ulaanbaatar", "Mongolia", 47.89, 106.91],
  ["Kathmandu", "Nepal", 27.72, 85.32], ["Colombo", "Sri Lanka", 6.93, 79.86], ["Kandy", "Sri Lanka", 7.29, 80.63],
  ["Pune", "India", 18.52, 73.86], ["Jaipur", "India", 26.91, 75.79], ["Bengaluru", "India", 12.97, 77.59], ["Kolkata", "India", 22.57, 88.36],
  ["Dhaka", "Bangladesh", 23.81, 90.41], ["Thimphu", "Bhutan", 27.47, 89.64],
  ["Chiang Mai", "Thailand", 18.79, 98.98], ["Khon Kaen", "Thailand", 16.43, 102.83], ["Hua Hin", "Thailand", 12.57, 99.96],
  ["Phnom Penh", "Cambodia", 11.56, 104.92], ["Siem Reap", "Cambodia", 13.36, 103.86], ["Vientiane", "Laos", 17.97, 102.63],
  ["Kuala Lumpur", "Malaysia", 3.14, 101.69], ["Kuching", "Malaysia", 1.55, 110.35], ["Penang", "Malaysia", 5.41, 100.33], ["Singapore", "Singapore", 1.35, 103.82],
  ["Yogyakarta", "Indonesia", -7.8, 110.36], ["Denpasar", "Indonesia", -8.65, 115.22], ["Medan", "Indonesia", 3.6, 98.67],
  ["Cebu", "Philippines", 10.32, 123.89], ["Davao", "Philippines", 7.07, 125.61], ["Baguio", "Philippines", 16.41, 120.6],
  ["Taichung", "Taiwan", 24.15, 120.67], ["Hualien", "Taiwan", 23.98, 121.6], ["Hong Kong", "Hong Kong", 22.32, 114.17],
  ["Busan", "South Korea", 35.18, 129.08], ["Daejeon", "South Korea", 36.35, 127.38], ["Gangneung", "South Korea", 37.75, 128.9],
  ["Sapporo", "Japan", 43.06, 141.35], ["Kanazawa", "Japan", 36.56, 136.66], ["Fukuoka", "Japan", 33.59, 130.4],
  ["Sendai", "Japan", 38.27, 140.87], ["Matsumoto", "Japan", 36.24, 137.97], ["Kagoshima", "Japan", 31.6, 130.56],
];

const USA = [
  ["Anchorage", "United States", 61.22, -149.9], ["Honolulu", "United States", 21.31, -157.86],
  ["Seattle", "United States", 47.61, -122.33], ["Spokane", "United States", 47.66, -117.43], ["Portland", "United States", 45.52, -122.68],
  ["Bend", "United States", 44.06, -121.31], ["Boise", "United States", 43.62, -116.2], ["Missoula", "United States", 46.87, -113.99],
  ["Sacramento", "United States", 38.58, -121.49], ["Fresno", "United States", 36.74, -119.79], ["San Diego", "United States", 32.72, -117.16],
  ["Reno", "United States", 39.53, -119.81], ["Las Vegas", "United States", 36.17, -115.14], ["Salt Lake City", "United States", 40.76, -111.89],
  ["Flagstaff", "United States", 35.2, -111.65], ["Tucson", "United States", 32.22, -110.97], ["Santa Fe", "United States", 35.69, -105.94],
  ["Denver", "United States", 39.74, -104.99], ["Cheyenne", "United States", 41.14, -104.82], ["Rapid City", "United States", 44.08, -103.23],
  ["Bismarck", "United States", 46.81, -100.78], ["Omaha", "United States", 41.26, -95.93], ["Wichita", "United States", 37.69, -97.34],
  ["Amarillo", "United States", 35.22, -101.83], ["Austin", "United States", 30.27, -97.74], ["San Antonio", "United States", 29.42, -98.49],
  ["Oklahoma City", "United States", 35.47, -97.52], ["Little Rock", "United States", 34.75, -92.29], ["Shreveport", "United States", 32.53, -93.75],
  ["New Orleans", "United States", 29.95, -90.07], ["Memphis", "United States", 35.15, -90.05], ["Nashville", "United States", 36.16, -86.78],
  ["Birmingham", "United States", 33.52, -86.8], ["Savannah", "United States", 32.08, -81.09], ["Tallahassee", "United States", 30.44, -84.28],
  ["Tampa", "United States", 27.95, -82.46], ["Charleston", "United States", 32.78, -79.93], ["Asheville", "United States", 35.6, -82.55],
  ["Richmond", "United States", 37.54, -77.44], ["Pittsburgh", "United States", 40.44, -79.99], ["Columbus", "United States", 39.96, -83.0],
  ["Indianapolis", "United States", 39.77, -86.16], ["Madison", "United States", 43.07, -89.4], ["Duluth", "United States", 46.79, -92.1],
  ["Des Moines", "United States", 41.59, -93.62], ["St. Louis", "United States", 38.63, -90.2], ["Grand Rapids", "United States", 42.96, -85.67],
  ["Buffalo", "United States", 42.89, -78.88], ["Albany", "United States", 42.65, -73.76], ["Burlington", "United States", 44.48, -73.21],
  ["Portland, Maine", "United States", 43.66, -70.26], ["Hartford", "United States", 41.77, -72.67],
];

const WORLD_OTHER = [
  // Africa
  ["Tunis", "Tunisia", 36.81, 10.18], ["Dakar", "Senegal", 14.72, -17.47], ["Accra", "Ghana", 5.6, -0.19], ["Lagos", "Nigeria", 6.52, 3.38],
  ["Kampala", "Uganda", 0.35, 32.58], ["Nairobi", "Kenya", -1.29, 36.82], ["Kigali", "Rwanda", -1.95, 30.06],
  ["Windhoek", "Namibia", -22.56, 17.08], ["Gaborone", "Botswana", -24.65, 25.91], ["Antananarivo", "Madagascar", -18.88, 47.51],
  ["Cape Town", "South Africa", -33.92, 18.42], ["Durban", "South Africa", -29.86, 31.02], ["Bloemfontein", "South Africa", -29.12, 26.21],
  ["Maseru", "Lesotho", -29.31, 27.48], ["Mbabane", "Eswatini", -26.31, 31.14],
  // Oceania
  ["Perth", "Australia", -31.95, 115.86], ["Adelaide", "Australia", -34.93, 138.6], ["Brisbane", "Australia", -27.47, 153.03],
  ["Hobart", "Australia", -42.88, 147.33], ["Darwin", "Australia", -12.46, 130.84], ["Alice Springs", "Australia", -23.7, 133.88],
  ["Christchurch", "New Zealand", -43.53, 172.64], ["Hamilton", "New Zealand", -37.79, 175.28], ["Dunedin", "New Zealand", -45.87, 170.5],
  // North America (USA comes from its own list)
  ["Halifax", "Canada", 44.65, -63.58], ["Québec City", "Canada", 46.81, -71.21], ["Winnipeg", "Canada", 49.9, -97.14],
  ["Calgary", "Canada", 51.05, -114.07], ["Victoria", "Canada", 48.43, -123.37], ["Whitehorse", "Canada", 60.72, -135.06],
  ["Guadalajara", "Mexico", 20.66, -103.35], ["Mérida", "Mexico", 20.97, -89.62], ["Oaxaca", "Mexico", 17.07, -96.73], ["Monterrey", "Mexico", 25.69, -100.32],
  ["Guatemala City", "Guatemala", 14.63, -90.51], ["San José", "Costa Rica", 9.93, -84.08], ["Panama City", "Panama", 8.98, -79.52],
  ["San Juan", "Puerto Rico", 18.47, -66.11], ["Santo Domingo", "Dominican Republic", 18.49, -69.93],
  // South America
  ["Medellín", "Colombia", 6.24, -75.58], ["Cartagena", "Colombia", 10.39, -75.48], ["Quito", "Ecuador", -0.18, -78.47],
  ["Cusco", "Peru", -13.53, -71.97], ["Arequipa", "Peru", -16.41, -71.54], ["La Paz", "Bolivia", -16.5, -68.15],
  ["Valparaíso", "Chile", -33.05, -71.62], ["Puerto Montt", "Chile", -41.47, -72.94], ["Antofagasta", "Chile", -23.65, -70.4],
  ["Mendoza", "Argentina", -32.89, -68.84], ["Córdoba", "Argentina", -31.42, -64.18], ["Bariloche", "Argentina", -41.13, -71.31], ["Salta", "Argentina", -24.78, -65.41],
  ["Montevideo", "Uruguay", -34.9, -56.16], ["Asunción", "Paraguay", -25.26, -57.58],
  ["Curitiba", "Brazil", -25.43, -49.27], ["Recife", "Brazil", -8.05, -34.88], ["Belo Horizonte", "Brazil", -19.92, -43.94],
  ["Florianópolis", "Brazil", -27.6, -48.55], ["Manaus", "Brazil", -3.12, -60.02],
];

// Small countries only Western Europe needs as extra seeds
const WEST_EXTRA = [
  ["Vaduz", "Liechtenstein", 47.14, 9.52], ["Monaco", "Monaco", 43.74, 7.42], ["Andorra la Vella", "Andorra", 42.51, 1.52],
  ["Florence", "Italy", 43.77, 11.26], ["Verona", "Italy", 45.44, 10.99], ["Naples", "Italy", 40.85, 14.27], ["Cagliari", "Italy", 39.22, 9.12],
  ["Bordeaux", "France", 44.84, -0.58], ["Lille", "France", 50.63, 3.06], ["Montpellier", "France", 43.61, 3.88],
  ["Stavanger", "Norway", 58.97, 5.73], ["Gothenburg", "Sweden", 57.71, 11.97], ["Aalborg", "Denmark", 57.05, 9.92],
  ["Turku", "Finland", 60.45, 22.27], ["Gozo", "Malta", 36.04, 14.24],
];
// Western Europe: Scandinavia (with Finland and Iceland), Germany, Austria, Italy, Malta and everything west of them
const WEST_COUNTRIES = new Set(["Iceland", "Norway", "Sweden", "Finland", "Denmark", "Germany", "Austria", "Italy", "Malta", "Switzerland",
  "Liechtenstein", "France", "Monaco", "Belgium", "Netherlands", "Luxembourg", "United Kingdom", "Ireland", "Spain", "Portugal", "Andorra"]);

// ---------- regions ----------
// size: how far apart the farthest points of the region are, in km. Points = 5000 * e^(-10 * km / size),
// so a miss costs more in a small region. jitter: how far (degrees) the picker strays from a seed;
// radius: how far (m) Google may look for a panorama from that point; minKm: closest two places may be.
const dedupe = (list) => [...new Map(list.map((p) => [p[0] + "|" + p[1], p])).values()];

export const REGIONS = {
  world: { name: "World", size: 14917, jitter: 0.3, radius: 20000, minKm: 300,
    bounds: [[-56, -170], [72, 180]], seeds: dedupe([...EUROPE_OTHER, ...ASIA, ...USA.filter((_, i) => i % 4 === 0), ...WORLD_OTHER]) },
  europe: { name: "Europe", size: 5500, jitter: 0.25, radius: 15000, minKm: 200,
    bounds: [[34, -25], [71, 45]], seeds: dedupe([...EUROPE_OTHER, ...SWISS.filter((_, i) => i % 6 === 0), ...GERMANY.filter((_, i) => i % 4 === 0), ...AUSTRIA.filter((_, i) => i % 4 === 0)]) },
  westeurope: { name: "Western Europe", size: 4500, jitter: 0.25, radius: 15000, minKm: 200,
    bounds: [[35, -25], [71, 32]], seeds: dedupe([...EUROPE_OTHER, ...WEST_EXTRA, ...GERMANY.filter((_, i) => i % 8 === 0), ...AUSTRIA.filter((_, i) => i % 6 === 0), ...SWISS.filter((_, i) => i % 14 === 0)].filter((p) => WEST_COUNTRIES.has(p[1]))) },
  switzerland: { name: "Switzerland", size: 410, jitter: 0.06, radius: 3000, minKm: 20,
    bounds: [[45.8, 5.9], [47.85, 10.5]], seeds: SWISS },
  dach: { name: "Germany, Austria, Switzerland", size: 1200, jitter: 0.12, radius: 8000, minKm: 60,
    bounds: [[45.8, 5.8], [55.1, 17.2]], seeds: [...GERMANY, ...AUSTRIA, ...SWISS] },
  usa: { name: "USA", size: 5000, jitter: 0.3, radius: 20000, minKm: 300,
    bounds: [[24, -125], [50, -66]], seeds: USA },
  asia: { name: "Asia", size: 9000, jitter: 0.25, radius: 15000, minKm: 300,
    bounds: [[-11, 25], [55, 146]], seeds: ASIA },
};
export const REGION_IDS = Object.keys(REGIONS);
export const publicRegions = () => REGION_IDS.map((id) => ({ id, name: REGIONS[id].name, bounds: REGIONS[id].bounds }));

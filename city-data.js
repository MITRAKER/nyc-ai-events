// The hand-made geography of the cartoon map of New York City on the Map tab.
// Nothing here comes from a map service. Every shore, road and place was set by hand, near its
// real spot. The map is a drawing, not a survey: a place can be a block away from the real door.
//
// Two ways to say where something is:
//   [lat, lon]      degrees, as on any map
//   ["g", x, s]     the Manhattan street grid: x is metres east of Fifth Avenue, s is the street
//                   number (42 is 42nd Street, 0 is Houston Street, below that the count goes on)
//   ["w", x, y]     the map's own metres (x east of Fifth Avenue, y uptown of 42nd Street)

/**
 * The fixed facts of the map. city-model.js reads them to place events and plan routes, and
 * city-mesh.js reads them to build the 3D city.
 */
export class CityData {
  /** Fifth Avenue at 42nd Street, the map's zero point. */
  static ORIGIN = {lat: 40.75355, lon: -73.9809};

  /** Metres in one degree of latitude and of longitude at New York. */
  static M_LAT = 111049;
  static M_LON = 84455;

  /** The avenues run 28.9 degrees east of north. These turn the map so they run straight up. */
  static SIN = 0.4833;
  static COS = 0.8755;

  /** Metres from one numbered street to the next. */
  static BLOCK = 80.47;

  /** The part of the map that is drawn in detail, in the map's own metres. */
  static BOUNDS = {x0: -8200, x1: 8200, y0: -13800, y1: 9650};

  /** Land runs this far past the detailed part, into the haze. */
  static FAR = 30000;

  /** Manhattan's Hudson shore: [street, metres east of Fifth Avenue]. */
  static WEST_SHORE = [
    [-39, 400], [-37, -60], [-33, -440], [-24, -560], [-19, -600], [-14, -640], [-9, -780], [-4, -930],
    [3, -1150], [10, -1400], [15, -1620], [21, -1680], [25, -1800], [30, -2005], [42, -2020], [58, -2022],
    [72, -2073], [98, -2113], [131, -2140], [146, -2095], [155, -2150], [162, -2330],
  ];

  /** Manhattan's East River and Harlem River shore. */
  static EAST_SHORE = [
    [-39, 480], [-37, 640], [-33, 880], [-27, 1040], [-23, 1010], [-20, 1250], [-17, 1554], [-12, 2100],
    [-8, 2424], [2, 2381], [10, 2200], [15, 2000], [20, 1760], [26.5, 1480], [35, 1250], [43, 1230],
    [50, 1300], [59, 1390], [72, 1500], [86, 1640], [90, 1560], [96, 1250], [103, 1300], [116, 1593],
    [120, 1500], [126, 1163], [131, 800], [137, 250], [145.5, -70], [156, -590], [162, -800],
  ];

  /** Broadway crosses the grid at a slant: [street, metres east of Fifth Avenue]. */
  static BROADWAY = [
    [-35, 180], [-33.6, 184], [-18.4, 224], [-9.75, 361], [0, 344], [8.5, 370], [10.5, 365], [14.3, 275],
    [17.5, 179], [23, 0], [33.5, -311], [45, -585], [59, -859], [65.5, -1133], [72, -1407], [79, -1530],
    [106, -1620], [108, -1681], [162, -1681],
  ];

  /** The straight avenues: [name, metres east of Fifth Avenue, first street, last street]. */
  static AVENUES = [
    ["11th Ave", -1681, 22, 107],
    ["10th Ave", -1407, 10, 162],
    ["9th Ave", -1133, 3, 162],
    ["8th Ave", -859, -9, 162],
    ["7th Ave", -585, -10, 59],
    ["7th Ave uptown", -585, 110, 153],
    ["6th Ave", -311, -34, 59],
    ["Lenox Ave", -311, 110, 147],
    ["5th Ave", 0, -22, 142],
    ["Madison Ave", 155, 23, 138],
    ["Park Ave", 311, 14, 132],
    ["Lexington Ave", 467, -30, 131],
    ["3rd Ave", 622, -30, 128],
    ["2nd Ave", 838, -16, 128],
    ["1st Ave", 1067, -16, 127],
    ["Avenue A", 1284, -16, 14],
    ["York Ave", 1284, 53, 92],
    ["Pleasant Ave", 1284, 113, 120],
    ["Avenue B", 1505, -14, 14],
    ["East End Ave", 1505, 79, 90],
    ["Avenue C", 1726, -12, 23],
    ["Avenue D", 1947, -11, 13],
  ];

  /** The wide two-way streets. They get a painted middle line, and routes like them. */
  static MAJOR_STREETS = [-19, -10, -4, 0, 14, 23, 34, 42, 57, 72, 79, 86, 96, 106, 110, 116, 125, 135, 145];

  /** The first and last street of the Manhattan grid. */
  static STREETS = [-38, 161];

  /**
   * Manhattan's parks and big single lots as boxes on the grid: [name, first street, last
   * street, west x, east x, streets that still cross, kind]. No ordinary building stands in
   * one and no other street crosses it. kind "park" is grass with trees, "plaza" is paved.
   * A box that reaches past the shore is cut at the shore road.
   */
  static PARKS = [
    ["Central Park", 59, 110, -839, -20, [65, 72, 79, 86, 97], "park"],
    ["Riverside Park", 72, 125, -2400, -1701, [], "park"],
    ["Bryant Park", 40, 42, -291, -135, [], "park"],
    ["New York Public Library", 40, 42, -135, -20, [], "plaza"],
    ["Madison Square Park", 23, 26, 20, 135, [], "park"],
    ["Union Square", 14, 17, 200, 291, [], "park"],
    ["Washington Square", 5, 7, -120, 130, [], "park"],
    ["Tompkins Square", 7, 10, 1304, 1485, [], "park"],
    ["City Hall Park", -22, -19, 244, 447, [], "park"],
    ["Battery Park", -39, -35, -300, 470, [], "park"],
    ["East River Park", 0, 12, 1967, 2600, [], "park"],
    ["Morningside Park", 110, 123, -1113, -879, [], "park"],
    ["Marcus Garvey Park", 120, 124, -110, 135, [], "park"],
    ["Carl Schurz Park", 84, 90, 1525, 1800, [], "park"],
    ["United Nations", 42, 48, 1087, 1300, [], "plaza"],
    ["Penn Station", 31, 33, -839, -605, [], "plaza"],
    ["Javits Center", 34, 39, -1960, -1701, [], "plaza"],
  ];

  /** Water in Central Park: [x, street, half width, half height in metres]. */
  static PONDS = [[-430, 90.5, 290, 370], [-520, 75.5, 170, 130], [-170, 108.4, 150, 80], [-120, 60.2, 75, 55]];

  /** Open lawns in Central Park, where no trees stand. */
  static LAWNS = [[-430, 82.6, 150, 180], [-640, 67.4, 120, 140]];

  /**
   * The land around Manhattan: {name, kind, grid, points}. kind "city" gets low buildings near
   * the roads, kind "park" is green, kind "marsh" is open land. grid is the angle of its blocks.
   */
  static LANDS = [
    {
      name: "Brooklyn and Queens", kind: "city", grid: -0.42,
      points: [
        ["w", 30000, 7600], [40.787, -73.913], [40.786, -73.921], [40.779, -73.9235], [40.7775, -73.936],
        [40.77, -73.937], [40.7625, -73.9432], [40.7565, -73.95], [40.7455, -73.9588], [40.74, -73.9612],
        [40.733, -73.9625], [40.7245, -73.9622], [40.72, -73.9645], [40.7145, -73.9685], [40.7075, -73.97],
        [40.7055, -73.9695], [40.7025, -73.973], [40.704, -73.98], [40.7047, -73.9895], [40.7025, -73.9975],
        [40.6975, -74], [40.6925, -74.003], [40.685, -74.009], [40.678, -74.019], [40.669, -74.018],
        [40.666, -74.008], [40.662, -74.009], [40.656, -74.017], [40.645, -74.029], [40.64, -74.037],
        [40.63, -74.04], ["w", 2400, -30000], ["w", 30000, -30000],
      ],
    },
    {
      name: "New Jersey", kind: "city", grid: 0,
      points: [
        ["w", -3900, 30000], [40.85, -73.962], [40.838, -73.968], [40.82, -73.977], [40.8, -73.993],
        [40.788, -74.003], [40.7765, -74.0118], [40.768, -74.017], [40.76, -74.0215], [40.7545, -74.0218],
        [40.75, -74.0235], [40.745, -74.0228], [40.74, -74.025], [40.7355, -74.0275], [40.731, -74.029],
        [40.727, -74.0315], [40.72, -74.0325], [40.7165, -74.0322], [40.7135, -74.0328], [40.711, -74.0345],
        [40.7085, -74.038], [40.704, -74.04], [40.696, -74.054], [40.69, -74.064], [40.675, -74.072],
        ["w", -2600, -30000], ["w", -30000, -30000], ["w", -30000, 30000],
      ],
    },
    {
      name: "The Bronx", kind: "city", grid: 0.3,
      points: [
        ["w", -2330, 30000], ["w", -2330, 9650], ["w", -700, 9650], ["w", -630, 9656], ["w", -420, 9173],
        ["w", 110, 8328], ["w", 430, 7644], ["w", 980, 7162], ["w", 1340, 6760], [40.8025, -73.92],
        [40.8, -73.91], [40.801, -73.9], [40.805, -73.89], [40.801, -73.875], ["w", 30000, 10000],
        ["w", 30000, 30000],
      ],
    },
    {
      name: "Randalls Island", kind: "park", grid: 0,
      points: [
        [40.7985, -73.9255], [40.7975, -73.919], [40.7925, -73.9125], [40.7835, -73.918], [40.78, -73.9265],
        [40.785, -73.933], [40.793, -73.9275],
      ],
    },
    {
      name: "Roosevelt Island", kind: "city", grid: 0.12,
      points: [
        ["w", 1701, 310], ["w", 1790, 420], ["w", 1890, 1100], ["w", 2060, 2450], ["w", 2150, 3300],
        ["w", 2095, 3540], ["w", 2010, 3400], ["w", 1890, 2450], ["w", 1700, 1100], ["w", 1640, 440],
      ],
    },
    {
      name: "Governors Island", kind: "park", grid: 0,
      points: [
        [40.6935, -74.015], [40.6915, -74.011], [40.688, -74.0125], [40.684, -74.02], [40.685, -74.025],
        [40.689, -74.0235], [40.6925, -74.0195],
      ],
    },
    {
      name: "Liberty Island", kind: "park", grid: 0,
      points: [
        [40.6902, -74.0452], [40.6899, -74.0436], [40.6889, -74.0431], [40.6882, -74.044], [40.6884, -74.0456],
        [40.6893, -74.0461],
      ],
    },
    {
      name: "Ellis Island", kind: "park", grid: 0,
      points: [[40.7003, -74.0405], [40.7001, -74.0385], [40.6988, -74.0383], [40.6986, -74.0403]],
    },
  ];

  /** Green places outside Manhattan: {name, kind, points}. */
  static GREENS = [
    {
      name: "Prospect Park", kind: "park",
      points: [
        [40.6725, -73.97], [40.664, -73.9628], [40.6565, -73.9612], [40.651, -73.9715], [40.66, -73.9798],
        [40.6672, -73.9755],
      ],
    },
    {name: "McCarren Park", kind: "park", points: [[40.7225, -73.953], [40.7205, -73.949], [40.7185, -73.9505], [40.72, -73.955]]},
    {
      name: "Green-Wood", kind: "park",
      points: [[40.659, -73.995], [40.657, -73.985], [40.648, -73.987], [40.648, -73.999], [40.654, -74.0005]],
    },
    {
      name: "Liberty State Park", kind: "park",
      points: [[40.7075, -74.043], [40.7045, -74.0405], [40.6965, -74.0545], [40.692, -74.064], [40.701, -74.064]],
    },
    {
      name: "The Meadowlands", kind: "marsh",
      points: [[40.8, -74.047], [40.8, -74.09], [40.74, -74.1], [40.74, -74.075], [40.765, -74.057], [40.784, -74.049]],
    },
  ];

  /**
   * Main roads outside Manhattan: {name, points}. Where two roads share a point, they meet.
   */
  static ROADS = [
    {name: "Cadman Plaza", points: [[40.699, -73.99], [40.6962, -73.9893], [40.6925, -73.9897], [40.689, -73.9905]]},
    {name: "Tillary St", points: [[40.6962, -73.9893], [40.696, -73.9845]]},
    {
      name: "Flatbush Ave",
      points: [
        [40.6985, -73.986], [40.696, -73.9845], [40.6895, -73.9812], [40.6843, -73.9775], [40.674, -73.97],
        [40.662, -73.9625], [40.655, -73.9615],
      ],
    },
    {
      name: "Atlantic Ave",
      points: [[40.6915, -74.0005], [40.689, -73.9905], [40.6843, -73.9775], [40.68, -73.96], [40.6775, -73.938]],
    },
    {
      name: "4th Ave",
      points: [
        [40.6843, -73.9775], [40.6705, -73.989], [40.663, -73.9935], [40.655, -74.0035], [40.649, -74.0095],
        [40.641, -74.018], [40.635, -74.024],
      ],
    },
    {
      name: "Kent Ave",
      points: [
        [40.699, -73.99], [40.703, -73.988], [40.6985, -73.98], [40.699, -73.9615], [40.7112, -73.9672],
        [40.7215, -73.9612], [40.73, -73.956], [40.7395, -73.953], [40.7428, -73.9538], [40.7437, -73.9515],
      ],
    },
    {name: "Sands St", points: [[40.6985, -73.986], [40.6985, -73.98]]},
    {name: "Broadway, Brooklyn", points: [[40.7107, -73.962], [40.7112, -73.9672]]},
    {
      name: "Union Ave",
      points: [[40.7107, -73.962], [40.7115, -73.9515], [40.714, -73.9512], [40.72, -73.9525], [40.73, -73.956]],
    },
    {name: "Metropolitan Ave", points: [[40.714, -73.9512], [40.7145, -73.94], [40.713, -73.925]]},
    {
      name: "Jackson Ave",
      points: [
        [40.7437, -73.9515], [40.747, -73.9455], [40.751, -73.9405], [40.753, -73.933], [40.756, -73.915],
        [40.759, -73.895],
      ],
    },
    {
      name: "Vernon Blvd",
      points: [[40.7428, -73.9538], [40.753, -73.949], [40.758, -73.945], [40.7628, -73.9415], [40.77, -73.935]],
    },
    {name: "Queens Blvd", points: [[40.751, -73.9405], [40.744, -73.924], [40.74, -73.9]]},
    {name: "Main St", points: [["w", 2020, 2441], ["w", 1952, 2441], ["w", 1805, 1225], ["w", 1745, 700]]},
    {name: "Prospect Park West", points: [[40.674, -73.97], [40.668, -73.9765], [40.661, -73.98]]},
    {
      name: "Washington St",
      points: [
        [40.754, -74.0222], [40.7535, -74.026], [40.749, -74.027], [40.7448, -74.0275], [40.74, -74.0295],
        [40.7355, -74.03], [40.727, -74.0345], [40.717, -74.035], [40.7139, -74.0352], [40.708, -74.045],
      ],
    },
    {name: "Paulus Hook", points: [[40.7139, -74.033], [40.7139, -74.0352]]},
    {
      name: "Route 495",
      points: [
        [40.7535, -74.026], [40.762, -74.029], [40.769, -74.034], [40.773, -74.042], [40.78, -74.044],
        [40.7887, -74.0447], [40.796, -74.05],
      ],
    },
    {name: "Newark Ave", points: [[40.717, -74.035], [40.72, -74.045], [40.726, -74.06], [40.733, -74.075]]},
  ];

  /**
   * Bridges: {name, kind, color, points}. A point is [lat, lon, height above the water] and a
   * fourth value 1 marks a tower. The first and last point join the nearest road.
   */
  static BRIDGES = [
    {
      name: "Brooklyn Bridge", kind: "hang", color: [196, 170, 140],
      points: [
        [40.7118, -74.004, 0], [40.7095, -74.001, 28], [40.7078, -73.999, 40, 1], [40.7045, -73.995, 40, 1],
        [40.7028, -73.9925, 28], [40.699, -73.99, 0],
      ],
    },
    {
      name: "Manhattan Bridge", kind: "hang", color: [104, 132, 166],
      points: [
        [40.7158, -73.9962, 0], [40.712, -73.994, 30], [40.709, -73.992, 42, 1], [40.7052, -73.9897, 42, 1],
        [40.702, -73.988, 30], [40.6985, -73.986, 0],
      ],
    },
    {
      name: "Williamsburg Bridge", kind: "hang", color: [156, 128, 122],
      points: [
        [40.7178, -73.9858, 0], [40.7158, -73.98, 30], [40.7145, -73.9765, 41, 1], [40.7127, -73.9695, 41, 1],
        [40.7117, -73.966, 30], [40.7107, -73.962, 0],
      ],
    },
    {
      name: "Queensboro Bridge", kind: "truss", color: [176, 160, 140],
      points: [
        [40.7612, -73.9645, 0], [40.7595, -73.96, 35], [40.7575, -73.9555, 40, 1], [40.756, -73.952, 40, 1],
        [40.7535, -73.946, 35], [40.751, -73.9405, 0],
      ],
    },
    {
      name: "Roosevelt Island Bridge", kind: "plain", color: [190, 92, 70],
      points: [[40.7628, -73.9415, 0], [40.7634, -73.9437, 14], ["w", 2020, 2441, 0]],
    },
  ];

  /** Cartoon ferries: {name, from, to}. The pickup rides them where no bridge goes. */
  static FERRIES = [
    {name: "Midtown ferry", from: ["g", "west", 39], to: [40.754, -74.0222]},
    {name: "Downtown ferry", from: ["g", "west", -24], to: [40.7139, -74.033]},
    {name: "Governors Island ferry", from: ["g", "east", -36], to: [40.6922, -74.0142]},
  ];

  /** Where every drive starts and ends: the corner in the middle of Times Square. */
  static HOME = {avenue: "7th Ave", street: 45, name: "Times Square"};

  /** Piers along Manhattan's shore: [side, street, length, 1 for a shed]. */
  static PIERS = [
    ["west", 15.4, 190, 1], ["west", 18, 150, 1], ["west", 20, 150, 1], ["west", 22, 150, 1], ["west", 26, 120, 0],
    ["west", 39, 110, 0], ["west", 42.6, 150, 1], ["west", 46, 170, 0], ["west", 50, 190, 0], ["west", 54, 150, 0],
    ["west", -24, 110, 0], ["east", -27, 130, 1], ["east", -31, 110, 0], ["east", 34.5, 80, 0], ["east", -36, 110, 0],
  ];

  /** Where the tall buildings are: [place, radius east-west, radius north-south, extra metres]. */
  static PEAKS = [
    [["g", -150, 48], 950, 1150, 105],
    [["g", 0, 30], 650, 650, 38],
    [["g", 250, -30], 480, 620, 115],
    [["g", -1700, 33], 300, 340, 125],
    [["g", 900, 77], 500, 1500, 22],
    [["g", -1350, 80], 420, 1500, 22],
    [[40.692, -73.985], 520, 520, 75],
    [[40.748, -73.942], 460, 460, 85],
    [[40.7185, -74.0345], 420, 720, 85],
    [[40.719, -73.963], 300, 420, 38],
  ];

  /**
   * Buildings people know: {name, at, parts}. A part is ["box"|"gon", ...] as city-mesh.js
   * reads it, measured in metres from the building's own middle.
   */
  static LANDMARKS = [
    {
      name: "Empire State Building", at: ["g", -72, 33.5], clear: [70, 34],
      parts: [
        ["box", 0, 0, 100, 44, 0, 26, 0, [214, 200, 182]], ["box", 0, 0, 78, 40, 26, 80, 0, [220, 207, 190]],
        ["box", 0, 0, 52, 34, 80, 290, 0, [226, 214, 198]], ["box", 0, 0, 34, 26, 290, 320, 0, [214, 204, 190]],
        ["gon", 8, 0, 0, 9, 5, 320, 362, [178, 180, 184]], ["gon", 6, 0, 0, 2, 0.6, 362, 430, [150, 152, 158]],
      ],
    },
    {
      name: "Chrysler Building", at: ["g", 520, 42.5], clear: [40, 34],
      parts: [
        ["box", 0, 0, 56, 52, 0, 30, 0, [206, 204, 200]], ["box", 0, 0, 40, 40, 30, 215, 0, [216, 214, 210]],
        ["gon", 8, 0, 0, 24, 16, 215, 245, [188, 192, 198]], ["gon", 8, 0, 0, 16, 7, 245, 280, [198, 202, 208]],
        ["gon", 6, 0, 0, 3, 0.5, 280, 319, [170, 174, 180]],
      ],
    },
    {
      name: "One World Trade Center", at: [40.713, -74.0132], clear: [48, 48],
      parts: [
        ["box", 0, 0, 62, 62, 0, 56, 0, [150, 176, 198]], ["taper", 0, 0, 62, 62, 44, 44, 56, 417, 0, [134, 170, 200]],
        ["gon", 6, 0, 0, 3, 0.6, 417, 541, [196, 200, 206]],
      ],
    },
    {
      name: "Flatiron Building", at: ["g", 18, 22.4], clear: [34, 40],
      parts: [["gon", 3, 0, 0, 44, 44, 0, 87, [214, 196, 170], 1.5708]],
    },
    {
      name: "United Nations", at: ["g", 1150, 43.6], clear: [30, 60],
      parts: [["box", 0, 0, 24, 88, 0, 155, 0, [128, 176, 178], 4], ["box", -4, -66, 60, 36, 0, 14, 0, [224, 218, 206]]],
    },
    {
      name: "Madison Square Garden", at: ["g", -722, 32.1], clear: [70, 60],
      parts: [["gon", 18, 0, 0, 62, 62, 0, 44, [206, 190, 166]], ["gon", 18, 0, 0, 62, 8, 44, 52, [176, 164, 150]]],
    },
    {
      name: "Javits Center", at: ["g", -1830, 36.6], clear: [110, 200],
      parts: [["box", 0, 0, 200, 380, 0, 26, 0, [112, 140, 158], 4], ["box", 0, 30, 110, 150, 26, 44, 0, [126, 154, 172], 4]],
    },
    {
      name: "New York Public Library", at: ["g", -70, 41], clear: [60, 70],
      parts: [["box", 0, 0, 96, 118, 0, 24, 0, [232, 226, 214]], ["box", 22, 0, 30, 52, 24, 32, 0, [222, 214, 200]]],
    },
    {
      name: "Statue of Liberty", at: [40.6892, -74.0445], clear: [40, 40],
      parts: [
        ["gon", 10, 0, 0, 34, 34, 0, 10, [206, 188, 160]], ["taper", 0, 0, 22, 22, 15, 15, 10, 47, 0, [218, 200, 172]],
        ["gon", 8, 0, 0, 7, 4, 47, 82, [124, 184, 164]], ["gon", 8, 0, 0, 3.4, 3, 82, 88, [132, 192, 172]],
        ["gon", 5, 4.6, 0, 1.3, 1.1, 76, 95, [124, 184, 164]], ["gon", 6, 4.6, 0, 2.6, 0.6, 95, 100, [246, 196, 64]],
      ],
    },
    {
      name: "Meadowlands Exposition Center", at: [40.7887, -74.0447], clear: [80, 80], offset: [-90, 0],
      parts: [["box", 0, 0, 130, 100, 0, 16, 0, [226, 214, 196]], ["box", 0, 0, 60, 100, 16, 22, 0, [203, 47, 38]]],
    },
  ];

  /** Names written on the map: [name, place, nearest and farthest camera distance to show it]. */
  static LABELS = [
    ["Manhattan", ["g", -150, 70], 6500, 60000],
    ["Brooklyn", [40.677, -73.955], 5000, 60000],
    ["Queens", [40.742, -73.905], 5000, 60000],
    ["The Bronx", [40.826, -73.905], 5000, 60000],
    ["New Jersey", [40.752, -74.062], 5000, 60000],
    ["Hudson River", ["g", -2750, 60], 2500, 14000],
    ["East River", ["g", 1620, 18], 1800, 9000],
    ["Midtown", ["g", -150, 48], 900, 6500],
    ["Central Park", ["g", -430, 80], 900, 9000],
    ["Harlem", ["g", -300, 128], 900, 6500],
    ["Upper West Side", ["g", -1350, 82], 900, 5000],
    ["Upper East Side", ["g", 760, 78], 900, 5000],
    ["Chelsea", ["g", -1250, 22], 700, 4200],
    ["Flatiron", ["g", 60, 21], 500, 2600],
    ["Union Square", ["g", 250, 15.5], 400, 2000],
    ["East Village", ["g", 1150, 8], 700, 4200],
    ["Greenwich Village", ["g", -450, 6], 700, 3600],
    ["SoHo", ["g", 100, -5], 600, 3200],
    ["Lower East Side", ["g", 1500, -6], 700, 4200],
    ["Financial District", ["g", 300, -30], 800, 5000],
    ["Hudson Yards", ["g", -1700, 33], 600, 3600],
    ["Times Square", ["g", -585, 45], 400, 2200],
    ["Williamsburg", [40.7135, -73.957], 800, 5000],
    ["Greenpoint", [40.729, -73.951], 800, 4200],
    ["DUMBO", [40.7028, -73.987], 500, 3200],
    ["Downtown Brooklyn", [40.6915, -73.9855], 700, 4200],
    ["Sunset Park", [40.652, -74.008], 800, 5000],
    ["Prospect Park", [40.6615, -73.9705], 800, 6000],
    ["Long Island City", [40.7465, -73.948], 800, 5000],
    ["Roosevelt Island", ["w", 1900, 1900], 700, 4200],
    ["Hoboken", [40.743, -74.031], 800, 5000],
    ["Jersey City", [40.7195, -74.043], 800, 5000],
    ["The Meadowlands", [40.782, -74.066], 1500, 9000],
    ["Statue of Liberty", [40.6905, -74.0445], 600, 9000],
  ];

  /**
   * Places with a known door: [words to look for, place]. Checked first, in this order.
   */
  static SPOTS = [
    [/fractal tech|conselyea/, [40.7153, -73.9478]],
    [/26 bridge st/, [40.7036, -73.9846]],
    [/vernon blvd|vernon boulevard/, [40.7428, -73.9545]],
    [/batworks|brooklyn army terminal|102 58th st/, [40.6447, -74.0238]],
    [/industry city|220 36th st/, [40.6563, -74.0075]],
    [/caveat|21 ?a clinton/, [40.7207, -73.9845]],
    [/pier 57/, [40.7434, -74.0098]],
    [/cornell tech|loop rd|loop road/, ["w", 1760, 1225]],
    [/advanced science research|85 st\.? nicholas/, [40.8155, -73.9502]],
    [/51 astor/, [40.7298, -73.9903]],
    [/233 spring/, [40.7256, -74.0045]],
    [/new york law school|185 w(est)? broadway/, [40.7179, -74.007]],
    [/stock exchange|11 wall st/, [40.7069, -74.0113]],
    [/sour mouse|110 delancey/, [40.7188, -73.9885]],
    [/stevens institute|castle point/, [40.7448, -74.0256]],
    [/55 water st/, [40.7033, -74.0093]],
    [/hudson yards/, [40.754, -74.0005]],
    [/chelsea piers|pier sixty|pier 60/, [40.7468, -74.0083]],
    [/westin.*times square/, [40.7577, -73.9893]],
    [/meadowlands/, [40.7887, -74.0447]],
    [/74 wythe/, [40.7217, -73.958]],
    [/pete'?s candy store|709 lorimer/, [40.7181, -73.9502]],
    [/harborside/, [40.7195, -74.0345]],
    [/culture lab/, [40.7475, -73.9565]],
    [/bryant park/, [40.7536, -73.9832]],
    [/javits/, ["g", -1705, 36.5]],
    [/brooklyn navy yard/, [40.7005, -73.972]],
    [/newlab/, [40.7005, -73.972]],
    [/columbia university/, [40.8075, -73.9626]],
    [/city hall/, [40.7127, -74.006]],
    [/grand central/, [40.7527, -73.9772]],
    [/penn station|moynihan|madison square garden/, ["g", -835, 32]],
    [/queens college|kissena/, [40.7365, -73.8203]],
    [/lincoln center/, [40.7725, -73.9835]],
    [/rockefeller/, [40.7587, -73.9787]],
    [/world trade|brookfield place/, [40.7127, -74.0134]],
  ];

  /**
   * Parts of town, for an event that names no door: [words to look for, place]. The pin then
   * shows the area only. The more exact names come first.
   */
  static AREAS = [
    [/central park/, [40.774, -73.9708]],
    [/prospect park/, [40.6602, -73.969]],
    [/times square/, [40.758, -73.9855]],
    [/midtown east/, [40.7545, -73.9725]],
    [/midtown west|hell'?s kitchen/, [40.7605, -73.9905]],
    [/midtown/, [40.7549, -73.984]],
    [/flatiron|nomad/, [40.7411, -73.9897]],
    [/union square/, [40.7359, -73.9911]],
    [/gramercy/, [40.7368, -73.9845]],
    [/east village/, [40.7265, -73.9815]],
    [/west village/, [40.7347, -74.0048]],
    [/greenwich village|\bnyu\b|washington square/, [40.7295, -73.9965]],
    [/soho/, [40.7233, -74.0005]],
    [/noho/, [40.7275, -73.9935]],
    [/tribeca/, [40.7163, -74.0086]],
    [/chinatown/, [40.7158, -73.997]],
    [/lower east side/, [40.715, -73.9843]],
    [/chelsea/, [40.7465, -74.0014]],
    [/upper west side/, [40.787, -73.9754]],
    [/upper east side/, [40.7736, -73.9566]],
    [/harlem/, [40.8116, -73.9465]],
    [/dumbo/, [40.7033, -73.9881]],
    [/downtown brooklyn/, [40.6928, -73.987]],
    [/williamsburg/, [40.7141, -73.9614]],
    [/greenpoint/, [40.7305, -73.9515]],
    [/bushwick/, [40.7005, -73.93]],
    [/gowanus|park slope/, [40.6735, -73.988]],
    [/sunset park/, [40.652, -74.0065]],
    [/red hook/, [40.6765, -74.0095]],
    [/long island city|\blic\b/, [40.7447, -73.9485]],
    [/astoria/, [40.7644, -73.9235]],
    [/roosevelt island/, ["w", 1880, 1900]],
    [/governors island/, [40.6895, -74.0165]],
    [/hoboken/, [40.7375, -74.0305]],
    [/jersey city/, [40.7166, -74.0332]],
    [/financial district|\bfidi\b|wall st|downtown|lower manhattan|battery park/, [40.7075, -74.009]],
    [/brooklyn/, [40.6928, -73.987]],
    [/queens/, [40.7447, -73.9485]],
    // A named street downtown, where the numbered grid ends: the pin shows that part of town.
    [/\b(crosby|greene|wooster|prince|broome|grand|spring|thompson|sullivan) st/, [40.7233, -74.0005]],
    [/\b(vestry|laight|hubert|n moore|north moore|franklin|leonard|worth|walker|lispenard|varick|hudson|harrison|duane|reade) st/, [40.7163, -74.0086]],
    [/\b(park pl|park place|maiden ln|maiden lane)\b|\b(murray|warren|chambers|barclay|vesey|fulton|john|cedar|liberty|nassau|william|pearl|water|front|broad|beaver|stone|whitehall|rector|church) st/, [40.7075, -74.009]],
    [/\b(orchard|ludlow|essex|rivington|stanton|allen|eldridge|forsyth|chrystie|delancey|clinton|norfolk|suffolk|attorney) st/, [40.715, -73.9843]],
    [/\b(mott|mulberry|elizabeth|bayard|pell|doyers|canal|hester|baxter) st|\bbowery\b/, [40.7158, -73.997]],
    [/\b(bleecker|macdougal|waverly|bond|great jones|lafayette|mercer) (st|pl)|\bastor pl|\blaguardia pl/, [40.7275, -73.9935]],
    [/\b(christopher|perry|charles|bank|jane|horatio|gansevoort|bedford|grove|barrow|morton|leroy|carmine|cornelia) st/, [40.7347, -74.0048]],
  ];

  /** Words that mean a place is in another city, which this map does not show. */
  static ELSEWHERE = /\b(san francisco|santa clara|san jose|palo alto|mountain view|los angeles|california|boston|cambridge|massachusetts|denver|colorado|chicago|seattle|austin|texas|washington,? dc|philadelphia|miami|atlanta|london|toronto|paris|berlin|dubai|las vegas|san diego|portland)\b/;
}

/**
 * Licensed photography (Wikimedia Commons). Every entry records author, licence and source;
 * attribution is shown on /credits. These are representative photos of technologies and
 * student work — never presented as photos of a specific catalogue project's build.
 * Masters: public/images/photos/<key>.webp (1600px), produced by scripts/optimise-photos.cjs.
 */
export type Photo = {
  src: string;
  w: number;
  h: number;
  alt: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  source: string;
};

const p = (key: string, w: number, h: number, alt: string, title: string, author: string, license: string, licenseUrl: string, source: string): [string, Photo] =>
  [key, { src: `/images/photos/${key}.webp`, w, h, alt, title, author, license, licenseUrl, source }];

const CC0 = "https://creativecommons.org/publicdomain/zero/1.0/";
const BYSA4 = "https://creativecommons.org/licenses/by-sa/4.0/";
const BY2 = "https://creativecommons.org/licenses/by/2.0/";
const C = "https://commons.wikimedia.org/wiki/File:";

export const PHOTOS = Object.fromEntries([
  p("arduino-uno", 1600, 1203, "Close-up of a blue Arduino Uno microcontroller board", "Arduino Uno board", "JrawX", "CC0 1.0", CC0, `${C}Arduino_Uno_board.jpg`),
  p("arduino-dht11", 1600, 1525, "Arduino Uno wired to a DHT11 temperature and humidity sensor", "Arduino uno dht11", "Edwiyanto", "CC BY-SA 4.0", BYSA4, `${C}Arduino_uno_dht11.jpg`),
  p("esp32-devboard", 1600, 1251, "ESP32 Wi-Fi development board on a white background", "ESP32 Espressif ESP-WROOM-32 Dev Board", "Ubahnverleih", "CC0 1.0", CC0, `${C}ESP32_Espressif_ESP-WROOM-32_Dev_Board_(2).jpg`),
  p("nodemcu", 1600, 1067, "NodeMCU ESP8266 development board resting on a datasheet", "NodeMCU DEVKIT 1.0", "Vowstar", "CC BY-SA 4.0", BYSA4, `${C}NodeMCU_DEVKIT_1.0.jpg`),
  p("raspberry-pi-lights", 1600, 1199, "Raspberry Pi 4 single-board computer lit in pink and purple light", "Raspberry Pi 4 Model B With Fancy Lights", "ReadyPlayerEmma", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0/", `${C}Raspberry_Pi_4_Model_B_With_Fancy_Lights_%5E_%5E_(50642601981).png`),
  p("raspberry-pi-switch", 1600, 1064, "Raspberry Pi in a case connected to a network switch with yellow cables", "Raspberry Pi 4 on a network switch", "RAIL P (RAIL.PHOTOGRAPHY)", "CC0 1.0", CC0, `${C}Raspberry_Pi_4_on_a_network_switch.jpg`),
  p("code-monitor", 1600, 1067, "Colourful source code on a computer monitor", "Code on computer monitor", "Markus Spiske", "CC0 1.0", CC0, `${C}Code_on_computer_monitor_(Unsplash).jpg`),
  p("coding-laptop", 1600, 1600, "Laptop on a sofa showing a code editor", "Coding", "Goran Ivos", "CC0 1.0", CC0, `${C}Coding_(Unsplash).jpg`),
  p("college-lab", 1600, 1200, "Students working at rows of computers in a college computer lab in India", "Vignan Degree College Computer Lab", "Arjuna Rao Chavala", "CC BY-SA 4.0", BYSA4, `${C}VignanDegreeCollegeComputerLab.jpg`),
  p("college-lab-2", 1600, 720, "Indian college students working together at a computer", "Computer lab at vgdc", "A Anesh", "CC0 1.0", CC0, `${C}Computer_lab_at_vgdc.jpg`),
  p("drone-prototype", 1600, 1200, "Home-built quadcopter drone prototype with exposed electronics on a workbench", "Quadcopter drone prototype at Komaba Campus, University of Tokyo", "Syced", "CC0 1.0", CC0, `${C}Quadcopter_drone_prototype_at_Komaba_Campus,_University_of_Tokyo.jpg`),
  p("drone-flight", 1600, 1067, "White camera drone hovering against a pale sky", "Quadcopter camera drone in flight", "Josh Sorenson", "CC0 1.0", CC0, `${C}Quadcopter_camera_drone_in_flight.jpg`),
  p("phone-hand-2", 1600, 1067, "Hand holding a smartphone with a colourful app screen", "Smartphone in Hand", "NeONBRAND", "CC0 1.0", CC0, `${C}Smartphone_in_Hand_(Unsplash).jpg`),
  p("robot-arm", 1600, 1200, "Student-built robotic hand with servo motors wired to a breadboard", "Роботска рака (Robotic hand)", "Луната1999", "CC BY-SA 4.0", BYSA4, `${C}%D0%A0%D0%BE%D0%B1%D0%BE%D1%82%D1%81%D0%BA%D0%B0_%D1%80%D0%B0%D0%BA%D0%B0_(2).jpg`),
  p("line-follower", 1600, 1067, "Small line-following robot on a black-line competition track", "Line Follower", "Celesta IITPatna", "CC BY-SA 4.0", BYSA4, `${C}Line_Follower.jpg`),
  p("home-lab", 1600, 1200, "Electronics lab bench with a laptop, tools and component drawers", "Home Electronics Lab", "Jason Stephens", "CC BY 2.0", BY2, `${C}Home_Electronics_Lab.jpg`),
  p("soldering-bench", 1600, 1067, "Soldering workbench with instruments and parts organisers", "Soldering workbench", "Windell Oskay", "CC BY 2.0", BY2, `${C}Soldering_workbench.jpg`),
]) as Record<string, Photo>;

export type PhotoKey = keyof typeof PHOTOS;

/** Representative photo pools per project track (rotated per project for variety). */
export const TRACK_PHOTOS: Record<string, string[]> = {
  android: ["phone-hand-2", "coding-laptop", "college-lab-2"],
  python: ["coding-laptop", "code-monitor", "college-lab"],
  web: ["code-monitor", "college-lab", "coding-laptop"],
  "ai-ml": ["code-monitor", "college-lab-2", "raspberry-pi-lights", "coding-laptop", "college-lab"],
  iot: ["esp32-devboard", "nodemcu", "arduino-dht11", "arduino-uno"],
  blockchain: ["raspberry-pi-switch", "code-monitor"],
  other: ["home-lab", "soldering-bench"],
};

/** Stable representative photo for a project, distributed so neighbours differ. */
export function photoFor(slug: string, track: string, index?: number): Photo {
  const pool = TRACK_PHOTOS[track] ?? TRACK_PHOTOS.other;
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PHOTOS[pool[(index ?? h) % pool.length]];
}
